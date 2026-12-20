import { afterAll, describe, expect, it } from "vitest";
import type { ClickableMesh } from "../src/index.js";
import {
  createRaycastingTestEnvironment,
  type MouseEventManagerScene,
  type RaycastingTestEnvironment,
} from "./MouseEventManagerScene.js";

describe("MouseEventManager Multi-touch Infrastructure", () => {
  const testEnvironments: MouseEventManagerScene[] = [];

  afterAll(() => {
    testEnvironments.forEach((env) => {
      env.dispose();
    });
    testEnvironments.length = 0;
  });

  const createTestEnvironment = (): RaycastingTestEnvironment => {
    return createRaycastingTestEnvironment(
      {
        canvasWidth: 800,
        canvasHeight: 600,
        throttlingTime_ms: 0,
      },
      testEnvironments,
    );
  };

  const recordPointerIds = (mesh: ClickableMesh, type: "over" | "out") => {
    const pointerIds: number[] = [];
    mesh.interactionHandler.on(type, (e) => {
      pointerIds.push(e.pointerId);
    });
    return pointerIds;
  };

  describe("Hover state per pointer", () => {
    it("should emit over once for each pointerId, including the negative IDs of touch pointers", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();
      const overs = recordPointerIds(multiFaceMesh, "over");
      const pointerIds = [1, 2, -560913604, -560913605];

      pointerIds.forEach((pointerId) => {
        managerScene.dispatchMouseEvent("pointermove", halfW, halfH, pointerId);
      });

      expect(overs).toEqual(pointerIds);
    });

    it("should not emit over for a pointer that is off the object", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();
      const overs = recordPointerIds(multiFaceMesh, "over");

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 1);
      managerScene.dispatchMouseEvent("pointermove", 10, 10, 2);

      expect(overs).toEqual([1]);
      expect(multiFaceMesh.interactionHandler.isOver).toBe(true);
    });

    it("should keep the object hovered until the last pointer leaves", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();
      const outs = recordPointerIds(multiFaceMesh, "out");
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 1);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 2);

      managerScene.dispatchMouseEvent("pointermove", 10, 10, 1);
      expect(outs).toEqual([1]);
      expect(multiFaceMesh.interactionHandler.isOver).toBe(true);

      managerScene.dispatchMouseEvent("pointermove", 10, 10, 2);
      expect(outs).toEqual([1, 2]);
      expect(multiFaceMesh.interactionHandler.isOver).toBe(false);
    });
  });

  describe("Multi-touch Event Processing", () => {
    it("should pass pointerId through event processing chain", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();
      const testPointerId = 123;

      const events: Array<{ type: string; pointerId: number }> = [];
      multiFaceMesh.interactionHandler.on("over", (e) => {
        events.push({ type: "over", pointerId: e.pointerId });
      });

      multiFaceMesh.interactionHandler.on("down", (e) => {
        events.push({ type: "down", pointerId: e.pointerId });
      });

      const centerX = halfW;
      const centerY = halfH;

      managerScene.dispatchMouseEvent(
        "pointermove",
        centerX,
        centerY,
        testPointerId,
      );
      managerScene.dispatchMouseEvent(
        "pointerdown",
        centerX,
        centerY,
        testPointerId,
      );

      expect(
        events.some((e) => e.type === "over" && e.pointerId === testPointerId),
      ).toBe(true);
      expect(
        events.some((e) => e.type === "down" && e.pointerId === testPointerId),
      ).toBe(true);
    });
  });

  describe("Backward Compatibility", () => {
    it("should process single pointer events as before", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();
      const defaultPointerId = 1;

      const events: string[] = [];
      multiFaceMesh.interactionHandler.on("over", () => events.push("over"));
      multiFaceMesh.interactionHandler.on("out", () => events.push("out"));

      managerScene.dispatchMouseEvent(
        "pointermove",
        halfW,
        halfH,
        defaultPointerId,
      );

      expect(events).toContain("over");
      expect(events).not.toContain("out");
    });
  });

  describe("Throttling Multi-touch Coordination", () => {
    const createThrottlingTestEnvironment = (): RaycastingTestEnvironment => {
      return createRaycastingTestEnvironment(
        {
          canvasWidth: 800,
          canvasHeight: 600,
        },
        testEnvironments,
      );
    };

    it("should process the first move of every pointer within one throttling interval", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createThrottlingTestEnvironment();
      const overs = recordPointerIds(multiFaceMesh, "over");
      // reset() of the scene throttles pointer 1
      managerScene.interval();

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 1);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 2);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 3);

      expect(overs).toEqual([1, 2, 3]);
    });

    it("should keep every moved pointer throttled until the interval ends", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createThrottlingTestEnvironment();
      const outs = recordPointerIds(multiFaceMesh, "out");
      const moveAway = () => {
        managerScene.dispatchMouseEvent("pointermove", 10, 10, 1);
        managerScene.dispatchMouseEvent("pointermove", 10, 10, 2);
      };
      // reset() of the scene throttles pointer 1
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 1);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 2);

      moveAway();
      managerScene.interval(0.9);
      moveAway();
      expect(outs).toEqual([]);

      managerScene.interval(0.1);
      moveAway();
      expect(outs).toEqual([1, 2]);
    });
  });

  describe("Pointer Cancel and Leave Event Handling", () => {
    it.each(["pointercancel", "pointerleave"])(
      "should emit out only for the pointer of a %s event",
      (type) => {
        const { managerScene, multiFaceMesh, halfW, halfH } =
          createTestEnvironment();
        const outs = recordPointerIds(multiFaceMesh, "out");
        managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 1);
        managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 2);

        managerScene.dispatchMouseEvent(type, halfW, halfH, 1);

        expect(outs).toEqual([1]);
        expect(multiFaceMesh.interactionHandler.isOver).toBe(true);
      },
    );

    it("should emit out once when pointerleave follows pointercancel", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();
      const outs = recordPointerIds(multiFaceMesh, "out");
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 1);

      managerScene.dispatchMouseEvent("pointercancel", halfW, halfH, 1);
      managerScene.dispatchMouseEvent("pointerleave", halfW, halfH, 1);

      expect(outs).toEqual([1]);
    });

    it("should not emit click when a pressed pointer is canceled", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();
      const pointerId = 7;

      const clicks: number[] = [];
      multiFaceMesh.interactionHandler.on("click", (e) =>
        clicks.push(e.pointerId),
      );

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, pointerId);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, pointerId);

      managerScene.dispatchMouseEvent("pointercancel", halfW, halfH, pointerId);

      expect(clicks.length).toBe(0);
    });
  });

  describe("Multi-touch Click Suppression", () => {
    it("should trigger click for single pointer down/up sequence", () => {
      const POINTER_ID = 1;
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      const clicks: Array<{ pointerId: number }> = [];
      multiFaceMesh.interactionHandler.on("click", (e) => {
        clicks.push({ pointerId: e.pointerId });
      });

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_ID);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_ID);
      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_ID);

      expect(clicks.length).toBe(1);
      expect(clicks[0].pointerId).toBe(POINTER_ID);
    });

    it("should suppress click when first pointer releases while second is still pressed", () => {
      const POINTER_1 = 1;
      const POINTER_2 = 2;
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      const clicks: Array<{ pointerId: number }> = [];
      multiFaceMesh.interactionHandler.on("click", (e) => {
        clicks.push({ pointerId: e.pointerId });
      });

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_2);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_2);

      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_1);

      expect(clicks.length).toBe(1);
      expect(clicks[0].pointerId).toBe(POINTER_1);

      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_2);

      expect(clicks.length).toBe(1);
    });

    it("should suppress click for all subsequent pointers after first click", () => {
      const POINTER_1 = 1;
      const POINTER_2 = 2;
      const POINTER_3 = 3;
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      const clicks: Array<{ pointerId: number }> = [];
      multiFaceMesh.interactionHandler.on("click", (e) => {
        clicks.push({ pointerId: e.pointerId });
      });

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_2);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_3);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_2);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_3);

      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_1);
      expect(clicks.length).toBe(1);
      expect(clicks[0].pointerId).toBe(POINTER_1);

      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_2);
      expect(clicks.length).toBe(1);

      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_3);
      expect(clicks.length).toBe(1);
    });

    it("should handle pointer order variations in multi-touch scenarios", () => {
      const POINTER_1 = 1;
      const POINTER_2 = 2;
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      const clicks: Array<{ pointerId: number }> = [];
      multiFaceMesh.interactionHandler.on("click", (e) => {
        clicks.push({ pointerId: e.pointerId });
      });

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_2);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_2);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_1);

      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_2);
      expect(clicks.length).toBe(1);
      expect(clicks[0].pointerId).toBe(POINTER_2);

      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_1);
      expect(clicks.length).toBe(1);
    });

    it("should allow new click sequence after all pointers are released", () => {
      const POINTER_1 = 1;
      const POINTER_2 = 2;
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      const clicks: Array<{ pointerId: number }> = [];
      multiFaceMesh.interactionHandler.on("click", (e) => {
        clicks.push({ pointerId: e.pointerId });
      });

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_2);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_2);
      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_2);

      expect(clicks.length).toBe(1);
      expect(clicks[0].pointerId).toBe(POINTER_1);

      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_1);

      expect(clicks.length).toBe(2);
      expect(clicks[1].pointerId).toBe(POINTER_1);
    });

    it("should suppress clicks when pointer moves outside target during multi-touch", () => {
      const POINTER_1 = 1;
      const POINTER_2 = 2;
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      const clicks: Array<{ pointerId: number }> = [];

      multiFaceMesh.interactionHandler.on("click", (e) => {
        clicks.push({ pointerId: e.pointerId });
      });

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, POINTER_2);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_1);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, POINTER_2);

      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, POINTER_1);
      expect(clicks.length).toBe(1);
      expect(clicks[0].pointerId).toBe(POINTER_1);

      managerScene.dispatchMouseEvent("pointermove", 10, 10, POINTER_2); // Move to top-left corner (outside target)
      managerScene.dispatchMouseEvent("pointerup", 10, 10, POINTER_2);

      expect(clicks.length).toBe(1);
    });

    it("should ignore pointerup for a pointer with no prior pointerdown", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();
      const clicks: number[] = [];
      multiFaceMesh.interactionHandler.on("click", (e) =>
        clicks.push(e.pointerId),
      );

      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 1);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH, 1);
      managerScene.dispatchMouseEvent("pointerup", halfW, halfH, 2);
      expect(clicks).toEqual([]);
    });
  });
});
