import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal, flushSync } from "react-dom";
import type { Map as LeafletMap, TileEvent, TileLayer } from "leaflet";
import { Switch } from "~/pieces";

const ALEXANDERPLATZ_CENTER = [52.5219, 13.4132] as const;
const OPENSTREETMAP_HOST = "tile.openstreetmap.org";
const OPENSTREETMAP_TILES = `https://${OPENSTREETMAP_HOST}/{z}/{x}/{y}.png`;
const OPENSTREETMAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

interface OpenStreetMapProps {
  center?: readonly [number, number];
  height?: number;
  markerLabel?: string;
  zoom?: number;
}

/** A picture that the map has asked for, and what came back. */
interface PictureRequest {
  /** Its zoom, column and row, such as 16/35209/21492. */
  address: string;
  /** The status, where the browser tells it. Nothing while it is on its way. */
  answer: number | "loaded" | "failed" | null;
}
interface Traffic {
  requests: readonly PictureRequest[];
  /** How many there were before and after the last movement of the map. */
  before: number;
  after: number;
  zoomed: boolean;
  says: string;
}
const NO_TRAFFIC: Traffic = {
  requests: [],
  before: 0,
  after: 0,
  zoomed: false,
  says: "The map is made of small square pictures.",
};
/** How many of the last requests can be read below the map. */
const LINES = 4;

const pathOf = (url: string) =>
  new URL(url).pathname.slice(1).replace(/\.png$/, "");
const addressOf = ({ tile }: TileEvent) =>
  pathOf((tile as HTMLImageElement).src);

/** What is on its way, and what came into view with the last movement. */
const newIn = ({ requests, before, zoomed }: Traffic) =>
  requests.filter(
    ({ answer }, i) =>
      answer === null || (before > 0 && !zoomed && i >= before),
  );

function sentenceFor(asked: number, isFirst: boolean, zoomed: boolean) {
  if (isFirst)
    return `${asked} squares fill the map, so the browser asked for ${asked} pictures.`;
  if (asked === 0)
    return "No new square came into view, so the browser asked for nothing.";
  if (zoomed)
    return `Every zoom level has its own pictures, so the browser asked for ${asked} more.`;
  return `${asked} new ${asked === 1 ? "square" : "squares"} came into view, so the browser asked for ${asked} more.`;
}

/** A place on the map, in pixels from its top left corner. */
interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
/** One of the squares that show. Its address may have no room. */
interface MapSquare extends Box {
  address: string;
  label: { left: number; top: number; text: string } | null;
}

/** Finds room for an address, on one line or two, beside what covers the map. */
function labelIn(address: string, square: Box, covers: readonly Box[]) {
  for (const text of [address, address.replace(/\/(?=\d+$)/, "\n/")]) {
    const lines = text.split("\n");
    const width = Math.max(...lines.map((line) => line.length)) * 7.2 + 12;
    const height = lines.length * 16 + 4;
    for (const y of [square.top, ...covers.map((cover) => cover.bottom)])
      for (const x of [square.left, ...covers.map((cover) => cover.right)]) {
        const [left, top] = [x + 6, y + 6];
        const [right, bottom] = [left + width, top + height];
        const fits =
          left > square.left &&
          top > square.top &&
          right + 5 < square.right &&
          bottom + 5 < square.bottom &&
          !covers.some(
            (cover) =>
              left < cover.right &&
              right > cover.left &&
              top < cover.bottom &&
              bottom > cover.top,
          );
        if (fits) return { left, top, text };
      }
  }
  return null;
}

/** The squares that show, and the layer of the map that they are drawn in. */
interface Grid {
  layer: HTMLElement;
  /** Where the top left corner of the map is in that layer. */
  corner: { x: number; y: number };
  squares: readonly MapSquare[];
}

/** The squares that the map touches. Leaflet asks for the same ones. */
function squaresOf(
  map: LeafletMap,
  tiles: TileLayer,
  marker: readonly [number, number],
): MapSquare[] {
  const { min } = map.getPixelBounds();
  if (!min) return [];
  const { x: width, y: height } = map.getSize();
  const size = tiles.getTileSize().x;
  const zoom = map.getZoom() + (tiles.options.zoomOffset ?? 0);
  const world = 2 ** zoom;
  const { x, y } = map.latLngToContainerPoint([...marker]);
  const covers: Box[] = [
    // The zoom buttons, the credit and the marker.
    { left: 0, top: 0, right: 56, bottom: 114 },
    { left: 0, top: height - 18, right: width, bottom: height },
    { left: x - 18, top: y - 18, right: x + 18, bottom: y + 18 },
  ];
  const numbers = (from: number, length: number) => {
    const first = Math.floor(from / size);
    const end = Math.ceil((from + length) / size);
    return Array.from({ length: end - first }, (_, i) => first + i);
  };
  return numbers(min.y, height)
    .filter((row) => row >= 0 && row < world)
    .flatMap((row) =>
      numbers(min.x, width).map((column) => {
        const [left, top] = [column * size - min.x, row * size - min.y];
        const [right, bottom] = [left + size, top + size];
        const address = `${zoom}/${((column % world) + world) % world}/${row}`;
        const inView = {
          left: Math.max(left, 0),
          top: Math.max(top, 0),
          right: Math.min(right, width),
          bottom: Math.min(bottom, height),
        };
        const label = labelIn(address, inView, covers);
        return { left, top, right, bottom, address, label };
      }),
    );
}

export function OpenStreetMap({
  center = ALEXANDERPLATZ_CENTER,
  height = 420,
  markerLabel = "You are at Alexanderplatz, Berlin",
  zoom = 16,
}: OpenStreetMapProps) {
  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [traffic, setTraffic] = useState(NO_TRAFFIC);
  const [showsSquares, setShowsSquares] = useState(false);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [lat, lng] = center;

  useEffect(() => {
    if (typeof window === "undefined" || !mapElementRef.current) return;

    let disposed = false;
    let creationVersion = 0;
    let map: LeafletMap | null = null;
    let pendingFrame = 0;
    /** The real status of every picture. The map server lets any page read it. */
    const statuses = new Map<string, number>();
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const cancelPendingFrame = () => {
      if (pendingFrame) {
        window.cancelAnimationFrame(pendingFrame);
        pendingFrame = 0;
      }
    };

    const answer = (address: string, how: "loaded" | "failed") =>
      setTraffic((traffic) => ({
        ...traffic,
        requests: traffic.requests.map((request) =>
          request.address === address
            ? { ...request, answer: statuses.get(address) ?? how }
            : request,
        ),
      }));
    const timing =
      typeof PerformanceObserver === "undefined"
        ? null
        : new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const { name, responseStatus } =
                entry as PerformanceResourceTiming;
              if (!responseStatus || !name.includes(OPENSTREETMAP_HOST))
                continue;
              statuses.set(pathOf(name), responseStatus);
              answer(pathOf(name), "loaded");
            }
          });
    timing?.observe({ type: "resource" });

    /** Follows what a map asks for, and which squares show. */
    const follow = (map: LeafletMap, tiles: TileLayer) => {
      const layer = map.createPane("squares");
      // At once, so that the borders don't lag behind the pictures.
      const measure = () =>
        flushSync(() =>
          setGrid({
            layer,
            corner: map.containerPointToLayerPoint([0, 0]),
            squares: squaresOf(map, tiles, [lat, lng]),
          }),
        );
      let moving = false;
      let zooming = false;
      let zoom = map.getZoom();
      const rest = () => {
        const zoomed = map.getZoom() !== zoom;
        // A window that gets another size can end a move that never began.
        const moved = moving;
        zoom = map.getZoom();
        moving = zooming = false;
        measure();
        setTraffic((traffic) => {
          const { requests, after } = traffic;
          const asked = requests.length - after;
          if (!moved && asked === 0) return traffic;
          const says = sentenceFor(asked, after === 0, zoomed);
          return {
            requests,
            before: after,
            after: requests.length,
            zoomed,
            says,
          };
        });
      };
      tiles.on({
        tileloadstart: (event: TileEvent) =>
          setTraffic((traffic) => ({
            ...traffic,
            requests: [
              ...traffic.requests,
              { address: addressOf(event), answer: null },
            ],
          })),
        tileload: (event: TileEvent) => answer(addressOf(event), "loaded"),
        tileerror: (event: TileEvent) => answer(addressOf(event), "failed"),
      });
      // First, so that Leaflet has asked for its pictures when a move ends below.
      tiles.addTo(map);
      map.on({
        zoomstart: () => {
          zooming = true;
          setGrid(null);
        },
        movestart: () => {
          moving = true;
        },
        move: () => {
          if (!zooming) measure();
        },
        moveend: () => {
          if (!disposed) rest();
        },
      });
      rest();
    };

    async function initializeMap() {
      const version = ++creationVersion;

      try {
        const [L] = await Promise.all([
          import("leaflet"),
          import("leaflet/dist/leaflet.css"),
        ]);

        if (disposed || version !== creationVersion || !mapElementRef.current) {
          return;
        }

        setError(null);
        setIsReady(false);
        setTraffic(NO_TRAFFIC);
        const reduceMotion = motionQuery.matches;
        mapElementRef.current.classList.remove(
          "leaflet-fade-anim",
          "leaflet-zoom-anim",
        );
        const leafletMap = L.map(mapElementRef.current, {
          scrollWheelZoom: true,
          fadeAnimation: !reduceMotion,
          inertia: !reduceMotion,
          markerZoomAnimation: !reduceMotion,
          zoomAnimation: !reduceMotion,
        }).setView([lat, lng], zoom);
        map = leafletMap;

        follow(
          leafletMap,
          L.tileLayer(OPENSTREETMAP_TILES, {
            attribution: OPENSTREETMAP_ATTRIBUTION,
            // Without this, the browser keeps the status of an answer to itself.
            crossOrigin: "anonymous",
            detectRetina: true,
            maxZoom: 19,
          }),
        );

        const icon = L.divIcon({
          className: "osm-map-marker",
          html: "<span></span>",
          iconAnchor: [22, 22],
          iconSize: [44, 44],
          popupAnchor: [0, -22],
        });

        L.marker([lat, lng], {
          alt: markerLabel,
          icon,
          title: markerLabel,
        })
          .addTo(leafletMap)
          .bindPopup(markerLabel);

        mapRef.current = leafletMap;
        leafletMap.whenReady(() => {
          if (
            disposed ||
            version !== creationVersion ||
            map !== leafletMap ||
            mapRef.current !== leafletMap
          ) {
            return;
          }

          setIsReady(true);
          pendingFrame = window.requestAnimationFrame(() => {
            pendingFrame = 0;
            if (
              disposed ||
              version !== creationVersion ||
              map !== leafletMap ||
              mapRef.current !== leafletMap
            ) {
              return;
            }

            leafletMap.invalidateSize();
          });
        });
      } catch (caughtError) {
        if (!disposed && version === creationVersion) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : String(caughtError),
          );
        }
      }
    }

    const recreateMapForMotion = () => {
      cancelPendingFrame();
      setGrid(null);
      map?.stop();
      map?.remove();
      map = null;
      if (mapRef.current) {
        mapRef.current = null;
      }
      setIsReady(false);
      void initializeMap();
    };

    motionQuery.addEventListener("change", recreateMapForMotion);
    initializeMap();

    return () => {
      disposed = true;
      cancelPendingFrame();
      timing?.disconnect();
      setGrid(null);
      motionQuery.removeEventListener("change", recreateMapForMotion);
      const removedMap = map;
      removedMap?.remove();
      if (mapRef.current === removedMap) {
        mapRef.current = null;
      }
      map = null;
      setIsReady(false);
    };
  }, [lat, lng, markerLabel, zoom]);

  const style = {
    "--osm-map-height": `${height}px`,
  } as CSSProperties;

  const fresh = new Set(newIn(traffic).map(({ address }) => address));
  const lines = traffic.requests.slice(-LINES);

  return (
    <figure
      className="osm-map-frame pieces-picture"
      aria-label={`${markerLabel}, on a live map made of small square pictures`}
      data-graphic-frame="workbench"
      style={style}
    >
      <div className="osm-map-shell" data-graphic-stage="flush">
        <div
          ref={mapElementRef}
          role="region"
          aria-label="Map"
          className="osm-map"
        />
        {showsSquares &&
          grid &&
          createPortal(
            <div
              aria-hidden="true"
              className="osm-squares"
              style={{
                transform: `translate(${grid.corner.x}px, ${grid.corner.y}px)`,
              }}
            >
              {grid.squares.map(
                ({ address, left, top, right, bottom, label }) => (
                  <div
                    key={address}
                    data-new={fresh.has(address) || undefined}
                    style={{
                      left,
                      top,
                      width: right - left,
                      height: bottom - top,
                    }}
                  >
                    {label && (
                      <span
                        style={{
                          left: label.left - left,
                          top: label.top - top,
                        }}
                      >
                        {label.text}
                      </span>
                    )}
                  </div>
                ),
              )}
            </div>,
            grid.layer,
          )}

        {!isReady && !error && <p className="osm-map-status">Loading map...</p>}

        {error && (
          <p className="osm-map-status" role="alert">
            Map failed to load: {error}
          </p>
        )}
      </div>
      <div className="pieces-session osm-requests" aria-hidden="true">
        <b>{OPENSTREETMAP_HOST}/zoom/column/row.png</b>
        {Array.from({ length: LINES }, (_, i) => {
          const request = lines[i];
          return (
            <div
              key={i}
              data-new={(request && fresh.has(request.address)) || undefined}
              data-pending={request?.answer === null || undefined}
            >
              {request && (
                <>
                  <span>{`GET /${request.address}.png`}</span>
                  <span>{request.answer ?? "(pending)"}</span>
                </>
              )}
            </div>
          );
        })}
      </div>
      <p className="pieces-now" aria-live="polite">
        {traffic.says}
      </p>
      <div className="pieces-controls">
        <Switch
          label="Show the squares"
          on={showsSquares}
          onChange={setShowsSquares}
        />
      </div>
    </figure>
  );
}
