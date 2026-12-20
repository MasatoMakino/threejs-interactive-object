import { Group } from "three";
import { afterAll, describe, expect, test, vi } from "vitest";
import { ClickableGroup } from "../src/index.js";
import { MouseEventManagerButton } from "./MouseEventManagerButton.js";
import { MouseEventManagerScene } from "./MouseEventManagerScene.js";

interface TestEnvironment {
  managerScene: MouseEventManagerScene;
  wrapper: ClickableGroup;
  btn: MouseEventManagerButton;
  wrapperBackground: Group;
  btnBackground: MouseEventManagerButton;
  halfW: number;
  halfH: number;
}

describe("MouseEventManager", () => {
  const testEnvironments: MouseEventManagerScene[] = [];

  afterAll(() => {
    testEnvironments.forEach((env) => {
      env.dispose();
    });
    testEnvironments.length = 0;
  });

  const createTestEnvironment = (): TestEnvironment => {
    const managerScene = new MouseEventManagerScene();

    testEnvironments.push(managerScene);

    const wrapper = new ClickableGroup();
    const btn = new MouseEventManagerButton();
    wrapper.add(btn.button);
    managerScene.scene.add(wrapper);

    const wrapperBackground = new Group();
    const btnBackground = new MouseEventManagerButton();
    wrapperBackground.position.setZ(-10);
    wrapperBackground.add(btnBackground.button);
    managerScene.scene.add(wrapperBackground);

    const halfW = MouseEventManagerScene.W / 2;
    const halfH = MouseEventManagerScene.H / 2;

    return {
      managerScene,
      wrapper,
      btn,
      wrapperBackground,
      btnBackground,
      halfW,
      halfH,
    };
  };
  test("should throttle pointer move events and transition material states correctly", () => {
    const { managerScene, wrapper, btn, btnBackground, halfW, halfH } =
      createTestEnvironment();

    btn.checkMaterial(
      "normal",
      "Initial material state should be normal - indicates proper initialization/reset",
    );

    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

    btn.checkMaterial("normal");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isOver).toBe(false);

    managerScene.interval(0.1);
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    btn.checkMaterial("normal", "Should remain normal due to throttling");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isOver).toBe(false);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    btn.checkMaterial("over");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isOver).toBe(true);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    btn.checkMaterial("normal");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isOver).toBe(false);
  });

  // Press events bypass throttling.
  test("should handle pointer down/up sequence with immediate state changes bypassing throttling", () => {
    const { managerScene, wrapper, btn, btnBackground, halfW, halfH } =
      createTestEnvironment();

    btn.checkMaterial(
      "normal",
      "Initial material state should be normal - indicates proper initialization/reset",
    );

    managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
    btn.checkMaterial("down");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isPress).toBe(true);

    managerScene.dispatchMouseEvent("pointerup", halfW, halfH);
    btn.checkMaterial("normal");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isPress).toBe(false);
  });

  // A disabled button in a layered UI must prevent accidental operations of the elements behind it.
  test("should block background object interactions when foreground object is disabled", () => {
    const { managerScene, wrapper, btn, btnBackground, halfW, halfH } =
      createTestEnvironment();

    btn.button.interactionHandler.disable();
    btn.button.interactionHandler.interactionScannable = true;

    btn.checkMaterial("disable");
    btnBackground.checkMaterial("normal");

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    btn.checkMaterial("disable");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isPress).toBe(false);
    expect(wrapper.interactionHandler.isOver).toBe(true);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    btn.checkMaterial("disable");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isPress).toBe(false);
    expect(wrapper.interactionHandler.isOver).toBe(false);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
    btn.checkMaterial("disable");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isPress).toBe(true);
    expect(wrapper.interactionHandler.isOver).toBe(false);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointerup", halfW, halfH);
    btn.checkMaterial("disable");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isPress).toBe(false);
    expect(wrapper.interactionHandler.isOver).toBe(false);
  });

  test("should pass through pointer events to background when interactionScannable is false", () => {
    const { managerScene, wrapper, btn, btnBackground, halfW, halfH } =
      createTestEnvironment();

    btn.button.interactionHandler.enable();
    btn.button.interactionHandler.interactionScannable = false;
    wrapper.interactionHandler.interactionScannable = false;
    btn.checkMaterial("normal");
    btnBackground.checkMaterial("normal");

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    btn.checkMaterial("normal");
    btnBackground.checkMaterial("over");
    expect(wrapper.interactionHandler.isPress).toBe(false);
    expect(wrapper.interactionHandler.isOver).toBe(false);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    btn.checkMaterial("normal");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isPress).toBe(false);
    expect(wrapper.interactionHandler.isOver).toBe(false);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
    btn.checkMaterial("normal");
    btnBackground.checkMaterial("down");
    expect(wrapper.interactionHandler.isPress).toBe(false);
    expect(wrapper.interactionHandler.isOver).toBe(false);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointerup", halfW, halfH);
    btn.checkMaterial("normal");
    btnBackground.checkMaterial("normal");
    expect(wrapper.interactionHandler.isPress).toBe(false);
    expect(wrapper.interactionHandler.isOver).toBe(false);
  });

  test("should continue hover state tracking when disabled during pointer interaction", () => {
    const { managerScene, btn, halfW, halfH } = createTestEnvironment();

    const spyOverButton = vi.fn(() => true);
    const spyOutButton = vi.fn(() => true);

    btn.button.interactionHandler.enable();
    btn.button.interactionHandler.on("over", spyOverButton);
    btn.button.interactionHandler.on("out", spyOutButton);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    expect(spyOverButton).toBeCalledTimes(1);
    expect(btn.button.interactionHandler.isOver).toBe(true);
    spyOverButton.mockClear();

    btn.button.interactionHandler.disable();
    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    expect(spyOutButton).not.toBeCalled();
    expect(btn.button.interactionHandler.isOver).toBe(false);
    spyOutButton.mockClear();

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    expect(spyOverButton).not.toBeCalled();
    expect(btn.button.interactionHandler.isOver).toBe(true);
    spyOverButton.mockClear();

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    expect(btn.button.interactionHandler.isOver).toBe(false);
    spyOutButton.mockClear();
    spyOverButton.mockClear();

    btn.button.interactionHandler.enable();
    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    expect(spyOverButton).toBeCalledTimes(1);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    btn.button.interactionHandler.off("over", spyOverButton);
    btn.button.interactionHandler.off("out", spyOutButton);
  });

  test("should propagate click events to both target object and parent container", () => {
    const { managerScene, wrapper, btn, halfW, halfH } =
      createTestEnvironment();

    const spyClickButton = vi.fn(() => true);
    const spyClickGroup = vi.fn(() => true);

    btn.button.interactionHandler.on("click", spyClickButton);
    wrapper.interactionHandler.on("click", spyClickGroup);

    managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
    managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

    expect(spyClickButton).toHaveBeenCalledTimes(1);
    expect(spyClickGroup).toHaveBeenCalledTimes(1);

    btn.button.interactionHandler.off("click", spyClickButton);
    wrapper.interactionHandler.off("click", spyClickGroup);
  });

  test("should deduplicate hover events within same object bounds to prevent excessive firing", () => {
    const { managerScene, btn, halfW, halfH } = createTestEnvironment();

    const spyOver = vi.fn(() => true);
    btn.button.interactionHandler.on("over", spyOver);

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    expect(spyOver).toBeCalledTimes(1);
    spyOver.mockClear();

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW + 1, halfH + 1);
    expect(spyOver).not.toBeCalled();
    spyOver.mockClear();

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    expect(spyOver).not.toBeCalled();
    spyOver.mockClear();

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    expect(spyOver).toBeCalledTimes(1);
    spyOver.mockClear();

    btn.button.interactionHandler.off("over", spyOver);
  });
});
