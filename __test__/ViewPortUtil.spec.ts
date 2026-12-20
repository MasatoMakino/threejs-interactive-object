import { Vector2, Vector4 } from "three";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { ViewPortUtil } from "../src/index.js";
import { createFakePointerEventWithId } from "./PointerEventTestUtil.js";

function createPointerMoveEvent(
  coords: {
    offsetX: number;
    offsetY: number;
  },
  pointerId: number = 1,
): PointerEvent {
  return createFakePointerEventWithId("pointermove", coords, pointerId);
}

describe("ViewPortUtil", () => {
  let canvas: HTMLCanvasElement;
  let viewport: Vector4;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    canvas.style.width = "640px";
    canvas.style.height = "480px";
    canvas.style.setProperty("margin", "0");
    canvas.style.setProperty("padding", "0");
    document.body.appendChild(canvas);

    viewport = new Vector4(10, 6, 128, 64);
  });

  afterEach(() => {
    if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  });

  test("converts viewport to rectangle with correct coordinate transformation", () => {
    const rect = ViewPortUtil.convertToRectangle(canvas, viewport);
    expect(rect).toStrictEqual({
      x1: 10,
      x2: 138,
      y1: 410,
      y2: 474,
    });
  });

  test("should return true when pointer is within viewport boundaries", () => {
    const e = createPointerMoveEvent({
      offsetX: 16,
      offsetY: 420,
    });
    expect(ViewPortUtil.isContain(canvas, viewport, e)).toBe(true);
  });

  test("converts pointer coordinates to NDC for full-canvas viewport", () => {
    testPoint(0, 0, -1, 1, canvas, undefined);
    testPoint(16, 420, -0.95, -0.75, canvas, undefined);
    testPoint(640, 480, 1, -1, canvas, undefined);
  });

  test("converts pointer coordinates to NDC relative to specific viewport", () => {
    testPoint(10, 410, -1, 1, canvas, viewport);
    testPoint(16, 420, -0.90625, 0.6875, canvas, viewport);
    testPoint(138, 474, 1, -1, canvas, viewport);
  });

  describe("Boundary conditions and error handling", () => {
    describe("convertToRectangle edge cases", () => {
      test("should handle zero-width and zero-height viewport dimensions", () => {
        const zeroViewport = new Vector4(50, 50, 0, 0);
        const rect = ViewPortUtil.convertToRectangle(canvas, zeroViewport);

        expect(rect).toStrictEqual({
          x1: 50,
          x2: 50,
          y1: 430,
          y2: 430,
        });
      });

      test("should process negative width and height values without throwing", () => {
        const negativeViewport = new Vector4(100, 100, -50, -30);
        const rect = ViewPortUtil.convertToRectangle(canvas, negativeViewport);

        expect(rect).toStrictEqual({
          x1: 100,
          x2: 50,
          y1: 410,
          y2: 380,
        });
      });

      test("should convert viewport coordinates even when exceeding canvas bounds", () => {
        const largeViewport = new Vector4(0, 0, 1000, 800);
        const rect = ViewPortUtil.convertToRectangle(canvas, largeViewport);

        expect(rect).toStrictEqual({
          x1: 0,
          x2: 1000,
          y1: -320,
          y2: 480,
        });
      });

      test("should maintain precision when converting fractional viewport coordinates", () => {
        const fractionalViewport = new Vector4(10.5, 20.3, 100.7, 50.9);
        const rect = ViewPortUtil.convertToRectangle(
          canvas,
          fractionalViewport,
        );

        expect(rect.x1).toBeCloseTo(10.5, 2);
        expect(rect.x2).toBeCloseTo(111.2, 2);
        expect(rect.y1).toBeCloseTo(408.8, 2);
        expect(rect.y2).toBeCloseTo(459.7, 2);
      });
    });

    describe("Viewport containment validation", () => {
      test("should correctly identify points at exact viewport boundary edges", () => {
        const testBoundaries = [
          { x: 10, y: 410, expected: true }, // Top-left corner
          { x: 138, y: 410, expected: true }, // Top-right corner
          { x: 10, y: 474, expected: true }, // Bottom-left corner
          { x: 138, y: 474, expected: true }, // Bottom-right corner
          { x: 9, y: 410, expected: false }, // Just outside left
          { x: 139, y: 410, expected: false }, // Just outside right
          { x: 10, y: 409, expected: false }, // Just outside top
          { x: 10, y: 475, expected: false }, // Just outside bottom
        ];

        testBoundaries.forEach(({ x, y, expected }) => {
          const e = createPointerMoveEvent({
            offsetX: x,
            offsetY: y,
          });
          expect(ViewPortUtil.isContain(canvas, viewport, e)).toBe(expected);
        });
      });

      test("returns true for undefined viewport parameter", () => {
        const e = createPointerMoveEvent({
          offsetX: 100,
          offsetY: 200,
        });

        expect(ViewPortUtil.isContain(canvas, undefined, e)).toBe(true);
      });
    });
  });

  describe("Coordinate transformation accuracy", () => {
    describe("Numerical precision", () => {
      test("should preserve coordinate precision within 10 decimal places for fractional inputs", () => {
        const fractionalCoords = [
          { x: 15.5, y: 420.3, ndcX: -0.9515625, ndcY: -0.75125 },
          { x: 100.123, y: 200.987, ndcX: -0.687115625, ndcY: 0.16255416667 },
          { x: 0.1, y: 479.9, ndcX: -0.9996875, ndcY: -0.99958333333 },
        ];

        fractionalCoords.forEach(({ x, y, ndcX, ndcY }) => {
          const e = createPointerMoveEvent({
            offsetX: x,
            offsetY: y,
          });

          const pos = ViewPortUtil.convertToMousePosition(canvas, e, undefined);

          expect(pos.x).toBeCloseTo(ndcX, 10);
          expect(pos.y).toBeCloseTo(ndcY, 10);
        });
      });
    });

    describe("NDC range validation", () => {
      test("should always produce coordinates within NDC range for canvas boundaries", () => {
        const boundaryPoints = [
          { x: 0, y: 0 },
          { x: 640, y: 0 },
          { x: 0, y: 480 },
          { x: 640, y: 480 },
          { x: 320, y: 240 },
        ];

        boundaryPoints.forEach(({ x, y }) => {
          const e = createPointerMoveEvent({
            offsetX: x,
            offsetY: y,
          });

          const pos = ViewPortUtil.convertToMousePosition(canvas, e, undefined);

          expect(pos.x).toBeGreaterThanOrEqual(-1);
          expect(pos.x).toBeLessThanOrEqual(1);
          expect(pos.y).toBeGreaterThanOrEqual(-1);
          expect(pos.y).toBeLessThanOrEqual(1);
        });
      });

      test("should map viewport corners to exact NDC boundary values (-1 or 1)", () => {
        const cornerTests = [
          { x: 10, y: 410, expectedX: -1, expectedY: 1 }, // Top-left
          { x: 138, y: 410, expectedX: 1, expectedY: 1 }, // Top-right
          { x: 10, y: 474, expectedX: -1, expectedY: -1 }, // Bottom-left
          { x: 138, y: 474, expectedX: 1, expectedY: -1 }, // Bottom-right
        ];

        cornerTests.forEach(({ x, y, expectedX, expectedY }) => {
          const e = createPointerMoveEvent({
            offsetX: x,
            offsetY: y,
          });

          const pos = ViewPortUtil.convertToMousePosition(canvas, e, viewport);
          expect(pos.x).toBeCloseTo(expectedX, 2);
          expect(pos.y).toBeCloseTo(expectedY, 2);
        });
      });

      test("should map viewport center coordinates to NDC origin (0, 0)", () => {
        const centerX = viewport.x + viewport.width / 2; // 10 + 128/2 = 74
        const canvasCenterY =
          canvas.height - (viewport.y + viewport.height / 2); // 480 - (6 + 32) = 442

        const e = createPointerMoveEvent({
          offsetX: centerX,
          offsetY: canvasCenterY,
        });

        const pos = ViewPortUtil.convertToMousePosition(canvas, e, viewport);
        expect(pos.x).toBeCloseTo(0, 2);
        expect(pos.y).toBeCloseTo(0, 2);
      });
    });
  });

  describe("Performance and optimization", () => {
    describe("Vector reuse optimization", () => {
      test("should modify and return the same Vector2 instance when provided", () => {
        const reusableVector = new Vector2(999, 999); // Set initial values to detect reuse
        const e = createPointerMoveEvent({
          offsetX: 74, // Center of viewport (10 + 128/2 = 74)
          offsetY: 442, // Center of viewport (410 + 64/2 = 442)
        });

        const result = ViewPortUtil.convertToMousePosition(
          canvas,
          e,
          viewport,
          reusableVector,
        );

        expect(result).toBe(reusableVector);

        expect(result.x).not.toBe(999);
        expect(result.y).not.toBe(999);

        expect(result.x).toBeCloseTo(0, 2);
        expect(result.y).toBeCloseTo(0, 2);
      });

      test("should create new Vector2 when none provided", () => {
        const e = createPointerMoveEvent({
          offsetX: 74,
          offsetY: 442,
        });

        const result = ViewPortUtil.convertToMousePosition(canvas, e, viewport);

        expect(result.x).toBeCloseTo(0, 2);
        expect(result.y).toBeCloseTo(0, 2);
      });
    });
  });

  describe("Multi-viewport and practical scenarios", () => {
    describe("Multiple viewport configurations", () => {
      test("should process multiple non-overlapping viewports independently", () => {
        const leftViewport = new Vector4(0, 0, 320, 240);
        const rightViewport = new Vector4(320, 0, 320, 240);

        const leftCenterX = leftViewport.width / 2; // 320 / 2 = 160
        const leftCenterY =
          canvas.height - (leftViewport.y + leftViewport.height / 2); // 480 - (0 + 120) = 360

        const leftPoint = createPointerMoveEvent({
          offsetX: leftCenterX,
          offsetY: leftCenterY,
        });

        const leftResult = ViewPortUtil.convertToMousePosition(
          canvas,
          leftPoint,
          leftViewport,
        );
        expect(leftResult.x).toBeCloseTo(0, 2);
        expect(leftResult.y).toBeCloseTo(0, 2);

        const rightCenterX = rightViewport.x + rightViewport.width / 2; // 320 + 160 = 480
        const rightCenterY =
          canvas.height - (rightViewport.y + rightViewport.height / 2); // 480 - (0 + 120) = 360

        const rightPoint = createPointerMoveEvent({
          offsetX: rightCenterX,
          offsetY: rightCenterY,
        });

        const rightResult = ViewPortUtil.convertToMousePosition(
          canvas,
          rightPoint,
          rightViewport,
        );
        expect(rightResult.x).toBeCloseTo(0, 2);
        expect(rightResult.y).toBeCloseTo(0, 2);
      });

      test("should handle overlapping viewport scenarios", () => {
        const mainViewport = new Vector4(0, 0, 400, 300);
        const overlayViewport = new Vector4(100, 50, 200, 150);

        // The canvas y ranges are 180-480 for the main viewport and 280-430 for the overlay
        const testPoint = { offsetX: 150, offsetY: 300 };

        const e1 = createPointerMoveEvent(testPoint);
        const mainResult = ViewPortUtil.convertToMousePosition(
          canvas,
          e1,
          mainViewport,
        );

        const e2 = createPointerMoveEvent(testPoint);
        const overlayResult = ViewPortUtil.convertToMousePosition(
          canvas,
          e2,
          overlayViewport,
        );

        expect(mainResult.x).toBeCloseTo(-0.25, 2);
        expect(mainResult.y).toBeCloseTo(0.2, 2);
        expect(overlayResult.x).toBeCloseTo(-0.5, 2);
        expect(overlayResult.y).toBeCloseTo(0.733, 2);
      });

      test("should handle various aspect ratio viewports", () => {
        const testCases = [
          { name: "Square", viewport: new Vector4(0, 0, 200, 200) },
          { name: "Wide", viewport: new Vector4(0, 200, 400, 100) },
          { name: "Tall", viewport: new Vector4(400, 0, 100, 400) },
          { name: "Ultra-wide", viewport: new Vector4(0, 400, 600, 80) },
        ];

        testCases.forEach(({ viewport: vp }) => {
          const centerX = vp.x + vp.width / 2;
          const centerY = 480 - (vp.y + vp.height / 2);

          const e = createPointerMoveEvent({
            offsetX: centerX,
            offsetY: centerY,
          });

          const result = ViewPortUtil.convertToMousePosition(canvas, e, vp);

          expect(result.x).toBeCloseTo(0, 2);
          expect(result.y).toBeCloseTo(0, 2);
        });
      });
    });

    describe("Demo viewport scenario emulation", () => {
      test("should handle dual-viewport configuration with correct coordinate mapping", () => {
        // Recreate the exact viewport setup from demo_viewport.js
        const scene1Viewport = new Vector4(20, 20, 480, 360);
        const scene2Viewport = new Vector4(480, 360, 520, 480);

        const scene1CenterX = scene1Viewport.x + scene1Viewport.width / 2; // 20 + 240 = 260
        const scene1CenterY =
          canvas.height - (scene1Viewport.y + scene1Viewport.height / 2); // 480 - (20 + 180) = 280

        const scene1Event = createPointerMoveEvent({
          offsetX: scene1CenterX,
          offsetY: scene1CenterY,
        });

        const scene1Result = ViewPortUtil.convertToMousePosition(
          canvas,
          scene1Event,
          scene1Viewport,
        );
        expect(scene1Result.x).toBeCloseTo(0, 2);
        expect(scene1Result.y).toBeCloseTo(0, 2);

        const scene2CenterX = scene2Viewport.x + scene2Viewport.width / 2; // 480 + 260 = 740
        const scene2CenterY =
          canvas.height - (scene2Viewport.y + scene2Viewport.height / 2); // 480 - (360 + 240) = -120

        const scene2Event = createPointerMoveEvent({
          offsetX: scene2CenterX,
          offsetY: scene2CenterY,
        });

        const scene2Result = ViewPortUtil.convertToMousePosition(
          canvas,
          scene2Event,
          scene2Viewport,
        );
        expect(scene2Result.x).toBeCloseTo(0, 2);
        expect(scene2Result.y).toBeCloseTo(0, 2);

        expect(
          ViewPortUtil.isContain(canvas, scene1Viewport, scene1Event),
        ).toBe(true);
        expect(
          ViewPortUtil.isContain(canvas, scene2Viewport, scene2Event),
        ).toBe(true);

        expect(
          ViewPortUtil.isContain(canvas, scene1Viewport, scene2Event),
        ).toBe(false);
        expect(
          ViewPortUtil.isContain(canvas, scene2Viewport, scene1Event),
        ).toBe(false);
      });
    });

    describe("Real-world usage patterns", () => {
      test("should maintain accuracy when testing same point against multiple viewports", () => {
        const viewports = [
          new Vector4(0, 0, 160, 120),
          new Vector4(160, 0, 160, 120),
          new Vector4(320, 0, 160, 120),
          new Vector4(480, 0, 160, 120),
        ];

        const firstViewportCenterX = viewports[0].width / 2; // 160 / 2 = 80
        const firstViewportCenterY =
          canvas.height - (viewports[0].y + viewports[0].height / 2); // 480 - (0 + 60) = 420
        const testPoint = {
          offsetX: firstViewportCenterX,
          offsetY: firstViewportCenterY,
        };

        viewports.forEach((vp, index) => {
          const e = createPointerMoveEvent(testPoint);

          const contained = ViewPortUtil.isContain(canvas, vp, e);
          expect(contained).toBe(index === 0);

          if (index === 0) {
            const result = ViewPortUtil.convertToMousePosition(canvas, e, vp);
            expect(result.x).toBeCloseTo(0, 2);
            expect(result.y).toBeCloseTo(0, 2);
          }
        });
      });
    });
  });

  describe("Cross-browser and device compatibility", () => {
    describe("Canvas styling variations", () => {
      test("should use CSS dimensions when canvas pixel size differs from display size", () => {
        const mismatchCanvas = document.createElement("canvas");
        mismatchCanvas.width = 800; // Canvas pixel dimensions
        mismatchCanvas.height = 600;
        mismatchCanvas.style.width = "400px"; // CSS display dimensions (different!)
        mismatchCanvas.style.height = "300px";
        document.body.appendChild(mismatchCanvas);

        try {
          const vp = new Vector4(0, 0, 200, 150); // Half of CSS dimensions
          const vpCenterX = vp.width / 2; // 200 / 2 = 100
          const vpCenterY = 300 - (vp.y + vp.height / 2); // 300 - (0 + 75) = 225

          const centerEvent = createPointerMoveEvent({
            offsetX: vpCenterX,
            offsetY: vpCenterY,
          });

          const result = ViewPortUtil.convertToMousePosition(
            mismatchCanvas,
            centerEvent,
            vp,
          );

          expect(result.x).toBeCloseTo(0, 2);
          expect(result.y).toBeCloseTo(0, 2);
        } finally {
          document.body.removeChild(mismatchCanvas);
        }
      });
    });

    describe("High-DPI and device scaling", () => {
      test("should produce identical results regardless of devicePixelRatio value", () => {
        const originalRatio = window.devicePixelRatio;
        const testCoords = { offsetX: 74, offsetY: 442 };

        const setDevicePixelRatio = (ratio: number) => {
          Object.defineProperty(window, "devicePixelRatio", {
            writable: true,
            configurable: true,
            value: ratio,
          });
        };

        try {
          const dpiScenarios = [
            { dpi: 1.0, name: "Standard DPI" },
            { dpi: 1.25, name: "Windows 125% scaling" },
            { dpi: 2.0, name: "Retina/HiDPI 200%" },
            { dpi: 3.0, name: "Mobile high DPI" },
          ];

          const results: Array<{ name: string; result: Vector2 }> = [];

          dpiScenarios.forEach(({ dpi, name }) => {
            setDevicePixelRatio(dpi);
            const e = createPointerMoveEvent(testCoords);
            const result = ViewPortUtil.convertToMousePosition(
              canvas,
              e,
              viewport,
            );
            results.push({ name, result: result.clone() });
          });

          const baseResult = results[0].result;
          results.slice(1).forEach(({ result }) => {
            expect(result.x).toBeCloseTo(baseResult.x, 10);
            expect(result.y).toBeCloseTo(baseResult.y, 10);
          });
        } finally {
          setDevicePixelRatio(originalRatio);
        }
      });
    });

    describe("Touch and pointer device compatibility", () => {
      test("should handle different pointer types consistently", () => {
        const testCoords = { offsetX: 74, offsetY: 442 };

        const touchEvent = {
          ...testCoords,
          pointerId: 1,
          pointerType: "touch",
        } as PointerEvent;

        const mouseEvent = createPointerMoveEvent(testCoords);

        const touchResult = ViewPortUtil.convertToMousePosition(
          canvas,
          touchEvent,
          viewport,
        );
        const mouseResult = ViewPortUtil.convertToMousePosition(
          canvas,
          mouseEvent,
          viewport,
        );

        expect(touchResult.x).toBeCloseTo(mouseResult.x, 10);
        expect(touchResult.y).toBeCloseTo(mouseResult.y, 10);
      });
    });
  });
});

function testPoint(
  offsetX: number,
  offsetY: number,
  resultX: number,
  resultY: number,
  canvas: HTMLCanvasElement,
  viewport?: Vector4,
): void {
  const e = createPointerMoveEvent({
    offsetX,
    offsetY,
  });
  const pos = ViewPortUtil.convertToMousePosition(
    canvas,
    e,
    viewport,
    undefined,
  );
  expect(pos).toEqual(new Vector2(resultX, resultY));
}
