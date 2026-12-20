import { BoxGeometry, Group, Vector4 } from "three";
import { afterAll, describe, expect, test } from "vitest";
import { ClickableMesh } from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";
import { MouseEventManagerButton } from "./MouseEventManagerButton.js";
import {
  type MouseEventManagerConstructorOptions,
  MouseEventManagerScene,
} from "./MouseEventManagerScene.js";

interface TestEnvironment {
  managerScene: MouseEventManagerScene;
  btn: MouseEventManagerButton;
  halfW: number;
  halfH: number;
}

describe("MouseEventManager Constructor Options", () => {
  const testEnvironments: MouseEventManagerScene[] = [];

  afterAll(() => {
    testEnvironments.forEach((env) => {
      env.dispose();
    });
    testEnvironments.length = 0;
  });

  const createTestEnvironment = (
    options?: MouseEventManagerConstructorOptions,
  ): TestEnvironment => {
    const managerScene = new MouseEventManagerScene(options);

    testEnvironments.push(managerScene);

    const btn = new MouseEventManagerButton();
    managerScene.scene.add(btn.button);

    const halfW = MouseEventManagerScene.W / 2;
    const halfH = MouseEventManagerScene.H / 2;

    return {
      managerScene,
      btn,
      halfW,
      halfH,
    };
  };

  describe("Default Options", () => {
    test("should initialize with default constructor options when no options provided", () => {
      const { managerScene } = createTestEnvironment();

      expect(
        managerScene.manager.throttlingTime_ms,
        "Default throttling time should be 33ms",
      ).toBe(33);
    });

    test("should initialize with default values when empty options object provided", () => {
      const { managerScene } = createTestEnvironment({});

      expect(
        managerScene.manager.throttlingTime_ms,
        "Throttling time should default to 33ms with empty options",
      ).toBe(33);
    });
  });

  describe("throttlingTime_ms Option", () => {
    test("should accept custom throttling time and use it for interval calculations", () => {
      const customThrottlingTime = 50;
      const { managerScene } = createTestEnvironment({
        throttlingTime_ms: customThrottlingTime,
      });

      expect(
        managerScene.manager.throttlingTime_ms,
        `Custom throttling time should be ${customThrottlingTime}ms`,
      ).toBe(customThrottlingTime);

      const initialTime = managerScene.currentTime;
      managerScene.interval(1.0); // Should advance by exactly customThrottlingTime * 1.0
      const expectedTime = initialTime + customThrottlingTime;
      expect(
        managerScene.currentTime,
        `Time should advance by custom throttling interval: ${customThrottlingTime}ms`,
      ).toBe(expectedTime);
    });
  });

  describe("viewport Option", () => {
    test("should integrate with ViewPortUtil for coordinate transformation", () => {
      // Using a full-screen viewport that matches the canvas to ensure coordinates work
      const fullScreenViewport = new Vector4(
        0,
        0,
        MouseEventManagerScene.W,
        MouseEventManagerScene.H,
      );
      const { managerScene, btn, halfW, halfH } = createTestEnvironment({
        viewport: fullScreenViewport,
      });

      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        btn.button.interactionHandler.isOver,
        "Manager should handle interactions with custom viewport",
      ).toBe(true);
    });
  });

  describe("targets Option", () => {
    test("should limit raycasting to custom targets array when specified", () => {
      const targetButton = new ClickableMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: getMeshMaterialSet(),
      });
      const nonTargetButton = new ClickableMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: getMeshMaterialSet(),
      });

      targetButton.position.set(0, 0, 0);
      nonTargetButton.position.set(0, 0, -5);

      const { managerScene, halfW, halfH } = createTestEnvironment({
        targets: [targetButton],
      });

      managerScene.scene.add(targetButton);
      managerScene.scene.add(nonTargetButton);

      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        targetButton.interactionHandler.isOver,
        "Target button should receive interaction when in targets array",
      ).toBe(true);
      expect(
        nonTargetButton.interactionHandler.isOver,
        "Non-target button should not receive interaction when not in targets array",
      ).toBe(false);
    });

    test("should not detect any interactions when empty targets array provided", () => {
      const { managerScene, btn, halfW, halfH } = createTestEnvironment({
        targets: [],
      });

      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        btn.button.interactionHandler.isOver,
        "Button should not respond when targets array is empty",
      ).toBe(false);
    });

    test("should use scene.children as default targets when not specified", () => {
      const { managerScene, btn, halfW, halfH } = createTestEnvironment();

      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        btn.button.interactionHandler.isOver,
        "Button should respond when using default scene.children targets",
      ).toBe(true);
    });
  });

  describe("recursive Option", () => {
    test("should detect child objects when recursive: true (default behavior)", () => {
      const parentGroup = new Group();
      const childButton = new ClickableMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: getMeshMaterialSet(),
      });

      parentGroup.add(childButton);

      const { managerScene, halfW, halfH } = createTestEnvironment({
        targets: [parentGroup],
        recursive: true,
      });

      managerScene.scene.add(parentGroup);

      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        childButton.interactionHandler.isOver,
        "Child button should be detected when recursive: true",
      ).toBe(true);
    });

    test("should not detect child objects when recursive: false", () => {
      const parentGroup = new Group();
      const childButton = new ClickableMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: getMeshMaterialSet(),
      });

      parentGroup.add(childButton);

      const { managerScene, halfW, halfH } = createTestEnvironment({
        targets: [parentGroup],
        recursive: false, // Child objects should not be detected
      });

      managerScene.scene.add(parentGroup);

      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        childButton.interactionHandler.isOver,
        "Child button should not be detected when recursive: false",
      ).toBe(false);
    });

    test("should use recursive: true as default behavior", () => {
      const parentGroup = new Group();
      const childButton = new ClickableMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: getMeshMaterialSet(),
      });

      parentGroup.add(childButton);

      const { managerScene, halfW, halfH } = createTestEnvironment({
        targets: [parentGroup], // No recursive specified, should default to true
      });

      managerScene.scene.add(parentGroup);

      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        childButton.interactionHandler.isOver,
        "Child button should be detected with default recursive: true",
      ).toBe(true);
    });
  });

  describe("Combined Options", () => {
    test("should handle multiple options specified simultaneously", () => {
      const customButton = new ClickableMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: getMeshMaterialSet(),
      });

      const customOptions: MouseEventManagerConstructorOptions = {
        throttlingTime_ms: 25,
        viewport: new Vector4(
          0,
          0,
          MouseEventManagerScene.W,
          MouseEventManagerScene.H,
        ),
        targets: [customButton],
        recursive: false,
      };

      const { managerScene, halfW, halfH } =
        createTestEnvironment(customOptions);

      expect(
        managerScene.manager.throttlingTime_ms,
        "Custom throttling time should be applied",
      ).toBe(25);

      managerScene.scene.add(customButton);
      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        customButton.interactionHandler.isOver,
        "Custom targets option should work correctly",
      ).toBe(true);
    });

    test("should handle partial options specification with correct defaults", () => {
      const { managerScene, btn, halfW, halfH } = createTestEnvironment({
        throttlingTime_ms: 100,
      });

      expect(
        managerScene.manager.throttlingTime_ms,
        "Specified throttling time should be applied",
      ).toBe(100);

      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        btn.button.interactionHandler.isOver,
        "Default targets and recursive behavior should work",
      ).toBe(true);
    });

    test("should demonstrate performance optimization scenario with combined options", () => {
      const optimizedButton = new ClickableMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: getMeshMaterialSet(),
      });

      const parentGroup = new Group();
      const childButton = new ClickableMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: getMeshMaterialSet(),
      });
      parentGroup.add(childButton);

      const optimizedOptions: MouseEventManagerConstructorOptions = {
        throttlingTime_ms: 16, // High frequency for responsive interactions
        targets: [optimizedButton, parentGroup], // Limit to known interactive objects
        recursive: false, // Disable hierarchy search for performance
      };

      const { managerScene, halfW, halfH } =
        createTestEnvironment(optimizedOptions);

      expect(
        managerScene.manager.throttlingTime_ms,
        "Performance optimization: fast throttling should be applied",
      ).toBe(16);

      managerScene.scene.add(optimizedButton);
      managerScene.scene.add(parentGroup);

      managerScene.reset();
      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      expect(
        optimizedButton.interactionHandler.isOver,
        "Performance optimization: direct target should respond",
      ).toBe(true);

      expect(
        childButton.interactionHandler.isOver,
        "Performance optimization: child should not respond with recursive: false",
      ).toBe(false);
    });
  });
});
