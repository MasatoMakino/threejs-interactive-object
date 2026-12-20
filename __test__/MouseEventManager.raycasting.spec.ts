import { BoxGeometry, Group, Object3D } from "three";
import { afterAll, describe, expect, test } from "vitest";
import { ClickableMesh, type ClickableState } from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";
import {
  createRaycastingTestEnvironment,
  type MouseEventManagerScene,
  type RaycastingTestEnvironment,
} from "./MouseEventManagerScene.js";

describe("MouseEventManager Raycasting & Intersection Processing", () => {
  const testEnvironments: MouseEventManagerScene[] = [];

  afterAll(() => {
    testEnvironments.forEach((env) => {
      env.dispose();
    });
    testEnvironments.length = 0;
  });

  const checkMeshMaterialState = (
    mesh: ClickableMesh,
    options: {
      expectedState: ClickableState;
      expectedEnable?: boolean;
      message?: string;
    },
  ): void => {
    const {
      expectedState,
      expectedEnable = mesh.interactionHandler.enabled,
      message = "",
    } = options;

    const materialSet = mesh.interactionHandler.materialSet;
    if (!materialSet) {
      throw new Error("materialSet is undefined");
    }

    const expectedMaterial = materialSet.getMaterial(
      expectedState,
      expectedEnable,
    ).material;
    expect(mesh.material, message).toBe(expectedMaterial);
  };

  const createTestEnvironment = (): RaycastingTestEnvironment => {
    return createRaycastingTestEnvironment({}, testEnvironments);
  };

  describe("getIntersects() UUID Filtering", () => {
    test("should filter duplicate intersections for multi-face geometry using UUID", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "over",
        message:
          "Multi-face mesh should receive interaction when ray intersects multiple faces",
      });
    });

    test("should handle empty intersections array gracefully", () => {
      const { managerScene, multiFaceMesh } = createTestEnvironment();

      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "normal",
        message:
          "Initial state should be normal before testing empty intersections",
      });

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", 10, 10);

      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "normal",
        message: "Empty intersections should be handled without errors",
      });

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", 20, 20);
      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "normal",
        message:
          "System should remain stable after processing empty intersections",
      });
    });
  });

  describe("checkIntersects() Z-order Processing", () => {
    test("should process intersections in distance order for proper Z-depth handling", () => {
      const { managerScene, halfW, halfH, multiFaceMesh } =
        createTestEnvironment();

      const frontMesh = new ClickableMesh({
        geo: new BoxGeometry(100, 100, 20),
        material: getMeshMaterialSet(),
      });
      frontMesh.position.set(0, 0, 10); // Closer to camera

      const backMesh = new ClickableMesh({
        geo: new BoxGeometry(100, 100, 20),
        material: getMeshMaterialSet(),
      });
      backMesh.position.set(0, 0, -10); // Further from camera

      managerScene.scene.add(frontMesh);
      managerScene.scene.add(backMesh);

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      checkMeshMaterialState(frontMesh, {
        expectedState: "over",
        message:
          "Nearest objects should be processed first in intersection handling",
      });

      checkMeshMaterialState(backMesh, {
        expectedState: "normal",
        message: "Objects behind nearer objects should not receive interaction",
      });

      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "normal",
        message:
          "Pre-existing mesh behind the front mesh should remain non-interactive due to occlusion",
      });
    });
  });

  describe("checkTarget() Hierarchy Search", () => {
    test("should traverse object hierarchy upward until reaching Scene", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      const intermediateObject = new Object3D();
      const parentGroup = new Group();

      managerScene.scene.remove(multiFaceMesh);
      intermediateObject.add(multiFaceMesh);
      parentGroup.add(intermediateObject);
      managerScene.scene.add(parentGroup);

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "over",
        message:
          "Hierarchy traversal should detect interactive objects through parent chain",
      });
    });

    test("should handle null parent references without errors", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "over",
        message:
          "Null parent references should be handled gracefully during hierarchy search",
      });

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", 10, 10);
      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "normal",
        message:
          "System should remain stable after processing null parent references",
      });
    });
  });

  describe("ViewPortUtil Integration", () => {
    test("should convert pointer coordinates using ViewPortUtil before raycasting", () => {
      const { managerScene, multiFaceMesh, halfW, halfH } =
        createTestEnvironment();

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW, halfH);

      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "over",
        message:
          "Pointer coordinates should be properly converted through ViewPortUtil",
      });

      managerScene.interval();
      managerScene.dispatchMouseEvent("pointermove", halfW + 1, halfH);
      checkMeshMaterialState(multiFaceMesh, {
        expectedState: "over",
        message:
          "Near-center coordinates should be properly converted for intersection detection",
      });
    });
  });
});
