/**
 * @fileoverview Spatial index of the triangles of a geometry, for the `useTriangleIndex` option of MouseEventManager.
 *
 * The index is a bounding volume hierarchy (BVH) in the local space of the geometry. Moving an object,
 * its parents, or the camera therefore never invalidates it. Only a change of the vertices or of the
 * vertex index does.
 */

import { RAFTicker } from "@masatomakino/raf-ticker";
import {
  type BufferAttribute,
  type BufferGeometry,
  type InterleavedBufferAttribute,
  type Material,
  Mesh,
  type Ray,
  Vector3,
} from "three";
import type { ClosestHit } from "./ClosestHit.js";

/**
 * @motivation In a measurement, the index became faster than a test of all triangles between 32 and 72 triangles.
 *             The margin keeps the build time and the memory away from geometries that gain little.
 */
const MIN_TRIANGLES = 128;

/**
 * @motivation Building the index takes longer than one test without it. A geometry that changes in every
 *             frame must not trigger a build for every pointer event, so the build waits for a pause.
 */
const REBUILD_DELAY_MS = 500;

/**
 * @motivation A frame lasts 16.7 ms at 60 fps and 8.3 ms at 120 fps. The slice leaves most of it to the application.
 */
const SLICE_MS = 2;

/** The number of triangles that a build processes between two checks of the time. */
const STEP_TRIANGLES = 1024;

const MAX_LEAF_TRIANGLES = 8;

/**
 * Below this depth, nodes split at the median, which halves the triangle count. The limit bounds the
 * depth of the tree, and with it the size of the traversal stack.
 */
const MAX_MIDPOINT_DEPTH = 40;
const STACK_SIZE = 128;

type PositionAttribute = BufferAttribute | InterleavedBufferAttribute;

export interface TriangleTree {
  /** Six numbers per node: the minimum corner and the maximum corner. */
  bounds: Float32Array;
  /**
   * Two numbers per node. Inner node: the ID of the second child, and 0. The first child follows its parent.
   * Leaf: the bitwise complement of the first position in `triangles`, and the end position.
   */
  links: Int32Array;
  triangles: Uint32Array;
  /** The largest absolute coordinate, which scales the rounding error of `bounds`. */
  maxCoordinate: number;
}

/** Identifies the vertices that an index was built from. */
interface VertexState {
  position: PositionAttribute;
  positionVersion: number;
  index: BufferAttribute | null;
  indexVersion: number;
}

interface CacheEntry {
  state: VertexState;
  changedAt: number;
  tree: TriangleTree | undefined;
}

interface PendingUpdate {
  state: VertexState;
  steps: Generator<undefined, TriangleTree, undefined>;
  promise: Promise<void>;
  resolve: () => void;
  reject: (reason: unknown) => void;
}

const cache = new WeakMap<BufferGeometry, CacheEntry>();
const pendingUpdates = new Map<BufferGeometry, PendingUpdate>();

const vertexA = new Vector3();
const vertexB = new Vector3();
const vertexC = new Vector3();
const stack = new Int32Array(STACK_SIZE);

/**
 * Returns the index of the triangles of a Mesh, or undefined if the Mesh has to be tested without an index.
 *
 * @description
 * Builds the index of the geometry on the first call, and shares it between all objects and managers
 * that use the geometry.
 *
 * @internal
 */
export function getTriangleTree(mesh: Mesh): TriangleTree | undefined {
  return isSupported(mesh) ? getTree(mesh.geometry) : undefined;
}

function isSupported(object: Mesh): boolean {
  if (
    object.getVertexPosition !== Mesh.prototype.getVertexPosition ||
    "isSkinnedMesh" in object
  ) {
    return false;
  }
  const { geometry, material } = object;
  return (
    material !== undefined && !Array.isArray(material) && isIndexable(geometry)
  );
}

function isIndexable(geometry: BufferGeometry): boolean {
  const { position } = geometry.attributes;
  return (
    geometry.morphAttributes.position === undefined &&
    geometry.drawRange.start === 0 &&
    geometry.drawRange.count === Number.POSITIVE_INFINITY &&
    position !== undefined &&
    "getX" in position &&
    countTriangles(geometry) >= MIN_TRIANGLES
  );
}

function countTriangles(geometry: BufferGeometry): number {
  const vertices = geometry.index ?? geometry.attributes.position;
  return Math.floor(vertices.count / 3);
}

function getVersion(attribute: PositionAttribute | null): number {
  if (attribute === null) return 0;
  return "data" in attribute ? attribute.data.version : attribute.version;
}

function readState(geometry: BufferGeometry): VertexState {
  const { index } = geometry;
  const { position } = geometry.attributes;
  return {
    position,
    positionVersion: getVersion(position),
    index,
    indexVersion: getVersion(index),
  };
}

function isCurrent(state: VertexState, geometry: BufferGeometry): boolean {
  const { index } = geometry;
  const { position } = geometry.attributes;
  return (
    state.position === position &&
    state.positionVersion === getVersion(position) &&
    state.index === index &&
    state.indexVersion === getVersion(index)
  );
}

function getTree(geometry: BufferGeometry): TriangleTree | undefined {
  if (pendingUpdates.has(geometry)) return undefined;

  const entry = cache.get(geometry);
  if (entry === undefined) {
    const state = readState(geometry);
    const tree = buildTree(geometry);
    cache.set(geometry, { state, changedAt: 0, tree });
    return tree;
  }

  if (!isCurrent(entry.state, geometry)) {
    entry.state = readState(geometry);
    entry.changedAt = performance.now();
    entry.tree = undefined;
    return undefined;
  }

  if (
    entry.tree === undefined &&
    performance.now() - entry.changedAt >= REBUILD_DELAY_MS
  ) {
    entry.tree = buildTree(geometry);
  }
  return entry.tree;
}

/**
 * Updates the triangle index of a geometry in short slices, spread over several animation frames.
 *
 * @param geometry - The geometry whose index to update
 * @returns A promise that resolves when the index matches the vertices. For a geometry that cannot have an index,
 *          such as one with less than 128 triangles, a draw range, or morph targets, the promise resolves at once.
 *
 * @description
 * Discards the index of the geometry and builds it again, also when `needsUpdate` was not set. The builds of all
 * geometries together use about 2 ms per frame, and run one after the other.
 *
 * Until the promise resolves, managers with `useTriangleIndex: true` test the geometry without the index. The hits
 * are therefore correct, but each test takes as long as without the option.
 *
 * If the vertices change during the update, or if you call the function again for the same geometry, the update
 * starts from the beginning. An update of a geometry that changes in every frame does not finish.
 *
 * The update pauses while the browser does not run animation frames, for example in a background tab.
 *
 * @example
 * ```typescript
 * // Before the first pointer event, so that this event does not build the index
 * await updateTriangleIndex(mesh.geometry);
 *
 * // After a change of the vertices
 * mesh.geometry.attributes.position.needsUpdate = true;
 * mesh.geometry.computeBoundingSphere();
 * await updateTriangleIndex(mesh.geometry);
 * ```
 *
 * @public
 */
export function updateTriangleIndex(geometry: BufferGeometry): Promise<void> {
  cache.delete(geometry);

  const pending = pendingUpdates.get(geometry);
  if (pending !== undefined) {
    restart(pending, geometry);
    return pending.promise;
  }
  if (!isIndexable(geometry)) return Promise.resolve();

  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  if (pendingUpdates.size === 0) RAFTicker.on("tick", runPendingUpdates);
  pendingUpdates.set(geometry, {
    state: readState(geometry),
    steps: buildTreeInSteps(geometry),
    promise,
    resolve,
    reject,
  });
  return promise;
}

function restart(update: PendingUpdate, geometry: BufferGeometry): void {
  update.state = readState(geometry);
  update.steps = buildTreeInSteps(geometry);
}

function runPendingUpdates(): void {
  const deadline = performance.now() + SLICE_MS;
  for (const [geometry, update] of pendingUpdates) {
    try {
      if (isIndexable(geometry)) {
        if (!isCurrent(update.state, geometry)) {
          restart(update, geometry);
          // At the end of the queue, a geometry that keeps changing does not block the others.
          pendingUpdates.delete(geometry);
          pendingUpdates.set(geometry, update);
          continue;
        }
        const tree = runUntil(deadline, update.steps);
        if (tree === undefined) return;
        cache.set(geometry, { state: update.state, changedAt: 0, tree });
      }
      update.resolve();
    } catch (error) {
      update.reject(error);
    }
    pendingUpdates.delete(geometry);
  }
  RAFTicker.off("tick", runPendingUpdates);
}

/** Returns the finished index, or undefined if the time is over. */
function runUntil(
  deadline: number,
  steps: PendingUpdate["steps"],
): TriangleTree | undefined {
  while (performance.now() < deadline) {
    const step = steps.next();
    if (step.done) return step.value;
  }
  return undefined;
}

function readTriangle(geometry: BufferGeometry, triangle: number): void {
  const { index } = geometry;
  const { position } = geometry.attributes;
  const first = triangle * 3;
  vertexA.fromBufferAttribute(position, index ? index.getX(first) : first);
  vertexB.fromBufferAttribute(
    position,
    index ? index.getX(first + 1) : first + 1,
  );
  vertexC.fromBufferAttribute(
    position,
    index ? index.getX(first + 2) : first + 2,
  );
}

function buildTree(geometry: BufferGeometry): TriangleTree {
  const steps = buildTreeInSteps(geometry);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Builds an index, and yields after about every STEP_TRIANGLES processed triangles. */
function* buildTreeInSteps(
  geometry: BufferGeometry,
): Generator<undefined, TriangleTree, undefined> {
  const count = countTriangles(geometry);
  const triangles = new Uint32Array(count);
  const triangleBounds = new Float32Array(count * 6);
  let maxCoordinate = 0;
  for (let i = 0; i < count; i += STEP_TRIANGLES) {
    const end = Math.min(i + STEP_TRIANGLES, count);
    maxCoordinate = Math.max(
      maxCoordinate,
      readTriangles(geometry, triangles, triangleBounds, i, end),
    );
    yield;
  }

  const bounds = new Float32Array(count * 2 * 6);
  const links = new Int32Array(count * 2 * 2);
  let nodeCount = 0;
  let work = 0;

  // Four numbers per node that is left to build: start, end, depth, and the parent of a second child or -1
  const pending = [0, count, 0, -1];
  while (pending.length > 0) {
    const parent = pending.pop() as number;
    const depth = pending.pop() as number;
    const end = pending.pop() as number;
    const start = pending.pop() as number;
    const node = nodeCount++;
    if (parent >= 0) links[parent * 2] = node;

    const box = node * 6;
    bounds.fill(Number.POSITIVE_INFINITY, box, box + 3);
    bounds.fill(Number.NEGATIVE_INFINITY, box + 3, box + 6);
    for (let i = start; i < end; i += STEP_TRIANGLES) {
      const stepEnd = Math.min(i + STEP_TRIANGLES, end);
      growBox(bounds, box, triangles, triangleBounds, i, stepEnd);
      work += stepEnd - i;
      if (work >= STEP_TRIANGLES) {
        work = 0;
        yield;
      }
    }

    if (end - start <= MAX_LEAF_TRIANGLES) {
      links[node * 2] = ~start;
      links[node * 2 + 1] = end;
      continue;
    }

    const median = (start + end) >> 1;
    let middle = median;
    if (depth < MAX_MIDPOINT_DEPTH) {
      const axis = getLongestAxis(bounds, box);
      // Twice the center, on both sides of the comparison
      const border = bounds[box + axis] + bounds[box + axis + 3];
      let left = start;
      let rest = end - start;
      while (rest > 0) {
        const size = Math.min(rest, STEP_TRIANGLES);
        left = partition(
          triangles,
          triangleBounds,
          axis,
          border,
          left,
          left + rest,
          size,
        );
        rest -= size;
        work += size;
        if (work >= STEP_TRIANGLES) {
          work = 0;
          yield;
        }
      }
      if (left !== start && left !== end) middle = left;
    }
    // The first child is built next, so that it follows its parent.
    pending.push(middle, end, depth + 1, node, start, middle, depth + 1, -1);
  }

  return {
    bounds: bounds.slice(0, nodeCount * 6),
    links: links.slice(0, nodeCount * 2),
    triangles,
    maxCoordinate,
  };
}

/** Stores the bounds of a range of triangles, and returns their largest absolute coordinate. */
function readTriangles(
  geometry: BufferGeometry,
  triangles: Uint32Array,
  triangleBounds: Float32Array,
  start: number,
  end: number,
): number {
  let maxCoordinate = 0;
  for (let i = start; i < end; i++) {
    triangles[i] = i;
    readTriangle(geometry, i);
    const o = i * 6;
    triangleBounds[o] = Math.min(vertexA.x, vertexB.x, vertexC.x);
    triangleBounds[o + 1] = Math.min(vertexA.y, vertexB.y, vertexC.y);
    triangleBounds[o + 2] = Math.min(vertexA.z, vertexB.z, vertexC.z);
    triangleBounds[o + 3] = Math.max(vertexA.x, vertexB.x, vertexC.x);
    triangleBounds[o + 4] = Math.max(vertexA.y, vertexB.y, vertexC.y);
    triangleBounds[o + 5] = Math.max(vertexA.z, vertexB.z, vertexC.z);
    for (let k = o; k < o + 6; k++) {
      maxCoordinate = Math.max(maxCoordinate, Math.abs(triangleBounds[k]));
    }
  }
  return maxCoordinate;
}

/** Extends the box of a node to a range of triangles. */
function growBox(
  bounds: Float32Array,
  box: number,
  triangles: Uint32Array,
  triangleBounds: Float32Array,
  start: number,
  end: number,
): void {
  for (let i = start; i < end; i++) {
    const o = triangles[i] * 6;
    for (let k = 0; k < 3; k++) {
      if (triangleBounds[o + k] < bounds[box + k]) {
        bounds[box + k] = triangleBounds[o + k];
      }
      if (triangleBounds[o + k + 3] > bounds[box + k + 3]) {
        bounds[box + k + 3] = triangleBounds[o + k + 3];
      }
    }
  }
}

function getLongestAxis(bounds: Float32Array, box: number): number {
  const sizeX = bounds[box + 3] - bounds[box];
  const sizeY = bounds[box + 4] - bounds[box + 1];
  const sizeZ = bounds[box + 5] - bounds[box + 2];
  return sizeX >= sizeY && sizeX >= sizeZ ? 0 : Number(sizeY < sizeZ) + 1;
}

/**
 * Assigns up to `size` triangles of a range to one side of the border.
 *
 * @returns The start of the triangles that are not assigned yet. When no triangles are left, this is the border.
 */
function partition(
  triangles: Uint32Array,
  triangleBounds: Float32Array,
  axis: number,
  border: number,
  start: number,
  end: number,
  size: number,
): number {
  let left = start;
  let right = end - 1;
  for (let i = 0; i < size; i++) {
    const triangle = triangles[left];
    const o = triangle * 6 + axis;
    if (triangleBounds[o] + triangleBounds[o + 3] < border) {
      left++;
    } else {
      triangles[left] = triangles[right];
      triangles[right] = triangle;
      right--;
    }
  }
  return left;
}

/**
 * Tests the triangles of an index that can be on the ray.
 *
 * @internal
 */
export function searchTriangleTree(
  tree: TriangleTree,
  mesh: Mesh,
  closestHit: ClosestHit,
): void {
  const { bounds, links, triangles } = tree;
  const { side } = mesh.material as Material;
  const { localRay } = closestHit;
  const { origin } = localRay;
  const originSize = Math.max(
    Math.abs(origin.x),
    Math.abs(origin.y),
    Math.abs(origin.z),
  );
  // Covers the rounding of the bounds to 32 bits and of the box test.
  const margin = tree.maxCoordinate * 1e-6 + originSize * 1e-12;

  let stackSize = 1;
  stack[0] = 0;
  while (stackSize > 0) {
    const node = stack[--stackSize];
    const maxDistance = closestHit.localDistance;
    if (!hitsBox(localRay, bounds, node * 6, margin, maxDistance)) continue;

    const link = links[node * 2];
    if (link >= 0) {
      stack[stackSize++] = link;
      stack[stackSize++] = node + 1;
      continue;
    }
    for (let i = ~link; i < links[node * 2 + 1]; i++) {
      readTriangle(mesh.geometry, triangles[i]);
      closestHit.test(vertexA, vertexB, vertexC, side);
    }
  }
}

/** Tests a ray against a box that is enlarged by the margin. */
function hitsBox(
  ray: Ray,
  bounds: Float32Array,
  offset: number,
  margin: number,
  maxDistance: number,
): boolean {
  const { origin, direction } = ray;
  let near = 0;
  let far = maxDistance + margin;
  for (let k = 0; k < 3; k++) {
    const o = k === 0 ? origin.x : k === 1 ? origin.y : origin.z;
    const d = k === 0 ? direction.x : k === 1 ? direction.y : direction.z;
    const min = bounds[offset + k] - margin - o;
    const max = bounds[offset + k + 3] + margin - o;
    if (d === 0) {
      if (min > 0 || max < 0) return false;
      continue;
    }
    const t1 = min / d;
    const t2 = max / d;
    near = Math.max(near, Math.min(t1, t2));
    far = Math.min(far, Math.max(t1, t2));
  }
  return near <= far;
}
