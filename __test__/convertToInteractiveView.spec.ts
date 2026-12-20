import { BoxGeometry, Mesh, MeshBasicMaterial } from "three";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ButtonInteractionHandler,
  CheckBoxInteractionHandler,
  convertToCheckboxMesh,
  convertToClickableMesh,
  convertToRadioButtonMesh,
  type IClickableObject3D,
  RadioButtonInteractionHandler,
} from "../src/index.js";

// Suppress console.warn output during tests while still allowing spy verification
const _globalWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

describe("convertToInteractiveView", () => {
  beforeEach(() => {
    _globalWarnSpy.mockClear();
  });

  afterAll(() => {
    _globalWarnSpy.mockRestore();
  });

  function expectInteractiveView<T>(
    interactiveView: T & IClickableObject3D<unknown>,
    originalView: T,
    // biome-ignore lint/suspicious/noExplicitAny: Constructor type is needed
    handlerClass: new (...args: any[]) => any,
  ) {
    expect(
      interactiveView,
      "Converted object should be same reference as original",
    ).toBe(originalView);
    expect(
      interactiveView.interactionHandler,
      "InteractionHandler should be defined after conversion",
    ).toBeDefined();
    expect(
      interactiveView.interactionHandler instanceof handlerClass,
      `InteractionHandler should be instance of ${handlerClass.name}`,
    ).toBe(true);
  }

  it("should convert existing Mesh to ClickableMesh with ButtonInteractionHandler", () => {
    const mesh = new Mesh();
    const clickableMesh = convertToClickableMesh(mesh);

    expectInteractiveView(clickableMesh, mesh, ButtonInteractionHandler);
  });

  it("should convert existing Mesh to CheckBoxMesh with CheckBoxInteractionHandler", () => {
    const mesh = new Mesh();
    const checkboxMesh = convertToCheckboxMesh(mesh);

    expectInteractiveView(checkboxMesh, mesh, CheckBoxInteractionHandler);
  });

  it("should convert existing Mesh to RadioButtonMesh with RadioButtonInteractionHandler", () => {
    const mesh = new Mesh();
    const radioButtonMesh = convertToRadioButtonMesh(mesh);

    expectInteractiveView(radioButtonMesh, mesh, RadioButtonInteractionHandler);
  });

  describe("Property preservation", () => {
    it("should preserve all mesh properties across all conversion types", () => {
      const geometry = new BoxGeometry(1, 1, 1);
      const material = new MeshBasicMaterial({ color: 0x00ff00 });
      const baseMesh = new Mesh(geometry, material);
      baseMesh.position.set(10, 20, 30);
      baseMesh.name = "testMesh";
      baseMesh.userData = { customData: "test", id: 123 };

      const clickable = convertToClickableMesh(baseMesh.clone());
      const checkbox = convertToCheckboxMesh(baseMesh.clone());
      const radio = convertToRadioButtonMesh(baseMesh.clone());

      const testCases = [
        { converted: clickable, type: "ClickableMesh" },
        { converted: checkbox, type: "CheckBoxMesh" },
        { converted: radio, type: "RadioButtonMesh" },
      ];

      for (const { converted, type } of testCases) {
        expect(
          converted.geometry,
          `Geometry should be preserved in ${type}`,
        ).toBe(geometry);
        expect(
          converted.material,
          `Material should be preserved in ${type}`,
        ).toBe(material);
        expect(
          converted.position.x,
          `Position X should be preserved in ${type}`,
        ).toBe(10);
        expect(
          converted.position.y,
          `Position Y should be preserved in ${type}`,
        ).toBe(20);
        expect(
          converted.position.z,
          `Position Z should be preserved in ${type}`,
        ).toBe(30);
        expect(converted.name, `Name should be preserved in ${type}`).toBe(
          "testMesh",
        );
        expect(
          converted.userData.customData,
          `UserData should be preserved in ${type}`,
        ).toBe("test");
      }
    });
  });

  describe("Type safety and generics", () => {
    it("should leave the value undefined until the user sets it", () => {
      const clickable = convertToClickableMesh(new Mesh());
      const checkbox = convertToCheckboxMesh(new Mesh());
      const radio = convertToRadioButtonMesh(new Mesh());

      expect(
        clickable.interactionHandler.value,
        "Default value should be undefined for ClickableMesh",
      ).toBeUndefined();
      expect(
        checkbox.interactionHandler.value,
        "Default value should be undefined for CheckBoxMesh",
      ).toBeUndefined();
      expect(
        radio.interactionHandler.value,
        "Default value should be undefined for RadioButtonMesh",
      ).toBeUndefined();
    });
  });

  describe("Handler initialization state", () => {
    it("should initialize all handler types with correct default state", () => {
      const mesh1 = new Mesh();
      const mesh2 = new Mesh();
      const mesh3 = new Mesh();

      const clickable = convertToClickableMesh(mesh1);
      const checkbox = convertToCheckboxMesh(mesh2);
      const radio = convertToRadioButtonMesh(mesh3);

      expect(
        clickable.interactionHandler.view,
        "ClickableMesh handler should reference converted mesh",
      ).toBe(clickable);
      expect(
        checkbox.interactionHandler.view,
        "CheckBoxMesh handler should reference converted mesh",
      ).toBe(checkbox);
      expect(
        radio.interactionHandler.view,
        "RadioButtonMesh handler should reference converted mesh",
      ).toBe(radio);

      expect(
        clickable.interactionHandler.state,
        "ClickableMesh handler should have normal initial state",
      ).toBe("normal");
      expect(
        checkbox.interactionHandler.state,
        "CheckBoxMesh handler should have normal initial state",
      ).toBe("normal");
      expect(
        radio.interactionHandler.state,
        "RadioButtonMesh handler should have normal initial state",
      ).toBe("normal");

      expect(
        checkbox.interactionHandler.selection,
        "CheckBoxMesh initial selection should be false",
      ).toBe(false);
      expect(
        radio.interactionHandler.selection,
        "RadioButtonMesh initial selection should be false",
      ).toBe(false);
    });
  });

  describe("Edge cases and error handling", () => {
    it("should handle meshes without geometry or material", () => {
      expect(
        () => convertToClickableMesh(new Mesh()),
        "Should handle mesh without geometry/material gracefully",
      ).not.toThrow();
      expect(
        () => convertToCheckboxMesh(new Mesh()),
        "Should handle mesh without geometry/material gracefully",
      ).not.toThrow();
      expect(
        () => convertToRadioButtonMesh(new Mesh()),
        "Should handle mesh without geometry/material gracefully",
      ).not.toThrow();
    });

    it("should warn when attempting to convert already interactive objects and return unchanged", () => {
      const mesh = new Mesh();
      const firstConversion = convertToClickableMesh(mesh);
      const originalHandler = firstConversion.interactionHandler;

      const secondConversion = convertToCheckboxMesh(firstConversion);

      expect(
        _globalWarnSpy,
        "Should show warning when converting already interactive object",
      ).toHaveBeenCalledWith(
        expect.stringContaining(
          "WARNING: Cannot convert object that already has an interactionHandler. Returning existing object unchanged. This behavior will throw an Error in a future version. Use CheckBoxMesh constructor",
        ),
      );

      expect(
        secondConversion.interactionHandler,
        "Should return original handler unchanged after warning",
      ).toBe(originalHandler);

      expect(
        secondConversion.interactionHandler instanceof ButtonInteractionHandler,
        "Handler should remain as original ButtonInteractionHandler, not CheckBoxInteractionHandler",
      ).toBe(true);
    });

    it("should warn consistently across all converter functions when attempting re-conversion", () => {
      const mesh1 = new Mesh();
      const mesh2 = new Mesh();
      const mesh3 = new Mesh();

      const clickableMesh = convertToClickableMesh(mesh1);
      const checkboxMesh = convertToCheckboxMesh(mesh2);
      const radioMesh = convertToRadioButtonMesh(mesh3);

      const testCases = [
        {
          converter: convertToClickableMesh,
          input: checkboxMesh,
          type: "convertToClickableMesh",
        },
        {
          converter: convertToCheckboxMesh,
          input: radioMesh,
          type: "convertToCheckboxMesh",
        },
        {
          converter: convertToRadioButtonMesh,
          input: clickableMesh,
          type: "convertToRadioButtonMesh",
        },
      ];

      for (const { converter, input, type } of testCases) {
        const originalHandler = input.interactionHandler;
        _globalWarnSpy.mockClear();

        const result = converter(input);

        expect(
          _globalWarnSpy,
          `${type} should show warning when converting already interactive object`,
        ).toHaveBeenLastCalledWith(
          expect.stringContaining(
            "WARNING: Cannot convert object that already has an interactionHandler. Returning existing object unchanged. This behavior will throw an Error in a future version. Use",
          ),
        );

        expect(
          result.interactionHandler,
          `${type} should return original handler unchanged after warning`,
        ).toBe(originalHandler);
      }
    });

    it("should maintain conversion functionality across different mesh configurations", () => {
      const geometry = new BoxGeometry(1, 1, 1);
      const material = new MeshBasicMaterial({ color: 0x00ff00 });

      const meshConfigs = [
        new Mesh(),
        new Mesh(geometry),
        new Mesh(undefined, material),
        new Mesh(geometry, material),
      ];

      for (const [index, mesh] of meshConfigs.entries()) {
        const converted = convertToClickableMesh(mesh);
        expect(
          converted.interactionHandler,
          `Mesh config ${index} should have handler after conversion`,
        ).toBeDefined();
        expect(
          converted,
          `Mesh config ${index} should maintain reference equality`,
        ).toBe(mesh);
      }
    });
  });
});
