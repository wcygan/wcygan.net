import { useEffect, useMemo } from "react";
import { Edges } from "@react-three/drei";
import { BoxGeometry, Color, Float32BufferAttribute } from "three";

type Point = [number, number, number];

// The Kafka Partitioning producer's gradient: coral, amber, green, teal, violet.
const PALETTE = ["#df6d65", "#e4ae59", "#76a978", "#519ba6", "#777ac4"];

/** Every Kafka producer in the articles shares this one rainbow identity. */
export function ProducerCube({
  position,
  size,
  edge = "#56554e",
}: {
  position: Point;
  size: Point;
  edge?: string;
}) {
  const [w, h, d] = size;
  const geometry = useMemo(() => {
    const box = new BoxGeometry(w, h, d, 24, 12, 12);
    const palette = PALETTE.map((hex) => new Color(hex));
    const positions = box.getAttribute("position");
    const colors: number[] = [];
    for (let i = 0; i < positions.count; i++) {
      const t =
        (positions.getX(i) / w + 0.5) * 0.7 +
        (positions.getY(i) / h + 0.5) * 0.3;
      const stop = Math.max(0, Math.min(1, t)) * (palette.length - 1);
      const index = Math.min(palette.length - 2, Math.floor(stop));
      const color = palette[index]
        .clone()
        .lerp(palette[index + 1], stop - index);
      colors.push(color.r, color.g, color.b);
    }
    box.setAttribute("color", new Float32BufferAttribute(colors, 3));
    return box;
  }, [w, h, d]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh position={position} geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={1} />
      <Edges color={edge} threshold={15} />
    </mesh>
  );
}
