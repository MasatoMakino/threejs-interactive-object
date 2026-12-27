/**
 * @fileoverview Sphere tests that let MouseEventManager skip objects away from the ray and start with the nearest one.
 *
 * @motivation Most interactive objects of a scene are away from the ray, and the raycast methods of
 *             Three.js copy vectors and matrices before they find that out. The inline arithmetic is
 *             intentional: in a measurement with 1000 meshes, the same test with the Sphere and Ray
 *             methods of Three.js saved no time.
 */

import {
  type Camera,
  Matrix4,
  type Mesh,
  type Object3D,
  type Ray,
  Sprite,
} from "three";
import { usesMeshRaycast } from "./meshRaycast.js";

const SPRITE_RAYCAST = Sprite.prototype.raycast;

const viewProduct = new Matrix4();
const IDENTITY = new Matrix4().elements;

/** The ray passes the object without touching its bounding sphere. */
export const ENTRY_MISSED = Number.POSITIVE_INFINITY;

/** The test cannot decide, and the raycast of the object has to run. */
export const ENTRY_UNKNOWN = Number.NEGATIVE_INFINITY;

/**
 * Returns the distance along a ray to the bounding sphere of an object.
 *
 * @param object - The object to test
 * @param ray - The ray in world space
 * @param spriteScaleSq - The result of getSpriteScaleSq() for the camera of the ray
 * @returns A distance that no hit of the object can be closer than, ENTRY_MISSED, or ENTRY_UNKNOWN.
 *          The distance is negative when the ray starts inside the sphere
 *
 * @internal
 */
export function getBoundingSphereEntry(
  object: Object3D,
  ray: Ray,
  spriteScaleSq: number,
): number {
  if (usesMeshRaycast(object)) {
    return getMeshEntry(object, ray);
  }
  if (object.raycast === SPRITE_RAYCAST) {
    return getSpriteEntry(object as Sprite, ray, spriteScaleSq);
  }
  return ENTRY_UNKNOWN;
}

/**
 * Returns the squared factor by which a camera enlarges sprites, or NaN when it also moves them.
 *
 * @motivation Sprite.raycast transforms the position with matrixWorldInverse and then with matrixWorld.
 *             Three.js leaves the scale of the camera out of matrixWorldInverse, so a scaled camera
 *             moves the sprite away from its world position. NaN makes the sphere test return ENTRY_UNKNOWN.
 *
 * @internal
 */
export function getSpriteScaleSq(camera: Camera): number {
  viewProduct.multiplyMatrices(camera.matrixWorld, camera.matrixWorldInverse);
  for (let i = 0; i < 16; i++) {
    if (!(Math.abs(viewProduct.elements[i] - IDENTITY[i]) < 1e-10)) {
      return Number.NaN;
    }
  }
  return getMaxScaleSq(camera.matrixWorld.elements);
}

function getMeshEntry(mesh: Mesh, ray: Ray): number {
  const sphere = mesh.geometry.boundingSphere;
  if (sphere === null) return ENTRY_UNKNOWN;

  const m = mesh.matrixWorld.elements;
  if (!isAffine(m)) return ENTRY_UNKNOWN;

  const { x, y, z } = sphere.center;
  return getSphereEntry(
    ray,
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
    sphere.radius * sphere.radius * getMaxScaleSq(m),
  );
}

/**
 * A Sprite is a rectangle that faces the camera, so a sphere around its anchor that reaches the
 * farthest corner contains it.
 */
function getSpriteEntry(
  sprite: Sprite,
  ray: Ray,
  spriteScaleSq: number,
): number {
  // Without sizeAttenuation, the size depends on the distance to the camera.
  if (!sprite.material.sizeAttenuation) return ENTRY_UNKNOWN;

  const m = sprite.matrixWorld.elements;
  if (!isAffine(m)) return ENTRY_UNKNOWN;

  const { x, y } = sprite.center;
  const reachX = Math.max(Math.abs(x), Math.abs(1 - x));
  const reachY = Math.max(Math.abs(y), Math.abs(1 - y));
  const radiusSq =
    reachX * reachX * (m[0] * m[0] + m[1] * m[1] + m[2] * m[2]) +
    reachY * reachY * (m[4] * m[4] + m[5] * m[5] + m[6] * m[6]);
  return getSphereEntry(ray, m[12], m[13], m[14], radiusSq * spriteScaleSq);
}

function isAffine(m: ArrayLike<number>): boolean {
  return m[3] === 0 && m[7] === 0 && m[11] === 0 && m[15] === 1;
}

function getMaxScaleSq(m: ArrayLike<number>): number {
  return Math.max(
    m[0] * m[0] + m[1] * m[1] + m[2] * m[2],
    m[4] * m[4] + m[5] * m[5] + m[6] * m[6],
    m[8] * m[8] + m[9] * m[9] + m[10] * m[10],
  );
}

function getSphereEntry(
  ray: Ray,
  centerX: number,
  centerY: number,
  centerZ: number,
  radiusSq: number,
): number {
  const { origin, direction } = ray;
  const x = centerX - origin.x;
  const y = centerY - origin.y;
  const z = centerZ - origin.z;
  const distanceSq = x * x + y * y + z * z;
  const alongRay = x * direction.x + y * direction.y + z * direction.z;
  // The rounding error of the subtraction grows with the distance to the center.
  const tolerance = distanceSq * 1e-9;
  const halfChordSq = radiusSq + tolerance - (distanceSq - alongRay * alongRay);
  // NaN is the result of an undecided sprite scale.
  if (Number.isNaN(halfChordSq)) return ENTRY_UNKNOWN;
  if (halfChordSq < 0) return ENTRY_MISSED;
  return alongRay - Math.sqrt(halfChordSq);
}
