import {
  BoxGeometry,
  Group,
  LOD,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Raycaster,
  SphereGeometry,
  SpriteMaterial,
  Vector2,
} from "three";
import { afterAll, describe, expect, test, vi } from "vitest";
import {
  ClickableGroup,
  ClickableMesh,
  ClickableSprite,
  type ClickableState,
  StateMaterialSet,
} from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";
import {
  createRaycastingTestEnvironment,
  MouseEventManagerScene,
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

  describe("Intersections of a single object", () => {
    test("should hover a mesh when the ray hits several of its faces", () => {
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

  // The manager skips the raycast of objects that cannot lead to an interactive object.
  describe("Objects that must stay in the raycast", () => {
    const createScene = (targets: Object3D[]) => {
      const managerScene = new MouseEventManagerScene({
        targets,
        recursive: false,
      });
      testEnvironments.push(managerScene);
      return managerScene;
    };
    const hoverCenter = (managerScene: MouseEventManagerScene) => {
      managerScene.interval();
      managerScene.dispatchMouseEvent(
        "pointermove",
        managerScene.canvas.width / 2,
        managerScene.canvas.height / 2,
      );
    };

    test("should hover an interactive ancestor that is not a target itself", () => {
      const plainMesh = new Mesh(
        new BoxGeometry(3, 3, 3),
        new MeshBasicMaterial(),
      );
      const interactiveGroup = new ClickableGroup();
      interactiveGroup.add(new Group().add(plainMesh));

      const managerScene = createScene([plainMesh]);
      managerScene.scene.add(interactiveGroup);
      hoverCenter(managerScene);

      expect(interactiveGroup.interactionHandler.isOver).toBe(true);
    });

    test("should hover an interactive level that only its LOD parent reports", () => {
      const level = new ClickableMesh({
        geo: new BoxGeometry(3, 3, 3),
        material: getMeshMaterialSet(),
      });
      const lod = new LOD();
      lod.addLevel(level, 0);

      const managerScene = createScene([lod]);
      managerScene.scene.add(lod);
      hoverCenter(managerScene);

      expect(level.interactionHandler.isOver).toBe(true);
    });

    // Three.js leaves the camera scale out of matrixWorldInverse, which moves sprites on the screen.
    test.each([1, 2])(
      "should hover a sprite exactly where Three.js hits it with a camera scale of %d",
      (cameraScale) => {
        const sprite = new ClickableSprite(
          new StateMaterialSet({ normal: new SpriteMaterial() }),
        );
        sprite.position.set(10, 5, 0);
        sprite.scale.set(20, 10, 1);
        sprite.center.set(0, 1);

        const managerScene = createScene([sprite]);
        managerScene.scene.add(sprite);
        managerScene.camera.scale.setScalar(cameraScale);
        managerScene.interval();

        const { canvas, camera } = managerScene;
        const raycaster = new Raycaster();
        const steps = 20;
        let hitCount = 0;
        for (let i = 0; i < steps * steps; i++) {
          const x = ((i % steps) + 0.5) / steps;
          const y = (Math.floor(i / steps) + 0.5) / steps;
          raycaster.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
          const isHit = raycaster.intersectObject(sprite).length > 0;
          if (isHit) hitCount++;

          managerScene.interval();
          managerScene.dispatchMouseEvent(
            "pointermove",
            x * canvas.width,
            y * canvas.height,
          );
          expect(sprite.interactionHandler.isOver, `at ${x}, ${y}`).toBe(isHit);
        }
        expect(hitCount).toBeGreaterThan(0);
      },
    );

    test("should hover the first added object when two hits have the same distance", () => {
      const createWall = (size: number) =>
        new ClickableMesh({
          geo: new BoxGeometry(size, size, 3),
          material: getMeshMaterialSet(),
        });
      // The larger bounding sphere of the second wall starts closer to the camera.
      const first = createWall(3);
      const second = createWall(30);

      const managerScene = createScene([first, second]);
      managerScene.scene.add(first, second);
      hoverCenter(managerScene);

      expect(first.interactionHandler.isOver).toBe(true);
      expect(second.interactionHandler.isOver).toBe(false);
    });

    test("should hover a farther object after the nearer one leaves the ray", () => {
      const createButton = (z: number) => {
        const button = new ClickableMesh({
          geo: new BoxGeometry(3, 3, 3),
          material: getMeshMaterialSet(),
        });
        button.position.setZ(z);
        return button;
      };
      const near = createButton(10);
      const far = createButton(-10);

      const managerScene = createScene([near, far]);
      managerScene.scene.add(near, far);
      hoverCenter(managerScene);
      expect(near.interactionHandler.isOver).toBe(true);
      expect(far.interactionHandler.isOver).toBe(false);

      near.position.setX(50);
      hoverCenter(managerScene);
      expect(near.interactionHandler.isOver).toBe(false);
      expect(far.interactionHandler.isOver).toBe(true);
    });
  });

  describe("Coexistence with other raycasters", () => {
    const createButton = () =>
      new ClickableMesh({
        geo: new SphereGeometry(3, 16, 16),
        material: getMeshMaterialSet(),
      });
    const createHoveredScene = (
      button: ClickableMesh,
      useTriangleIndex: boolean,
      offsetX = 0,
    ) => {
      const managerScene = new MouseEventManagerScene({ useTriangleIndex });
      testEnvironments.push(managerScene);
      managerScene.scene.add(button);
      managerScene.interval();
      managerScene.dispatchMouseEvent(
        "pointermove",
        managerScene.canvas.width / 2 + offsetX,
        managerScene.canvas.height / 2,
      );
    };

    test.each([false, true])(
      "should not depend on a library that replaces Mesh.prototype.raycast (useTriangleIndex: %s)",
      (useTriangleIndex) => {
        const replacement = vi
          .spyOn(Mesh.prototype, "raycast")
          .mockImplementation(() => {});
        try {
          const button = createButton();
          createHoveredScene(button, useTriangleIndex);

          expect(button.interactionHandler.isOver).toBe(true);
          expect(replacement).not.toHaveBeenCalled();
        } finally {
          replacement.mockRestore();
        }
      },
    );

    test.each([false, true])(
      "should respect the custom hit area of a single object (useTriangleIndex: %s)",
      (useTriangleIndex) => {
        const button = createButton();
        button.raycast = (_, intersects) => {
          intersects.push({
            distance: 1,
            point: button.position,
            object: button,
          });
        };
        createHoveredScene(button, useTriangleIndex, 500);

        expect(button.interactionHandler.isOver).toBe(true);
      },
    );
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
