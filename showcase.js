import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js';

const ROOT = new URL('.', import.meta.url).href;
const manifest = await fetch(new URL('model-manifest.json', ROOT)).then(r => {
  if (!r.ok) throw new Error(`Could not load model manifest (${r.status})`);
  return r.json();
});

const modelCache = new Map();
const textureCache = new Map();
const scenes = new Map();

function textureUrl(ref) {
  const clean = String(ref).replace(/^\//, '').replace(':', '/').replace(/\.png$/i, '');
  return new URL(`assets/textures/${clean}.png`, ROOT).href;
}

function loadTexture(ref) {
  if (!textureCache.has(ref)) {
    const promise = new THREE.TextureLoader().loadAsync(textureUrl(ref)).then(texture => {
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      return texture;
    });
    textureCache.set(ref, promise);
  }
  return textureCache.get(ref);
}

function faceTextureKey(face) {
  return String(face?.texture || '#particle').replace(/^#/, '');
}

async function modelData(modelKey, family) {
  const key = `${family}:${modelKey}`;
  if (!modelCache.has(key)) {
    const entry = family === 'jorm' ? manifest.jormungandr[modelKey] : manifest.surtr[modelKey];
    if (!entry) throw new Error(`Missing model entry: ${key}`);
    const json = await fetch(new URL(entry.file, ROOT)).then(r => {
      if (!r.ok) throw new Error(`Could not load ${entry.file}`);
      return r.json();
    });
    modelCache.set(key, { entry, json });
  }
  return modelCache.get(key);
}

function uvRect(face, textureImage) {
  const uv = face?.uv || [0, 0, 16, 16];
  const w = textureImage.image?.width || 16;
  const h = textureImage.image?.height || 16;
  return [uv[0] / w, 1 - uv[3] / h, uv[2] / w, 1 - uv[1] / h];
}

function setFaceUvs(geometry, faceRects) {
  const uvAttr = geometry.getAttribute('uv');
  const pos = geometry.getAttribute('position');
  const index = geometry.index;
  const groups = geometry.groups;
  const faceDefs = [
    { name: 'east', axes: ['z', 'y'], dims: ['depth', 'height'] },
    { name: 'west', axes: ['z', 'y'], dims: ['depth', 'height'] },
    { name: 'up', axes: ['x', 'z'], dims: ['width', 'depth'] },
    { name: 'down', axes: ['x', 'z'], dims: ['width', 'depth'] },
    { name: 'south', axes: ['x', 'y'], dims: ['width', 'height'] },
    { name: 'north', axes: ['x', 'y'], dims: ['width', 'height'] }
  ];
  for (let faceIndex = 0; faceIndex < groups.length; faceIndex++) {
    const group = groups[faceIndex];
    const def = faceDefs[faceIndex];
    const rect = faceRects[def.name] || [0, 0, 1, 1];
    const axisA = def.axes[0], axisB = def.axes[1];
    const dimA = axisA === 'x' ? geometry.parameters.width : axisA === 'y' ? geometry.parameters.height : geometry.parameters.depth;
    const dimB = axisB === 'x' ? geometry.parameters.width : axisB === 'y' ? geometry.parameters.height : geometry.parameters.depth;
    const seen = new Set();
    for (let k = group.start; k < group.start + group.count; k++) {
      const vi = index.getX(k);
      if (seen.has(vi)) continue;
      seen.add(vi);
      const component = (axis, vertex) => axis === 'x' ? pos.getX(vertex) : axis === 'y' ? pos.getY(vertex) : pos.getZ(vertex);
      const a = component(axisA, vi);
      const b = component(axisB, vi);
      const sa = dimA ? (a / dimA) + 0.5 : 0.5;
      const sb = dimB ? (b / dimB) + 0.5 : 0.5;
      uvAttr.setXY(vi, rect[0] + sa * (rect[2] - rect[0]), rect[1] + sb * (rect[3] - rect[1]));
    }
  }
  uvAttr.needsUpdate = true;
}

async function buildMinecraftModel(modelKey, family, displayScale = 1) {
  const { entry, json } = await modelData(modelKey, family);
  const root = new THREE.Group();
  const textureRefs = entry.textures || json.textures || {};
  const materialMap = new Map();

  async function materialFor(face) {
    const textureKey = faceTextureKey(face);
    const ref = textureRefs[textureKey] || textureRefs.particle || Object.values(textureRefs)[0];
    if (!ref) return new THREE.MeshStandardMaterial({ color: '#777777', roughness: 0.9 });
    const cacheKey = `${ref}:${face?.tintindex ?? ''}`;
    if (!materialMap.has(cacheKey)) {
      const tex = await loadTexture(ref);
      materialMap.set(cacheKey, new THREE.MeshStandardMaterial({
        map: tex, transparent: true, alphaTest: 0.04, roughness: 0.95,
        metalness: 0.02, side: THREE.DoubleSide
      }));
    }
    return materialMap.get(cacheKey);
  }

  const elements = json.elements || [];
  for (const element of elements) {
    const from = element.from || [0, 0, 0];
    const to = element.to || [16, 16, 16];
    const width = Math.max(0.001, to[0] - from[0]);
    const height = Math.max(0.001, to[1] - from[1]);
    const depth = Math.max(0.001, to[2] - from[2]);
    const faceNames = ['east', 'west', 'up', 'down', 'south', 'north'];
    const faces = element.faces || {};
    const mats = [];
    const rects = {};
    for (const name of faceNames) {
      const face = faces[name];
      const mat = await materialFor(face || { texture: '#particle' });
      mats.push(mat);
      rects[name] = face ? uvRect(face, mat.map) : [0, 0, 1, 1];
    }
    const geo = new THREE.BoxGeometry(width * displayScale / 16, height * displayScale / 16, depth * displayScale / 16);
    setFaceUvs(geo, rects);
    const mesh = new THREE.Mesh(geo, mats);
    mesh.position.set(
      ((from[0] + to[0]) / 2 - 8) * displayScale / 16,
      ((from[1] + to[1]) / 2) * displayScale / 16,
      ((from[2] + to[2]) / 2 - 8) * displayScale / 16
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    if (element.rotation) {
      const rotation = element.rotation;
      const pivot = new THREE.Group();
      const origin = rotation.origin || [8, 8, 8];
      pivot.position.set((origin[0] - 8) * displayScale / 16, origin[1] * displayScale / 16, (origin[2] - 8) * displayScale / 16);
      mesh.position.sub(pivot.position);
      const axis = rotation.axis || 'y';
      const angle = THREE.MathUtils.degToRad(rotation.angle || 0);
      pivot.add(mesh);
      pivot.rotation[axis] = angle;
      root.add(pivot);
    } else {
      root.add(mesh);
    }
  }
  return root;
}

function addSteve(scene, position = [12, 0, 0], height = 1.8, facing = 0) {
  const root = new THREE.Group();
  const unit = height / 32; // standard Steve is 32 pixels tall
  const mat = color => new THREE.MeshStandardMaterial({ color, roughness: 0.82 });
  const skin = mat('#c99a75'), shirt = mat('#2770a8'), pants = mat('#303f83'), shoes = mat('#26272b');
  const make = (w, h, d, material, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w * unit, h * unit, d * unit), material);
    mesh.position.set(x * unit, y * unit, z * unit);
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  };
  // Pixel dimensions and centers, feet at y=0.
  make(4, 12, 4, pants, -2, 6, 0);  // right leg
  make(4, 12, 4, pants, 2, 6, 0);   // left leg
  make(4, 3, 4, shoes, -2, 1.5, 0);
  make(4, 3, 4, shoes, 2, 1.5, 0);
  make(8, 12, 4, shirt, 0, 18, 0);
  make(4, 12, 4, skin, -6, 18, 0);
  make(4, 12, 4, skin, 6, 18, 0);
  make(4, 6, 4, shirt, -6, 21, 0);
  make(4, 6, 4, shirt, 6, 21, 0);
  make(8, 8, 8, skin, 0, 28, 0);
  // Simple face details on the front (+Z).
  const eye = mat('#263548');
  make(1, 1, 0.4, eye, -2, 29, 4.1);
  make(1, 1, 0.4, eye, 2, 29, 4.1);
  make(2, 1, 0.4, mat('#754c3e'), 0, 26, 4.1);
  root.position.set(position[0], position[1], position[2]);
  root.rotation.y = facing;
  scene.add(root);
  return root;
}

function createViewer(containerId, cameraPos, lookAt, options = {}) {
  const container = document.getElementById(containerId);
  if (!container) return null;
  container.innerHTML = '';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background || '#101722');
  scene.fog = new THREE.Fog(options.background || '#101722', options.fogNear || 100, options.fogFar || 260);
  const camera = new THREE.PerspectiveCamera(36, container.clientWidth / Math.max(1, container.clientHeight), 0.05, 1000);
  camera.position.set(...cameraPos);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight('#dbe8ff', '#22202a', 2.1));
  const key = new THREE.DirectionalLight(options.lightColor || '#fff0d1', 3.1);
  key.position.set(45, 80, 75);
  key.castShadow = true;
  scene.add(key);
  const rim = new THREE.PointLight(options.rimColor || '#e16c37', 90, 170);
  rim.position.set(-45, 34, -25);
  scene.add(rim);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(100, 80), new THREE.MeshStandardMaterial({ color: '#202b36', roughness: 0.95, metalness: 0.12 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(180, 90, '#46535f', '#2c3844');
  grid.position.y = 0.005;
  scene.add(grid);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...lookAt);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = options.minDistance || 4;
  controls.maxDistance = options.maxDistance || 240;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.update();

  let raf = 0;
  const resize = () => {
    if (!container.isConnected) return;
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const tick = () => {
    raf = requestAnimationFrame(tick);
    controls.update();
    renderer.render(scene, camera);
  };
  tick();
  const api = {
    scene, camera, controls, renderer,
    clearModels() {
      const remove = [];
      scene.traverse(obj => { if (obj.userData.showcaseModel) remove.push(obj); });
      remove.forEach(obj => {
        scene.remove(obj);
        obj.traverse(child => {
          if (child.geometry) child.geometry.dispose();
          if (child.material) {
            const materials = Array.isArray(child.material) ? child.material : [child.material];
            materials.forEach(material => material.dispose());
          }
        });
      });
    },
    addModel(group) { group.userData.showcaseModel = true; scene.add(group); },
    destroy() { cancelAnimationFrame(raf); observer.disconnect(); controls.dispose(); renderer.dispose(); }
  };
  return api;
}

function showViewerError(id, message) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = `<div class="viewer-loading viewer-error">3D preview unavailable: ${message}. Try a modern browser with WebGL enabled.</div>`;
}

const jormState = { phase: 1, view: 'coil' };
const surtrState = { phase: 1, view: 'full' };

async function buildJormScene(phase = jormState.phase, view = jormState.view) {
  const viewer = scenes.get('jorm');
  if (!viewer) return;
  viewer.clearModels();
  const suffix = phase === 1 ? '' : phase === 2 ? '_enraged' : '_full';
  if (view === 'head') {
    const head = await buildMinecraftModel(`serpent_head${suffix}`, 'jorm', 10);
    head.position.set(-0.5, 3.5, 0);
    viewer.addModel(head);
    addSteve(viewer.scene, [4.2, 0, 0], 1.8, -0.2);
    viewer.controls.target.set(0, 3.8, 0);
    viewer.camera.position.set(19, 11, 27);
  } else {
    const head = await buildMinecraftModel(`serpent_head${suffix}`, 'jorm', 10);
    head.position.set(0, 3.1, 14);
    viewer.addModel(head);
    for (let i = 0; i < 11; i++) {
      const key = i % 4 === 0 ? `serpent_slice_ring${suffix}` : i % 3 === 0 ? `serpent_slice_alt${suffix}` : `serpent_slice${suffix}`;
      const segment = await buildMinecraftModel(key, 'jorm', 10);
      segment.position.set(0, 2.8 + Math.sin(i * 0.55) * 0.9, 8 - i * 2.5);
      segment.rotation.y = Math.sin(i * 0.4) * 0.12;
      viewer.addModel(segment);
    }
    const tail = await buildMinecraftModel(`serpent_tail${suffix}`, 'jorm', 10);
    tail.position.set(0, 2.4, -25);
    viewer.addModel(tail);
    addSteve(viewer.scene, [12, 0, 3], 1.8, -Math.PI / 2);
    viewer.controls.target.set(0, 4, -10);
    viewer.camera.position.set(37, 21, 56);
  }
  viewer.controls.update();
  const label = document.getElementById('jorm-model-label');
  if (label) label.textContent = `JÖRMUNGANDR / PHASE ${['I', 'II', 'III'][phase - 1]}`;
}

async function buildSurtrScene(phase = surtrState.phase, view = surtrState.view) {
  const viewer = scenes.get('surtr');
  if (!viewer) return;
  viewer.clearModels();
  const phaseKey = `p${phase}`;
  const parts = manifest.surtr.parts[phaseKey];
  const keys = Object.keys(parts);
  const faceOnly = view === 'face';
  const allowed = faceOnly ? ['head', 'jaw', 'flame'] : keys;
  const baseScale = faceOnly ? 1 : 1;
  for (const part of allowed) {
    if (part === 'backhalo' && phase === 1) continue;
    const detail = parts[part];
    const modelKey = part === 'backhalo' ? `backhalo_${phaseKey}` : `${part}_${phaseKey}`;
    if (!manifest.surtr[modelKey]) continue;
    const model = await buildMinecraftModel(modelKey, 'surtr', detail.scale * baseScale);
    model.position.set(...detail.pos);
    if (part === 'backhalo') model.position.z -= 3.5;
    viewer.addModel(model);
    // The supplied model list has an upper arm for the far side; duplicate the near forearm/hand as an unarmed mirrored limb.
    if (!faceOnly && part === 'rfore') {
      const mirrored = await buildMinecraftModel(`${part}_${phaseKey}`, 'surtr', detail.scale);
      mirrored.position.set(-detail.pos[0], detail.pos[1], detail.pos[2]);
      mirrored.scale.x = -1;
      viewer.addModel(mirrored);
    }
    if (!faceOnly && part === 'rhand') {
      const mirrored = await buildMinecraftModel(`${part}_${phaseKey}`, 'surtr', detail.scale);
      mirrored.position.set(-detail.pos[0], detail.pos[1], detail.pos[2]);
      mirrored.scale.x = -1;
      viewer.addModel(mirrored);
    }
  }
  if (faceOnly) {
    addSteve(viewer.scene, [17, 0, 0], 1.8, -0.15);
    viewer.controls.target.set(0, parts.head.pos[1] - 1.2, 0);
    viewer.camera.position.set(34, parts.head.pos[1] + 15, 54);
  } else {
    addSteve(viewer.scene, [23, 0, 8], 1.8, -Math.PI / 2);
    viewer.controls.target.set(0, 33 * (phase === 1 ? 1 : 1.2), 0);
    viewer.camera.position.set(100, 79 * (phase === 1 ? 1 : 1.18), 162);
  }
  viewer.controls.update();
  const label = document.getElementById('surtr-model-label');
  if (label) label.textContent = `SURTR / PHASE ${['I', 'II', 'III'][phase - 1]}${faceOnly ? ' / FACE & JAW' : ''}`;
}

async function buildSurtrArmor() {
  const viewer = scenes.get('armor');
  if (!viewer) return;
  viewer.clearModels();
  const crown = await buildMinecraftModel('crown_worn', 'surtr', 2.1);
  crown.position.set(0, 1.6, 0);
  viewer.addModel(crown);
  addSteve(viewer.scene, [4.5, 0, 0], 1.8, -Math.PI / 2);
  viewer.controls.target.set(1.5, 1.5, 0);
  viewer.camera.position.set(9, 6, 17);
  viewer.controls.update();
}

function setJormCaption(phase) {
  const caption = document.getElementById('jorm-phase-caption');
  if (!caption) return;
  const data = [
    { kicker: 'PHASE I · THE EMERGENCE', title: 'From bedrock to the surface', text: 'The serpent begins beneath the beacon. Its head rises to roughly 100 blocks above the ritual point, retreats to build distance, then arcs toward the player. The body spans about 200 blocks and the ground remains intact in this opening state.', length: '~200 blocks', contact: '300', acid: '50 / pulse' },
    { kicker: 'PHASE II · ENRAGED', title: 'The serpent turns beneath the ground', text: 'At half health the body extends to 500 blocks and takes on its red appearance. It dives until it is at least 100 blocks below the target, then erupts from below. The head clears an 11×11×11 tunnel each tick; body segments carve at intervals. Acid warnings fall from above and leave a broad pool.', length: '500 blocks', contact: '300', acid: '50 / pulse' },
    { kicker: 'PHASE III · FINAL RESORT', title: 'Full-Awakened escalation', text: 'This optional state only occurs with Full-Awakened mode enabled. The serpent turns blue and stretches to 700 blocks. It moves five times faster, its contact and acid damage rise fivefold, and its Resistance and Regeneration effects are removed. The maximum health pool remains 4,000; the transition multiplies current health by 1.4, capped at that maximum.', length: '700 blocks', contact: '1,500', acid: '250 / pulse' }
  ][phase - 1];
  caption.innerHTML = `<div class="phase-kicker">${data.kicker}</div><h3>${data.title}</h3><p>${data.text}</p><div class="caption-facts"><div><span>BODY LENGTH</span><b>${data.length}</b></div><div><span>CONTACT DAMAGE</span><b>${data.contact}</b></div><div><span>ACID POOL</span><b>${data.acid}</b></div></div>`;
}

function setCaption(phase) {
  const caption = document.getElementById('surtr-phase-caption');
  if (!caption) return;
  const data = [
    { kicker: 'PHASE I · LORD OF FLAME', title: 'The first descent', text: "Surtr falls from 260 blocks above the beacon and lands after 110 ticks. His first form is built from connected volcanic plates, a flame crown, and a separate lower jaw. The face preview uses the pack's jaw model as a distinct component so the lower jaw and teeth remain visible beneath the head.", health: '4,800', height: '~55 blocks to crown anchor', pulse: '280' },
    { kicker: 'PHASE II · UNLEASHED', title: 'The ravine-maker', text: 'At half health, Surtr transforms into a larger crimson form. His model scales by 1.2×, the back halo appears, and the arena is cut into ravines that reach bedrock. His attacks accelerate and his environmental damage rises by 1.4× over the base phase.', health: '4,800', height: '~66 blocks to crown anchor', pulse: '280' },
    { kicker: 'PHASE III · RAGNARÖK', title: 'The final ignition', text: 'The last form adopts its black-and-white animated texture set, a larger pale aura, and a rotating rear halo. The transformation refills and doubles the health pool to 9,600. This preview holds the texture on a still frame rather than reproducing the in-game flashing animation.', health: '9,600', height: '~66 blocks to crown anchor', pulse: '560' }
  ][phase - 1];
  caption.innerHTML = `<div class="phase-kicker">${data.kicker}</div><h3>${data.title}</h3><p>${data.text}</p><div class="caption-facts"><div><span>HEALTH</span><b>${data.health}</b></div><div><span>MODEL HEIGHT</span><b>${data.height}</b></div><div><span>HEAT PULSE</span><b>${data.pulse}</b></div></div>`;
}

function initTabs() {
  document.querySelectorAll('.primary-tab').forEach(button => {
    button.addEventListener('click', () => {
      const id = button.dataset.tab;
      document.querySelectorAll('.primary-tab').forEach(b => b.classList.toggle('active', b === button));
      document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.toggle('active', panel.id === `tab-${id}`));
      window.dispatchEvent(new Event('resize'));
    });
  });
}

function initPhaseButtons() {
  document.querySelectorAll('[data-phase-group="jorm"] .phase-btn').forEach(button => {
    button.addEventListener('click', async () => {
      jormState.phase = Number(button.dataset.phase);
      setJormCaption(jormState.phase);
      document.querySelectorAll('[data-phase-group="jorm"] .phase-btn').forEach(b => b.classList.toggle('active', b === button));
      try { await buildJormScene(); } catch (e) { showViewerError('jorm-viewer', e.message); }
    });
  });
  document.querySelectorAll('[data-phase-group="surtr"] .phase-btn').forEach(button => {
    button.addEventListener('click', async () => {
      surtrState.phase = Number(button.dataset.phase);
      document.querySelectorAll('[data-phase-group="surtr"] .phase-btn').forEach(b => b.classList.toggle('active', b === button));
      setCaption(surtrState.phase);
      try { await buildSurtrScene(); } catch (e) { showViewerError('surtr-viewer', e.message); }
    });
  });
  document.querySelectorAll('.view-mode').forEach(button => {
    button.addEventListener('click', async () => {
      const boss = button.dataset.boss;
      const view = button.dataset.view;
      document.querySelectorAll(`.view-mode[data-boss="${boss}"]`).forEach(b => b.classList.toggle('active', b === button));
      try {
        if (boss === 'jorm') { jormState.view = view; await buildJormScene(); }
        else { surtrState.view = view; await buildSurtrScene(); }
      } catch (e) { showViewerError(boss === 'jorm' ? 'jorm-viewer' : 'surtr-viewer', e.message); }
    });
  });
}

async function init() {
  initTabs();
  initPhaseButtons();
  try {
    scenes.set('jorm', createViewer('jorm-viewer', [37, 21, 56], [0, 4, -10], { fogFar: 250, maxDistance: 180 }));
    scenes.set('surtr', createViewer('surtr-viewer', [100, 79, 162], [0, 33, 0], { fogFar: 350, maxDistance: 300, lightColor: '#ffe0c2', rimColor: '#ff6838' }));
    scenes.set('armor', createViewer('surtr-armor-viewer', [9, 6, 17], [1, 1.5, 0], { fogFar: 70, maxDistance: 45, lightColor: '#fff1da', rimColor: '#f08b38' }));
    if (!scenes.get('jorm') || !scenes.get('surtr') || !scenes.get('armor')) throw new Error('WebGL renderer could not be initialized');
    setJormCaption(1);
    setCaption(1);
    await Promise.all([buildJormScene(), buildSurtrScene(), buildSurtrArmor()]);
  } catch (error) {
    console.error(error);
    showViewerError('jorm-viewer', error.message);
    showViewerError('surtr-viewer', error.message);
    showViewerError('surtr-armor-viewer', error.message);
  }
}

init();
