import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

type Flavor = "coffee" | "matcha" | "boba";
type Controls = { paused: boolean; leaving: boolean; reduced: boolean };
export type DrinkSceneHandle = { update: (controls: Controls) => void; dispose: () => void };

// Deterministic material details keep the three drinks stable between visits.
function random(seed: number) {
  let value = seed;
  return () => { value = (value * 16807) % 2147483647; return (value - 1) / 2147483646; };
}

function milkTexture(flavor: Flavor) {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const rand = random(flavor === "matcha" ? 45 : flavor === "coffee" ? 83 : 17);
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  const colors = flavor === "matcha"
    ? [[0, "#647c2f"], [.28, "#8b9e47"], [.57, "#acba6b"], [.78, "#e0d9b7"], [1, "#e9dec4"]] as const
    : flavor === "coffee"
      ? [[0, "#59301c"], [.2, "#925029"], [.48, "#be8b58"], [.72, "#dfbd8a"], [1, "#ead2ab"]] as const
      : [[0, "#c5a47b"], [.45, "#dec29b"], [.78, "#c49a6d"], [1, "#895637"]] as const;
  colors.forEach(([stop, color]) => gradient.addColorStop(stop, color));
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 512, 512);
  // Gentle milk ribbons wrap the cylindrical surface instead of a flat photograph.
  for (let i = 0; i < 16; i++) {
    const x = rand() * 512;
    ctx.beginPath(); ctx.moveTo(x, 520);
    ctx.bezierCurveTo(x - 80, 360, x + 110, 250, x + 20, 80 + rand() * 170);
    ctx.lineWidth = 5 + rand() * 27;
    ctx.strokeStyle = flavor === "boba" ? `rgba(93,48,25,${.035 + rand() * .1})` : `rgba(246,234,190,${.025 + rand() * .06})`;
    ctx.stroke();
  }
  for (let i = 0; i < 16000; i++) {
    ctx.fillStyle = rand() > .5 ? "rgba(255,255,230,.035)" : "rgba(24,25,4,.025)";
    ctx.fillRect(rand() * 512, rand() * 512, 1, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

function makeDrink(flavor: Flavor, index: number) {
  const group = new THREE.Group(); group.userData.drinkIndex = index;
  const rand = random(index * 71 + 9);
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: "#e8f3df", roughness: .055, transparent: true, opacity: .15,
    depthWrite: false, metalness: .12, envMapIntensity: .8, clearcoat: .8, clearcoatRoughness: .08,
  });
  const profile = [[.001, -1.35], [.63, -1.35], [.69, -1.32], [.72, -1.25], [.876, 1.27], [.878, 1.32], [.86, 1.35], [.835, 1.33], [.829, 1.27], [.675, -1.18], [.001, -1.18]];
  const shell = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 64), glassMaterial);
  group.add(shell);
  const liquidMaterial = new THREE.MeshBasicMaterial({ map: milkTexture(flavor) });
  const topMaterial = new THREE.MeshBasicMaterial({ color: flavor === "matcha" ? "#a7b36a" : flavor === "coffee" ? "#90623e" : "#dcc39c" });
  group.userData.surface = liquidMaterial; group.userData.top = topMaterial;
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(.811, .674, 2.29, 64), [liquidMaterial, topMaterial, topMaterial]);
  liquid.position.y = -.025; group.add(liquid);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.854, .023, 10, 64), glassMaterial);
  rim.rotation.x = Math.PI / 2; rim.position.y = 1.325; group.add(rim);
  const base = new THREE.Mesh(new THREE.TorusGeometry(.675, .035, 10, 64), glassMaterial);
  base.rotation.x = Math.PI / 2; base.position.y = -1.29; group.add(base);

  const iceMaterial = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: .07, transmission: .98, thickness: .12, ior: 1.12, clearcoat: .5, envMapIntensity: .65 });
  const iceGeometry = new RoundedBoxGeometry(.39, .28, .38, 2, .055);
  for (let i = 0; i < 5; i++) {
    const angle = i * 2.4;
    const radius = i < 6 ? .47 : .16;
    const ice = new THREE.Mesh(iceGeometry, iceMaterial);
    ice.position.set(Math.cos(angle) * radius, 1.12 + rand() * .1, Math.sin(angle) * radius);
    ice.rotation.set(rand() * .45, angle, rand() * .3);
    group.add(ice);
  }

  if (flavor === "boba") {
    const pearls = new THREE.InstancedMesh(new THREE.SphereGeometry(.091, 12, 10), new THREE.MeshPhysicalMaterial({ color: "#21150f", roughness: .16, clearcoat: 1 }), 42);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 42; i++) {
      const row = Math.floor(i / 14), angle = i % 14 * Math.PI / 7 + row * .17;
      dummy.position.set(Math.sin(angle) * (.676 + row * .012), -1.075 + row * .165, Math.cos(angle) * (.676 + row * .012));
      dummy.scale.setScalar(.83 + rand() * .2); dummy.updateMatrix(); pearls.setMatrixAt(i, dummy.matrix);
    }
    group.add(pearls);
  }

  if (flavor !== "matcha") {
    const strawGroup = new THREE.Group();
    const strawMat = new THREE.MeshStandardMaterial({ color: flavor === "coffee" ? "#c7aa73" : "#ece0bd", roughness: .42 });
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.35, 16, 1, true), strawMat);
    straw.position.y = .67; strawGroup.add(straw);
    const opening = new THREE.Mesh(new THREE.RingGeometry(.022, .035, 16), strawMat);
    opening.rotation.x = -Math.PI / 2; opening.position.y = 1.345; strawGroup.add(opening);
    strawGroup.position.set(.38, .8, -.2); strawGroup.rotation.z = -.13; group.add(strawGroup);
  }

  const droplets = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshPhysicalMaterial({ color: "#e5edcf", metalness: .02, roughness: .08, transparent: true, opacity: .24, depthWrite: false, clearcoat: 1, envMapIntensity: 1.5 }), 85);
  const drop = new THREE.Object3D();
  for (let i = 0; i < 85; i++) {
    const y = rand() * 2.15 - 1.1, angle = rand() * Math.PI * 2;
    const radius = .72 + (y + 1.25) / 2.52 * .156 + .008;
    drop.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
    const size = .008 + rand() * .019;
    drop.scale.set(size, size * (1 + rand() * .8), size * .65); drop.updateMatrix(); droplets.setMatrixAt(i, drop.matrix);
  }
  group.add(droplets);
  group.traverse(object => { object.userData.drinkIndex = index; });
  return group;
}

// Project the real drink surfaces onto closed 3D geometry. No rectangular photo
// background enters the scene; glass, rim, ice, pearls and rotation remain 3D.
function photographMaterials(drinks: THREE.Group[], invalidate: (ready: boolean) => void) {
  let cancelled = false, completed = 0;
  const complete = () => { if (!cancelled) invalidate(++completed === 3); };
  const photos = [
    { name: "coffee", body: [401, 512, 720, 143, 115], top: [402, 422, 156, 66] },
    { name: "matcha", body: [533, 536, 1040, 252, 210], top: [536, 452, 277, 75] },
    { name: "boba", body: [399, 700, 1107, 123, 82], top: [399, 660, 126, 23] },
  ];
  const images = photos.map((photo, index) => {
    const image = new Image(); image.decoding = "async";
    image.onload = () => {
      if (cancelled) return;
      const source = document.createElement("canvas"); source.width = image.naturalWidth; source.height = image.naturalHeight;
      const sourceContext = source.getContext("2d")!; sourceContext.drawImage(image, 0, 0);
      const pixels = sourceContext.getImageData(0, 0, source.width, source.height).data;
      const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 512;
      const context = canvas.getContext("2d")!, output = context.createImageData(512, 512);
      const [cx, yTop, yBottom, radiusTop, radiusBottom] = photo.body;
      for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
        const t = y / 511;
        const radius = radiusTop + (radiusBottom - radiusTop) * t;
        const sx = Math.round(cx + Math.sin(x / 512 * Math.PI * 2) * radius * .9);
        const sy = Math.round(yTop + (yBottom - yTop) * t);
        const sourceIndex = (sy * source.width + sx) * 4, target = (y * 512 + x) * 4;
        output.data[target] = pixels[sourceIndex]; output.data[target + 1] = pixels[sourceIndex + 1]; output.data[target + 2] = pixels[sourceIndex + 2]; output.data[target + 3] = 255;
      }
      context.putImageData(output, 0, 0);
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = THREE.RepeatWrapping;
      const material = drinks[index].userData.surface as THREE.MeshBasicMaterial;
      material.map?.dispose(); material.map = texture; material.needsUpdate = true;
      const topCanvas = document.createElement("canvas"); topCanvas.width = topCanvas.height = 256;
      const [tx, ty, rx, ry] = photo.top;
      topCanvas.getContext("2d")!.drawImage(image, tx - rx, ty - ry, rx * 2, ry * 2, 0, 0, 256, 256);
      const topTexture = new THREE.CanvasTexture(topCanvas); topTexture.colorSpace = THREE.SRGBColorSpace;
      const top = drinks[index].userData.top as THREE.MeshBasicMaterial;
      top.map = topTexture; top.color.set("#ffffff"); top.needsUpdate = true; complete();
    };
    image.onerror = complete;
    image.src = `/welcome-${photo.name}.jpg`; return image;
  });
  return () => { cancelled = true; images.forEach(image => { image.onload = null; image.onerror = null; }); };
}

export function createDrinkScene(host: HTMLElement, initial: Controls): DrinkSceneHandle {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 700 ? 1.25 : 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
  renderer.domElement.setAttribute("aria-hidden", "true"); host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 50);
  camera.position.set(0, 2.6, 9.1); camera.lookAt(0, .1, 0);
  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(environment, .04);
  scene.environment = envTarget.texture; environment.dispose(); pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xfdf5d7, 0x345448, .65));
  const key = new THREE.DirectionalLight(0xffefd2, 1.4); key.position.set(-3, 6, 5); scene.add(key);
  const edge = new THREE.DirectionalLight(0xe3f7e1, 1.1); edge.position.set(4, 3, -2); scene.add(edge);
  const drinks = [makeDrink("coffee", 0), makeDrink("matcha", 1), makeDrink("boba", 2)];
  const placements = [{ x: -1.32, y: -.1, z: -.85, scale: .78, roll: -.2 }, { x: 0, y: .12, z: .8, scale: 1, roll: .1 }, { x: 1.35, y: .15, z: -.8, scale: .78, roll: .18 }];
  const ensemble = new THREE.Group(); scene.add(ensemble);
  drinks.forEach(drink => ensemble.add(drink));
  let controls = initial, disposed = false, visible = true, frame = 0, time = 0, previous = 0, exitStart: number | null = null;
  const pointer = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };
  const rotations = [0, 0, 0], currentRotations = [0, 0, 0];
  let selected = 1, dragging = false, pointerId: number | null = null, lastX = 0, dirty = true, photosReady = false;
  const cancelPhotos = photographMaterials(drinks, ready => { dirty = true; photosReady ||= ready; });
  const raycaster = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const resize = new ResizeObserver(() => {
    const { width, height } = host.getBoundingClientRect(); if (!width || !height) return;
    renderer.setSize(width, height); camera.aspect = width / height;
    // Keep all three glasses inside narrower phone viewports.
    camera.position.z = camera.aspect < 1.05 ? 10.4 : 9.1;
    camera.updateProjectionMatrix(); dirty = true;
  });
  resize.observe(host);
  const intersection = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; dirty = true; }); intersection.observe(host);

  const move = (event: PointerEvent) => {
    const rect = host.getBoundingClientRect();
    if (dragging && event.pointerId === pointerId) { rotations[selected] += (event.clientX - lastX) * .012; lastX = event.clientX; dirty = true; return; }
    if (event.pointerType !== "mouse" || controls.paused || controls.reduced) return;
    pointer.x = ((event.clientX - rect.left) / rect.width - .5) * .42;
    pointer.y = ((event.clientY - rect.top) / rect.height - .5) * .2;
    dirty = true;
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0 || controls.leaving) return;
    const rect = host.getBoundingClientRect();
    mouse.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    raycaster.setFromCamera(mouse, camera);
    const hit = raycaster.intersectObjects(drinks, true)[0];
    if (hit) selected = hit.object.userData.drinkIndex;
    dragging = true; pointerId = event.pointerId; lastX = event.clientX;
    host.setPointerCapture(event.pointerId); host.classList.add("is-dragging"); dirty = true;
  };
  const up = () => { dragging = false; pointerId = null; host.classList.remove("is-dragging"); };
  const leave = () => { pointer.x = 0; pointer.y = 0; dirty = true; };
  const keyboard = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); rotations[selected] += event.key === "ArrowLeft" ? -.3 : .3; dirty = true; }
    if (event.key === "Home") { event.preventDefault(); rotations.fill(0); leave(); }
  };
  host.addEventListener("pointermove", move); host.addEventListener("pointerdown", down);
  host.addEventListener("pointerup", up); host.addEventListener("pointercancel", up);
  host.addEventListener("lostpointercapture", up); host.addEventListener("pointerleave", leave); host.addEventListener("keydown", keyboard);
  const contextLost = (event: Event) => { event.preventDefault(); host.dataset.unavailable = "true"; };
  const contextRestored = () => { delete host.dataset.unavailable; dirty = true; };
  renderer.domElement.addEventListener("webglcontextlost", contextLost);
  renderer.domElement.addEventListener("webglcontextrestored", contextRestored);

  const draw = (now: number) => {
    if (disposed) return;
    const delta = previous ? Math.min((now - previous) / 1000, .05) : .016; previous = now;
    if (document.hidden || !visible) return;
    if ((controls.paused || controls.reduced) && !dirty && !controls.leaving) return;
    const active = !controls.paused && !controls.reduced && !dragging;
    if (active) time += delta;
    const smooth = 1 - Math.exp(-8 * delta);
    const targetX = controls.paused || controls.reduced ? 0 : pointer.x;
    const targetY = controls.paused || controls.reduced ? 0 : pointer.y;
    tilt.x += (targetX - tilt.x) * smooth; tilt.y += (targetY - tilt.y) * smooth;
    ensemble.rotation.set(tilt.y, tilt.x, 0);
    if (controls.leaving && exitStart === null) exitStart = now;
    const exit = exitStart === null ? 0 : Math.min((now - exitStart) / 1000, 1);
    const push = exit * exit * exit;
    let unsettled = Math.abs(targetX - tilt.x) + Math.abs(targetY - tilt.y) > .001;
    drinks.forEach((drink, i) => {
      const p = placements[i];
      currentRotations[i] += (rotations[i] - currentRotations[i]) * smooth;
      unsettled ||= Math.abs(rotations[i] - currentRotations[i]) > .001;
      const bob = Math.sin(time * .9 + i * 2.1);
      drink.position.set(p.x + (i - 1) * push * .7, p.y + bob * .13 + push * .3, p.z + push * (i === 1 ? 5 : 2));
      drink.rotation.set(Math.sin(time * .65 + i) * .045, currentRotations[i] + Math.sin(time * .55 + i) * .13, p.roll + bob * .035 - push * .15);
      drink.scale.setScalar(p.scale);
    });
    renderer.render(scene, camera); frame++; dirty = unsettled;
    if (photosReady && host.dataset.ready !== "true") host.dataset.ready = "true";
  };
  renderer.setAnimationLoop(draw);

  return {
    update(next) { controls = next; dirty = true; },
    dispose() {
      disposed = true; cancelPhotos(); renderer.setAnimationLoop(null); resize.disconnect(); intersection.disconnect();
      host.removeEventListener("pointermove", move); host.removeEventListener("pointerdown", down); host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up); host.removeEventListener("lostpointercapture", up); host.removeEventListener("pointerleave", leave); host.removeEventListener("keydown", keyboard);
      renderer.domElement.removeEventListener("webglcontextlost", contextLost); renderer.domElement.removeEventListener("webglcontextrestored", contextRestored);
      const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
      scene.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material));
      });
      materials.forEach(material => { Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value); }); material.dispose(); });
      textures.forEach(texture => texture.dispose()); geometries.forEach(geometry => geometry.dispose()); envTarget.dispose();
      renderer.dispose(); renderer.domElement.remove(); delete host.dataset.ready;
    },
  };
}
