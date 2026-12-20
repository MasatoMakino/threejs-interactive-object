import { BoxGeometry } from "three";
import { describe, expect, test } from "vitest";
import { CheckBoxMesh } from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";
import { changeMaterialState } from "./MouseControl.js";

const createCheckboxMesh = <T = unknown>(value?: T) => {
  const matSet = getMeshMaterialSet();
  const checkbox = new CheckBoxMesh<T>({
    geo: new BoxGeometry(3, 3, 3),
    material: matSet,
  });
  if (value !== undefined) {
    checkbox.interactionHandler.value = value;
  }
  return { checkbox, matSet };
};

describe("CheckBoxMesh", () => {
  test("should initialize with the normal material and default selection state", () => {
    const { checkbox, matSet } = createCheckboxMesh();

    expect(checkbox.material).toBe(matSet.normal.material);
    expect(checkbox.interactionHandler.selection).toBe(false);
  });

  test("should update mesh material when selection state changes", () => {
    const { checkbox, matSet } = createCheckboxMesh();

    expect(checkbox.material).toBe(matSet.normal.material);

    checkbox.interactionHandler.selection = true;
    expect(checkbox.material).toBe(matSet.normalSelect.material);

    checkbox.interactionHandler.selection = false;
    expect(checkbox.material).toBe(matSet.normal.material);
  });

  test("should update mesh material during interaction states with selection awareness", () => {
    const { checkbox, matSet } = createCheckboxMesh();

    checkbox.interactionHandler.selection = true;
    expect(checkbox.material).toBe(matSet.normalSelect.material);

    changeMaterialState(checkbox, "over", matSet.overSelect);
    expect(checkbox.material).toBe(matSet.overSelect.material);

    changeMaterialState(checkbox, "down", matSet.downSelect);
    expect(checkbox.material).toBe(matSet.downSelect.material);

    changeMaterialState(checkbox, "out", matSet.normalSelect);
    expect(checkbox.material).toBe(matSet.normalSelect.material);
  });
});
