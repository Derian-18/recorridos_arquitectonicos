import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { StereoEffect } from 'three/addons/effects/StereoEffect.js';
import { GyroControls } from './gyro.js';

// ───────────────────────── Parámetros (los manda Flutter por la URL) ─────────────────────────
const params = new URLSearchParams(location.search);
const MODEL_URL = params.get('model') || 'models/casa_demo.glb';
const HOUSE_NAME = params.get('name') || 'Recorrido';
const EYE_HEIGHT = parseFloat(params.get('eye')) || 1.6; // metros
const FORCE_DOUBLE_SIDE = false; // pon true si el modelo se ve "hueco" (caras invertidas)

// ───────────────────────── Utilidades ─────────────────────────
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function callFlutter(name, ...args) {
  try {
    if (window.flutter_inappwebview) window.flutter_inappwebview.callHandler(name, ...args);
  } catch (_) { /* corriendo en un navegador normal: ignorar */ }
}

let toastTimer = null;
function toast(msg, ms = 3500) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ───────────────────────── Escena básica ─────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.appendChild(renderer.domElement);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfd9ea);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(6, 12, 8);
scene.add(sun);

// "rig" = cuerpo del visitante (posición en el piso + giro). La cámara cuelga de él a la altura de los ojos.
const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 500);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

const stereo = new StereoEffect(renderer);
stereo.setEyeSeparation(0.064);

const gyro = new GyroControls(camera);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = false; // el paneo con dos dedos se mantiene horizontal

// Punto de mira (solo VR) + anillo donde caerá el teletransporte
const gazeDot = new THREE.Mesh(
  new THREE.SphereGeometry(0.012, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9 })
);
gazeDot.position.set(0, 0, -1.2);
gazeDot.renderOrder = 999;
gazeDot.visible = false;
camera.add(gazeDot);

const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.14, 0.2, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
);
reticle.visible = false;
scene.add(reticle);

// ───────────────────────── Tamaño ─────────────────────────
let mode = 'orbit'; // 'orbit' | 'walk' | 'vr'

function applySize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mode === 'vr' ? 1.5 : 2));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', applySize);
window.addEventListener('orientationchange', () => setTimeout(applySize, 200));
applySize();

// ───────────────────────── Carga del modelo ─────────────────────────
const pickables = []; // mallas sobre las que se puede apuntar para teletransportarse
const modelBox = new THREE.Box3();
const modelCenter = new THREE.Vector3();
const modelSize = new THREE.Vector3();
let spawn = new THREE.Vector3();
let orbitSaved = null;

const draco = new DRACOLoader();
draco.setDecoderPath('./vendor/three/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader();
loader.setDRACOLoader(draco);

loader.load(
  MODEL_URL,
  (gltf) => {
    const model = gltf.scene;
    scene.add(model);
    model.traverse((o) => {
      if (o.isMesh) {
        pickables.push(o);
        if (FORCE_DOUBLE_SIDE && o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.side = THREE.DoubleSide));
        }
      }
    });
    scene.updateMatrixWorld(true);

    modelBox.setFromObject(model);
    modelBox.getCenter(modelCenter);
    modelBox.getSize(modelSize);

    // Vista inicial "maqueta": desde arriba en diagonal
    const dist = Math.max(modelSize.length() * 1.1, 3);
    orbitSaved = {
      pos: modelCenter.clone().add(new THREE.Vector3(0.8, 0.75, 1).normalize().multiplyScalar(dist)),
      target: modelCenter.clone(),
    };
    camera.far = Math.max(500, dist * 10);
    camera.updateProjectionMatrix();
    camera.position.copy(orbitSaved.pos);
    controls.target.copy(orbitSaved.target);
    controls.minDistance = 0.5;
    controls.maxDistance = dist * 4;
    controls.update();

    // Punto de aparición para Caminar/VR: centro del modelo, buscando el piso hacia abajo
    const ray = new THREE.Raycaster(
      new THREE.Vector3(modelCenter.x, modelBox.min.y + 1.8, modelCenter.z),
      new THREE.Vector3(0, -1, 0)
    );
    const hit = ray.intersectObjects(pickables, false)[0];
    spawn = hit ? hit.point.clone() : new THREE.Vector3(modelCenter.x, modelBox.min.y, modelCenter.z);
    lastFeet.copy(spawn);

    $('loading').style.display = 'none';
    toast('Un dedo: rotar · Dos dedos: zoom y mover', 4000);
  },
  (e) => {
    if (e.lengthComputable) {
      const pct = Math.round((e.loaded / e.total) * 100);
      $('loadingBar').style.width = pct + '%';
      $('loadingText').textContent = `Cargando modelo… ${pct}%`;
    }
  },
  (err) => {
    console.error('No se pudo cargar el modelo', MODEL_URL, err);
    $('loadingText').textContent = 'No se pudo cargar ' + MODEL_URL;
    $('loadingBar').style.background = '#f87171';
  }
);

// ───────────────────────── Modos ─────────────────────────
let yaw = 0; // giro horizontal en modo Caminar (radianes)
let pitch = 0; // inclinación en modo Caminar
let pendingRecenter = false;
let recenterYaw = 0;
const lastFeet = new THREE.Vector3(); // posición de los pies al salir de Caminar/VR

function setHudActive(name) {
  ['Orbit', 'Walk', 'VR'].forEach((n) => $('btn' + n).classList.toggle('active', n.toLowerCase() === name));
}

function setMode(next) {
  if (next === mode) return;
  const prev = mode;

  // — salir del modo anterior —
  if (prev === 'orbit' && orbitSaved) {
    orbitSaved.pos.copy(camera.position);
    orbitSaved.target.copy(controls.target);
  }
  if (prev === 'walk' || prev === 'vr') lastFeet.copy(rig.position);
  if (prev === 'vr') {
    gyro.enabled = false;
    gyro.disconnect();
    gazeDot.visible = false;
    reticle.visible = false;
    // Conservar hacia dónde miraba para seguir en Caminar
    yaw = rig.rotation.y + gyro.getYaw();
    pitch = 0;
  }

  mode = next;
  document.body.classList.toggle('vr', next === 'vr');
  controls.enabled = next === 'orbit';
  setHudActive(next);

  // — entrar al nuevo modo —
  if (next === 'orbit') {
    rig.position.set(0, 0, 0);
    rig.rotation.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    camera.fov = 65;
    if (orbitSaved) {
      camera.position.copy(orbitSaved.pos);
      controls.target.copy(orbitSaved.target);
    }
    camera.updateProjectionMatrix();
    controls.update();
  } else {
    if (prev === 'orbit') rig.position.copy(lastFeet); // vuelve a donde se quedó (o al punto de aparición)
    camera.position.set(0, EYE_HEIGHT, 0);
    camera.fov = next === 'vr' ? 80 : 65;
    camera.updateProjectionMatrix();

    if (next === 'walk') {
      applyWalkLook();
    } else {
      // VR: la cámara obedece al giroscopio; el rig solo aporta el giro de "recentrado"
      gyro.connect();
      gyro.enabled = true;
      gazeDot.visible = true;
      pendingRecenter = true;
      recenterYaw = yaw;
      setTimeout(() => {
        if (mode === 'vr' && !gyro.hasData) {
          // sin datos del giroscopio: volver a Caminar para no dejar al usuario atrapado
          setMode('walk');
          toast('No llegan datos del giroscopio. Revisa permisos/sensores del teléfono.', 5000);
        }
      }, 2500);
    }
  }
  applySize();
  callFlutter('onModeChange', next);
}

function applyWalkLook() {
  rig.rotation.set(0, yaw, 0);
  camera.rotation.set(pitch, 0, 0);
}

function recenter() {
  rig.rotation.y = 0;
  gyro.update();
  rig.rotation.y = recenterYaw - gyro.getYaw();
}

// ───────────────────────── Teletransporte ─────────────────────────
const raycaster = new THREE.Raycaster();
const _n = new THREE.Vector3();
const _ndc = new THREE.Vector2();

/** Devuelve el punto del piso al que apunta el raycaster, o null si lo primero que toca no es piso. */
function pickFloor(maxDist = 25) {
  const h = raycaster.intersectObjects(pickables, false)[0];
  if (!h || !h.face || h.distance > maxDist) return null;
  _n.copy(h.face.normal).transformDirection(h.object.matrixWorld);
  return _n.y > 0.7 ? h.point.clone() : null;
}

function teleportTo(point) {
  const fade = $('fade');
  fade.style.opacity = 1;
  setTimeout(() => {
    rig.position.copy(point);
    fade.style.opacity = 0;
  }, 140);
}

function moveForward(meters) {
  const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  rig.position.addScaledVector(dir, meters);
}

function onTap(x, y) {
  if (mode === 'walk') {
    _ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(_ndc, camera);
    const p = pickFloor();
    if (p) teleportTo(p);
    else toast('Toca el piso para moverte', 1500);
  } else if (mode === 'vr' && reticle.visible) {
    teleportTo(reticle.position.clone().setY(reticle.position.y - 0.02));
  }
}

// ───────────────────────── Gestos táctiles ─────────────────────────
const pointers = new Map();
let tap = null;
let longPressTimer = null;
let pinchPrev = 0;

const pinchDistance = () => {
  const p = [...pointers.values()];
  return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
};

canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
  if (pointers.size === 1) {
    tap = { t: performance.now(), x: e.clientX, y: e.clientY, moved: false };
    if (mode === 'vr') {
      // mantener presionado 1 s en VR = salir a modo Caminar
      longPressTimer = setTimeout(() => {
        if (tap && !tap.moved) {
          tap = null;
          setMode('walk');
        }
      }, 1000);
    }
  } else {
    if (tap) tap.moved = true;
    clearTimeout(longPressTimer);
    if (pointers.size === 2) pinchPrev = pinchDistance();
  }
});

canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x;
  const dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;

  if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 12) {
    tap.moved = true;
    clearTimeout(longPressTimer);
  }

  if (mode === 'walk') {
    if (pointers.size === 1) {
      yaw -= dx * 0.005;
      pitch = clamp(pitch - dy * 0.005, -1.2, 1.2);
      applyWalkLook();
    } else if (pointers.size === 2) {
      const d = pinchDistance();
      moveForward((d - pinchPrev) * 0.03); // pellizcar/separar = avanzar/retroceder
      pinchPrev = d;
    }
  }
});

function endPointer(e, isCancel) {
  if (!pointers.has(e.pointerId)) return;
  if (!isCancel && pointers.size === 1 && tap && !tap.moved && performance.now() - tap.t < 500) {
    onTap(e.clientX, e.clientY);
  }
  pointers.delete(e.pointerId);
  clearTimeout(longPressTimer);
  if (pointers.size === 0) tap = null;
}
canvas.addEventListener('pointerup', (e) => endPointer(e, false));
canvas.addEventListener('pointercancel', (e) => endPointer(e, true));

// ───────────────────────── Botones ─────────────────────────
$('title').textContent = HOUSE_NAME;
$('btnBack').addEventListener('click', () => callFlutter('onExit'));
$('btnOrbit').addEventListener('click', () => setMode('orbit'));
$('btnWalk').addEventListener('click', () => {
  setMode('walk');
  toast('Un dedo: mirar · Toca el piso: ir ahí · Pellizco: avanzar', 4500);
});

$('btnVR').addEventListener('click', async () => {
  // El permiso del giroscopio (iOS) tiene que pedirse dentro de este toque.
  const ok = await GyroControls.requestPermission();
  if (!ok) {
    toast('Se necesita permiso de movimiento/orientación para el modo VR', 5000);
    return;
  }
  // Cuenta regresiva para dar tiempo de meter el teléfono al visor
  callFlutter('onModeChange', 'vr'); // Flutter gira la pantalla a horizontal
  const intro = $('intro');
  const count = $('count');
  intro.style.display = 'flex';
  let n = 4;
  count.textContent = n;
  const t = setInterval(() => {
    n -= 1;
    count.textContent = n;
    if (n <= 0) {
      clearInterval(t);
      intro.style.display = 'none';
      setMode('vr');
    }
  }, 1000);
});

// ───────────────────────── Control físico: joystick (Gamepad API) y teclado ─────────────────────────
// Convive con los gestos táctiles: si no hay control, todo sigue funcionando con toques.
const MOVE_SPEED = 1.6; // m/s al empujar el stick al máximo
const TURN_SPEED = 1.8; // rad/s con el stick derecho / teclas Q-E
const DEADZONE = 0.2;

const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (!keys.has(e.code)) showPadInfo('Tecla: ' + e.code);
  keys.add(e.code);
  if (mode !== 'orbit' && e.code.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

let padInfoTimer = null;
function showPadInfo(msg) {
  const el = $('padInfo');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(padInfoTimer);
  padInfoTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

function getPad() {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of list) if (p && p.connected) return p;
  return null;
}

let padId = null;
let lastAxesMsg = '';
const prevButtons = [];
const _fwd = new THREE.Vector3();
const _move = new THREE.Vector3();
const _down = new THREE.Raycaster();
_down.far = 1.2;
const _origin = new THREE.Vector3();
const _dn = new THREE.Vector3(0, -1, 0);
let lastSnap = 0;

/** Dirección horizontal hacia donde mira la cámara (en VR, hacia donde miras con la cabeza). */
function headingForward(out) {
  camera.getWorldDirection(out);
  out.y = 0;
  if (out.lengthSq() < 1e-4) out.set(-Math.sin(rig.rotation.y), 0, -Math.cos(rig.rotation.y));
  return out.normalize();
}

/** Mantiene los pies sobre el piso (rampas, escalones chicos) sin trepar paredes. */
function snapToFloor(now) {
  if (now - lastSnap < 80) return;
  lastSnap = now;
  _origin.set(rig.position.x, rig.position.y + 0.6, rig.position.z);
  _down.set(_origin, _dn);
  const h = _down.intersectObjects(pickables, false)[0];
  if (!h || !h.face) return;
  _n.copy(h.face.normal).transformDirection(h.object.matrixWorld);
  if (_n.y > 0.7 && Math.abs(h.point.y - rig.position.y) < 0.6) {
    rig.position.y += (h.point.y - rig.position.y) * 0.35;
  }
}

function updateInput(dt, now) {
  const gp = getPad();
  if (gp && gp.id !== padId) {
    padId = gp.id;
    showPadInfo('Control: ' + gp.id.slice(0, 48));
    $('padStatus').textContent = 'Control detectado ✓';
  } else if (!gp && padId) {
    padId = null;
    $('padStatus').textContent = 'Control: no detectado (mueve el joystick para activarlo)';
  }

  let mx = 0; // derecha(+) / izquierda(-)
  let mz = 0; // atrás(+) / adelante(-)
  let turn = 0;

  if (gp) {
    const axis = (i) => (Math.abs(gp.axes[i] || 0) > DEADZONE ? gp.axes[i] : 0);
    mx += axis(0);
    mz += axis(1);
    turn += axis(2);
    const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    if (btn(12)) mz -= 1; // cruceta
    if (btn(13)) mz += 1;
    if (btn(14)) mx -= 1;
    if (btn(15)) mx += 1;

    // Para saber qué manda tu control: se muestra un momento en pantalla
    const active = [];
    gp.axes.forEach((v, i) => { if (Math.abs(v) > DEADZONE) active.push(`eje${i}=${v.toFixed(2)}`); });
    const msg = active.join(' ');
    if (msg && msg !== lastAxesMsg) showPadInfo(msg);
    lastAxesMsg = msg;

    gp.buttons.forEach((b, i) => {
      if (b.pressed && !prevButtons[i]) {
        showPadInfo('Botón ' + i);
        if (mode === 'walk' || mode === 'vr') {
          if (i === 0) onTap(window.innerWidth / 2, window.innerHeight / 2); // A: teletransportar a donde miras
          if (i === 1 && mode === 'vr') setMode('walk'); // B: salir de VR
        }
      }
      prevButtons[i] = b.pressed;
    });
  }

  // Teclado (muchos controles de visor mandan flechas/WASD)
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyQ')) turn -= 1;
  if (keys.has('KeyE')) turn += 1;

  if (mode !== 'walk' && mode !== 'vr') return;

  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }

  if (turn) {
    if (mode === 'vr') rig.rotation.y -= turn * TURN_SPEED * dt;
    else { yaw -= turn * TURN_SPEED * dt; applyWalkLook(); }
  }

  if (mx || mz) {
    headingForward(_fwd);
    // derecha = adelante × arriba = (-fz, 0, fx)
    _move.set(_fwd.x * -mz + -_fwd.z * mx, 0, _fwd.z * -mz + _fwd.x * mx);
    rig.position.addScaledVector(_move, MOVE_SPEED * dt);
    snapToFloor(now);
  }
}

// ───────────────────────── Bucle de render ─────────────────────────
let lastRay = 0;
let lastTime = performance.now();

function updateReticle(now) {
  if (now - lastRay < 100) return; // el raycast cuesta: 10 veces por segundo basta
  lastRay = now;
  raycaster.setFromCamera(_ndc.set(0, 0), camera);
  const p = pickFloor();
  if (p) {
    reticle.position.copy(p).y += 0.02;
    reticle.visible = true;
  } else {
    reticle.visible = false;
  }
}

renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  if (mode === 'orbit') {
    controls.update();
  } else if (mode === 'vr') {
    if (pendingRecenter && gyro.hasData) {
      recenter();
      pendingRecenter = false;
    }
    gyro.update();
  }

  updateInput(dt, now); // joystick / teclado (después del giroscopio: usa hacia dónde miras)
  if (mode === 'vr') updateReticle(now);

  if (mode === 'vr') stereo.render(scene, camera);
  else renderer.render(scene, camera);
});