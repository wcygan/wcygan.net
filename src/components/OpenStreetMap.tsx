import { useEffect, useId, useRef, useState } from "react";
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
  /** Only the requests since this pan or zoom began. This stays bounded as
   * the reader travels. Leaflet may already have all the tiles it needs. */
  requests: readonly PictureRequest[];
  from: number | null;
  zoom: number | null;
}
const NO_TRAFFIC: Traffic = { requests: [], from: null, zoom: null };
const pathOf = (url: string) =>
  new URL(url).pathname.slice(1).replace(/\.png$/, "");
const addressOf = ({ tile }: TileEvent) =>
  pathOf((tile as HTMLImageElement).src);

function sentenceFor({ from, zoom, requests }: Traffic) {
  if (zoom === null)
    return "The map is made of small square pictures called tiles.";
  if (!requests.length)
    return "Leaflet already has every tile in view. It asked for nothing new.";
  if (from === null)
    return "Zoom or drag the map. Choose a request to find its tile.";
  if (from !== zoom)
    return "Each zoom level has its own tiles. Look at the first number in each path.";
  const n = requests.length;
  return n === 1
    ? "Only one new tile came into view. Leaflet reused the rest."
    : "Leaflet requested the tiles that came into view along the edge.";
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
  const group = useId();
  const [picked, setPicked] = useState<string | null>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [lat, lng] = center;

  useEffect(() => {
    if (typeof window === "undefined" || !mapElementRef.current) return;

    let disposed = false;
    let creationVersion = 0;
    let map: LeafletMap | null = null;
    let pendingFrame = 0;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const cancelPendingFrame = () => {
      if (pendingFrame) {
        window.cancelAnimationFrame(pendingFrame);
        pendingFrame = 0;
      }
    };

    const answer = (address: string, how: PictureRequest["answer"]) => {
      if (disposed) return;
      setTraffic((traffic) => ({
        ...traffic,
        requests: traffic.requests.map((row) =>
          row.address === address &&
          (typeof how === "number" || typeof row.answer !== "number")
            ? { ...row, answer: how }
            : row,
        ),
      }));
    };
    const timing =
      typeof PerformanceObserver === "undefined"
        ? null
        : new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const { name, responseStatus } =
                entry as PerformanceResourceTiming;
              if (
                !responseStatus ||
                !name.startsWith(`https://${OPENSTREETMAP_HOST}/`)
              )
                continue;
              answer(pathOf(name), responseStatus);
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
      let moving = false,
        zooming = false;
      // On a high-density display Leaflet may use a more detailed tile
      // than the map zoom suggests. Use the zoom in the actual URL.
      const level = () => map.getZoom() + (tiles.options.zoomOffset ?? 0);
      let previous: number | null = null;
      let settled = true;
      const rest = () => {
        if (moving && settled) {
          setPicked(null);
          setTraffic({ requests: [], from: previous, zoom: level() });
        }
        previous = level();
        moving = zooming = false;
        settled = true;
        measure();
      };
      tiles.on({
        tileloadstart: (event: TileEvent) => {
          const address = addressOf(event);
          const zoom = Number(address.split("/")[0]);
          const fresh = settled;
          const from = previous;
          if (fresh) setPicked(null);
          settled = false;

          setTraffic((current) => ({
            requests: [
              ...(fresh ? [] : current.requests),
              { address, answer: null },
            ],
            from,
            zoom,
          }));
        },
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

  const { requests, from, zoom: level } = traffic;
  const looking = new Set(grid?.squares.map((s) => s.address));
  const fresh = new Set(requests.map((r) => r.address));
  const rows: readonly PictureRequest[] = requests.length
    ? requests
    : (grid?.squares.map(({ address }) => ({
        address,
        answer: "loaded" as const,
      })) ?? []);
  const chosen =
    picked && looking.has(picked)
      ? picked
      : rows.find((row) => looking.has(row.address))?.address;
  const selected = rows.findIndex((r) => r.address === chosen);
  const title = from !== null && from !== level ? `${from} → ${level}` : level;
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
        {grid &&
          createPortal(
            <div
              aria-hidden="true"
              className="osm-squares"
              style={{
                transform: `translate(${grid.corner.x}px, ${grid.corner.y}px)`,
              }}
            >
              {grid.squares.map(
                ({ address, left, top, right, bottom, label }) =>
                  (showsSquares || chosen === address) && (
                    <div
                      key={address + ":" + left}
                      data-address={address}
                      data-selected={chosen === address || undefined}
                      data-new={fresh.has(address) || undefined}
                      data-edge={!label || undefined}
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
      <div className="osm-requests">
        <div className="osm-summary">
          <b>Zoom {title ?? "…"}</b>
          <span>
            {selected >= 0 && requests.length > 1
              ? `${selected + 1} of ${requests.length} requests`
              : `${requests.length} ${requests.length === 1 ? "request" : "requests"}`}
          </span>
        </div>
        <div
          key={rows[0]?.address}
          className="osm-list"
          role="radiogroup"
          aria-label="Show a tile on the map"
        >
          {rows.map(({ address, answer }, i) => (
            <label
              key={address + ":" + i}
              data-selected={chosen === address || undefined}
              data-pending={answer === null || undefined}
            >
              <input
                type="radio"
                name={group}
                checked={chosen === address}
                value={address}
                disabled={!looking.has(address)}
                onChange={() => setPicked(address)}
              />
              <span>
                {requests.length ? "GET /" : "/"}
                {address}.png
              </span>
              <span>{requests.length ? (answer ?? "waiting") : "reused"}</span>
            </label>
          ))}
        </div>
      </div>
      <p className="pieces-now" aria-live="polite">
        {sentenceFor(traffic)}
      </p>
      <div className="pieces-controls">
        <Switch
          label="Show the tile grid"
          on={showsSquares}
          onChange={setShowsSquares}
        />
      </div>
    </figure>
  );
}
