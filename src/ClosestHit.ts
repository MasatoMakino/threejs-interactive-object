/**
 * @fileoverview State of one search for the closest triangle of a Mesh on a ray.
 */

import {
  BackSide,
  FrontSide,
  type Material,
  Matrix4,
  type Mesh,
  Ray,
  type Raycaster,
  Vector3,
} from "three";

const inverseMatrix = new Matrix4();
const hitPoint = new Vector3();

/**
 * Keeps the closest hit of the triangles that it tests.
 *
 * @internal
 */
export class ClosestHit {
  /** The ray in the local space of the Mesh. */
  readonly localRay = new Ray();
  /** The position of the closest hit in world space. */
  readonly point = new Vector3();
  /** The distance to the closest hit in world space. Before the first hit, the far limit of the raycaster. */
  distance = 0;
  /** The distance to the closest hit in the local space of the Mesh. */
  localDistance = Number.POSITIVE_INFINITY;
  isFound = false;

  private readonly matrixWorld = new Matrix4();
  private readonly origin = new Vector3();
  private near = 0;

  start(mesh: Mesh, raycaster: Raycaster): void {
    this.matrixWorld.copy(mesh.matrixWorld);
    this.origin.copy(raycaster.ray.origin);
    this.near = raycaster.near;
    this.distance = raycaster.far;
    this.localDistance = Number.POSITIVE_INFINITY;
    this.isFound = false;
    inverseMatrix.copy(mesh.matrixWorld).invert();
    this.localRay.copy(raycaster.ray).applyMatrix4(inverseMatrix);
  }

  /** Tests a triangle in the local space of the Mesh. */
  test(a: Vector3, b: Vector3, c: Vector3, side: Material["side"]): void {
    const hit =
      side === BackSide
        ? this.localRay.intersectTriangle(c, b, a, true, hitPoint)
        : this.localRay.intersectTriangle(
            a,
            b,
            c,
            side === FrontSide,
            hitPoint,
          );
    if (hit === null) return;

    const localDistance = hitPoint.distanceTo(this.localRay.origin);
    const distance = this.origin.distanceTo(
      hitPoint.applyMatrix4(this.matrixWorld),
    );
    if (distance < this.near || distance > this.distance) return;
    // Neighbors have the same distance on their common edge. The first triangle wins, as in Three.js.
    if (this.isFound && distance === this.distance) return;
    this.isFound = true;
    this.distance = distance;
    this.localDistance = localDistance;
    this.point.copy(hitPoint);
  }
}
