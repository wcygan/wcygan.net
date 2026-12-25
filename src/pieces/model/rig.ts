import {
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import type { Vector } from "./path";
import type { ModelPaint, ModelShapes } from "./unpack";
import { project, type ModelView } from "./view";

const DEGREE = Math.PI / 180;

/** Moves the parts of a model by their joints. It needs no screen. */
export interface Rig {
  /** Turns a joint away from how it was drawn, in degrees. */
  turn(name: string, degrees: number): void;
  /** Slides a joint along its axis, in millimeters. */
  slide(name: string, distance: number): void;
  /**
   * Puts a joint somewhere else. On a joint that moves, say where it would be if
   * that one hadn't moved.
   */
  place(name: string, at: Vector): void;
  /** Makes a joint longer or shorter along its axis: 1 is as it was drawn. A spring. */
  stretch(name: string, times: number): void;
  /**
   * Lets a string reach from one place to another. Draw it from its joint
   * straight up, 100 mm long.
   */
  span(name: string, from: Vector, to: Vector): void;
  /** Makes a joint larger or smaller: 1 is as it was drawn, and at 0 it is gone. */
  size(name: string, times: number): void;
  show(name: string, seen: boolean): void;
  /** Takes a part out of the model: up, and smaller until it is gone at 1. */
  takeOut(name: string, far: number): void;
  /** Many equal balls, which are cheaper to draw than a joint for each. */
  balls(
    count: number,
    radius: number,
    paint: ModelPaint,
  ): (i: number, x: number, y: number, z: number) => void;
}

export interface Joint {
  group: Group;
  axis: Vector3;
  /** Where it was drawn, on the joint that carries it. */
  at: Vector3;
  /** Where it was drawn on the whole model. */
  home: Vector3;
}

export function createRig(
  { joints: drawn, parts }: ModelShapes,
  finish: (paint: ModelPaint) => Material,
) {
  const model = new Group();
  const joints = new Map<string, Joint>();
  const find = (name: string) => {
    const joint = joints.get(name);
    if (!joint) throw new Error(`There is no joint named "${name}"`);
    return joint;
  };
  for (const [name, { at, axis, on }] of Object.entries(drawn)) {
    const group = new Group();
    const home = new Vector3(...at);
    const carrier = on ? find(on) : undefined;
    group.position.copy(home).sub(carrier?.home ?? new Vector3());
    group.name = name;
    (carrier?.group ?? model).add(group);
    joints.set(name, {
      group,
      home,
      axis: new Vector3(...axis),
      at: group.position.clone(),
    });
  }
  for (const { paint, joint, positions, normals, corners } of parts) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new BufferAttribute(normals, 3));
    geometry.setIndex(new BufferAttribute(corners, 1));
    const mesh = new Mesh(geometry, finish(paint));
    mesh.castShadow = paint !== "glass";
    mesh.receiveShadow = true;
    (joint ? find(joint).group : model).add(mesh);
  }

  const along = new Vector3();
  const [start, end] = [new Vector3(), new Vector3()];
  const straight = new Quaternion();
  const stretch = ({ group, axis }: Joint, times: number) => {
    const [x, y, z] = axis.toArray().map((v) => 1 + Math.abs(v) * (times - 1));
    group.scale.set(x!, y!, z!);
    group.visible = times > 0.001;
  };
  const rig: Rig = {
    turn(name, degrees) {
      const { group, axis } = find(name);
      group.setRotationFromAxisAngle(axis, degrees * DEGREE);
    },
    slide(name, distance) {
      const { group, at, axis } = find(name);
      group.position.copy(at).addScaledVector(axis, distance);
    },
    place(name, to) {
      const { group, at, home } = find(name);
      group.position.set(...to).sub(home).add(at); // prettier-ignore
    },
    stretch: (name, times) => stretch(find(name), times),
    span(name, from, to) {
      const joint = find(name);
      rig.place(name, from);
      along.copy(end.set(...to)).sub(start.set(...from));
      const long = along.length();
      if (long)
        joint.group.quaternion.copy(
          straight.setFromUnitVectors(joint.axis, along.divideScalar(long)),
        );
      stretch(joint, Math.max(long, 0.01) / 100);
      joint.group.visible = long > 0.1;
    },
    size(name, times) {
      const { group } = find(name);
      group.scale.setScalar(Math.max(0.001, times));
      group.visible = times > 0.001;
    },
    show(name, seen) {
      find(name).group.visible = seen;
    },
    takeOut(name, far) {
      const { group } = find(name);
      group.position.y += far * 50;
      group.scale.setScalar(Math.max(0.001, 1 - far));
      group.visible = far < 1;
    },
    balls(count, radius, paint) {
      const mesh = new InstancedMesh(
        new SphereGeometry(radius, 48, 32),
        finish(paint),
        count,
      );
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      model.add(mesh);
      const place = new Matrix4();
      return (i, x, y, z) => {
        mesh.setMatrixAt(i, place.makeTranslation(x, y, z));
        mesh.instanceMatrix.needsUpdate = true;
      };
    },
  };
  return { rig, model, joints, find };
}

/** Which part of a picture a model fills now, and its lowest point on the desk. */
export function boundsOf(
  model: Group,
  view: ModelView,
  aspect: number,
  /** At most so many corners of each part. A few are enough to know where it ends. */
  most = 4000,
) {
  const bounds = { left: 1, right: 0, top: 1, bottom: 0, low: Infinity };
  const point = new Vector3();
  const copy = new Matrix4();
  model.updateMatrixWorld(true);
  model.traverseVisible((object) => {
    if (!(object instanceof Mesh)) return;
    const places = object.geometry.getAttribute("position");
    const copies = object instanceof InstancedMesh ? object.count : 1;
    const every = Math.max(1, Math.floor((places.count * copies) / most));
    for (let c = 0; c < copies; c += 1) {
      if (object instanceof InstancedMesh) object.getMatrixAt(c, copy);
      for (let i = 0; i < places.count; i += every) {
        point.fromBufferAttribute(places, i);
        if (object instanceof InstancedMesh) point.applyMatrix4(copy);
        point.applyMatrix4(object.matrixWorld);
        const [x, y] = project(view, aspect, [point.x, point.y, point.z]);
        bounds.left = Math.min(bounds.left, x);
        bounds.right = Math.max(bounds.right, x);
        bounds.top = Math.min(bounds.top, y);
        bounds.bottom = Math.max(bounds.bottom, y);
        bounds.low = Math.min(bounds.low, point.y);
      }
    }
  });
  return bounds;
}
