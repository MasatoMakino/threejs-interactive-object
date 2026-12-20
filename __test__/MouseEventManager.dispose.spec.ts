import { RAFTicker } from "@masatomakino/raf-ticker";
import { afterAll, describe, expect, test, vi } from "vitest";
import { MouseEventManagerButton } from "./MouseEventManagerButton.js";
import { MouseEventManagerScene } from "./MouseEventManagerScene.js";

describe("MouseEventManager Dispose Functionality", () => {
  const testEnvironments: MouseEventManagerScene[] = [];

  afterAll(() => {
    testEnvironments.forEach((env) => {
      env.dispose();
    });
    testEnvironments.length = 0;
  });

  const createTestEnvironment = () => {
    const managerScene = new MouseEventManagerScene();
    testEnvironments.push(managerScene);

    const btn = new MouseEventManagerButton();
    managerScene.scene.add(btn.button);

    return {
      managerScene,
      btn,
      halfW: MouseEventManagerScene.W / 2,
      halfH: MouseEventManagerScene.H / 2,
    };
  };

  describe("RAF Ticker Integration Management", () => {
    test("should unsubscribe its tick listener, so that RAFTicker does not retain a disposed manager", () => {
      const onSpy = vi.spyOn(RAFTicker, "on");
      const offSpy = vi.spyOn(RAFTicker, "off");
      const { managerScene } = createTestEnvironment();
      const [event, listener] = onSpy.mock.calls[0];

      managerScene.manager.dispose();

      expect(offSpy).toHaveBeenCalledWith(event, listener);

      onSpy.mockRestore();
      offSpy.mockRestore();
    });

    test("should stop responding to RAF ticker events after dispose", () => {
      const { managerScene } = createTestEnvironment();

      managerScene.manager.dispose();

      expect(() => {
        RAFTicker.emit("tick", { timestamp: 200, delta: 50 });
      }, "Manager should handle RAF ticker events safely").not.toThrow();
    });
  });

  describe("DOM listeners", () => {
    test("should remove every canvas listener, so that the canvas does not retain a disposed manager", () => {
      const addSpy = vi.spyOn(HTMLCanvasElement.prototype, "addEventListener");
      const { managerScene } = createTestEnvironment();
      const added = [...addSpy.mock.calls];
      addSpy.mockRestore();
      const removeSpy = vi.spyOn(managerScene.canvas, "removeEventListener");

      managerScene.manager.dispose();

      expect(added).not.toHaveLength(0);
      for (const args of added) {
        expect(removeSpy).toHaveBeenCalledWith(...args);
      }
    });
  });

  describe("Internal State Management", () => {
    test("should emit out for every pointer that hovers an object", () => {
      const { managerScene, btn, halfW, halfH } = createTestEnvironment();

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 1);
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH, 2);
      const outs: number[] = [];
      btn.button.interactionHandler.on("out", (e) => {
        outs.push(e.pointerId);
      });

      managerScene.manager.dispose();

      expect(outs).toEqual([1, 2]);
      expect(btn.button.interactionHandler.isOver).toBe(false);
    });

    test("should maintain clean state after dispose", () => {
      const { managerScene, btn, halfW, halfH } = createTestEnvironment();

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);

      expect(
        btn.button.interactionHandler.isOver,
        "Button should be in over state before dispose",
      ).toBe(true);

      managerScene.manager.dispose();

      expect(() => {
        managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.interval();
      }, "Post-dispose operations should be safe").not.toThrow();

      expect(
        btn.button.interactionHandler.isOver,
        "Button state should not change after dispose",
      ).toBe(false);
    });
  });

  describe("Safety & Robustness", () => {
    test("should handle multiple dispose calls safely without errors", () => {
      const { managerScene } = createTestEnvironment();

      expect(() => {
        managerScene.manager.dispose();
      }, "First dispose call should complete").not.toThrow();

      expect(() => {
        managerScene.manager.dispose();
        managerScene.manager.dispose();
        managerScene.manager.dispose();
      }, "Multiple dispose calls should be safe").not.toThrow();
    });

    test("should handle dispose on already inactive manager gracefully", () => {
      const { managerScene } = createTestEnvironment();

      managerScene.manager.dispose();

      expect(() => {
        managerScene.dispatchMouseEvent("pointermove", 100, 100);
        managerScene.dispatchMouseEvent("pointerdown", 100, 100);
        managerScene.interval();
      }, "Operations on disposed manager should be safely ignored").not.toThrow();

      expect(() => {
        managerScene.manager.dispose();
      }, "Dispose on already disposed manager should be safe").not.toThrow();
    });
  });

  describe("Complete Deactivation Verification", () => {
    test("should emit no interaction event after dispose", () => {
      const { managerScene, btn, halfW, halfH } = createTestEnvironment();

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
      expect(
        btn.button.interactionHandler.isOver,
        "Button should respond before dispose",
      ).toBe(true);

      managerScene.reset();
      managerScene.manager.dispose();
      const listener = vi.fn();
      for (const type of ["over", "out", "down", "up", "click"] as const) {
        btn.button.interactionHandler.on(type, listener);
      }

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
      managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
      managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

      expect(listener).not.toHaveBeenCalled();
    });
  });
});
