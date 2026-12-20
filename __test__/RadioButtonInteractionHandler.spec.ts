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
import {
  createThreeMouseEvent,
  type RadioButtonInteractionHandler,
  RadioButtonManager,
  RadioButtonMesh,
} from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";

describe("RadioButtonInteractionHandler", () => {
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
    const radioButton = new RadioButtonMesh({
      geo: new BoxGeometry(3, 3, 3),
      material: matSet,
    });
    radioButton.interactionHandler.value = "test radio button";
    const handler = radioButton.interactionHandler;
    return { radioButton, handler, matSet };
  };

  const createManagedTestSetup = () => {
    const setup = createTestSetup();
    const { handler: otherHandler } = createTestSetup();
    const manager = new RadioButtonManager();
    manager.addInteractionHandler(setup.handler);
    manager.addInteractionHandler(otherHandler);
    return { ...setup, manager, otherHandler };
  };

  const simulateCompleteClick = (
    handler: RadioButtonInteractionHandler<unknown>,
  ) => {
    simulateMouseOver(handler);
    handler.onMouseDownHandler(createThreeMouseEvent("down", handler));
    handler.onMouseUpHandler(createThreeMouseEvent("up", handler));
  };

  const simulateMouseOut = (
    handler: RadioButtonInteractionHandler<unknown>,
  ) => {
    handler.onMouseOutHandler(createThreeMouseEvent("out", handler));
  };

  const simulateMouseOver = (
    handler: RadioButtonInteractionHandler<unknown>,
  ) => {
    handler.onMouseOverHandler(createThreeMouseEvent("over", handler));
  };

  describe("Selection by RadioButtonManager", () => {
    it("should select and deselect a disabled button", () => {
      const { handler, manager, otherHandler } = createManagedTestSetup();
      handler.disable();

      manager.select(handler);
      expect(handler.selection).toBe(true);

      handler.selection = false;
      expect(handler.selection, "Public setter should stay blocked").toBe(true);

      manager.select(otherHandler);
      expect(handler.selection).toBe(false);
    });

    it("should not emit select from the handlers, because only a user operation emits it", () => {
      const { handler, manager, otherHandler } = createManagedTestSetup();
      const spySelect = vi.fn();
      handler.on("select", spySelect);
      otherHandler.on("select", spySelect);

      manager.select(handler);
      manager.select(otherHandler);

      expect(spySelect).not.toHaveBeenCalled();
    });

    it("should restore the hover material when the manager deselects a hovered button", () => {
      const { handler, radioButton, matSet, manager, otherHandler } =
        createManagedTestSetup();
      simulateMouseOver(handler);

      manager.select(handler);
      expect(radioButton.material).toBe(matSet.normalSelect.material);

      manager.select(otherHandler);
      expect(handler.selection).toBe(false);
      expect(handler.isOver).toBe(true);
      expect(radioButton.material).toBe(matSet.over.material);
    });

    it("should apply a materialSet that changes while the button is selected", () => {
      const { handler, radioButton, manager, otherHandler } =
        createManagedTestSetup();
      const newMatSet = getMeshMaterialSet();
      simulateMouseOver(handler);
      manager.select(handler);

      handler.materialSet = newMatSet;
      expect(handler.selection).toBe(true);
      expect(radioButton.material).toBe(newMatSet.normalSelect.material);

      manager.select(otherHandler);
      expect(radioButton.material).toBe(newMatSet.over.material);
    });

    it("should keep the selection when the pointer releases a button that the manager selected during the press", () => {
      const { handler, radioButton, matSet, manager } =
        createManagedTestSetup();
      simulateMouseOver(handler);
      handler.onMouseDownHandler(createThreeMouseEvent("down", handler));
      expect(radioButton.material).toBe(matSet.down.material);

      manager.select(handler);
      expect(radioButton.material).toBe(matSet.normalSelect.material);

      handler.onMouseUpHandler(createThreeMouseEvent("up", handler));
      simulateMouseOut(handler);
      expect(handler.selection).toBe(true);
      expect(radioButton.material).toBe(matSet.normalSelect.material);
    });

    it("should return to the selected material when a selected button is disabled and enabled", () => {
      const { handler, radioButton, matSet, manager } =
        createManagedTestSetup();
      simulateMouseOver(handler);
      manager.select(handler);

      handler.disable();
      expect(handler.selection).toBe(true);
      expect(radioButton.material).toBe(matSet.disable.material);

      handler.enable();
      expect(radioButton.material).toBe(matSet.normalSelect.material);
    });
  });

  describe("Exclusive Selection State Management", () => {
    it("should block public API when isExclusivelySelected is true", () => {
      const { handler } = createTestSetup();

      handler.selection = true;
      expect(handler.selection, "Initial selection should work normally").toBe(
        true,
      );

      handler.isExclusivelySelected = true;

      handler.selection = false;
      expect(
        handler.selection,
        "Public API should be blocked by isExclusivelySelected state",
      ).toBe(true);

      handler.selection = true;
      expect(
        handler.selection,
        "Selection should remain unchanged when exclusively selected",
      ).toBe(true);
    });

    it("should handle combined disable and exclusive selection states", () => {
      const { handler } = createTestSetup();

      handler.disable();
      handler.selection = true;
      expect(handler.selection, "Disabled state should block selection").toBe(
        false,
      );

      handler.enable();
      handler.selection = true;
      expect(handler.selection, "Should work normally when enabled").toBe(true);

      handler.isExclusivelySelected = true;
      handler.selection = false;
      expect(
        handler.selection,
        "Exclusively selected state should block deselection",
      ).toBe(true);
    });

    it("should block mouse interactions when disabled or exclusively selected", () => {
      const { handler } = createTestSetup();
      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      simulateCompleteClick(handler);
      expect(
        selectEventSpy,
        "Should respond to interactions initially",
      ).toHaveBeenCalledTimes(1);
      expect(
        handler.selection,
        "Should be selected after initial interaction",
      ).toBe(true);

      selectEventSpy.mockClear();
      handler.selection = false;
      simulateMouseOut(handler);

      handler.disable();
      simulateCompleteClick(handler);
      expect(
        selectEventSpy,
        "Should not respond to interactions when disabled",
      ).not.toHaveBeenCalled();
      expect(
        handler.selection,
        "Selection should remain unchanged when disabled",
      ).toBe(false);

      handler.enable();
      simulateCompleteClick(handler);
      expect(
        selectEventSpy,
        "Should respond to interactions when re-enabled",
      ).toHaveBeenCalledTimes(1);
      expect(
        handler.selection,
        "Should be selected after re-enable interaction",
      ).toBe(true);

      selectEventSpy.mockClear();
      handler.isExclusivelySelected = true;
      simulateMouseOut(handler);
      simulateCompleteClick(handler);
      expect(
        selectEventSpy,
        "Should not respond to interactions when exclusively selected",
      ).not.toHaveBeenCalled();
      expect(
        handler.selection,
        "Selection should remain unchanged when exclusively selected",
      ).toBe(true);

      handler.disable();
      simulateCompleteClick(handler);
      expect(
        selectEventSpy,
        "Should remain unresponsive with both conditions",
      ).not.toHaveBeenCalled();

      handler.enable();
      simulateCompleteClick(handler);
      expect(
        selectEventSpy,
        "Should still be unresponsive with only exclusive state",
      ).not.toHaveBeenCalled();

      handler.isExclusivelySelected = false;
      simulateCompleteClick(handler);
      expect(
        selectEventSpy,
        "Should be responsive when both conditions removed",
      ).toHaveBeenCalled();
    });
  });

  describe("Event Emission Differential Behavior", () => {
    it("should emit events normally when using onMouseClick (user interaction)", () => {
      const { handler } = createTestSetup();
      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      handler.onMouseClick();
      expect(
        selectEventSpy,
        "User click should emit select event",
      ).toHaveBeenCalledTimes(1);
      expect(
        selectEventSpy,
        "Event should indicate selected state",
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "select",
          isSelected: true,
          interactionHandler: handler,
        }),
      );

      selectEventSpy.mockClear();
      handler.onMouseClick();
      expect(
        selectEventSpy,
        "Second click should emit deselection event",
      ).toHaveBeenCalledTimes(1);
      expect(
        selectEventSpy,
        "Event should indicate deselected state",
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "select",
          isSelected: false,
          interactionHandler: handler,
        }),
      );
    });

    it("should produce identical results for onMouseClick and full mouse flow", () => {
      const { handler } = createTestSetup();
      const selectEventSpy = vi.fn();
      handler.on("select", selectEventSpy);

      handler.onMouseClick();
      const directCallResult = {
        selection: handler.selection,
        eventCount: selectEventSpy.mock.calls.length,
      };

      handler.selection = false;
      selectEventSpy.mockClear();

      simulateCompleteClick(handler);
      const mouseFlowResult = {
        selection: handler.selection,
        eventCount: selectEventSpy.mock.calls.length,
      };

      expect(
        directCallResult,
        "onMouseClick() and mouse event flow should produce identical results when active",
      ).toEqual(mouseFlowResult);
    });
  });

  describe("checkActivity() Base Class Invariant Preservation", () => {
    let handler: RadioButtonInteractionHandler<unknown>;
    let eventSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      ({ handler } = createTestSetup());
      eventSpy = vi.fn();
      handler.on("over", eventSpy);
    });

    describe("Individual State Controls", () => {
      it("should respect frozen state", () => {
        handler.frozen = true;
        simulateMouseOver(handler);
        expect(eventSpy, "Should NOT emit when frozen").toHaveBeenCalledTimes(
          0,
        );

        // Clean up hover state before unfreezing
        simulateMouseOut(handler);
        handler.frozen = false;
        simulateMouseOver(handler);
        expect(eventSpy, "Should emit after unfreezing").toHaveBeenCalledTimes(
          1,
        );
      });

      it("should respect exclusively selected state", () => {
        handler.isExclusivelySelected = true;
        simulateMouseOver(handler);
        expect(
          eventSpy,
          "Should NOT emit when exclusively selected",
        ).toHaveBeenCalledTimes(0);

        // Clean up hover state before testing deselection
        simulateMouseOut(handler);
        handler.isExclusivelySelected = false;
        simulateMouseOver(handler);
        expect(eventSpy, "Should emit after deselection").toHaveBeenCalledTimes(
          1,
        );
      });

      it("should respect disabled state from base class", () => {
        handler.disable();
        simulateMouseOver(handler);
        expect(eventSpy, "Should NOT emit when disabled").toHaveBeenCalledTimes(
          0,
        );

        // Clean up hover state before testing re-enable
        simulateMouseOut(handler);
        handler.enable();
        simulateMouseOver(handler);
        expect(eventSpy, "Should emit after re-enabling").toHaveBeenCalledTimes(
          1,
        );
      });
    });

    describe("State Combination Logic", () => {
      it("should block interactions when frozen regardless of exclusive selection state", () => {
        handler.frozen = true;
        handler.isExclusivelySelected = false;
        simulateMouseOver(handler);
        expect(
          eventSpy,
          "Should NOT emit when frozen (even if not exclusively selected)",
        ).toHaveBeenCalledTimes(0);

        handler.isExclusivelySelected = true;
        simulateMouseOver(handler);
        expect(
          eventSpy,
          "Should NOT emit when both frozen and exclusively selected",
        ).toHaveBeenCalledTimes(0);
      });

      it("should allow interactions only when both frozen=false and exclusively selected=false", () => {
        handler.frozen = true;
        handler.isExclusivelySelected = true;
        simulateMouseOver(handler);
        expect(
          eventSpy,
          "Should NOT emit when both blocking conditions are active",
        ).toHaveBeenCalledTimes(0);

        handler.frozen = false;
        simulateMouseOver(handler);
        expect(
          eventSpy,
          "Should still be blocked by exclusively selected",
        ).toHaveBeenCalledTimes(0);

        // Clean up hover state before testing final state
        simulateMouseOut(handler);
        handler.isExclusivelySelected = false;
        simulateMouseOver(handler);
        expect(
          eventSpy,
          "Should emit when both conditions are cleared",
        ).toHaveBeenCalledTimes(1);
      });
    });
  });
});
