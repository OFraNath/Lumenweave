/* Lumenweave — the companion: a tiny luminous moth-spirit that orbits the
   wanderer, darts to wild light while weaving, and leads the way home. */

import * as THREE from 'three';
import { PALETTE } from './config.js';

export class Companion {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this.body = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.09, 1),
      new THREE.MeshStandardMaterial({
        color: 0xfff3d0, emissive: PALETTE.gold, emissiveIntensity: 2.3, roughness: 0.3,
      })
    );
    this.group.add(this.body);

    // flutter wings — two small planes
    const wingMat = new THREE.MeshBasicMaterial({
      color: 0xffe9b0, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
    });
    this.wingL = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.13), wingMat);
    this.wingR = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.13), wingMat);
    this.wingL.position.x = -0.1;
    this.wingR.position.x = 0.1;
    this.group.add(this.wingL, this.wingR);

    this.light = new THREE.PointLight(PALETTE.gold, 0.8, 6, 1.8);
    this.group.add(this.light);

    // glow trail
    this.trailN = 26;
    const pos = new Float32Array(this.trailN * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.trailMat = new THREE.PointsMaterial({
      color: PALETTE.gold, size: 0.06, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.trail = new THREE.Points(geo, this.trailMat);
    this.trail.frustumCulled = false;
    scene.add(this.trail);
    this._trailInit = false;

    this.pos = new THREE.Vector3(0, 2, 0);
    this.vel = new THREE.Vector3();
    this.mode = 'orbit';       // orbit | dart | ascend
    this.dartTarget = null;
  }

  dartTo(p) {
    this.dartTarget = p.clone();
    this.mode = 'dart';
  }

  ascend() { this.mode = 'ascend'; }

  update(dt, time, playerPos, playerYaw, weaving, tension) {
    // desired position
    const desired = _desired;
    if (this.mode === 'ascend') {
      desired.copy(playerPos).add(_off.set(
        Math.sin(time * 0.7) * 1.2,
        3.5 + Math.sin(time * 1.3) * 0.8 + tension * 3,
        Math.cos(time * 0.9) * 1.2
      ));
    } else if (this.mode === 'dart' && this.dartTarget) {
      const orbitA = time * 2.2;
      desired.copy(this.dartTarget).add(_off.set(
        Math.cos(orbitA) * 0.9,
        0.5 + Math.sin(time * 3.1) * 0.3,
        Math.sin(orbitA) * 0.9
      ));
      if (!weaving) {
        this.mode = 'orbit';
        this.dartTarget = null;
      }
    } else {
      // orbit the wanderer's shoulder
      const a = time * 1.15;
      const side = Math.sin(playerYaw + Math.PI * 0.5);
      const fwd = Math.cos(playerYaw + Math.PI * 0.5);
      desired.copy(playerPos).add(_off.set(
        side * 0.9 + Math.cos(a) * 0.45 + Math.sin(playerYaw) * 0.55,
        1.9 + Math.sin(time * 1.7) * 0.25,
        fwd * 0.9 + Math.sin(a) * 0.45 + Math.cos(playerYaw) * 0.55
      ));
    }

    // springy chase
    _delta.copy(desired).sub(this.pos);
    const dist = _delta.length();
    _delta.normalize();
    const speed = this.mode === 'dart' ? 7 : 3.4;
    this.vel.lerp(_delta.multiplyScalar(Math.min(speed, dist * 3)), Math.min(1, dt * 4));
    this.pos.add(this.vel.clone().multiplyScalar(dt));

    this.group.position.copy(this.pos);

    // wings flutter
    const flap = Math.sin(time * 24) * 0.9;
    this.wingL.rotation.y = flap;
    this.wingR.rotation.y = -flap;
    this.body.material.emissiveIntensity = 2.0 + Math.sin(time * 6) * 0.55 + tension * 1.5;
    this.light.intensity = 0.7 + tension * 1.2;

    // trail
    const attr = this.trail.geometry.getAttribute('position');
    if (!this._trailInit) {
      for (let i = 0; i < this.trailN; i++) attr.setXYZ(i, this.pos.x, this.pos.y, this.pos.z);
      this._trailInit = true;
    }
    // shift
    const arr = attr.array;
    for (let i = this.trailN - 1; i > 0; i--) {
      arr[i * 3] = arr[(i - 1) * 3];
      arr[i * 3 + 1] = arr[(i - 1) * 3 + 1];
      arr[i * 3 + 2] = arr[(i - 1) * 3 + 2];
    }
    arr[0] = this.pos.x; arr[1] = this.pos.y; arr[2] = this.pos.z;
    attr.needsUpdate = true;
  }
}

const _desired = new THREE.Vector3();
const _off = new THREE.Vector3();
const _delta = new THREE.Vector3();