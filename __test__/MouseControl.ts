import { expect, vi } from "vitest";
import {
  type ClickableMesh,
  type ClickableSprite,
  type IClickableObject3D,
  MouseEventManager,
  type StateMaterial,
  type StateMaterialSet,
  type ThreeMouseEventMap,
  ThreeMouseEventUtil,
} from "../src/index.js";

export function clickButton(button: IClickableObject3D<unknown>) {
  button.interactionHandler.onMouseOverHandler(
    ThreeMouseEventUtil.generate("over", button),
  );
  button.interactionHandler.onMouseDownHandler(
    ThreeMouseEventUtil.generate("down", button),
  );
  button.interactionHandler.onMouseUpHandler(
    ThreeMouseEventUtil.generate("up", button),
  );
}

export function changeMaterialState(
  target: ClickableMesh | ClickableSprite,
  type: keyof ThreeMouseEventMap,
  mat: StateMaterial,
): void {
  MouseEventManager.onButtonHandler(target, type);
  expect(target.material).toBe(mat.material);
}

export function testMouseOver(
  target: ClickableMesh | ClickableSprite,
  matSet: StateMaterialSet,
): void {
  changeMaterialState(target, "over", matSet.over);
  changeMaterialState(target, "out", matSet.normal);
  changeMaterialState(target, "over", matSet.over);
  changeMaterialState(target, "out", matSet.normal);
}

export function testDisable(
  target: ClickableMesh | ClickableSprite,
  matSet: StateMaterialSet,
) {
  target.interactionHandler.disable();
  changeMaterialState(target, "over", matSet.disable);
  changeMaterialState(target, "down", matSet.disable);
  changeMaterialState(target, "up", matSet.disable);
  changeMaterialState(target, "out", matSet.disable);

  target.interactionHandler.enable();
  changeMaterialState(target, "over", matSet.over);
  changeMaterialState(target, "out", matSet.normal);
}

export function testFrozen(
  target: ClickableMesh | ClickableSprite,
  matSet: StateMaterialSet,
) {
  changeMaterialState(target, "out", matSet.normal);
  target.interactionHandler.frozen = true;
  changeMaterialState(target, "over", matSet.normal);
  changeMaterialState(target, "down", matSet.normal);
  changeMaterialState(target, "up", matSet.normal);
  changeMaterialState(target, "out", matSet.normal);

  target.interactionHandler.frozen = false;
  changeMaterialState(target, "over", matSet.over);
  changeMaterialState(target, "out", matSet.normal);
}

export function testSwitch(
  target: ClickableMesh | ClickableSprite,
  matSet: StateMaterialSet,
) {
  target.interactionHandler.switchEnable(false);
  expect(target.material).toBe(matSet.disable.material);

  target.interactionHandler.switchEnable(true);
  expect(target.material).toBe(matSet.normal.material);
}

export function testMouseUP(target: ClickableMesh | ClickableSprite) {
  const spyUp = vi.fn(() => {});
  const spyClick = vi.fn(() => {});
  target.interactionHandler.on("click", spyClick);
  target.interactionHandler.on("up", spyUp);

  target.interactionHandler.onMouseUpHandler(
    ThreeMouseEventUtil.generate("up", target),
  );
  expect(spyUp).toBeCalled();
  expect(spyClick).not.toBeCalled();
}

export function testClick(target: ClickableMesh | ClickableSprite) {
  const spyClick = vi.fn(() => {});
  target.interactionHandler.on("click", spyClick);
  clickButton(target);
  expect(spyClick).toBeCalled();
}
