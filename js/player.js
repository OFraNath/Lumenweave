/* Lumenweave — the wanderer: cloaked figure with a brass lantern.
   Weight-calibrated walking, cape motion, ground/bridge collision, void recovery. */

import * as THREE from 'three';
import { PALETTE, TUNING } from './config.js';
import { bridgePoint } from './world.js';

export class Player {
  constructor(scene, world) {
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.facing = Math.PI;           // yaw
    this.grounded = true;
    this.speed = 0;
    this.distanceMoved = 0;
    this.onBridge = false;
    this._walkPhase = 0;

    this._build();
    this.respawnTo(new THREE.Vector3(0, 0, 0));
  }

  _build() {
    // ---- cloak ----
    const capeMat = new THREE.MeshStandardMaterial({
      color: PALETTE.cape, roughness: 0.8, metalness: 0.05,
      flatShading: true, side: THREE.DoubleSide,
    });
    const capeDarkMat = new THREE.MeshStandardMaterial({
      color: PALETTE.capeDark, roughness: 0.85, metalness: 0.05, flatShading: true,
    });

    this.body = new THREE.Group();
    this.group.add(this.body);

    // robe — tall cone
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.55, 8, 1), capeMat);
    robe.position.y = 0.78;
    robe.castShadow = true;
    this.body.add(robe);

    // hood
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.30, 7, 6), capeMat);
    hood.position.y = 1.62;
    hood.scale.set(1, 1.15, 1.05);
    hood.castShadow = true;
    this.body.add(hood);

    // face shadow
    const face = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0x120d06 })
    );
    face.position.set(0, 1.6, 0.16);
    this.body.add(face);

    // cape flare — a second cone behind, sways with motion
    this.cape = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.3, 7, 1, true), capeDarkMat);
    this.cape.position.set(0, 0.72, -0.14);
    this.cape.rotation.x = 0.16;
    this.body.add(this.cape);

    // ---- lantern (held forward in right hand) ----
    this.lantern = new THREE.Group();
    const brass = new THREE.MeshStandardMaterial({
      color: PALETTE.brass, roughness: 0.4, metalness: 0.8, flatShading: true,
    });
    const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.3, 6), brass);
    this.lantern.add(frame);
    const capTop = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 6), brass);
    capTop.position.y = 0.2;
    this.lantern.add(capTop);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 5, 10), brass);
    ring.position.y = 0.3;
    this.lantern.add(ring);

    // glowing core
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0xffe9b0, emissive: PALETTE.gold, emissiveIntensity: 1.8,
      roughness: 0.3,
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.095, 1), this.coreMat);
    this.lantern.add(core);
    this.core = core;

    // glass halo
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 8, 6),
      new THREE.MeshBasicMaterial({
        color: PALETTE.gold, transparent: true, opacity: 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.lantern.add(glass);

    this.light = new THREE.PointLight(PALETTE.gold, 1.9, 17, 1.7);
    this.lantern.add(this.light);

    // arm holding lantern
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.55, 5), capeDarkMat);
    arm.position.set(0.34, 1.18, 0.22);
    arm.rotation.set(0.9, 0, -0.5);
    this.body.add(arm);

    this.lantern.position.set(0.52, 1.12, 0.42);
    this.body.add(this.lantern);
  }

  /** World position of the lantern core (beam origin). */
  lanternWorld(out = new THREE.Vector3()) {
    return this.core.getWorldPosition(out);
  }

  respawnTo(p) {
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.group.position.copy(p);
  }

  /** Find the best ground surface under/near the player. Returns { y, onBridge } or null. */
  _groundAt(x, z, y) {
    let best = null;

    for (const isl of this.world.islands) {
      const dx = x - isl.cx, dz = z - isl.cz;
      if (dx * dx + dz * dz <= isl.r * isl.r * 0.96) {
        if (y >= isl.topY - 0.6 && (!best || isl.topY > best.y)) {
          best = { y: isl.topY, onBridge: false };
        }
      }
    }

    for (const br of this.world.bridges) {
      if (!br.locked && br.progress < 1) continue;
      const t = this._segT(br, x, z);
      if (t < 0 || t > 1) continue;
      const p = bridgePoint(br.a, br.b, t, _tmpA);
      const dx = x - p.x, dz = z - p.z;
      const halfW = br.halfW + 0.35;
      if (dx * dx + dz * dz <= halfW * halfW) {
        const sy = p.y + 0.06;
        if (y >= sy - 0.75 && (!best || sy > best.y)) {
          best = { y: sy, onBridge: true };
        }
      }
    }
    return best;
  }

  _segT(br, x, z) {
    const ax = br.a.x, az = br.a.z, bx = br.b.x, bz = br.b.z;
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1e-6) return -1;
    return ((x - ax) * dx + (z - az) * dz) / len2;
  }

  update(dt, input, camYaw, frozen = false) {
    // ---- desired velocity, camera-relative ----
    // frozen: during cinematic camera holds the view swings away from the
    // movement basis, so walk input is ignored — otherwise the wanderer
    // steers blind and can run off a ledge mid-cinematic.
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    // forward = -Z rotated by camYaw
    const fx = -sin, fz = -cos;
    const rx = cos, rz = -sin;
    const moveY = frozen ? 0 : input.move.y;
    const moveX = frozen ? 0 : input.move.x;
    const wishX = fx * moveY + rx * moveX;
    const wishZ = fz * moveY + rz * moveX;
    const wishLen = Math.hypot(wishX, wishZ);

    const target = TUNING.walkSpeed;
    let tvx = 0, tvz = 0;
    if (wishLen > 0.01) {
      const mag = Math.min(1, wishLen);
      tvx = (wishX / wishLen) * target * mag;
      tvz = (wishZ / wishLen) * target * mag;
    }

    const accel = this.grounded ? TUNING.accel : TUNING.accel * 0.35;
    this.vel.x += (tvx - this.vel.x) * Math.min(1, accel * dt * 0.55);
    this.vel.z += (tvz - this.vel.z) * Math.min(1, accel * dt * 0.55);

    if (this.grounded) {
      this.vel.y = TUNING.gravity * 0.15; // stay pinned unless stepping off
    } else {
      this.vel.y += TUNING.gravity * dt;
    }

    const prevX = this.pos.x, prevZ = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;

    // ---- ground collision ----
    const ground = this._groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (ground) {
      if (this.pos.y <= ground.y + 0.02 && this.vel.y <= 0.5) {
        if (!this.grounded && this.vel.y < -4) this._landed = true;
        this.pos.y = ground.y;
        this.vel.y = 0;
        this.grounded = true;
        this.onBridge = ground.onBridge;
      } else {
        this.grounded = false;
      }
    } else {
      this.grounded = false;
      this.onBridge = false;
    }

    // ---- facing: turn toward movement with inertia ----
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.speed = hSpeed;
    if (hSpeed > 0.3) {
      const targetYaw = Math.atan2(this.vel.x, this.vel.z);
      let dy = targetYaw - this.facing;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.facing += dy * Math.min(1, dt * 7);
    }
    this.group.rotation.y = this.facing;
    this.group.position.copy(this.pos);

    // ---- micro-animation: walk bob, cape sway ----
    this._walkPhase += dt * hSpeed * 2.4;
    const bob = this.grounded ? Math.sin(this._walkPhase * 2) * 0.045 * Math.min(1, hSpeed / 3) : 0;
    this.body.position.y = bob;
    this.body.rotation.z = Math.sin(this._walkPhase) * 0.05 * Math.min(1, hSpeed / 3);
    this.body.rotation.x = -Math.min(0.14, hSpeed * 0.03);
    // cape trails behind motion
    this.cape.rotation.x = 0.16 + hSpeed * 0.05 + Math.sin(this._walkPhase * 1.3) * 0.05;
    this.cape.rotation.z = -this.body.rotation.z * 1.6;

    this.distanceMoved += Math.hypot(this.pos.x - prevX, this.pos.z - prevZ);
    return this._landed ? (this._landed = false, true) : false;
  }

  /** Lantern brightness follows charge & weaving. */
  setLantern(charge01, tension) {
    const base = 0.45 + charge01 * 1.7;
    this.light.intensity = base + tension * 2.6;
    this.coreMat.emissiveIntensity = 1.15 + charge01 * 1.05 + tension * 2.5;
    const s = 1 + tension * 0.35 + Math.sin(performance.now() * 0.004) * 0.05;
    this.core.scale.setScalar(s);
  }
}

const _tmpA = new THREE.Vector3();