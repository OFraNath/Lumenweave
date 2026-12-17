/* Lumenweave — the loom: volumetric lantern beam, tension weaving,
   golden bridge spans, cyan wild-light nodes, and the final sky weave. */

import * as THREE from 'three';
import { PALETTE, TUNING } from './config.js';
import { bridgePoint } from './world.js';

const beamVert = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const beamFrag = /* glsl */`
  varying vec2 vUv;
  uniform float uTime;
  uniform float uStrength;   // 0..1
  uniform vec3 uColor;
  void main() {
    float along = vUv.y;                       // 0 at lantern -> 1 at tip
    float fall = pow(1.0 - along, 1.35);
    float streak = 0.75 + 0.25 * sin(along * 46.0 - uTime * 9.0 + vUv.x * 6.2831 * 3.0);
    float core = smoothstep(0.0, 0.25, along) * 0.4 + 0.6;
    float a = fall * streak * core * uStrength * 0.42;
    gl_FragColor = vec4(uColor, a);
  }
`;

function makeStepMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0xffd98a,
    emissive: PALETTE.amber,
    emissiveIntensity: 0.95,
    roughness: 0.35,
    metalness: 0.15,
    flatShading: true,
  });
}

export class Weaver {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);

    world.bridges = [];
    this.spans = [];
    this.charge = TUNING.chargeMax;
    this.tension = 0;
    this.activeIndex = 0;
    this.outOfReach = false;
    this.missTime = 0;      // persistent failed weave attempts (coaching)
    this.finaleProgress = 0;
    this.finaleActive = false;
    this.stabilizedUntil = 0;
    this.time = 0;

    this._buildBeam();
    this._buildFilaments();
    this._buildSkyBeam();
    this._buildSpans();
  }

  // ---------------- construction ----------------

  _buildBeam() {
    const geo = new THREE.CylinderGeometry(1.0, 0.04, 1, 18, 1, true);
    geo.translate(0, 0.5, 0);
    geo.rotateX(Math.PI / 2); // extends along +Z from origin
    this.beamMat = new THREE.ShaderMaterial({
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      uniforms: {
        uTime: { value: 0 },
        uStrength: { value: 0 },
        uColor: { value: new THREE.Color(PALETTE.gold) },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.beam = new THREE.Mesh(geo, this.beamMat);
    this.beam.visible = false;
    this.beam.frustumCulled = false;
    this.scene.add(this.beam);
  }

  _buildFilaments() {
    const n = 90;
    this.filN = n;
    const pos = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.filMat = new THREE.PointsMaterial({
      color: PALETTE.gold, size: 0.09, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    this.filaments = new THREE.Points(geo, this.filMat);
    this.filaments.visible = false;
    this.filaments.frustumCulled = false;
    this.scene.add(this.filaments);
  }

  _buildSkyBeam() {
    const geo = new THREE.CylinderGeometry(0.5, 0.12, 60, 12, 1, true);
    geo.translate(0, 30, 0);
    this.skyBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffe2a0, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    this.skyBeam = new THREE.Mesh(geo, this.skyBeamMat);
    this.skyBeam.visible = false;
    this.scene.add(this.skyBeam);
  }

  _buildSpans() {
    const defs = this.world.defs;
    for (let i = 0; i < defs.length - 1; i++) {
      const from = defs[i], to = defs[i + 1];
      const dir = new THREE.Vector3(to.x - from.x, 0, to.z - from.z).normalize();

      const a = new THREE.Vector3(
        from.x + dir.x * from.r * 0.82,
        from.y + 0.1,
        from.z + dir.z * from.r * 0.82
      );
      const b = new THREE.Vector3(
        to.x - dir.x * to.r * 0.82,
        to.y + 0.1,
        to.z - dir.z * to.r * 0.82
      );

      const wild = !!to.wild;
      const nodeBase = b.clone().add(new THREE.Vector3(0, 1.7, 0));
      const span = {
        index: i,
        act: to.act,
        wild,
        a, b,
        nodeBase,
        nodePos: nodeBase.clone(),
        locked: false,
        tension: 0,
        driftPhase: Math.random() * Math.PI * 2,
        fromIsland: i,
        toIsland: i + 1,
      };

      // loom node visual — a ring of light with a rune at its heart
      const nodeGroup = new THREE.Group();
      const ringColor = wild ? PALETTE.cyanHot : PALETTE.gold;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.05, 8, 24),
        new THREE.MeshStandardMaterial({
          color: ringColor, emissive: ringColor, emissiveIntensity: 1.5, roughness: 0.3,
        })
      );
      nodeGroup.add(ring);
      const ring2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.03, 6, 20),
        new THREE.MeshStandardMaterial({
          color: ringColor, emissive: ringColor, emissiveIntensity: 1.05, roughness: 0.3,
        })
      );
      ring2.rotation.x = Math.PI / 2.6;
      nodeGroup.add(ring2);
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 10, 8),
        new THREE.MeshBasicMaterial({
          color: ringColor, transparent: true, opacity: 0.10,
          blending: THREE.AdditiveBlending, depthWrite: false,
        })
      );
      nodeGroup.add(halo);
      nodeGroup.position.copy(span.nodePos);
      this.group.add(nodeGroup);
      span.nodeMesh = nodeGroup;
      span.ring = ring;
      span.ring2 = ring2;
      span.halo = halo;
      span.nodeColor = ringColor;

      // bridge object (collision + steps)
      const bridge = {
        a: span.a.clone(),
        b: span.b.clone(),
        halfW: 0.85,
        locked: false,
        progress: 0,
        span,
        steps: [],
        threads: null,
      };
      span.bridge = bridge;
      this.world.bridges.push(bridge);

      // pre-build step meshes (hidden until woven)
      const dist = a.distanceTo(b);
      const count = Math.max(6, Math.round(dist / 0.95));
      const stepMat = makeStepMaterial();
      const dirV = new THREE.Vector3().subVectors(b, a);
      const yaw = Math.atan2(dirV.x, dirV.z);
      for (let s = 0; s < count; s++) {
        const t = (s + 0.5) / count;
        const p = bridgePoint(a, b, t, new THREE.Vector3());
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.62), stepMat.clone());
        step.position.copy(p);
        step.rotation.y = yaw;
        step.castShadow = true;
        step.visible = false;
        step.userData = { t, born: -1 };
        this.group.add(step);
        bridge.steps.push(step);
      }

      this.spans.push(span);
    }
    this.total = this.spans.length;
  }

  // ---------------- runtime ----------------

  get activeSpan() {
    return this.spans[this.activeIndex] || null;
  }

  charge01() { return this.charge / TUNING.chargeMax; }

  /** Beam direction from player facing + aim offset. */
  beamDirection(player, aim, out = new THREE.Vector3()) {
    const yaw = player.facing + aim.x * 0.9;
    // Wide pitch range: the climb spans put nodes up to ~43° above the lantern,
    // so the beam must be able to point that high or it looks (and aims) unreachable.
    const pitch = THREE.MathUtils.clamp(aim.y * 1.35, -0.6, 0.75);
    out.set(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch)
    );
    return out;
  }

  /**
   * Per-frame weaving logic.
   * Returns { locked: spanIndex|null, pulseFired: bool, aiming: bool }
   */
  update(dt, input, player, now) {
    this.time = now;
    const events = { locked: null, pulseFired: false, aiming: false, weaving: false, missTime: 0 };

    const span = this.activeSpan;
    const lanternPos = player.lanternWorld(_lp);
    const beamDir = this.beamDirection(player, input.aim, _bd);

    // ---- finale: raise the lantern at the sanctuary ----
    if (this.finaleActive) {
      this.outOfReach = false;
      return this._updateFinale(dt, input, player, events);
    }

    if (!span) {
      this.outOfReach = false;
      this.beam.visible = false;
      this.filaments.visible = false;
      return events;
    }

    // wild node drift
    if (span.wild && now > this.stabilizedUntil) {
      const r = 1.15;
      span.nodePos.set(
        span.nodeBase.x + Math.cos(now * 1.3 + span.driftPhase) * r,
        span.nodeBase.y + Math.sin(now * 2.1 + span.driftPhase) * 0.5,
        span.nodeBase.z + Math.sin(now * 1.3 + span.driftPhase) * r
      );
    } else if (span.wild) {
      span.nodePos.lerp(span.nodeBase, Math.min(1, dt * 3));
    }
    span.nodeMesh.position.copy(span.nodePos);
    span.ring.rotation.y = now * 0.8;
    span.ring2.rotation.z = now * 1.1;

    // the thread can only be woven from where it begins — its origin island
    this.outOfReach = !this._inWeaveReach(player, span);

    // pulse to stabilize wild light
    if (input.pulsePressed) {
      if (span.wild && this.charge >= TUNING.pulseCost && !this.outOfReach &&
          lanternPos.distanceTo(span.nodePos) < TUNING.beamRange) {
        this.charge -= TUNING.pulseCost;
        this.stabilizedUntil = now + 2.6;
        events.pulseFired = true;
        span.halo.material.opacity = 0.4;
      }
    }

    // ---- beam & weaving ----
    const holding = input.weave > 0.06;
    const holdWeave = holding && !this.outOfReach; // far away, the thread ignores you
    const dist = lanternPos.distanceTo(span.nodePos);
    const inRange = dist < TUNING.beamRange;
    const toNode = _toNode.copy(span.nodePos).sub(lanternPos).normalize();
    let angle = beamDir.angleTo(toNode);
    const tol = span.wild && now > this.stabilizedUntil ? TUNING.beamTolerance * 0.8 : TUNING.beamTolerance;

    // gentle aim assist: near the node, the thread leans toward it
    if (inRange && angle < tol * 2.6) {
      beamDir.lerp(toNode, 0.45).normalize();
      angle = beamDir.angleTo(toNode);
    }
    const aimed = inRange && !this.outOfReach && angle < tol;
    events.aiming = aimed;

    // persistent failed attempts — weaving while the light never lands
    // (out of reach, off-angle, or out of range). main.js turns enough of
    // this into a gentle "the light did not align" coaching hint.
    if (holding && !aimed) this.missTime += dt;
    else this.missTime = Math.max(0, this.missTime - dt * 2.2);
    events.missTime = this.missTime;

    if (holdWeave && this.charge > 1) {
      events.weaving = true;
      this.charge = Math.max(0, this.charge - this._drainCharge(dt));
      span.tension = Math.min(1, span.tension + dt * TUNING.weaveRate * (aimed ? 1 : 0.12));
      this.tension = span.tension;
    } else {
      this.charge = Math.min(TUNING.chargeMax, this.charge + TUNING.chargeRegen * dt);
      if (!holdWeave) span.tension = Math.max(0, span.tension - dt * 0.06);
      this.tension = span.tension;
    }

    // beam visual — a faint, useless glimmer when out of reach
    const beamOn = holding || aimed;
    this.beam.visible = beamOn;
    if (beamOn) {
      const len = this.outOfReach ? TUNING.beamRange * 0.3
                : inRange ? Math.min(dist, TUNING.beamRange)
                : TUNING.beamRange * 0.45;
      this.beam.position.copy(lanternPos);
      this.beam.quaternion.setFromUnitVectors(_zAxis, beamDir);
      const spread = 0.35 + span.tension * 0.5 + (aimed ? 0.15 : 0);
      this.beam.scale.set(spread, spread, len);
      this.beamMat.uniforms.uTime.value = now;
      this.beamMat.uniforms.uStrength.value = this.outOfReach
        ? 0.09 // out of reach: a faint, useless glimmer
        : (holdWeave ? input.weave : 0.4) * (aimed ? 1 : 0.45);
      this.beamMat.uniforms.uColor.value.set(span.wild && now > this.stabilizedUntil ? PALETTE.cyanHot : PALETTE.gold);
    }

    // filaments spinning toward the node
    if (events.weaving && aimed) {
      this.filaments.visible = true;
      this._updateFilaments(lanternPos, span.nodePos, span.tension, now);
      this.filMat.opacity = 0.25 + span.tension * 0.75;
    } else {
      this.filaments.visible = false;
      this.filMat.opacity *= Math.pow(0.02, dt);
      if (this.filMat.opacity < 0.01) this.filaments.visible = false;
    }

    // node feedback
    const pulse = 0.5 + 0.5 * Math.sin(now * (aimed ? 7 : 2.2));
    span.ring.material.emissiveIntensity = 1.1 + pulse * (aimed ? 1.7 : 0.5);
    span.halo.material.opacity = Math.max(0.08, span.halo.material.opacity * Math.pow(0.1, dt)) + (aimed ? 0.12 : 0.03) * pulse;
    const ns = aimed ? 1.12 + pulse * 0.08 : 1;
    span.nodeMesh.scale.setScalar(ns);

    // bridge steps appear with the tension
    this._updateBridge(span, dt);

    // lock!
    if (span.tension >= 0.995) {
      span.locked = true;
      span.bridge.locked = true;
      span.bridge.progress = 1;
      span.nodeMesh.visible = false;
      events.locked = span.index;
      this.activeIndex++;
      this.tension = 0;
      this.missTime = 0;
      this._finalizeBridge(span);
    }

    return events;
  }

  _drainCharge(dt) { return TUNING.chargeDrain * dt * (1 + this.tension * 0.4); }

  /**
   * Can the player weave this span from where they stand?
   * The thread begins on its origin island, so you must stand on that island
   * (or on the bridge touching it). Margin is r + 2: the tightest edge-to-edge
   * gap between consecutive islands is ~7 units (isles 0→1 sit 16.97 apart,
   * minus radii 6 + 4), so the reach can never stretch back to the previous
   * island — yet the whole origin island, including its far rim, stays playable.
   * The final span is the exception: it is meant to be reached from afar —
   * from the stairway of steps below — so it gets a looser margin (r + 6)
   * and a taller y-tolerance, while still never reaching island 5 proper.
   */
  _inWeaveReach(player, span) {
    const isl = this.world.islands[span.fromIsland];
    if (!isl) return true;
    const isLast = span.index === this.total - 1;
    const dx = player.pos.x - isl.cx;
    const dz = player.pos.z - isl.cz;
    const rr = isl.r + (isLast ? 6 : 2);
    const yTol = isLast ? 4 : 3;
    return dx * dx + dz * dz < rr * rr && Math.abs(player.pos.y - isl.topY) < yTol;
  }

  _updateBridge(span, dt) {
    const br = span.bridge;
    const n = br.steps.length;
    for (let i = 0; i < n; i++) {
      const step = br.steps[i];
      const want = br.progress >= step.userData.t;
      if (want && !step.visible) {
        step.visible = true;
        step.userData.born = this.time;
        step.scale.setScalar(0.01);
      }
      if (step.visible) {
        const age = this.time - step.userData.born;
        const s = Math.min(1, age * 3.2);
        const pop = 1 + Math.sin(Math.min(1, age * 3.2) * Math.PI) * 0.35;
        step.scale.set(s * pop, s, s * pop);
        // locked steps breathe gently
        if (br.locked) {
          step.material.emissiveIntensity = 0.85 + 0.35 * Math.sin(this.time * 2 + step.userData.t * 9);
        }
      }
    }
    if (!br.locked) br.progress = span.tension;
  }

  _finalizeBridge(span) {
    const br = span.bridge;
    // golden edge threads along the span
    const pts = [];
    const N = 40;
    for (let i = 0; i <= N; i++) {
      pts.push(bridgePoint(br.a, br.b, i / N, new THREE.Vector3()));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: PALETTE.gold, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending,
    });
    br.threads = new THREE.Line(geo, mat);
    this.group.add(br.threads);

    // anchor glints at both ends
    for (const p of [br.a, br.b]) {
      const glint = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshStandardMaterial({
          color: PALETTE.gold, emissive: PALETTE.gold, emissiveIntensity: 1.7,
        })
      );
      glint.position.copy(p).add(new THREE.Vector3(0, 0.25, 0));
      this.group.add(glint);
    }
  }

  _updateFilaments(from, to, tension, now) {
    const pos = this.filaments.geometry.getAttribute('position');
    const mid = _mid.copy(from).lerp(to, 0.5);
    mid.y += 1.2 + tension * 0.8;
    for (let i = 0; i < this.filN; i++) {
      const t = i / (this.filN - 1);
      // quadratic bezier + spinning jitter
      const it = 1 - t;
      _p.set(
        it * it * from.x + 2 * it * t * mid.x + t * t * to.x,
        it * it * from.y + 2 * it * t * mid.y + t * t * to.y,
        it * it * from.z + 2 * it * t * mid.z + t * t * to.z
      );
      const w = Math.sin(t * 22 - now * 7 + i) * 0.14 * (0.4 + tension);
      _p.x += Math.cos(i * 2.4 + now * 3) * w;
      _p.y += Math.sin(i * 1.7 + now * 4) * w;
      pos.setXYZ(i, _p.x, _p.y, _p.z);
    }
    pos.needsUpdate = true;
  }

  // ---------------- finale ----------------

  beginFinale() {
    this.finaleActive = true;
    this.skyBeam.visible = true;
  }

  _updateFinale(dt, input, player, events) {
    const lanternPos = player.lanternWorld(_lp);
    if (input.weave > 0.2) {
      this.finaleProgress = Math.min(1, this.finaleProgress + dt * 0.22);
    } else {
      this.finaleProgress = Math.max(0, this.finaleProgress - dt * 0.05);
    }
    const p = this.finaleProgress;

    this.skyBeam.position.copy(lanternPos);
    this.skyBeamMat.opacity = p * 0.5;
    this.skyBeam.scale.set(0.6 + p * 1.6, 0.4 + p * 1.2, 0.6 + p * 1.6);

    // the angled lantern beam yields to the rising sky beam as the weave completes
    const beamFade = Math.max(0, 1 - p * 1.9); // angled beam fully gone by ~53%
    this.beam.visible = beamFade > 0.02;
    if (this.beam.visible) {
      const beamDir = this.beamDirection(player, { x: 0, y: Math.max(0.5, input.aim.y + 0.5) }, _bd);
      this.beam.position.copy(lanternPos);
      this.beam.quaternion.setFromUnitVectors(_zAxis, beamDir);
      const len = 10 + p * 40;
      this.beam.scale.set(0.5 + p, 0.5 + p, len);
      this.beamMat.uniforms.uTime.value = this.time;
      this.beamMat.uniforms.uStrength.value = (0.4 + p) * beamFade;
    }

    events.weaving = input.weave > 0.2;
    this.tension = p;
    events.finaleDone = p >= 1;
    return events;
  }

  updateVisuals(dt, now) {
    // idle shimmer on locked bridges
    for (const br of this.world.bridges) {
      if (br.locked && br.threads) {
        br.threads.material.opacity = 0.38 + 0.2 * Math.sin(now * 1.6 + br.a.x);
      }
    }
  }
}

const _lp = new THREE.Vector3();
const _bd = new THREE.Vector3();
const _toNode = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _p = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);