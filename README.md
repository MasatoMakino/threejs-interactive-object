# threejs-interactive-object

Pointer interactive objects for three.js

[![npm version](https://img.shields.io/npm/v/@masatomakino/threejs-interactive-object.svg?style=flat)](https://www.npmjs.com/package/@masatomakino/threejs-interactive-object)
[![MIT License](http://img.shields.io/badge/license-MIT-blue.svg?style=flat)](LICENSE)
[![CI](https://github.com/MasatoMakino/threejs-interactive-object/actions/workflows/ci.yml/badge.svg)](https://github.com/MasatoMakino/threejs-interactive-object/actions/workflows/ci.yml)

## Overview

This library provides interactive objects for Three.js applications, removing the need for manual Raycaster implementation. Three.js focuses on 3D rendering and leaves interactive object implementation to developers. To create interactive objects, developers typically need to control Raycaster directly to identify pointer events and match them with display objects.

This module enables the creation of interactive objects by simply specifying an Object3D and a material set that corresponds to pointer events. The library handles Raycaster control, event management, and state transitions automatically.

## Features

### Interactive Object Types

- `ClickableMesh` / `ClickableSprite` - Simple button functionality responding to taps and clicks
- `CheckBoxMesh` / `CheckBoxSprite` - Toggle objects with individual selection states
- `RadioButtonMesh` / `RadioButtonSprite` - Mutually exclusive selection within groups
- `ClickableGroup` - Container class for monitoring child object interactions

### State-based Material Management

`StateMaterialSet` provides comprehensive material management for interactive states:

- **Seven interaction states**: normal, over, down, disable, normalSelect, overSelect, downSelect
- **Automatic state switching**: Materials change automatically based on pointer interactions
- **Fallback support**: Unspecified states automatically use normal material
- **Unified opacity control**: Global opacity adjustment across all state materials
- **Multi-material support**: Handles both single materials and material arrays

### Performance Optimization

The library offers two search modes for performance optimization:

- **Auto-detection mode**: Searches all Object3D instances in the scene (easier management)
- **Registration mode**: Searches only user-registered objects (optimized performance for fixed UI elements)

### Cross-platform Support

- Works on any platform where Three.js operates
- Supports desktop browsers and mobile touch devices
- Single-touch interaction support (multi-touch and gestures are currently not supported)

## Demo

[Demo Page](https://masatomakino.github.io/threejs-interactive-object/demo/)

## Getting Started

### Installation

```bash
npm install @masatomakino/threejs-interactive-object --save-dev
```

This library is bundled into your application at build time through module bundlers like webpack, Rollup, or Vite. Use `--save-dev` since it's processed during development, not loaded at runtime.

### Basic Usage

This library provides interactive objects for Three.js applications without requiring manual Raycaster implementation. Here's how to create your first interactive button:

#### 1. Import Required Classes

```typescript
import {
  MouseEventManager,
  ClickableMesh,
  StateMaterialSet,
  ThreeMouseEvent,
} from "@masatomakino/threejs-interactive-object";
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  BoxGeometry,
  MeshBasicMaterial,
} from "three";
```

#### 2. Initialize MouseEventManager

The `MouseEventManager` serves as the central event dispatcher that handles pointer interactions through raycasting. Initialize it before creating any interactive objects:

```typescript
// Set up your Three.js scene
const scene = new Scene();
const camera = new PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);
const renderer = new WebGLRenderer();
const canvas = renderer.domElement;

// Create the interaction manager
const mouseManager = new MouseEventManager(scene, camera, canvas);
```

#### 3. Create Interactive Materials

Use `StateMaterialSet` to define visual states for different interaction phases:

```typescript
const materials = new StateMaterialSet({
  normal: new MeshBasicMaterial({ color: 0x0000ff, transparent: true }), // Default state
  over: new MeshBasicMaterial({ color: 0x00ff00, transparent: true }), // Hover state
  down: new MeshBasicMaterial({ color: 0xff0000, transparent: true }), // Pressed state
  disable: new MeshBasicMaterial({ color: 0x666666, transparent: true }), // Disabled state
});
```

#### 4. Create Interactive Objects

```typescript
// Create a basic clickable button
const button = new ClickableMesh({
  geo: new BoxGeometry(2, 1, 0.5),
  material: materials,
});

// Add to scene
scene.add(button);

// Handle click events
button.interactionHandler.on("click", (event: ThreeMouseEvent) => {
  console.log("Button clicked!", event);
});
```

### Interactive Object Types

#### ClickableMesh - Basic Button

For simple button functionality with click, hover, and press states:

```typescript
const clickButton = new ClickableMesh({
  geo: new BoxGeometry(2, 1, 0.5),
  material: materials,
});

clickButton.interactionHandler.value = "save-button";
clickButton.interactionHandler.on("click", (e) => {
  console.log(`Clicked: ${e.target.interactionHandler.value}`);
});
```

#### CheckBoxMesh - Toggle Selection

For checkbox-like behavior with selection states:

```typescript
const checkboxMaterials = new StateMaterialSet({
  normal: new MeshBasicMaterial({ color: 0x888888 }),
  over: new MeshBasicMaterial({ color: 0xaaaaaa }),
  normalSelect: new MeshBasicMaterial({ color: 0x0088ff }), // Selected normal state
  overSelect: new MeshBasicMaterial({ color: 0x00aaff }), // Selected hover state
});

const checkbox = new CheckBoxMesh({
  geo: new BoxGeometry(1, 1, 1),
  material: checkboxMaterials,
});

checkbox.interactionHandler.on("select", (e) => {
  console.log(`Checkbox selected: ${e.target.interactionHandler.selection}`);
});
```

#### RadioButtonMesh - Exclusive Selection

For radio button groups with mutual exclusion:

```typescript
import { RadioButtonManager } from "@masatomakino/threejs-interactive-object";

// Create multiple radio buttons
const option1 = new RadioButtonMesh({
  geo: new BoxGeometry(1, 1, 1),
  material: checkboxMaterials, // Same materials as checkbox
});
option1.interactionHandler.value = "option-1";

const option2 = new RadioButtonMesh({
  geo: new BoxGeometry(1, 1, 1),
  material: checkboxMaterials,
});
option2.interactionHandler.value = "option-2";

// Manage exclusive selection
const radioGroup = new RadioButtonManager([option1, option2]);
```

### Converting Existing Objects

Transform existing Three.js meshes into interactive objects without reconstruction:

```typescript
import { convertToClickableMesh } from "@masatomakino/threejs-interactive-object";
import { Mesh } from "three";

// Convert existing mesh to clickable
const existingMesh = new Mesh(geometry, material);
const interactiveMesh = convertToClickableMesh<string>(existingMesh);

// Add interaction behavior
interactiveMesh.interactionHandler.value = "converted-button";
interactiveMesh.interactionHandler.on("click", (e) => {
  console.log("Converted mesh clicked!");
});

// Useful for 3D model files
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
loader.load("model.gltf", (gltf) => {
  const mesh = gltf.scene.children[0] as Mesh;
  const clickableMesh = convertToClickableMesh(mesh);

  clickableMesh.interactionHandler.on("click", (e) => {
    console.log("Loaded model clicked!");
  });
});
```

### Performance Optimization

For applications with many interactive objects, optimize performance using target filtering:

```typescript
// Register specific objects for interaction testing
const optimizedManager = new MouseEventManager(scene, camera, canvas, {
  throttlingTime_ms: 16, // Higher frequency for responsive interactions
  recursive: false, // Disable hierarchy search
  targets: [button1, button2], // Limit to specific objects
});
```

#### Triangle index for meshes with many triangles

By default, the manager tests every triangle of an interactive mesh under the pointer. For meshes with thousands of triangles, turn on the triangle index:

```typescript
const indexedManager = new MouseEventManager(scene, camera, canvas, {
  useTriangleIndex: true, // Default: false
});
```

The index finds the hit triangle without a test of all triangles. It applies to meshes with 128 triangles or more, and it has these costs:

- Initialization: The first pointer event whose ray reaches the bounding sphere of a geometry builds the index of this geometry. The build blocks the main thread and takes longer than one test without the index. In a measurement, the build took about 45 ms for 100,000 triangles.
- Memory: The index stays in memory as long as the geometry. Meshes that share a geometry share its index.
- Regeneration: The index depends on the vertices, so some changes require a new index.

To build an index without a long block of the main thread, see [Update the triangle index in time slices](#update-the-triangle-index-in-time-slices).

The following table shows which changes require regeneration:

| Change                                                         | Regeneration                                                         |
| -------------------------------------------------------------- | -------------------------------------------------------------------- |
| Vertex positions or the vertex index of a geometry             | Required. Set `needsUpdate = true` on the changed attribute          |
| Replacement of the `position` attribute or of the vertex index | Required. The manager detects the replacement                        |
| Replacement of the geometry of a mesh                          | Not required. A geometry without an index gets one at its first test |
| Position, rotation, or scale of a mesh or its parents          | Not required                                                         |
| Camera or material                                             | Not required                                                         |

After the manager detects a change, it tests the geometry without the index. It regenerates the index at the first test that comes 500 ms or more after the detection. This build blocks the main thread like the first one. A geometry that changes in every frame therefore gains nothing from the index.

> [!WARNING]
> If you change vertices and neither set `needsUpdate = true` nor call `updateTriangleIndex()`, the manager keeps testing the shape from before the change.

As without the index, call `geometry.computeBoundingSphere()` after you move vertices. Three.js does not update the bounding sphere, and the manager skips a mesh when the ray misses it.

The manager tests the following objects without the index:

- Skinned meshes and instanced meshes
- Meshes with morph targets, a material array, or a custom `raycast` method
- Meshes whose geometry has a draw range

##### Update the triangle index in time slices

`updateTriangleIndex()` builds the index of a geometry in slices of about 2 ms per animation frame, so that the build does not interrupt animations. Call it before the first pointer event, or after a change of the vertices:

```typescript
import { updateTriangleIndex } from "@masatomakino/threejs-interactive-object";

// Before the first pointer event
await updateTriangleIndex(mesh.geometry);

// After a change of the vertices
mesh.geometry.attributes.position.needsUpdate = true;
mesh.geometry.computeBoundingSphere();
await updateTriangleIndex(mesh.geometry);
```

- The function always discards the index and builds it again. The returned promise resolves when the index is ready.
- Until then, the manager tests the geometry without the index. The hits are correct, but each test takes as long as without the option.
- In a measurement, the update of 100,000 triangles took about 40 frames, which is 0.7 seconds at 60 fps.
- All updates share the 2 ms and run one after the other, so you can call the function for many geometries at once.
- If the vertices change during the update, or if you call the function again for the same geometry, the update starts from the beginning. An update of a geometry that changes in every frame does not finish.
- For a geometry that cannot have an index, the promise resolves at once.

#### Use with other raycasters

The raycast of the manager only searches for interactive objects. It is independent of raycasters that your application uses for rendering or for its own interactions:

- If a library such as three-mesh-bvh replaces `Mesh.prototype.raycast`, the replacement stays in effect for your application, and the manager uses its own raycast. The import order has no effect.
- If you set a `raycast` method on a single object or in a subclass, the manager uses this method. Use it to give an object a custom hit area.

### Complete Example

```typescript
import {
  MouseEventManager,
  ClickableMesh,
  StateMaterialSet,
} from "@masatomakino/threejs-interactive-object";
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  BoxGeometry,
  MeshBasicMaterial,
} from "three";

// Scene setup
const scene = new Scene();
const camera = new PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);
const renderer = new WebGLRenderer();
document.body.appendChild(renderer.domElement);

// Initialize interaction manager
const mouseManager = new MouseEventManager(scene, camera, renderer.domElement);

// Create interactive button
const buttonMaterials = new StateMaterialSet({
  normal: new MeshBasicMaterial({ color: 0x0000ff }),
  over: new MeshBasicMaterial({ color: 0x00ff00 }),
  down: new MeshBasicMaterial({ color: 0xff0000 }),
});

const button = new ClickableMesh({
  geo: new BoxGeometry(2, 1, 0.5),
  material: buttonMaterials,
});

button.position.set(0, 0, -5);
scene.add(button);

// Handle interactions
button.interactionHandler.on("click", () => {
  console.log("Button clicked!");
});

button.interactionHandler.on("over", () => {
  console.log("Mouse over button");
});

button.interactionHandler.on("out", () => {
  console.log("Mouse left button");
});

// Render loop
function animate() {
  requestAnimationFrame(animate);
  renderer.render(scene, camera);
}
animate();
```

## Requirements

- Three.js (>= 0.148.0)
- WebGL-capable browser
- For TypeScript projects: ES2022 or later

## Limitations

This module is designed for Object3D-level control with material-based state management. The following features are outside the scope of this library:

- Pointing to individual parts of merged geometries
- Direct manipulation of material properties in response to pointer events - StateMaterialSet provides cross-material opacity control for UI functionality, but direct manipulation of individual material properties is not considered in the design
- Shader material state management

## Uninstall

```shell script
npm uninstall @masatomakino/threejs-interactive-object --save-dev
```

## License

threejs-interactive-object is [MIT licensed](LICENSE).
