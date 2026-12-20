import { RAFTicker } from "@masatomakino/raf-ticker";
import { afterAll, describe, expect, test, vi } from "vitest";
import { MouseEventManagerButton } from "./MouseEventManagerButton.js";
import {
  createRaycastingTestEnvironment,
  MouseEventManagerScene,
} from "./MouseEventManagerScene.js";

describe("MouseEventManager Throttling", () => {
  const testEnvironments: MouseEventManagerScene[] = [];

  afterAll(() => {
    testEnvironments.forEach((env) => {
      env.dispose();
    });
    testEnvironments.length = 0;
  });

  const createHoveredEnvironment = (throttlingTime_ms: number) => {
    const { managerScene, multiFaceMesh, halfW, halfH } =
      createRaycastingTestEnvironment({ throttlingTime_ms }, testEnvironments);
    const enter = () =>
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    const leave = () => managerScene.dispatchMouseEvent("pointermove", 0, 0);

    // reset() of the scene throttles the pointer
    managerScene.interval();
    enter();
    expect(multiFaceMesh.interactionHandler.isOver).toBe(true);

    return { handler: multiFaceMesh.interactionHandler, enter, leave };
  };

  const tick = (delta: number) =>
    RAFTicker.emit("tick", { timestamp: 0, delta });

  describe("Tick delta", () => {
    test.each([16, 33, 100])(
      "should ignore moves until the ticks add up to a throttlingTime_ms of %i",
      (throttlingTime_ms) => {
        const { handler, leave } = createHoveredEnvironment(throttlingTime_ms);

        tick(throttlingTime_ms - 1);
        leave();
        expect(handler.isOver).toBe(true);

        tick(1);
        leave();
        expect(handler.isOver).toBe(false);
      },
    );

    test.each([100, 5000])(
      "should process the next move after a single tick of %i ms, such as after a browser freeze",
      (delta) => {
        const { handler, leave } = createHoveredEnvironment(33);

        tick(delta);
        leave();

        expect(handler.isOver).toBe(false);
      },
    );

    test.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
      "should keep processing moves after a tick with a delta of %d",
      (delta) => {
        const { handler, enter, leave } = createHoveredEnvironment(33);

        tick(delta);
        leave();
        expect(handler.isOver).toBe(false);

        tick(33);
        enter();
        expect(handler.isOver).toBe(true);

        tick(32);
        leave();
        expect(handler.isOver, "Throttling should stay active").toBe(true);
      },
    );

    test("should not extend the throttling interval after a tick with a negative delta", () => {
      const { handler, leave } = createHoveredEnvironment(33);

      tick(-10);
      tick(33);
      leave();

      expect(handler.isOver).toBe(false);
    });

    test("should carry the excess of a tick over to the next interval", () => {
      const { handler, enter, leave } = createHoveredEnvironment(33);

      tick(50);
      leave();
      expect(handler.isOver).toBe(false);

      tick(16);
      enter();
      expect(handler.isOver).toBe(true);
    });
  });

  describe("Zero Throttling Event Processing", () => {
    const createZeroThrottlingEnvironment = () => {
      const managerScene = new MouseEventManagerScene({
        throttlingTime_ms: 0,
      });
      testEnvironments.push(managerScene);
      return managerScene;
    };

    test("should emit interaction events immediately without throttling delay", () => {
      const managerScene = createZeroThrottlingEnvironment();

      const btn = new MouseEventManagerButton();
      managerScene.scene.add(btn.button);

      const spyOver = vi.fn(() => true);
      const spyOut = vi.fn(() => true);
      const spyDown = vi.fn(() => true);
      const spyUp = vi.fn(() => true);

      btn.button.interactionHandler.on("over", spyOver);
      btn.button.interactionHandler.on("out", spyOut);
      btn.button.interactionHandler.on("down", spyDown);
      btn.button.interactionHandler.on("up", spyUp);

      const centerX = managerScene.canvas.width / 2;
      const centerY = managerScene.canvas.height / 2;

      managerScene.dispatchMouseEvent("pointermove", 0, 0);
      managerScene.reset();

      managerScene.dispatchMouseEvent("pointermove", centerX, centerY);
      expect(spyOver).toHaveBeenCalledTimes(1);
      expect(btn.button.interactionHandler.isOver).toBe(true);
      spyOver.mockClear();

      managerScene.dispatchMouseEvent("pointermove", centerX + 1, centerY + 1);
      expect(spyOver).not.toHaveBeenCalled();

      managerScene.dispatchMouseEvent("pointerdown", centerX, centerY);
      expect(spyDown).toHaveBeenCalledTimes(1);
      expect(btn.button.interactionHandler.isPress).toBe(true);

      managerScene.dispatchMouseEvent("pointerup", centerX, centerY);
      expect(spyUp).toHaveBeenCalledTimes(1);

      managerScene.dispatchMouseEvent("pointermove", 0, 0);
      expect(spyOut).toHaveBeenCalledTimes(1);
      expect(btn.button.interactionHandler.isOver).toBe(false);

      btn.button.interactionHandler.off("over", spyOver);
      btn.button.interactionHandler.off("out", spyOut);
      btn.button.interactionHandler.off("down", spyDown);
      btn.button.interactionHandler.off("up", spyUp);
    });
  });
});
