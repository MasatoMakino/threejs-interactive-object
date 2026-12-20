import { BoxGeometry } from "three";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { CheckBoxMesh, createThreeMouseEvent } from "../src/index.js";
import { CheckBoxObject } from "../src/interactionHandler/CheckBoxInteractionHandler.js";
import { getMeshMaterialSet } from "./Materials.js";

describe("CheckBoxInteractionHandler", () => {
  let _warnSpy: ReturnType<typeof vi.spyOn>;

  beforeAll(() => {
    // Spy for console.warn to avoid affecting other tests
    _warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  beforeEach(() => {
    _warnSpy.mockClear();
  });

  afterAll(() => {
    _warnSpy.mockRestore();
  });

  const createTestSetup = () => {
    const matSet = getMeshMaterialSet();
    const checkbox = new CheckBoxMesh({
      geo: new BoxGeometry(3, 3, 3),
      material: matSet,
    });
    checkbox.interactionHandler.value = "test checkbox";
    const handler = checkbox.interactionHandler;
    return { checkbox, handler, matSet };
  };

  describe("Selection Public API Behavior", () => {
    it("should respect disable state when setting selection", () => {
      const { handler, matSet } = createTestSetup();

      expect(handler.selection).toBe(false);

      handler.disable();

      handler.selection = true;
      expect(handler.selection).toBe(false);
      expect(handler.view.material).toBe(matSet.disable.material);
    });

    it("should block programmatic deselection when disabled after selection", () => {
      const { handler } = createTestSetup();

      handler.selection = true;
      expect(handler.selection).toBe(true);

      handler.disable();

      handler.selection = false;
      expect(handler.selection).toBe(true);
    });

    it("should respect frozen state when setting selection", () => {
      const { handler, matSet } = createTestSetup();

      expect(handler.selection).toBe(false);

      handler.frozen = true;

      handler.selection = true;
      expect(handler.selection).toBe(false);
      expect(handler.view.material).toBe(matSet.normal.material);
    });

    it("should work normally when active", () => {
      const { handler, matSet } = createTestSetup();

      handler.selection = true;
      expect(handler.selection).toBe(true);
      expect(handler.view.material).toBe(matSet.normalSelect.material);

      handler.selection = false;
      expect(handler.selection).toBe(false);
      expect(handler.view.material).toBe(matSet.normal.material);
    });

    it("should work after re-enabling", () => {
      const { handler, matSet } = createTestSetup();

      handler.disable();
      handler.selection = true;
      expect(handler.selection).toBe(false);

      handler.enable();

      handler.selection = true;
      expect(handler.selection).toBe(true);
      expect(handler.view.material).toBe(matSet.normalSelect.material);
    });

    it("should work after unfreezing", () => {
      const { handler, matSet } = createTestSetup();

      handler.frozen = true;
      handler.selection = true;
      expect(handler.selection).toBe(false);

      handler.frozen = false;

      handler.selection = true;
      expect(handler.selection).toBe(true);
      expect(handler.view.material).toBe(matSet.normalSelect.material);
    });
  });

  describe("Complex State Management Scenarios", () => {
    it("should maintain selection state through disable/enable cycles", () => {
      const { handler } = createTestSetup();

      handler.selection = true;
      handler.disable();
      expect(handler.selection).toBe(true);

      handler.enable();
      expect(handler.selection).toBe(true);

      handler.selection = false;
      expect(handler.selection).toBe(false);
    });

    it("should handle frozen state without affecting selection", () => {
      const { handler } = createTestSetup();

      handler.selection = true;
      handler.frozen = true;
      expect(handler.selection).toBe(true);

      handler.frozen = false;
      expect(handler.selection).toBe(true);

      handler.selection = false;
      expect(handler.selection).toBe(false);
    });
  });

  describe("Event Emission Behavior", () => {
    it("should NOT emit select events when using selection setter (programmatic)", () => {
      const { handler } = createTestSetup();
      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      handler.selection = true;
      expect(selectEventSpy).not.toHaveBeenCalled();

      handler.selection = false;
      expect(selectEventSpy).not.toHaveBeenCalled();

      handler.selection = true;
      handler.selection = false;
      handler.selection = true;
      expect(selectEventSpy).not.toHaveBeenCalled();
    });

    it("should emit select events when using onMouseClick (user input device operation)", () => {
      const { handler } = createTestSetup();
      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      handler.onMouseClick();
      expect(selectEventSpy).toHaveBeenCalledTimes(1);
      expect(selectEventSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "select",
          isSelected: true,
          interactionHandler: handler,
        }),
      );

      selectEventSpy.mockClear();
      handler.onMouseClick();
      expect(selectEventSpy).toHaveBeenCalledTimes(1);
      expect(selectEventSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "select",
          isSelected: false,
          interactionHandler: handler,
        }),
      );
    });
  });

  describe("Toggle Behavior Deep Dive", () => {
    it("should toggle selection state through multiple consecutive clicks", () => {
      const { handler } = createTestSetup();
      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      expect(handler.selection).toBe(false);

      handler.onMouseClick();
      expect(handler.selection).toBe(true);
      expect(selectEventSpy).toHaveBeenCalledTimes(1);
      expect(selectEventSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          type: "select",
          isSelected: true,
        }),
      );

      selectEventSpy.mockClear();
      handler.onMouseClick();
      expect(handler.selection).toBe(false);
      expect(selectEventSpy).toHaveBeenCalledTimes(1);
      expect(selectEventSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          type: "select",
          isSelected: false,
        }),
      );

      selectEventSpy.mockClear();
      handler.onMouseClick();
      expect(handler.selection).toBe(true);
      expect(selectEventSpy).toHaveBeenCalledTimes(1);
      expect(selectEventSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          type: "select",
          isSelected: true,
        }),
      );
    });

    it("should maintain selection state when click sequence is interrupted by pointer leaving", () => {
      const { handler } = createTestSetup();
      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
      handler.onMouseDownHandler(createThreeMouseEvent("down", handler));
      handler.onMouseOutHandler(createThreeMouseEvent("out", handler));
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler));

      expect(handler.selection).toBe(false);
      expect(selectEventSpy).not.toHaveBeenCalled();

      handler.onMouseClick();
      expect(handler.selection).toBe(true);
      expect(selectEventSpy).toHaveBeenCalledTimes(1);
    });

    it("should handle rapid consecutive toggles without state corruption", () => {
      const { handler } = createTestSetup();
      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      for (let i = 0; i < 10; i++) {
        handler.onMouseClick();
        const expectedState = (i + 1) % 2 === 1; // Odd clicks = true, even clicks = false
        expect(
          handler.selection,
          `Toggle ${i + 1} should result in ${expectedState}`,
        ).toBe(expectedState);
      }

      expect(handler.selection).toBe(false);
      expect(selectEventSpy).toHaveBeenCalledTimes(10);
    });
  });

  describe("Selection State Edge Cases", () => {
    it("should initialize with unselected state", () => {
      const { handler } = createTestSetup();

      expect(
        handler.selection,
        "CheckBox should initialize as unselected",
      ).toBe(false);
    });

    it("should handle selection state changes during active interaction sequences", () => {
      const { handler, matSet } = createTestSetup();

      handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
      handler.onMouseDownHandler(createThreeMouseEvent("down", handler));
      expect(handler.view.material).toBe(matSet.down.material);

      handler.selection = true;
      expect(handler.selection).toBe(true);
      expect(handler.view.material).toBe(matSet.downSelect.material);

      // Complete interaction: up (programmatic selection cleared press state, no click occurs)
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler));
      expect(
        handler.selection,
        "Selection should remain true as programmatic change cleared press state",
      ).toBe(true);
      expect(handler.view.material, "Should be over state with selection").toBe(
        matSet.overSelect.material,
      );
    });

    it("should still toggle on release when the current selection is assigned again during the press", () => {
      const { handler } = createTestSetup();
      handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
      handler.onMouseDownHandler(createThreeMouseEvent("down", handler));

      handler.selection = false;
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler));

      expect(handler.selection).toBe(true);
    });

    it("should persist selection state across disable/enable cycles with complex transitions", () => {
      const { handler, matSet } = createTestSetup();

      handler.selection = true;
      expect(handler.view.material).toBe(matSet.normalSelect.material);

      handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
      expect(handler.view.material).toBe(matSet.overSelect.material);

      handler.disable();
      expect(
        handler.selection,
        "Selection state should persist through disable",
      ).toBe(true);
      expect(handler.view.material).toBe(matSet.disable.material);

      handler.enable();
      expect(handler.selection).toBe(true);
      expect(handler.view.material).toBe(matSet.normalSelect.material);
    });

    it("should handle mixed programmatic and user operations with correct state transitions", () => {
      const { handler, matSet } = createTestSetup();
      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      handler.selection = true;
      expect(handler.selection).toBe(true);
      expect(handler.view.material).toBe(matSet.normalSelect.material);
      expect(selectEventSpy).not.toHaveBeenCalled();

      handler.onMouseClick();
      expect(handler.selection).toBe(false);
      expect(handler.view.material).toBe(matSet.normal.material);
      expect(selectEventSpy).toHaveBeenCalledTimes(1);

      handler.selection = true;
      expect(handler.selection).toBe(true);
      expect(handler.view.material).toBe(matSet.normalSelect.material);
      expect(selectEventSpy).toHaveBeenCalledTimes(1);

      handler.onMouseClick();
      expect(handler.selection).toBe(false);
      expect(selectEventSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe("Material Update Integration", () => {
    it("should apply correct selection-aware materials during state transitions", () => {
      const { handler, matSet } = createTestSetup();

      handler.selection = false;
      expect(handler.view.material, "Normal state, unselected").toBe(
        matSet.normal.material,
      );

      handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
      expect(handler.view.material, "Over state, unselected").toBe(
        matSet.over.material,
      );

      handler.onMouseDownHandler(createThreeMouseEvent("down", handler));
      expect(handler.view.material, "Down state, unselected").toBe(
        matSet.down.material,
      );

      handler.onMouseOutHandler(createThreeMouseEvent("out", handler));

      handler.selection = true;
      expect(handler.view.material, "Normal state, selected").toBe(
        matSet.normalSelect.material,
      );

      handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
      expect(handler.view.material, "Over state, selected").toBe(
        matSet.overSelect.material,
      );

      handler.onMouseDownHandler(createThreeMouseEvent("down", handler));
      expect(handler.view.material, "Down state, selected").toBe(
        matSet.downSelect.material,
      );
    });

    it("should maintain material consistency when materialSet is replaced", () => {
      const { handler, matSet } = createTestSetup();
      const newMatSet = getMeshMaterialSet();

      handler.selection = true;
      expect(handler.view.material).toBe(matSet.normalSelect.material);

      handler.materialSet = newMatSet;
      expect(handler.view.material, "Should update to new materialSet").toBe(
        newMatSet.normalSelect.material,
      );
      expect(handler.selection, "Selection state should persist").toBe(true);

      handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
      expect(handler.view.material).toBe(newMatSet.overSelect.material);
    });

    it("should handle materialSet changes during interaction sequences", () => {
      const { handler, matSet } = createTestSetup();
      const newMatSet = getMeshMaterialSet();

      handler.selection = true;
      handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
      expect(handler.view.material).toBe(matSet.overSelect.material);

      handler.materialSet = newMatSet;
      expect(
        handler.view.material,
        "Should immediately update to new materialSet",
      ).toBe(newMatSet.overSelect.material);

      handler.onMouseDownHandler(createThreeMouseEvent("down", handler));
      expect(
        handler.view.material,
        "Should use new materialSet for state changes",
      ).toBe(newMatSet.downSelect.material);
    });
  });

  describe("Event System Robustness", () => {
    it("should maintain correct event emission sequence during complex interactions", () => {
      const { handler } = createTestSetup();
      const eventLog: string[] = [];

      handler.on("over", () => eventLog.push("over"));
      handler.on("down", () => eventLog.push("down"));
      handler.on("up", () => eventLog.push("up"));
      handler.on("click", () => eventLog.push("click"));
      handler.on("select", () => eventLog.push("select"));

      handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
      handler.onMouseDownHandler(createThreeMouseEvent("down", handler));
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler));

      expect(
        eventLog,
        "Event sequence should be: over, down, up, select, click",
      ).toEqual(["over", "down", "up", "select", "click"]);
    });

    it("should preserve value property in event objects across state changes", () => {
      const { handler } = createTestSetup();
      handler.value = { id: "test-checkbox", metadata: "important" };

      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      handler.onMouseClick();

      const emittedEvent = selectEventSpy.mock.calls[0][0];
      expect(emittedEvent.interactionHandler?.value).toEqual({
        id: "test-checkbox",
        metadata: "important",
      });
    });
  });

  describe("Legacy Compatibility", () => {
    it("should emit deprecation warning when using CheckBoxObject class", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      const matSet = getMeshMaterialSet();
      const checkbox = new CheckBoxMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: matSet,
      });

      new CheckBoxObject({ view: checkbox });

      expect(warnSpy).toHaveBeenCalledWith(
        "This class is deprecated. Use CheckBoxInteractionHandler instead.",
      );

      warnSpy.mockRestore();
    });

    it("should maintain identical functionality between CheckBoxInteractionHandler and CheckBoxObject", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      const matSet = getMeshMaterialSet();
      const checkbox = new CheckBoxMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: matSet,
      });

      const legacyHandler = new CheckBoxObject({ view: checkbox });

      expect(legacyHandler.selection).toBe(false);

      legacyHandler.selection = true;
      expect(legacyHandler.selection).toBe(true);

      const selectEventSpy = vi.fn();
      legacyHandler.on("select", selectEventSpy);

      legacyHandler.onMouseClick();
      expect(legacyHandler.selection).toBe(false);
      expect(selectEventSpy).toHaveBeenCalledTimes(1);

      warnSpy.mockRestore();
    });
  });

  describe("Multi-touch Click Suppression and Selection State Synchronization", () => {
    it("should handle comprehensive multi-touch selection cycles", () => {
      const POINTER_1 = 1;
      const POINTER_2 = 2;
      const { handler } = createTestSetup();

      const selectEvents: Array<{ isSelected: boolean }> = [];
      handler.on("select", (e) => {
        selectEvents.push({ isSelected: e.isSelected ?? false });
      });

      expect(handler.selection).toBe(false);

      handler.onMouseDownHandler(
        createThreeMouseEvent("down", handler, POINTER_1),
      );
      handler.onMouseDownHandler(
        createThreeMouseEvent("down", handler, POINTER_2),
      );
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler, POINTER_1));
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler, POINTER_2));

      expect(handler.selection).toBe(true);
      expect(selectEvents.length).toBe(1);
      expect(selectEvents[0].isSelected).toBe(true);

      handler.onMouseDownHandler(
        createThreeMouseEvent("down", handler, POINTER_1),
      );
      handler.onMouseDownHandler(
        createThreeMouseEvent("down", handler, POINTER_2),
      );
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler, POINTER_1));
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler, POINTER_2));

      expect(handler.selection).toBe(false);
      expect(selectEvents.length).toBe(2);
      expect(selectEvents[1].isSelected).toBe(false);

      handler.onMouseDownHandler(
        createThreeMouseEvent("down", handler, POINTER_1),
      );
      handler.onMouseDownHandler(
        createThreeMouseEvent("down", handler, POINTER_2),
      );
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler, POINTER_1));
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler, POINTER_2));

      expect(handler.selection).toBe(true);
      expect(selectEvents.length).toBe(3);
      expect(selectEvents[2].isSelected).toBe(true);

      expect(selectEvents[0].isSelected).toBe(true);
      expect(selectEvents[1].isSelected).toBe(false);
      expect(selectEvents[2].isSelected).toBe(true);
    });

    it("should synchronize select event content with actual selection state", () => {
      const POINTER_1 = 1;
      const POINTER_2 = 2;
      const POINTER_3 = 3;
      const { handler } = createTestSetup();

      const selectEvents: Array<{
        isSelected: boolean;
        actualStateAtEvent: boolean;
        timestamp: number;
      }> = [];

      handler.on("select", (e) => {
        selectEvents.push({
          isSelected: e.isSelected ?? false,
          actualStateAtEvent: handler.selection,
          timestamp: Date.now(),
        });
      });

      handler.onMouseDownHandler(
        createThreeMouseEvent("down", handler, POINTER_1),
      );
      handler.onMouseDownHandler(
        createThreeMouseEvent("down", handler, POINTER_2),
      );
      handler.onMouseDownHandler(
        createThreeMouseEvent("down", handler, POINTER_3),
      );

      handler.onMouseUpHandler(createThreeMouseEvent("up", handler, POINTER_1));

      expect(selectEvents.length).toBe(1);
      expect(selectEvents[0].isSelected).toBe(true);
      expect(selectEvents[0].actualStateAtEvent).toBe(true);
      expect(selectEvents[0].isSelected).toBe(
        selectEvents[0].actualStateAtEvent,
      );

      handler.onMouseUpHandler(createThreeMouseEvent("up", handler, POINTER_2));
      handler.onMouseUpHandler(createThreeMouseEvent("up", handler, POINTER_3));

      expect(selectEvents.length).toBe(1);
      expect(handler.selection).toBe(true);
    });
  });
});
