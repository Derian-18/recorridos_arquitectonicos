// Control de cámara por giroscopio (DeviceOrientation).
// three.js ya no incluye DeviceOrientationControls, así que va aquí (~50 líneas).
import * as THREE from 'three';

const _euler = new THREE.Euler();
const _q0 = new THREE.Quaternion();
const _q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90° en X
const _zee = new THREE.Vector3(0, 0, 1);
const _rad = THREE.MathUtils.degToRad;

export class GyroControls {
  constructor(camera) {
    this.camera = camera;
    this.enabled = false;
    this.hasData = false; // true cuando llega el primer evento válido
    this._alpha = 0;
    this._beta = 0;
    this._gamma = 0;
    this._screenAngle = 0;

    this._onOrientation = (e) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      this._alpha = e.alpha;
      this._beta = e.beta;
      this._gamma = e.gamma;
      this.hasData = true;
    };
    this._onScreen = () => {
      this._screenAngle =
        (window.screen.orientation && window.screen.orientation.angle) ||
        window.orientation ||
        0;
    };
  }

  /** iOS 13+ exige pedir permiso desde un gesto del usuario (un toque). */
  static async requestPermission() {
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function') {
      try {
        return (await D.requestPermission()) === 'granted';
      } catch (_) {
        return false;
      }
    }
    return true; // Android / navegadores sin permiso explícito
  }

  connect() {
    this._onScreen();
    window.addEventListener('deviceorientation', this._onOrientation);
    window.addEventListener('orientationchange', this._onScreen);
    if (window.screen.orientation) {
      window.screen.orientation.addEventListener('change', this._onScreen);
    }
  }

  disconnect() {
    window.removeEventListener('deviceorientation', this._onOrientation);
    window.removeEventListener('orientationchange', this._onScreen);
    if (window.screen.orientation) {
      window.screen.orientation.removeEventListener('change', this._onScreen);
    }
    this.hasData = false;
  }

  /** Escribe la orientación del teléfono en camera.quaternion. */
  update() {
    if (!this.enabled || !this.hasData) return;
    _euler.set(_rad(this._beta), _rad(this._alpha), -_rad(this._gamma), 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
    this.camera.quaternion.multiply(_q1);
    this.camera.quaternion.multiply(_q0.setFromAxisAngle(_zee, -_rad(this._screenAngle)));
  }

  /** Giro horizontal (yaw) actual de la cámara respecto a su padre. */
  getYaw() {
    return new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ').y;
  }
}
