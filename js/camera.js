/* Lumenweave — camera: damped follow with weave push-ins, vista pulls,
   and micro-cinematic holds. Never a hard cut. */

import * as THREE from 'three';
import { TUNING } from './config.js';

export class CinematicCamera {
  constructor(camera) {
    this.cam = camera;
    this.yaw = Math.PI;                 // orbit yaw around player
    this.dist = TUNING.camDist;
    this.height = TUNING.camHeight;
    this.fov = 55;
    this.lookTarget = new THREE.Vector3();
    this._curLook = new THREE.Vector3();
    this._curPos = new THREE.Vector3();

    this.holdTime = 0;
    this.holdPos = new THREE.Vector3();
    this.holdLook = new THREE.Vector3();
    this._holdBlend = 0;

    this.vista = 0;                     // 0..1 extra pull-back
    this.shake = 0;

    this.initialized = false;
  }

  /** Brief dramatic hold: frame a point from a side angle. */
  hold(worldPos, duration = 1.4) {
    this.holdPos.copy(worldPos).add(new THREE.Vector3(4.5, 2.6, 4.5));
    this.holdLook.copy(worldPos);
    this.holdTime = duration;
  }

  pulseVista(amount = 1) { this.vista = Math.max(this.vista, amount); }

  update(dt, playerPos, playerYaw, weaving, tension, aimTarget, mode = 'play') {
    const cam = this.cam;

    if (mode === 'title') {
      // slow reverent orbit around the start island
      const t = performance.now() * 0.001;
      const a = t * 0.12;
      _desired.set(
        playerPos.x + Math.sin(a) * 11,
        playerPos.y + 4.5 + Math.sin(t * 0.3) * 0.8,
        playerPos.z + Math.cos(a) * 11
      );
      _look.copy(playerPos).add(_tmp.set(0, 1.6, 0));
      this._smoothTo(_desired, _look, dt, 1.2);
      return;
    }

    if (mode === 'ending') {
      // crane up and away, serene
      const t = performance.now() * 0.001;
      const a = t * 0.08;
      _desired.set(
        playerPos.x + Math.sin(a) * 16,
        playerPos.y + 9 + Math.sin(t * 0.2) * 1.5,
        playerPos.z + Math.cos(a) * 16
      );
      _look.copy(playerPos).add(_tmp.set(0, 4, 0));
      this._smoothTo(_desired, _look, dt, 0.7);
      return;
    }

    // ---- play mode ----
    // yaw chases the player's facing gently; weave nudges it toward the target
    let desiredYaw = playerYaw + Math.PI; // behind the wanderer
    if (weaving && aimTarget) {
      const toT = _tmp.copy(aimTarget).sub(playerPos);
      desiredYaw = Math.atan2(toT.x, toT.z) + Math.PI;
    }
    let dy = desiredYaw - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * Math.min(1, dt * 1.6);

    // distance: pull back while weaving across voids, and on vistas
    let dist = TUNING.camDist + this.vista * 4.5 + tension * 1.2;
    let height = TUNING.camHeight + this.vista * 1.6;
    this.vista = Math.max(0, this.vista - dt * 0.45);

    _desired.set(
      playerPos.x + Math.sin(this.yaw) * dist,
      playerPos.y + height,
      playerPos.z + Math.cos(this.yaw) * dist
    );

    // look slightly ahead + toward the weave target
    _look.copy(playerPos).add(_tmp.set(0, 1.5, 0));
    if (weaving && aimTarget) {
      _look.lerp(aimTarget, 0.35);
    }

    // micro-cinematic hold overrides framing briefly
    if (this.holdTime > 0) {
      this.holdTime -= dt;
      this._holdBlend = Math.min(1, this._holdBlend + dt * 3);
      _desired.lerp(this.holdPos, this._holdBlend);
      _look.lerp(this.holdLook, this._holdBlend);
      if (this.holdTime <= 0) this._holdBlend = 0;
    }

    this._smoothTo(_desired, _look, dt, weaving ? 2.6 : 3.4);

    // fov breathes with tension
    const targetFov = this.fov + tension * 4 + this.vista * 6;
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 2);
    cam.updateProjectionMatrix();
  }

  _smoothTo(desired, look, dt, stiffness) {
    if (!this.initialized) {
      this._curPos.copy(desired);
      this._curLook.copy(look);
      this.initialized = true;
    }
    const k = Math.min(1, dt * stiffness);
    this._curPos.lerp(desired, k);
    this._curLook.lerp(look, k);
    this.cam.position.copy(this._curPos);
    this.cam.lookAt(this._curLook);
  }
}

const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();
const _tmp = new THREE.Vector3();