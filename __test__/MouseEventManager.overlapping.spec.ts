import { BoxGeometry, Mesh, MeshBasicMaterial } from "three";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { MouseEventManagerButton } from "./MouseEventManagerButton.js";
import { MouseEventManagerScene } from "./MouseEventManagerScene.js";

// Decorations, HUDs, and overlays in front of a button must not block its operation.
describe("MouseEventManager : Ensure front-facing general Mesh does not obstruct events of InteractiveMesh at the back", () => {
  const halfW = MouseEventManagerScene.W / 2;
  const halfH = MouseEventManagerScene.H / 2;

  const managerScene = new MouseEventManagerScene();
  const btn = new MouseEventManagerButton();
  managerScene.scene.add(btn.button);
  btn.button.name = "overlappedButton";
  btn.button.position.setZ(-10);

  const frontMesh = new Mesh(
    new BoxGeometry(3, 3, 3),
    new MeshBasicMaterial({ color: 0xff0000 }),
  );
  frontMesh.name = "frontMesh";
  managerScene.scene.add(frontMesh);

  beforeEach(() => {
    managerScene.reset();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  test("should allow pointer events to reach interactive objects behind non-interactive meshes", () => {
    btn.checkMaterial(
      "normal",
      "Initial material should be normal - indicates proper initialization/reset",
    );

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", halfW, halfH);
    btn.checkMaterial("over");

    managerScene.interval();
    managerScene.dispatchMouseEvent("pointermove", 0, 0);
    btn.checkMaterial("normal");
  });

  test("should process pointer press interactions through non-interactive geometry occlusion", () => {
    btn.checkMaterial(
      "normal",
      "Initial material should be normal - indicates proper initialization/reset",
    );

    managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
    btn.checkMaterial("down");

    managerScene.dispatchMouseEvent("pointerup", halfW, halfH);
    btn.checkMaterial("normal");
  });

  test("should generate click events for interactive objects despite geometric occlusion by regular meshes", () => {
    const spyClickButton = vi.fn(() => true);

    btn.button.interactionHandler.on("click", spyClickButton);

    managerScene.dispatchMouseEvent("pointerdown", halfW, halfH);
    managerScene.dispatchMouseEvent("pointerup", halfW, halfH);

    expect(spyClickButton).toHaveBeenCalledTimes(1);

    btn.button.interactionHandler.off("click", spyClickButton);
  });
});
