/* Lumenweave — sky: indigo dome with nebula haze, twinkling stars,
   and constellations that ignite gold as spans are woven. */

import * as THREE from 'three';
import { PALETTE } from './config.js';

const domeVert = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const domeFrag = /* glsl */`
  varying vec3 vDir;
  uniform float uTime;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 p) {
    vec3 i = floor(p); vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.1; a *= 0.5; }
    return v;
  }

  void main() {
    float h = vDir.y * 0.5 + 0.5;
    vec3 deep = vec3(0.043, 0.055, 0.133);   // #0b0e22
    vec3 mid  = vec3(0.078, 0.098, 0.212);   // #141936
    vec3 soft = vec3(0.149, 0.188, 0.337);   // #263056
    vec3 col = mix(deep, mid, smoothstep(0.0, 0.45, h));
    col = mix(col, soft, smoothstep(0.55, 1.0, h) * 0.55);

    // nebula veils
    float n = fbm(vDir * 3.0 + vec3(0.0, uTime * 0.004, uTime * 0.002));
    float n2 = fbm(vDir * 6.0 - vec3(uTime * 0.003, 0.0, 0.0));
    vec3 nebA = vec3(0.16, 0.13, 0.34);
    vec3 nebB = vec3(0.05, 0.16, 0.24);
    col += nebA * smoothstep(0.52, 0.85, n) * 0.5;
    col += nebB * smoothstep(0.58, 0.9, n2) * 0.35;

    // faint warm breath near the horizon (lantern light on the void)
    col += vec3(0.10, 0.06, 0.02) * (1.0 - abs(vDir.y)) * 0.35;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const starVert = /* glsl */`
  attribute float aSize;
  attribute float aPhase;
  varying float vTwinkle;
  uniform float uTime;
  void main() {
    vTwinkle = 0.62 + 0.38 * sin(uTime * (1.2 + aPhase) + aPhase * 7.0);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (300.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const starFrag = /* glsl */`
  varying float vTwinkle;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float a = smoothstep(0.5, 0.05, d) * vTwinkle;
    gl_FragColor = vec4(vec3(0.75, 0.82, 1.0), a);
  }
`;

const consVert = /* glsl */`
  attribute float aLit;
  varying float vLit;
  void main() {
    vLit = aLit;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = (2.6 + aLit * 5.0) * (300.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const consFrag = /* glsl */`
  varying float vLit;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float core = smoothstep(0.5, 0.0, d);
    vec3 dim = vec3(0.30, 0.34, 0.52) * 0.35;
    vec3 lit = vec3(1.0, 0.78, 0.34) * 1.6;
    vec3 col = mix(dim, lit, vLit);
    float a = core * mix(0.35, 1.0, vLit);
    gl_FragColor = vec4(col, a);
  }
`;

export class Sky {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.time = 0;

    // dome
    this.domeMat = new THREE.ShaderMaterial({
      vertexShader: domeVert,
      fragmentShader: domeFrag,
      uniforms: { uTime: { value: 0 } },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 24), this.domeMat);
    this.group.add(dome);

    // background stars
    const starCount = 1600;
    const pos = new Float32Array(starCount * 3);
    const size = new Float32Array(starCount);
    const phase = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(395);
      if (v.y < -60) v.y = Math.abs(v.y); // fewer stars below
      pos.set([v.x, v.y, v.z], i * 3);
      size[i] = 0.6 + Math.random() * 1.8;
      phase[i] = Math.random();
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    this.starMat = new THREE.ShaderMaterial({
      vertexShader: starVert,
      fragmentShader: starFrag,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.group.add(new THREE.Points(starGeo, this.starMat));

    // constellations
    this.constellations = [];
    const patterns = this._makePatterns();
    patterns.forEach((pts, ci) => {
      const az = (ci / patterns.length) * Math.PI * 2 + 0.4;
      const el = 0.35 + (ci % 3) * 0.22;
      const center = new THREE.Vector3(
        Math.cos(az) * Math.cos(el),
        Math.sin(el),
        Math.sin(az) * Math.cos(el)
      ).multiplyScalar(370);

      const n = pts.length;
      const cPos = new Float32Array(n * 3);
      const lit = new Float32Array(n);
      // tangent basis around center
      const up = new THREE.Vector3(0, 1, 0);
      const t1 = new THREE.Vector3().crossVectors(up, center).normalize();
      const t2 = new THREE.Vector3().crossVectors(center, t1).normalize();
      pts.forEach((p, i) => {
        const v = center.clone()
          .addScaledVector(t1, p[0] * 34)
          .addScaledVector(t2, p[1] * 34);
        cPos.set([v.x, v.y, v.z], i * 3);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
      geo.setAttribute('aLit', new THREE.BufferAttribute(lit, 1));
      const mat = new THREE.ShaderMaterial({
        vertexShader: consVert,
        fragmentShader: consFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      const points = new THREE.Points(geo, mat);
      this.group.add(points);

      // thread lines between stars
      const linePts = [];
      for (let i = 0; i < n - 1; i++) {
        linePts.push(
          new THREE.Vector3().fromArray(cPos, i * 3),
          new THREE.Vector3().fromArray(cPos, (i + 1) * 3)
        );
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
      const lineMat = new THREE.LineBasicMaterial({
        color: PALETTE.gold, transparent: true, opacity: 0, fog: false,
        blending: THREE.AdditiveBlending,
      });
      const lines = new THREE.LineSegments(lineGeo, lineMat);
      this.group.add(lines);

      this.constellations.push({
        lit: 0, targetLit: 0, mat, geo, lines, lineMat, points,
      });
    });
  }

  _makePatterns() {
    // small hand-placed star walks (x,y in local tangent space)
    return [
      [[0, 0], [0.5, 0.35], [1.1, 0.2], [1.5, -0.3], [1.0, -0.7]],       // the Shuttle
      [[0, 0.4], [0.45, 0], [0.9, 0.35], [0.7, 0.9], [0.15, 0.85]],      // the Loom
      [[0, 0], [0.6, 0.15], [1.0, -0.25], [1.6, -0.1], [1.9, 0.4]],      // the Thread
      [[0, 0.6], [0.4, 0.2], [0.3, -0.4], [0.9, -0.6], [1.4, -0.2]],     // the Moth
      [[0, 0], [0.35, 0.5], [0.9, 0.55], [1.25, 0.05], [0.85, -0.5], [0.3, -0.45]], // the Wheel
      [[0, 0.2], [0.55, 0.45], [1.15, 0.3], [1.45, -0.2], [0.95, -0.65], [0.35, -0.5]], // the Anchor
      [[0, 0], [0.5, -0.3], [1.1, -0.15], [1.5, 0.35]],                  // the Ascent
      [[0, 0], [0.3, 0.55], [0.85, 0.75], [1.35, 0.4], [1.2, -0.25], [0.6, -0.5], [0.1, -0.3]], // the Crown
    ];
  }

  /** Light up constellation index i (0-based, wraps). */
  ignite(i) {
    const c = this.constellations[i % this.constellations.length];
    c.targetLit = 1;
  }

  igniteAll() {
    this.constellations.forEach((c) => { c.targetLit = 1; });
  }

  update(dt) {
    this.time += dt;
    this.domeMat.uniforms.uTime.value = this.time;
    this.starMat.uniforms.uTime.value = this.time;

    for (const c of this.constellations) {
      if (Math.abs(c.lit - c.targetLit) > 0.001) {
        c.lit += (c.targetLit - c.lit) * Math.min(1, dt * 0.7);
        const attr = c.geo.getAttribute('aLit');
        for (let i = 0; i < attr.count; i++) attr.array[i] = c.lit;
        attr.needsUpdate = true;
        c.lineMat.opacity = c.lit * 0.5;
      }
    }
  }
}