/**
 * @fileoverview The raycast of MouseEventManager for meshes.
 *
 * @motivation MouseEventManager only searches for interactive objects. Raycasters that an application
 *             installs for its rendering or its own interactions, such as three-mesh-bvh, have another
 *             purpose and replace Mesh.prototype.raycast. The manager has its own implementation, so both
 *             work side by side. No Three.js method is stored when the module loads, so the import order
 *             has no effect.
 */

import {
  type BufferGeometry,
  type Intersection,
  type Material,
  Mesh,
  type Object3D,
  Ray,
  type Raycaster,
  Sphere,
  Vector3,
} from "three";
import { ClosestHit } from "./ClosestHit.js";
import { getTriangleTree, searchTriangleTree } from "./TriangleIndex.js";

const closestHit = new ClosestHit();
const worldRay = new Ray();
const worldSphere = new Sphere();
const sphereHit = new Vector3();
const vertexA = new Vector3();
const vertexB = new Vector3();
const vertexC = new Vector3();

/**
 * Determines whether an object uses the raycast that all meshes share, original or replaced.
 *
 * @description
 * Returns false for a `raycast` method of a single object or of a subclass. Such a method defines the
 * shape of this object, so it stays in effect.
 *
 * @internal
 */
export function usesMeshRaycast(object: Object3D): object is Mesh {
  return object.raycast === Mesh.prototype.raycast;
}

/**
 * Adds the closest hit of a Mesh to the results.
 *
 * @param mesh - A Mesh for which usesMeshRaycast() returns true
 * @param raycaster - The raycaster, with its near and far limits
 * @param intersects - The array that receives the hit, with the distance, the point, and the object
 * @param useTriangleIndex - Whether to search the triangles through an index where it is available
 *
 * @internal
 */
export function raycastMesh(
  mesh: Mesh,
  raycaster: Raycaster,
  intersects: Intersection[],
  useTriangleIndex: boolean,
): void {
  // Three.js versions without this method have no public way to read morphed or skinned vertices.
  if (mesh.getVertexPosition === undefined) {
    mesh.raycast(raycaster, intersects);
    return;
  }

  const { geometry, material } = mesh;
  if (material === undefined || !reachesSphere(mesh, raycaster)) return;

  closestHit.start(mesh, raycaster);
  if (
    geometry.boundingBox !== null &&
    !closestHit.localRay.intersectsBox(geometry.boundingBox)
  ) {
    return;
  }

  const tree = useTriangleIndex ? getTriangleTree(mesh) : undefined;
  if (tree !== undefined && isUsable(closestHit.localRay)) {
    searchTriangleTree(tree, mesh, closestHit);
  } else {
    searchAllTriangles(mesh);
  }

  if (closestHit.isFound) {
    intersects.push({
      distance: closestHit.distance,
      point: closestHit.point.clone(),
      object: mesh,
    });
  }
}

/** A world matrix without an inverse gives a ray without a direction. */
function isUsable(ray: Ray): boolean {
  return ray.direction.lengthSq() > 0.5;
}

function reachesSphere(mesh: Mesh, raycaster: Raycaster): boolean {
  const { geometry, matrixWorld } = mesh;
  if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
  if (geometry.boundingSphere === null) return true;

  worldSphere.copy(geometry.boundingSphere).applyMatrix4(matrixWorld);
  worldRay.copy(raycaster.ray).recast(raycaster.near);
  if (worldSphere.containsPoint(worldRay.origin)) return true;
  if (worldRay.intersectSphere(worldSphere, sphereHit) === null) return false;
  return (
    worldRay.origin.distanceToSquared(sphereHit) <=
    (raycaster.far - raycaster.near) ** 2
  );
}

function searchAllTriangles(mesh: Mesh): void {
  const { geometry, material } = mesh;
  if (geometry.attributes.position === undefined) return;

  const { start, count } = geometry.drawRange;
  if (!Array.isArray(material)) {
    searchRange(mesh, material, start, start + count);
    return;
  }
  for (const group of geometry.groups) {
    searchRange(
      mesh,
      material[group.materialIndex ?? 0],
      Math.max(group.start, start),
      Math.min(group.start + group.count, start + count),
    );
  }
}

function searchRange(
  mesh: Mesh,
  material: Material,
  start: number,
  end: number,
): void {
  const { index } = mesh.geometry;
  const { side } = material;
  const last = Math.min(getVertexCount(mesh.geometry), end);
  for (let i = Math.max(0, start); i < last; i += 3) {
    mesh.getVertexPosition(index ? index.getX(i) : i, vertexA);
    mesh.getVertexPosition(index ? index.getX(i + 1) : i + 1, vertexB);
    mesh.getVertexPosition(index ? index.getX(i + 2) : i + 2, vertexC);
    closestHit.test(vertexA, vertexB, vertexC, side);
  }
}

function getVertexCount(geometry: BufferGeometry): number {
  return (geometry.index ?? geometry.attributes.position).count;
}
