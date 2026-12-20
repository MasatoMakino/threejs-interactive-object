import { RAFTicker } from "@masatomakino/raf-ticker";
import { BoxGeometry, type Camera, PerspectiveCamera, Scene } from "three";
import { ClickableMesh, MouseEventManager } from "../src/index.js";
import { getMeshMaterialSet } from "./Materials.js";
import { createFakePointerEventWithId } from "./PointerEventTestUtil.js";

export type MouseEventManagerConstructorOptions = NonNullable<
  ConstructorParameters<typeof MouseEventManager>[3]
>;

export interface MouseEventManagerSceneOptions
  extends MouseEventManagerConstructorOptions {
  canvasWidth?: number;
  canvasHeight?: number;
}

export interface RaycastingTestEnvironment {
  managerScene: MouseEventManagerScene;
  multiFaceMesh: ClickableMesh;
  halfW: number;
  halfH: number;
}

export class MouseEventManagerScene {
  public scene: Scene;
  public canvas: HTMLCanvasElement;
  public camera: Camera;
  public manager: MouseEventManager;
  private time: number = 0;

  public get currentTime(): number {
    return this.time;
  }

  public static readonly W = 1920;
  public static readonly H = 1080;

  constructor(options?: MouseEventManagerSceneOptions) {
    const canvasWidth = options?.canvasWidth ?? MouseEventManagerScene.W;
    const canvasHeight = options?.canvasHeight ?? MouseEventManagerScene.H;

    const {
      canvasWidth: _,
      canvasHeight: __,
      ...mouseEventManagerOptions
    } = options || {};

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(45, canvasWidth / canvasHeight, 1, 400);
    this.camera.position.set(0, 0, 100);
    this.scene.add(this.camera);

    this.canvas = document.createElement("canvas");
    this.canvas.width = canvasWidth;
    this.canvas.height = canvasHeight;
    this.canvas.style.width = `${canvasWidth}px`;
    this.canvas.style.height = `${canvasHeight}px`;

    document.body.appendChild(this.canvas);
    this.manager = new MouseEventManager(
      this.scene,
      this.camera,
      this.canvas,
      mouseEventManagerOptions,
    );

    this.reset();
  }

  // The default ratio (2.0) passes the throttling interval, so the next event is processed.
  public interval(ratio: number = 2.0): void {
    const delta = this.manager.throttlingTime_ms * ratio;
    this.time += delta;
    RAFTicker.emit("tick", {
      timestamp: this.time,
      delta,
    });
    this.scene.updateMatrixWorld();
  }

  public reset() {
    this.interval();
    this.dispatchMouseEvent("pointermove", 0, 0);
    this.dispatchMouseEvent("pointerup", 0, 0);
    this.time = 0;
  }

  public dispatchMouseEvent(
    type: string,
    x: number,
    y: number,
    pointerId: number = 1,
  ): void {
    const e = createFakePointerEventWithId(
      type,
      {
        clientX: x,
        clientY: y,
        offsetX: x,
        offsetY: y,
      },
      pointerId,
    );
    this.canvas.dispatchEvent(e);
  }

  // Safe to call multiple times.
  public dispose(): void {
    this.manager.dispose();

    if (this.canvas.isConnected) {
      this.canvas.parentNode?.removeChild(this.canvas);
    }
  }
}

export function createRaycastingTestEnvironment(
  options?: MouseEventManagerSceneOptions,
  testEnvironments?: MouseEventManagerScene[],
): RaycastingTestEnvironment {
  const managerScene = new MouseEventManagerScene(options);

  if (testEnvironments) {
    testEnvironments.push(managerScene);
  }

  const multiFaceMesh = new ClickableMesh({
    geo: new BoxGeometry(3, 3, 3),
    material: getMeshMaterialSet(),
  });
  multiFaceMesh.position.set(0, 0, 0);
  managerScene.scene.add(multiFaceMesh);

  const halfW = managerScene.canvas.width / 2;
  const halfH = managerScene.canvas.height / 2;

  return {
    managerScene,
    multiFaceMesh,
    halfW,
    halfH,
  };
}
