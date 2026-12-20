import { BoxGeometry } from "three";
import { afterAll, describe, expect, test, vi } from "vitest";
import { ClickableMesh } from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";
import { MouseEventManagerButton } from "./MouseEventManagerButton.js";
import {
  MouseEventManagerScene,
  type MouseEventManagerSceneOptions,
} from "./MouseEventManagerScene.js";
import { createPointerEventWithId } from "./PointerEventTestUtil.js";

describe("MouseEventManager Edge Cases & Error Handling", () => {
  const testEnvironments: MouseEventManagerScene[] = [];

  afterAll(() => {
    testEnvironments.forEach((env) => {
      env.dispose();
    });
    testEnvironments.length = 0;
  });

  const createTestEnvironment = (options?: MouseEventManagerSceneOptions) => {
    const managerScene = new MouseEventManagerScene(options);
    testEnvironments.push(managerScene);

    const btn = new MouseEventManagerButton();
    managerScene.scene.add(btn.button);

    const halfW = managerScene.canvas.width / 2;
    const halfH = managerScene.canvas.height / 2;

    return {
      managerScene,
      btn,
      halfW,
      halfH,
    };
  };

  describe("Error-prone Object Handling", () => {
    test("should handle removed objects from currentOver state gracefully", () => {
      const { managerScene, btn, halfW, halfH } = createTestEnvironment();

      const outEventSpy = vi.fn();
      btn.button.interactionHandler.on("out", outEventSpy);

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        btn.button.interactionHandler.isOver,
        "Button should be in hover state after mouse over",
      ).toBe(true);

      managerScene.scene.remove(btn.button);

      expect(() => {
        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", halfW + 10, halfH + 10);
      }, "Should handle removed objects from currentOver state without crashing").not.toThrow();

      expect(
        outEventSpy,
        "Out event should be sent to removed object for proper state cleanup",
      ).toHaveBeenCalledTimes(1);

      expect(
        btn.button.interactionHandler.isOver,
        "Removed object should not stay hovered",
      ).toBe(false);

      btn.button.interactionHandler.off("out", outEventSpy);
    });
  });

  describe("Invalid Event Processing", () => {
    test("should handle PointerEvent with invalid coordinates gracefully", () => {
      const { managerScene } = createTestEnvironment();

      const invalidCoordinates = [
        { x: Number.NaN, y: Number.NaN, description: "NaN coordinates" },
        {
          x: Number.POSITIVE_INFINITY,
          y: Number.NEGATIVE_INFINITY,
          description: "infinite coordinates",
        },
        {
          x: -1000000,
          y: -1000000,
          description: "extremely negative coordinates",
        },
        { x: 1000000, y: 1000000, description: "extremely large coordinates" },
      ];

      for (const { x, y, description } of invalidCoordinates) {
        expect(() => {
          managerScene.interval(); // Release throttling to ensure coordinate processing
          managerScene.dispatchMouseEvent("pointermove", x, y);
        }, `Should handle ${description} without throwing errors`).not.toThrow();
      }
    });

    test("should handle PointerEvent with missing properties safely", () => {
      const { managerScene } = createTestEnvironment();

      const incompleteEvent = createPointerEventWithId("pointermove", {
        bubbles: true,
        cancelable: true,
      });

      expect(() => {
        managerScene.interval(); // Release throttling to ensure event processing
        managerScene.canvas.dispatchEvent(incompleteEvent);
      }, "Should handle PointerEvent with missing clientX/clientY properties").not.toThrow();
    });

    test("should recover normal hover operation after rapid invalid events stress test", () => {
      const { managerScene, btn, halfW, halfH } = createTestEnvironment();

      for (let i = 0; i < 10; i++) {
        expect(() => {
          // Release throttling only for the first pointermove event in each iteration
          // to ensure coordinate processing actually occurs
          managerScene.interval();
          managerScene.dispatchMouseEvent(
            "pointermove",
            Number.NaN,
            Number.NaN,
          );
          managerScene.dispatchMouseEvent(
            "pointerdown",
            Number.POSITIVE_INFINITY,
            Number.NEGATIVE_INFINITY,
          );
          managerScene.dispatchMouseEvent("pointerup", -1000000, 1000000);
        }, `Rapid invalid events iteration ${i} should not throw errors`).not.toThrow();
      }

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", 0, 0);
      expect(
        btn.button.interactionHandler.isOver,
        "Button should not be in hover state when pointer is away",
      ).toBe(false);

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
      expect(
        btn.button.interactionHandler.isOver,
        "Button should recover to hover state after invalid events stress test",
      ).toBe(true);

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", 0, 0);
      expect(
        btn.button.interactionHandler.isOver,
        "Button should exit hover state normally after recovery",
      ).toBe(false);
    });
  });

  describe("System Boundary Conditions", () => {
    test("should handle zero-size canvas initialization and coordinate processing gracefully", () => {
      const { managerScene } = createTestEnvironment({
        canvasWidth: 0,
        canvasHeight: 0,
      });

      expect(managerScene.canvas.width).toBe(0);
      expect(managerScene.canvas.height).toBe(0);

      expect(() => {
        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", 0, 0);
      }, "Should handle zero-size canvas coordinate processing without crashing").not.toThrow();

      const testCoordinates = [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
        { x: -10, y: -10 },
        { x: 100, y: 100 },
      ];

      for (const { x, y } of testCoordinates) {
        expect(() => {
          managerScene.interval();
          managerScene.dispatchMouseEvent("pointermove", x, y);
        }, `Should handle coordinates (${x}, ${y}) with zero-size canvas`).not.toThrow();
      }
    });

    test("should handle empty scene gracefully", () => {
      const { managerScene, halfW, halfH } = createTestEnvironment();

      managerScene.scene.remove(...managerScene.scene.children);

      expect(() => {
        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
      }, "Should handle empty scene without crashing").not.toThrow();
    });
  });

  describe("Robustness Verification", () => {
    test("should handle complex error scenarios with dynamic scene changes", () => {
      const { managerScene, btn } = createTestEnvironment();

      const createComplexErrorScenario = () => {
        managerScene.dispatchMouseEvent(
          "pointermove",
          Number.NaN,
          Number.POSITIVE_INFINITY,
        );

        const tempMesh = new ClickableMesh({
          geo: new BoxGeometry(1, 1, 1),
          material: getMeshMaterialSet(),
        });
        managerScene.scene.add(tempMesh);

        managerScene.interval();

        managerScene.scene.remove(tempMesh);
      };

      for (let i = 0; i < 3; i++) {
        expect(() => {
          createComplexErrorScenario();
        }, `Complex error scenario iteration ${i} should not throw`).not.toThrow();
      }

      expect(
        btn.button.interactionHandler.isOver,
        "Button state should remain valid after complex error scenarios",
      ).toBe(false);
      expect(
        btn.button.interactionHandler.isPress,
        "Button press state should remain valid after complex error scenarios",
      ).toBe(false);
    });
  });
});
