import { BoxGeometry, MeshBasicMaterial } from "three";
import { afterAll, describe, expect, test, vi } from "vitest";
import {
  CheckBoxMesh,
  ClickableMesh,
  clone,
  cloneThreeMouseEvent,
  createThreeMouseEvent,
  generate,
  StateMaterialSet,
  type ThreeMouseEventMap,
  ThreeMouseEventUtil,
} from "../src/index.js";

describe("ThreeMouseEvent", () => {
  const _spyWarn = vi.spyOn(console, "warn").mockImplementation((x) => x);

  afterAll(() => {
    _spyWarn.mockRestore();
  });
  test("should throw error when generating select event for non-selectable objects", () => {
    const geometry = new BoxGeometry(3, 3, 3);
    const matSet = new StateMaterialSet({
      normal: new MeshBasicMaterial({
        color: 0xffffff,
        opacity: 0.6,
        transparent: true,
      }),
    });

    const clickable = new ClickableMesh({
      geo: geometry,
      material: matSet,
    });

    expect(() => {
      createThreeMouseEvent("select", clickable);
    }).toThrowError("選択可能なボタン以外を引数にして");
  });

  test("should create identical event object with clone function", () => {
    const geometry = new BoxGeometry(3, 3, 3);
    const matSet = new StateMaterialSet({
      normal: new MeshBasicMaterial({
        color: 0xffffff,
        opacity: 0.6,
        transparent: true,
      }),
    });

    const clickable = new CheckBoxMesh({
      geo: geometry,
      material: matSet,
    });

    const e = createThreeMouseEvent("select", clickable);

    expect(e).toEqual(cloneThreeMouseEvent(e));
  });

  describe("Event generation for all event types", () => {
    test("should generate all event types for basic button", () => {
      const geometry = new BoxGeometry(3, 3, 3);
      const matSet = new StateMaterialSet({
        normal: new MeshBasicMaterial({ color: 0xff0000, transparent: true }),
      });

      const clickable = new ClickableMesh({
        geo: geometry,
        material: matSet,
      });

      const eventTypes: Array<keyof ThreeMouseEventMap> = [
        "click",
        "over",
        "out",
        "down",
        "up",
      ];

      for (const eventType of eventTypes) {
        const event = createThreeMouseEvent(eventType, clickable);

        expect(event.type).toBe(eventType);
        expect(event.interactionHandler).toBe(clickable.interactionHandler);
        expect(event.isSelected).toBeUndefined(); // Basic buttons don't have selection
      }
    });

    test("should generate select event for checkbox with correct selection state", () => {
      const geometry = new BoxGeometry(3, 3, 3);
      const matSet = new StateMaterialSet({
        normal: new MeshBasicMaterial({ color: 0x0000ff, transparent: true }),
      });

      const checkbox = new CheckBoxMesh({
        geo: geometry,
        material: matSet,
      });

      checkbox.interactionHandler.selection = false;
      let event = createThreeMouseEvent("select", checkbox);

      expect(event.type).toBe("select");
      expect(event.interactionHandler).toBe(checkbox.interactionHandler);
      expect(event.isSelected).toBe(false);

      checkbox.interactionHandler.selection = true;
      event = createThreeMouseEvent("select", checkbox);

      expect(event.type).toBe("select");
      expect(event.interactionHandler).toBe(checkbox.interactionHandler);
      expect(event.isSelected).toBe(true);
    });
  });

  describe("Event cloning with dynamic state reflection", () => {
    test("should reflect current selection state when cloning checkbox events", () => {
      const geometry = new BoxGeometry(3, 3, 3);
      const matSet = new StateMaterialSet({
        normal: new MeshBasicMaterial({ color: 0xffff00, transparent: true }),
      });

      const checkbox = new CheckBoxMesh({
        geo: geometry,
        material: matSet,
      });

      checkbox.interactionHandler.selection = false;
      const originalEvent = createThreeMouseEvent("select", checkbox);

      expect(originalEvent.isSelected).toBe(false);

      checkbox.interactionHandler.selection = true;

      const clonedEvent = cloneThreeMouseEvent(originalEvent);

      expect(clonedEvent.type).toBe(originalEvent.type);
      expect(clonedEvent.interactionHandler).toBe(
        originalEvent.interactionHandler,
      );
      expect(clonedEvent.isSelected).toBe(true); // Reflects current state, not original
    });
  });

  describe("Input type handling", () => {
    test("should handle different input types for event generation", () => {
      const geometry = new BoxGeometry(3, 3, 3);
      const matSet = new StateMaterialSet({
        normal: new MeshBasicMaterial({ color: 0x123456, transparent: true }),
      });

      const clickable = new ClickableMesh({
        geo: geometry,
        material: matSet,
      });

      const eventFromView = createThreeMouseEvent("click", clickable);

      expect(eventFromView.type).toBe("click");
      expect(eventFromView.interactionHandler).toBe(
        clickable.interactionHandler,
      );

      const eventFromHandler = createThreeMouseEvent(
        "click",
        clickable.interactionHandler,
      );

      expect(eventFromHandler.type).toBe("click");
      expect(eventFromHandler.interactionHandler).toBe(
        clickable.interactionHandler,
      );

      expect(eventFromView).toEqual(eventFromHandler);

      const eventFromUndefined = createThreeMouseEvent("click", undefined);

      expect(eventFromUndefined.type).toBe("click");
      expect(eventFromUndefined.interactionHandler).toBeUndefined();
      expect(eventFromUndefined.isSelected).toBeUndefined();
    });
  });

  // Discard condition: remove this block together with the legacy API exports.
  describe("Legacy API Compatibility", () => {
    test("should support deprecated namespace exports without errors", () => {
      const geometry = new BoxGeometry(1, 1, 1);
      const matSet = new StateMaterialSet({
        normal: new MeshBasicMaterial({ color: 0x999999 }),
      });
      const clickable = new ClickableMesh({
        geo: geometry,
        material: matSet,
      });

      expect(() => {
        ThreeMouseEventUtil.generate("click", clickable);
      }).not.toThrow();

      const event = createThreeMouseEvent("click", clickable);
      expect(() => {
        ThreeMouseEventUtil.clone(event);
      }).not.toThrow();

      expect(() => {
        ThreeMouseEventUtil.getInteractionHandler(clickable);
      }).not.toThrow();

      const checkbox = new CheckBoxMesh({
        geo: geometry,
        material: matSet,
      });
      checkbox.interactionHandler.selection = true;
      expect(() => {
        ThreeMouseEventUtil.getSelection(checkbox.interactionHandler);
      }).not.toThrow();
    });

    test("should support deprecated direct function exports without errors", () => {
      const geometry = new BoxGeometry(1, 1, 1);
      const matSet = new StateMaterialSet({
        normal: new MeshBasicMaterial({ color: 0x999999 }),
      });
      const clickable = new ClickableMesh({
        geo: geometry,
        material: matSet,
      });

      expect(() => {
        generate("click", clickable);
      }).not.toThrow();

      const event = createThreeMouseEvent("click", clickable);
      expect(() => {
        clone(event);
      }).not.toThrow();
    });
  });
});
