import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshNormalMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  TorusKnotGeometry,
  Vector2,
  WebGLRenderer,
} from "three";
import {
  ClickableMesh,
  MouseEventManager,
  StateMaterialSet,
} from "../src/index.ts";

const W = 1280;
const H = 900;

// With these counts, one search with the triangle index takes about 1 ms on a desktop computer.
const DECORATION_COUNT = 15000;
const DECORATIONS_PER_GROUP = 100;
const BUTTON_COUNT = 2000;

const SAMPLE_POINTS = 200;
// The timer of a browser can have a resolution of 0.1 ms, so each sample is an average.
const REPEATS_PER_POINT = 5;

let seed = 1;
const random = () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};

/** Measures the search for the objects under the pointer, without the event handlers and the rendering. */
class MeasuredManager extends MouseEventManager {
  onSearch;

  getIntersects(event) {
    const start = performance.now();
    const intersects = super.getIntersects(event);
    this.onSearch?.(performance.now() - start);
    return intersects;
  }
}

const createKnot = (tubularSegments, radialSegments) =>
  new TorusKnotGeometry(1.6, 0.5, tubularSegments, radialSegments);
const drawnKnot = createKnot(128, 8);
const drawnBox = new BoxGeometry(3, 3, 3);

/** Button shapes by the number of triangles. `drawn` is the shape on the screen, `create` makes the shape for the search. */
const BUTTON_SHAPES = {
  12: { drawn: drawnBox, create: () => drawnBox.clone() },
  2048: { drawn: drawnKnot, create: () => createKnot(128, 8) },
  20480: { drawn: drawnKnot, create: () => createKnot(640, 16) },
  102400: { drawn: drawnKnot, create: () => createKnot(1600, 32) },
};
const DEFAULT_TRIANGLES = "20480";

const place = (object) => {
  object.position.set(
    (random() - 0.5) * 150,
    (random() - 0.5) * 100,
    -random() * 120,
  );
  object.rotation.set(random() * Math.PI, random() * Math.PI, 0);
  object.updateMatrix();
  object.matrixAutoUpdate = false;
};

const addDecorations = (scene) => {
  const geometry = new BoxGeometry(0.6, 0.6, 0.6);
  const material = new MeshBasicMaterial({ color: 0x335577 });
  let group;
  for (let i = 0; i < DECORATION_COUNT; i++) {
    if (i % DECORATIONS_PER_GROUP === 0) {
      group = new Group();
      scene.add(group);
    }
    const mesh = new Mesh(geometry, material);
    place(mesh);
    group.add(mesh);
  }
};

const addButtons = (scene) => {
  const materialSet = new StateMaterialSet({
    normal: new MeshNormalMaterial(),
    over: new MeshBasicMaterial({ color: 0xffff00 }),
    down: new MeshBasicMaterial({ color: 0xff3300 }),
  });
  const buttons = [];
  for (let i = 0; i < BUTTON_COUNT; i++) {
    const button = new ClickableMesh({ geo: drawnKnot, material: materialSet });
    place(button);
    scene.add(button);
    buttons.push(button);
  }
  return buttons;
};

const getStatistics = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b);
  const pick = (ratio) => sorted[Math.floor((sorted.length - 1) * ratio)];
  return { median: pick(0.5), p95: pick(0.95), max: pick(1) };
};

const formatStatistics = ({ median, p95, max }) =>
  `median ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, max ${max.toFixed(2)} ms`;

const createPanel = () => {
  const panel = document.createElement("div");
  Object.assign(panel.style, {
    position: "fixed",
    top: "8px",
    left: "8px",
    padding: "12px",
    background: "rgba(0, 0, 0, 0.8)",
    color: "#fff",
    font: "13px/1.6 monospace",
    whiteSpace: "pre-wrap",
  });
  const options = Object.keys(BUTTON_SHAPES).map(
    (count) =>
      `<option value="${count}">${Number(count).toLocaleString()}</option>`,
  );
  panel.innerHTML = `<div data-id="scene"></div>
<label>Triangles per button <select data-id="triangles">${options.join("")}</select></label>
<label><input type="checkbox" data-id="useTriangleIndex" checked> useTriangleIndex</label>
<label><input type="checkbox" data-id="onlyButtons"> targets: buttons only</label>
<div data-id="live">Move the pointer over the canvas.</div>
<button type="button" data-id="run">Run benchmark</button>
<div data-id="result"></div>`;
  document.body.appendChild(panel);
  const get = (id) => panel.querySelector(`[data-id="${id}"]`);
  get("triangles").value = DEFAULT_TRIANGLES;
  return get;
};

const onDomContentsLoaded = () => {
  const canvas = document.getElementById("webgl-canvas");
  canvas.style.touchAction = "none";
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(new Color(0x000000));
  renderer.setSize(W, H);

  const scene = new Scene();
  const camera = new PerspectiveCamera(45, W / H, 1, 400);
  camera.position.set(0, 0, 100);
  scene.add(camera);
  addDecorations(scene);
  const buttons = addButtons(scene);
  scene.updateMatrixWorld();

  const get = createPanel();
  get("scene").textContent =
    `${DECORATION_COUNT.toLocaleString()} decorations, ${BUTTON_COUNT.toLocaleString()} buttons`;

  const getShape = () => BUTTON_SHAPES[get("triangles").value];
  const setButtonGeometry = (geometry) => {
    for (const button of buttons) button.geometry = geometry;
  };
  // A new geometry has no triangle index, so the first search includes the build.
  const renewSearchGeometry = () => {
    const geometry = getShape().create();
    geometry.computeBoundingSphere();
    setButtonGeometry(geometry);
  };

  // The scene does not move, so a frame is only drawn after a change of a button.
  let isDirty = true;
  const requestRender = () => {
    isDirty = true;
  };
  for (const { interactionHandler } of buttons) {
    for (const type of ["over", "out", "down", "up"]) {
      interactionHandler.on(type, requestRender);
    }
  }
  const render = () => {
    if (isDirty) {
      isDirty = false;
      // The GPU cannot draw 2,000 buttons of 102,400 triangles at an interactive rate.
      const searchGeometry = buttons[0].geometry;
      setButtonGeometry(getShape().drawn);
      renderer.render(scene, camera);
      setButtonGeometry(searchGeometry);
    }
    requestAnimationFrame(render);
  };

  const createManager = (option) =>
    new MeasuredManager(scene, camera, canvas, option);

  let liveManager;
  const startLiveManager = () => {
    liveManager?.dispose();
    liveManager = createManager({
      useTriangleIndex: get("useTriangleIndex").checked,
      ...(get("onlyButtons").checked && { targets: buttons }),
    });
    const samples = [];
    liveManager.onSearch = (time) => {
      samples.push(time);
      if (samples.length > 100) samples.shift();
      get("live").textContent =
        `Last search ${time.toFixed(2)} ms\nLast ${samples.length}: ${formatStatistics(getStatistics(samples))}`;
    };
  };
  get("useTriangleIndex").addEventListener("change", startLiveManager);
  get("onlyButtons").addEventListener("change", startLiveManager);

  const applyTriangles = () => {
    renewSearchGeometry();
    startLiveManager();
    requestRender();
  };
  get("triangles").addEventListener("change", applyTriangles);
  applyTriangles();
  render();

  const points = Array.from({ length: SAMPLE_POINTS }, () => ({
    offsetX: random() * W,
    offsetY: random() * H,
  }));

  const measureManager = (option) => {
    renewSearchGeometry();
    const manager = createManager(option);
    const samples = points.map((point) => {
      const start = performance.now();
      for (let i = 0; i < REPEATS_PER_POINT; i++) manager.getIntersects(point);
      return (performance.now() - start) / REPEATS_PER_POINT;
    });
    manager.dispose();
    return samples;
  };

  const measureThree = () => {
    const raycaster = new Raycaster();
    const pointer = new Vector2();
    return points.map(({ offsetX, offsetY }) => {
      pointer.set((offsetX / W) * 2 - 1, 1 - (offsetY / H) * 2);
      const start = performance.now();
      raycaster.setFromCamera(pointer, camera);
      raycaster.intersectObjects(scene.children);
      return performance.now() - start;
    });
  };

  const cases = [
    ["Three.js Raycaster, all objects", measureThree],
    ["useTriangleIndex: false", () => measureManager({})],
    [
      "useTriangleIndex: true",
      () => measureManager({ useTriangleIndex: true }),
    ],
    [
      "useTriangleIndex: true, targets: buttons only",
      () => measureManager({ useTriangleIndex: true, targets: buttons }),
    ],
  ];

  const waitForPaint = () =>
    new Promise((resolve) =>
      requestAnimationFrame(() => setTimeout(resolve, 0)),
    );

  get("run").addEventListener("click", async () => {
    get("run").disabled = true;
    get("triangles").disabled = true;
    const count = Number(get("triangles").value).toLocaleString();
    get("result").textContent = `${count} triangles per button\n`;
    for (const [label, measure] of cases) {
      await waitForPaint();
      const statistics = getStatistics(measure());
      get("result").textContent +=
        `${label}\n  ${formatStatistics(statistics)}\n`;
    }
    get("run").disabled = false;
    get("triangles").disabled = false;
  });
};

window.onload = onDomContentsLoaded;
