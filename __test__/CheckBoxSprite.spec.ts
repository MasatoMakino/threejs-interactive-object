import type { SpriteMaterial } from "three";
import { describe, expect, test } from "vitest";
import { CheckBoxSprite } from "../src/index.js";
import { getSpriteMaterialSet } from "./Materials.js";

const initButton = (value: string): CheckBoxSprite => {
  const button = new CheckBoxSprite(getSpriteMaterialSet());
  button.interactionHandler.value = value;
  return button;
};

describe("CheckBoxSprite", () => {
  test("should initialize with default selection state false", () => {
    const btn = initButton("button01");
    expect(btn.interactionHandler.selection).toBe(false);
  });

  test("should update sprite material opacity during selection state changes", () => {
    const btn = initButton("button01");
    const materialSet = getSpriteMaterialSet();
    const initialOpacity = btn.material.opacity;
    const expectedSelectedOpacity = (
      materialSet.normalSelect.material as SpriteMaterial
    ).opacity;

    btn.interactionHandler.selection = true;
    expect(btn.material.opacity).toBe(expectedSelectedOpacity);

    btn.interactionHandler.selection = false;
    expect(btn.material.opacity).toBe(initialOpacity);
  });
});
