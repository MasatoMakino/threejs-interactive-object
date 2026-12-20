import { BoxGeometry } from "three";
import { expect } from "vitest";
import {
  ClickableMesh,
  type ClickableState,
  type StateMaterialSet,
} from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";

export class MouseEventManagerButton {
  public button: ClickableMesh;
  public materialSet: StateMaterialSet;

  constructor() {
    this.materialSet = getMeshMaterialSet();
    this.button = new ClickableMesh({
      geo: new BoxGeometry(3, 3, 3),
      material: this.materialSet,
    });
  }

  public checkMaterial(state: ClickableState, message: string = ""): void {
    const setMat = this.materialSet.getMaterial(
      state,
      state !== "disable",
    ).material;

    expect(this.button.material, message).toBe(setMat);
  }
}
