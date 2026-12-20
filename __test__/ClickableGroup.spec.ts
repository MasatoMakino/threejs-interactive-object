import {
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  Sprite,
  SpriteMaterial,
} from "three";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  ClickableGroup,
  ClickableMesh,
  createThreeMouseEvent,
} from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";
import { MouseEventManagerScene } from "./MouseEventManagerScene.js";

describe("ClickableGroup", () => {
  let clickableGroup: ClickableGroup<string>;

  beforeEach(() => {
    clickableGroup = new ClickableGroup<string>();
    clickableGroup.interactionHandler.value = "main-group-value";
    clickableGroup.interactionHandler.enable();
    clickableGroup.interactionHandler.frozen = false;
  });

  test("should emit over and out", () => {
    const spyOver = vi.fn();
    const spyOut = vi.fn();

    clickableGroup.interactionHandler.on("over", spyOver);
    clickableGroup.interactionHandler.on("out", spyOut);

    clickableGroup.interactionHandler.onMouseOverHandler(
      createThreeMouseEvent("over", clickableGroup),
    );
    expect(spyOver).toHaveBeenCalledTimes(1);

    clickableGroup.interactionHandler.onMouseOutHandler(
      createThreeMouseEvent("out", clickableGroup),
    );
    expect(spyOut).toHaveBeenCalledTimes(1);
  });

  test("should handle disable and enable states correctly", () => {
    const overEventSpy = vi.fn();
    clickableGroup.interactionHandler.on("over", overEventSpy);

    clickableGroup.interactionHandler.disable();
    clickableGroup.interactionHandler.onMouseOverHandler(
      createThreeMouseEvent("over", clickableGroup),
    );
    expect(overEventSpy).not.toHaveBeenCalled();

    // Note: Clean up hover state first with out event, then test enable
    clickableGroup.interactionHandler.onMouseOutHandler(
      createThreeMouseEvent("out", clickableGroup),
    );
    clickableGroup.interactionHandler.enable();
    clickableGroup.interactionHandler.onMouseOverHandler(
      createThreeMouseEvent("over", clickableGroup),
    );
    expect(overEventSpy).toHaveBeenCalledTimes(
      1 /* enable() should restore event processing */,
    );
  });

  test("should handle frozen state", () => {
    const frozenTestSpy = vi.fn();
    clickableGroup.interactionHandler.on("over", frozenTestSpy);

    clickableGroup.interactionHandler.frozen = true;
    clickableGroup.interactionHandler.onMouseOverHandler(
      createThreeMouseEvent("over", clickableGroup),
    );
    expect(frozenTestSpy).not.toHaveBeenCalled();

    // Note: Clean up hover state first with out event, then test unfreeze
    clickableGroup.interactionHandler.onMouseOutHandler(
      createThreeMouseEvent("out", clickableGroup),
    );
    clickableGroup.interactionHandler.frozen = false;
    clickableGroup.interactionHandler.onMouseOverHandler(
      createThreeMouseEvent("over", clickableGroup),
    );
    expect(frozenTestSpy).toHaveBeenCalledTimes(
      1 /* frozen=false should restore events */,
    );
  });

  test("should handle switch enable/disable functionality", () => {
    const spyOver = vi.fn();
    clickableGroup.interactionHandler.on("over", spyOver);

    clickableGroup.interactionHandler.switchEnable(false);
    clickableGroup.interactionHandler.onMouseOverHandler(
      createThreeMouseEvent("over", clickableGroup),
    );
    expect(spyOver).not.toHaveBeenCalled();

    // Note: Clean up hover state first with out event, then test enable
    clickableGroup.interactionHandler.onMouseOutHandler(
      createThreeMouseEvent("out", clickableGroup),
    );
    clickableGroup.interactionHandler.switchEnable(true);
    clickableGroup.interactionHandler.onMouseOverHandler(
      createThreeMouseEvent("over", clickableGroup),
    );
    expect(spyOver).toHaveBeenCalledTimes(1);
  });

  test("should handle mouse up events", () => {
    const spyUp = vi.fn();

    clickableGroup.interactionHandler.on("up", spyUp);

    clickableGroup.interactionHandler.onMouseUpHandler(
      createThreeMouseEvent("up", clickableGroup),
    );

    expect(spyUp).toHaveBeenCalledTimes(1);
  });

  test("should handle mouse down and click events", () => {
    const spyDown = vi.fn();
    const spyClick = vi.fn();

    clickableGroup.interactionHandler.on("down", spyDown);
    clickableGroup.interactionHandler.on("click", spyClick);

    clickableGroup.interactionHandler.onMouseDownHandler(
      createThreeMouseEvent("down", clickableGroup),
    );
    expect(spyDown).toHaveBeenCalledTimes(1);

    clickableGroup.interactionHandler.onMouseDownHandler(
      createThreeMouseEvent("down", clickableGroup),
    );
    clickableGroup.interactionHandler.onMouseUpHandler(
      createThreeMouseEvent("up", clickableGroup),
    );
    expect(spyClick).toHaveBeenCalledTimes(1);
  });

  describe("ClickableGroup-specific functionality", () => {
    test("should work without child objects (empty group)", () => {
      expect(clickableGroup.children.length).toBe(0);

      const spyClick = vi.fn();
      clickableGroup.interactionHandler.on("click", spyClick);

      clickableGroup.interactionHandler.onMouseDownHandler(
        createThreeMouseEvent("down", clickableGroup),
      );
      clickableGroup.interactionHandler.onMouseUpHandler(
        createThreeMouseEvent("up", clickableGroup),
      );

      expect(spyClick).toHaveBeenCalledTimes(1);
    });

    test("should not affect child object materials (unlike ClickableMesh)", () => {
      const childMesh = new Mesh(
        new BoxGeometry(1, 1, 1),
        new MeshBasicMaterial({ color: 0xff0000, opacity: 0.8 }),
      );

      const originalOpacity = childMesh.material.opacity;
      clickableGroup.add(childMesh);

      clickableGroup.interactionHandler.onMouseOverHandler(
        createThreeMouseEvent("over", clickableGroup),
      );

      expect(childMesh.material.opacity).toBe(originalOpacity);
      expect(childMesh.material.color.getHex()).toBe(0xff0000);
    });
  });

  describe("Event bubbling integration with MouseEventManager", () => {
    let managerScene: MouseEventManagerScene;
    let parentGroup: ClickableGroup<string>;
    let childMesh: ClickableMesh<string>;

    const halfW = MouseEventManagerScene.W / 2;
    const halfH = MouseEventManagerScene.H / 2;

    beforeEach(() => {
      managerScene = new MouseEventManagerScene();

      parentGroup = new ClickableGroup<string>();
      parentGroup.interactionHandler.value = "parent-group";
      parentGroup.interactionHandler.enable();
      parentGroup.interactionHandler.frozen = false;

      childMesh = new ClickableMesh({
        geo: new BoxGeometry(2, 2, 2),
        material: getMeshMaterialSet(),
      });
      childMesh.interactionHandler.value = "child-mesh";

      parentGroup.add(childMesh);
      managerScene.scene.add(parentGroup);

      managerScene.reset();
    });

    afterEach(() => {
      // Clean up DOM elements to prevent memory leaks in test suite
      if (managerScene.canvas.parentNode) {
        managerScene.canvas.parentNode.removeChild(managerScene.canvas);
      }
      // Reset scene objects to prevent cross-test contamination
      managerScene.scene.clear();
    });

    describe("Basic bubbling behavior", () => {
      test("should bubble click events from child mesh to parent group", () => {
        const spyChild = vi.fn();
        const spyParent = vi.fn();

        childMesh.interactionHandler.on("click", spyChild);
        parentGroup.interactionHandler.on("click", spyParent);

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyChild).toHaveBeenCalledTimes(1);
        expect(spyParent).toHaveBeenCalledTimes(1);
      });

      test("should bubble mouse over/out events through hierarchy", () => {
        const spyChildOver = vi.fn();
        const spyChildOut = vi.fn();
        const spyParentOver = vi.fn();
        const spyParentOut = vi.fn();

        childMesh.interactionHandler.on("over", spyChildOver);
        childMesh.interactionHandler.on("out", spyChildOut);
        parentGroup.interactionHandler.on("over", spyParentOver);
        parentGroup.interactionHandler.on("out", spyParentOut);

        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

        expect(spyChildOver).toHaveBeenCalledTimes(1);
        expect(spyParentOver).toHaveBeenCalledTimes(1);

        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", 0, 0);

        expect(spyChildOut).toHaveBeenCalledTimes(1);
        expect(spyParentOut).toHaveBeenCalledTimes(1);
      });

      test("should respect interactionScannable property in bubbling chain", () => {
        const spyChild = vi.fn();
        const spyParent = vi.fn();

        childMesh.interactionHandler.on("click", spyChild);
        parentGroup.interactionHandler.on("click", spyParent);

        parentGroup.interactionHandler.interactionScannable = false;

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyChild).toHaveBeenCalledTimes(1);
        expect(spyParent).not.toHaveBeenCalled();

        parentGroup.interactionHandler.interactionScannable = true;
        spyChild.mockClear();

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyChild).toHaveBeenCalledTimes(1);
        expect(spyParent).toHaveBeenCalledTimes(1);
      });
    });

    describe("Event value propagation", () => {
      test("should preserve individual handler values during event bubbling", () => {
        const childHandlerValue: string[] = [];
        const parentHandlerValue: string[] = [];

        childMesh.interactionHandler.on("click", () => {
          childHandlerValue.push(childMesh.interactionHandler.value || "");
        });

        parentGroup.interactionHandler.on("click", () => {
          parentHandlerValue.push(parentGroup.interactionHandler.value || "");
        });

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(childHandlerValue).toEqual(["child-mesh"]);
        expect(parentHandlerValue).toEqual(["parent-group"]);

        expect(childMesh.interactionHandler.value).toBe("child-mesh");
        expect(parentGroup.interactionHandler.value).toBe("parent-group");
      });

      test("should trigger events on both child and parent during bubbling", () => {
        let childEventReceived = false;
        let parentEventReceived = false;

        childMesh.interactionHandler.on("click", (event) => {
          childEventReceived = true;
          expect(event.type).toBe("click");
        });

        parentGroup.interactionHandler.on("click", (event) => {
          parentEventReceived = true;
          expect(event.type).toBe("click");
        });

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(childEventReceived).toBe(true);
        expect(parentEventReceived).toBe(true);
      });
    });

    describe("Multi-level hierarchy bubbling", () => {
      test("should bubble events through multiple Group levels", () => {
        const grandParentGroup = new ClickableGroup<string>();
        grandParentGroup.interactionHandler.value = "grandparent-group";

        managerScene.scene.remove(parentGroup);
        grandParentGroup.add(parentGroup);
        managerScene.scene.add(grandParentGroup);

        const spyChild = vi.fn();
        const spyParent = vi.fn();
        const spyGrandParent = vi.fn();

        childMesh.interactionHandler.on("click", spyChild);
        parentGroup.interactionHandler.on("click", spyParent);
        grandParentGroup.interactionHandler.on("click", spyGrandParent);

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyChild).toHaveBeenCalledTimes(1);
        expect(spyParent).toHaveBeenCalledTimes(1);
        expect(spyGrandParent).toHaveBeenCalledTimes(1);
      });

      test("should maintain proper event order in complex hierarchy", () => {
        const grandParentGroup = new ClickableGroup<string>();
        grandParentGroup.interactionHandler.value = "grandparent-group";

        managerScene.scene.remove(parentGroup);
        grandParentGroup.add(parentGroup);
        managerScene.scene.add(grandParentGroup);

        const eventOrder: string[] = [];

        childMesh.interactionHandler.on("click", () => {
          eventOrder.push("child");
        });

        parentGroup.interactionHandler.on("click", () => {
          eventOrder.push("parent");
        });

        grandParentGroup.interactionHandler.on("click", () => {
          eventOrder.push("grandparent");
        });

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(eventOrder).toEqual(["child", "parent", "grandparent"]);
      });
    });

    describe("Material isolation during bubbling", () => {
      test("should not affect child materials during parent group interactions", () => {
        const originalChildMaterial = childMesh.material;
        const childMaterialSet = childMesh.interactionHandler.materialSet;
        if (!childMaterialSet)
          throw new Error("Child material set is undefined");

        expect(childMesh.material).toBe(childMaterialSet.normal.material);

        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

        expect(childMesh.material).toBe(childMaterialSet.over.material);
        expect(childMesh.material).not.toBe(originalChildMaterial);

        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", 0, 0);

        expect(childMesh.material).toBe(childMaterialSet.normal.material);

        const spyParent = vi.fn();
        parentGroup.interactionHandler.on("over", spyParent);

        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

        expect(childMesh.material).toBe(childMaterialSet.over.material);
        expect(spyParent).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("Plain object children as event triggers", () => {
    let managerScene: MouseEventManagerScene;
    let parentGroup: ClickableGroup<string>;
    let plainMesh: Mesh;
    let plainSprite: Sprite;

    const halfW = MouseEventManagerScene.W / 2;
    const halfH = MouseEventManagerScene.H / 2;

    beforeEach(() => {
      managerScene = new MouseEventManagerScene();

      parentGroup = new ClickableGroup<string>();
      parentGroup.interactionHandler.value = "composite-button";
      parentGroup.interactionHandler.enable();
      parentGroup.interactionHandler.frozen = false;

      plainMesh = new Mesh(
        new BoxGeometry(3, 1.5, 0.1),
        new MeshBasicMaterial({ color: 0x444444 }),
      );

      plainSprite = new Sprite(new SpriteMaterial({ color: 0xffffff }));
      plainSprite.position.z = 0.1;

      parentGroup.add(plainMesh);
      parentGroup.add(plainSprite);
      managerScene.scene.add(parentGroup);

      managerScene.reset();
    });

    afterEach(() => {
      if (managerScene.canvas.parentNode) {
        managerScene.canvas.parentNode.removeChild(managerScene.canvas);
      }
      managerScene.scene.clear();
    });

    describe("Basic plain object triggering", () => {
      test("should trigger parent Group events when clicking plain Mesh children", () => {
        const spyParent = vi.fn();
        parentGroup.interactionHandler.on("click", spyParent);

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyParent).toHaveBeenCalledTimes(1);
      });

      test("should trigger parent Group events when clicking plain Sprite children", () => {
        const spyParent = vi.fn();
        parentGroup.interactionHandler.on("click", spyParent);

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyParent).toHaveBeenCalledTimes(1);
      });

      test("should handle multiple plain children as unified trigger area", () => {
        const backgroundMesh = new Mesh(
          new BoxGeometry(4, 2, 0.05),
          new MeshBasicMaterial({ color: 0x333333 }),
        );
        backgroundMesh.position.z = -0.1;

        const iconSprite = new Sprite(new SpriteMaterial({ color: 0x00ff00 }));
        iconSprite.position.set(1, 0, 0.2);
        iconSprite.scale.setScalar(0.5);

        parentGroup.add(backgroundMesh);
        parentGroup.add(iconSprite);

        const spyParent = vi.fn();
        parentGroup.interactionHandler.on("click", spyParent);

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyParent).toHaveBeenCalledTimes(1);
      });
    });

    describe("Plain object material independence", () => {
      test("should not change plain children materials during parent interactions", () => {
        const originalMeshMaterial = plainMesh.material;
        const originalSpriteMaterial = plainSprite.material;

        const spyParent = vi.fn();
        parentGroup.interactionHandler.on("over", spyParent);

        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

        expect(spyParent).toHaveBeenCalledTimes(1);

        expect(plainMesh.material).toBe(originalMeshMaterial);
        expect(plainSprite.material).toBe(originalSpriteMaterial);

        managerScene.interval();
        managerScene.dispatchMouseEvent("pointermove", 0, 0);

        expect(plainMesh.material).toBe(originalMeshMaterial);
        expect(plainSprite.material).toBe(originalSpriteMaterial);
      });

      test("should maintain plain children visual state regardless of interaction state", () => {
        const originalMeshMaterial = plainMesh.material;
        const originalMeshColor = (
          plainMesh.material as MeshBasicMaterial
        ).color.getHex();
        const originalSpriteColor = (
          plainSprite.material as SpriteMaterial
        ).color.getHex();

        parentGroup.interactionHandler.disable();

        expect(plainMesh.material).toBe(originalMeshMaterial);
        expect((plainMesh.material as MeshBasicMaterial).color.getHex()).toBe(
          originalMeshColor,
        );
        expect((plainSprite.material as SpriteMaterial).color.getHex()).toBe(
          originalSpriteColor,
        );

        parentGroup.interactionHandler.enable();

        expect(plainMesh.material).toBe(originalMeshMaterial);
        expect((plainMesh.material as MeshBasicMaterial).color.getHex()).toBe(
          originalMeshColor,
        );
        expect((plainSprite.material as SpriteMaterial).color.getHex()).toBe(
          originalSpriteColor,
        );

        const spyParent = vi.fn();
        parentGroup.interactionHandler.on("click", spyParent);

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyParent).toHaveBeenCalledTimes(1);

        expect(plainMesh.material).toBe(originalMeshMaterial);
        expect((plainSprite.material as SpriteMaterial).color.getHex()).toBe(
          originalSpriteColor,
        );
      });
    });

    describe("Mixed plain and clickable hierarchy", () => {
      test("should handle mixed plain and clickable children correctly", () => {
        const clickableMesh = new ClickableMesh({
          geo: new BoxGeometry(2, 2, 0.1),
          material: getMeshMaterialSet(),
        });
        clickableMesh.interactionHandler.value = "interactive-child";
        // Position in front of plain objects to ensure it gets hit first
        clickableMesh.position.set(0, 0, 0.2);

        parentGroup.add(clickableMesh);

        // Advance timer to avoid MouseEventManager throttling
        managerScene.interval();

        const spyParent = vi.fn();
        const spyClickableChild = vi.fn();

        parentGroup.interactionHandler.on("click", spyParent);
        clickableMesh.interactionHandler.on("click", spyClickableChild);

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyClickableChild).toHaveBeenCalledTimes(1);
        expect(spyParent).toHaveBeenCalledTimes(1);
      });

      test("should simulate realistic UI component with plain decorative elements", () => {
        const backgroundMesh = new Mesh(
          new BoxGeometry(4, 1.2, 0.05),
          new MeshBasicMaterial({ color: 0x2c2c2c }),
        );
        backgroundMesh.position.z = -0.1;

        const iconSprite = new Sprite(new SpriteMaterial({ color: 0x4a90e2 }));
        iconSprite.position.set(-1.2, 0, 0.1);
        iconSprite.scale.setScalar(0.3);

        const labelMesh = new ClickableMesh({
          geo: new BoxGeometry(3, 1, 0.1),
          material: getMeshMaterialSet(),
        });
        labelMesh.interactionHandler.value = "button-label";
        // Position in front of other objects to ensure it gets hit first
        labelMesh.position.set(0, 0, 0.2);

        parentGroup.add(backgroundMesh);
        parentGroup.add(iconSprite);
        parentGroup.add(labelMesh);

        // Advance timer to avoid MouseEventManager throttling
        managerScene.interval();

        const spyGroup = vi.fn();
        const spyLabel = vi.fn();

        parentGroup.interactionHandler.on("click", spyGroup);
        labelMesh.interactionHandler.on("click", spyLabel);

        managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
        managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

        expect(spyGroup).toHaveBeenCalledTimes(1);

        expect(spyLabel).toHaveBeenCalledTimes(1);
      });
    });
  });
});
