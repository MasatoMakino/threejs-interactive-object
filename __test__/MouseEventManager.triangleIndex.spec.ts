import {
  type BufferAttribute,
  type BufferGeometry,
  Float32BufferAttribute,
  PlaneGeometry,
  Raycaster,
  TorusKnotGeometry,
  Vector2,
} from "three";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ClickableMesh, updateTriangleIndex } from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";
import { MouseEventManagerScene } from "./MouseEventManagerScene.js";

describe("MouseEventManager useTriangleIndex option", () => {
  let managerScene: MouseEventManagerScene | undefined;

  afterEach(() => {
    managerScene?.dispose();
    managerScene = undefined;
    vi.restoreAllMocks();
  });

  const createButton = (geo: BufferGeometry, useTriangleIndex?: boolean) => {
    const scene = new MouseEventManagerScene({ useTriangleIndex });
    managerScene = scene;
    const button = new ClickableMesh({ geo, material: getMeshMaterialSet() });
    scene.scene.add(button);

    /** Moves the pointer, and returns whether the button is hovered. */
    const isHoveredAt = (x: number, y: number) => {
      scene.interval();
      scene.dispatchMouseEvent(
        "pointermove",
        x * scene.canvas.width,
        y * scene.canvas.height,
      );
      return button.interactionHandler.isOver;
    };
    return { button, scene, isHoveredAt };
  };

  // 800 triangles, enough for the index
  const createPlane = () => {
    const geometry = new PlaneGeometry(20, 20, 20, 20);
    geometry.computeBoundingSphere();
    return geometry;
  };
  // Flattens all triangles to a point that stays inside the bounding sphere.
  const collapse = (geometry: BufferGeometry) => {
    const position = geometry.attributes.position as BufferAttribute;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, 9, 9, 0);
    return position;
  };

  test.each([
    ["indexed", new TorusKnotGeometry(15, 4, 60, 8)],
    ["non-indexed", new TorusKnotGeometry(15, 4, 60, 8).toNonIndexed()],
  ])("should hover an %s geometry exactly where Three.js hits it", (_, geo) => {
    const { button, scene, isHoveredAt } = createButton(geo, true);
    button.rotation.set(0.4, 0.7, 0);
    button.scale.set(1.5, 1, -1);

    const raycaster = new Raycaster();
    const steps = 24;
    let hitCount = 0;
    for (let i = 0; i < steps * steps; i++) {
      const x = ((i % steps) + 0.5) / steps;
      const y = (Math.floor(i / steps) + 0.5) / steps;
      const isHovered = isHoveredAt(x, y);
      raycaster.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), scene.camera);
      const isHit = raycaster.intersectObject(button).length > 0;
      if (isHit) hitCount++;
      expect(isHovered, `at ${x}, ${y}`).toBe(isHit);
    }
    expect(hitCount).toBeGreaterThan(0);
  });

  test("should test the current vertices without needsUpdate by default, because no index exists", () => {
    const geometry = createPlane();
    const { isHoveredAt } = createButton(geometry);
    expect(isHoveredAt(0.5, 0.5)).toBe(true);

    collapse(geometry);
    expect(isHoveredAt(0.5, 0.5)).toBe(false);
  });

  test("should keep testing the indexed shape until needsUpdate reports the change", () => {
    const geometry = createPlane();
    const vertices = geometry.attributes.position.array.slice();
    const { isHoveredAt } = createButton(geometry, true);
    const position = collapse(geometry);
    expect(isHoveredAt(0.5, 0.5)).toBe(false);

    position.copyArray(vertices);
    expect(isHoveredAt(0.5, 0.5)).toBe(false);

    position.needsUpdate = true;
    expect(isHoveredAt(0.5, 0.5)).toBe(true);
  });

  test("should follow every change of the vertices before and after the regeneration", () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const geometry = createPlane();
    const vertices = geometry.attributes.position.array.slice();
    const { isHoveredAt } = createButton(geometry, true);
    expect(isHoveredAt(0.5, 0.5)).toBe(true);

    collapse(geometry).needsUpdate = true;
    expect(isHoveredAt(0.5, 0.5), "right after the change").toBe(false);
    now += 10000;
    expect(isHoveredAt(0.5, 0.5), "after the regeneration").toBe(false);

    geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    expect(isHoveredAt(0.5, 0.5), "right after the replacement").toBe(true);
    now += 10000;
    expect(isHoveredAt(0.5, 0.5), "after the regeneration").toBe(true);

    geometry.setIndex([0, 1, 2]);
    expect(isHoveredAt(0.5, 0.5), "with one triangle left").toBe(false);
  });

  test("should ignore the triangles outside of the draw range, and keep the draw range", () => {
    const geometry = createPlane();
    const { isHoveredAt } = createButton(geometry, true);
    expect(isHoveredAt(0.5, 0.5)).toBe(true);
    expect(geometry.drawRange).toEqual({
      start: 0,
      count: Number.POSITIVE_INFINITY,
    });

    geometry.setDrawRange(0, 3);
    expect(isHoveredAt(0.5, 0.5)).toBe(false);
    expect(geometry.drawRange).toEqual({ start: 0, count: 3 });
  });

  describe("updateTriangleIndex()", () => {
    /** Lets the clock advance with every reading, so that a build of 800 triangles cannot fit into one frame. */
    const mockSlowClock = () => {
      let now = 1000;
      vi.spyOn(performance, "now").mockImplementation(() => now++);
    };

    /** Runs frames until the update is finished, and returns their number. */
    const countFrames = async (
      scene: MouseEventManagerScene,
      update: Promise<void>,
      onFrame?: (frame: number) => void,
    ) => {
      let isFinished = false;
      update.then(() => {
        isFinished = true;
      });
      let frames = 0;
      while (!isFinished && frames < 100) {
        frames++;
        scene.interval();
        onFrame?.(frames);
        await Promise.resolve();
      }
      expect(isFinished).toBe(true);
      return frames;
    };

    test("should spread the build over several frames, and hover correctly in each of them", async () => {
      const geometry = createPlane();
      const { scene, isHoveredAt } = createButton(geometry, true);
      mockSlowClock();

      const frames = await countFrames(
        scene,
        updateTriangleIndex(geometry),
        () => {
          expect(isHoveredAt(0.5, 0.5)).toBe(true);
          expect(isHoveredAt(0.01, 0.01)).toBe(false);
        },
      );
      expect(frames).toBeGreaterThan(1);
      expect(isHoveredAt(0.5, 0.5)).toBe(true);
    });

    test("should apply changed vertices without needsUpdate, during and after the update", async () => {
      const geometry = createPlane();
      const vertices = geometry.attributes.position.array.slice();
      const { scene, isHoveredAt } = createButton(geometry, true);
      const position = collapse(geometry);
      expect(isHoveredAt(0.5, 0.5)).toBe(false);

      position.copyArray(vertices);
      const update = updateTriangleIndex(geometry);
      expect(isHoveredAt(0.5, 0.5)).toBe(true);
      await countFrames(scene, update);
      expect(isHoveredAt(0.5, 0.5)).toBe(true);
    });

    test.each([
      [
        "needsUpdate reports a change",
        (geometry: BufferGeometry) => {
          collapse(geometry).needsUpdate = true;
        },
      ],
      [
        "the function is called again",
        (geometry: BufferGeometry) => {
          collapse(geometry);
          updateTriangleIndex(geometry);
        },
      ],
    ])(
      "should not finish with outdated vertices when %s during the update",
      async (_, change) => {
        const geometry = createPlane();
        const { scene, isHoveredAt } = createButton(geometry, true);
        mockSlowClock();

        await countFrames(scene, updateTriangleIndex(geometry), (frame) => {
          if (frame === 2) change(geometry);
        });
        expect(isHoveredAt(0.5, 0.5)).toBe(false);
      },
    );

    test("should finish the update of a geometry while another one changes in every frame", async () => {
      const changing = createPlane();
      const geometry = createPlane();
      const { scene } = createButton(geometry, true);
      mockSlowClock();

      const endless = updateTriangleIndex(changing);
      await countFrames(scene, updateTriangleIndex(geometry), () => {
        (changing.attributes.position as BufferAttribute).needsUpdate = true;
      });
      await countFrames(scene, endless);
    });

    test("should resolve without a frame for a geometry that cannot have an index", async () => {
      await updateTriangleIndex(new PlaneGeometry(1, 1));
    });
  });
});
