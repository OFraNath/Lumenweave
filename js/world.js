/* Lumenweave — the world: floating dark-slate islands, cyan crystals,
   carved runes, drifting tiles, the sanctuary monolith, dust motes. */

import * as THREE from 'three';
import { PALETTE } from './config.js';

/** Shared curve for woven bridges: straight span with a gentle luminous arc. */
export function bridgePoint(a, b, t, out = new THREE.Vector3()) {
  out.lerpVectors(a, b, t);
  out.y += Math.sin(Math.PI * t) * 0.9;
  return out;
}

function makeRuneTexture(seed) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#ffd98a';
  g.lineWidth = 5;
  g.lineCap = 'round';
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s % 1000) / 1000; };
  g.beginPath();
  let x = 30 + rnd() * 20, y = 20 + rnd() * 15;
  g.moveTo(x, y);
  const strokes = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < strokes; i++) {
    x = 24 + rnd() * 80; y = 20 + rnd() * 88;
    g.lineTo(x, y);
  }
  g.stroke();
  // small orbit mark
  g.beginPath();
  g.arc(64, 64, 44 + rnd() * 10, rnd() * 3, rnd() * 3 + 2.2);
  g.lineWidth = 2.5;
  g.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function jitterGeometry(geo, amount) {
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + (Math.random() - 0.5) * amount,
      pos.getY(i) + (Math.random() - 0.5) * amount * 0.6,
      pos.getZ(i) + (Math.random() - 0.5) * amount
    );
  }
  geo.computeVertexNormals();
  return geo;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.islands = [];       // { cx, cz, r, topY }
    this.crystals = [];      // { mesh, phase, baseY }
    this.runes = [];         // { mesh, phase }
    this.tiles = [];         // { mesh, center, radius, phase, speed }
    this.pebbles = [];       // { mesh, phase, baseY }

    this._materials();
    this._layout();
    this._dust();
  }

  _materials() {
    this.slateMat = new THREE.MeshStandardMaterial({
      color: PALETTE.slate, roughness: 0.95, metalness: 0.05, flatShading: true,
    });
    this.slateDarkMat = new THREE.MeshStandardMaterial({
      color: PALETTE.slateDark, roughness: 1, metalness: 0, flatShading: true,
    });
    this.topMat = new THREE.MeshStandardMaterial({
      color: 0x2c3457, roughness: 0.85, metalness: 0.08, flatShading: true,
    });
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: PALETTE.cyan, emissive: PALETTE.cyan, emissiveIntensity: 1.1,
      roughness: 0.25, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.92,
    });
    this.crystalMatHot = new THREE.MeshStandardMaterial({
      color: PALETTE.cyanHot, emissive: PALETTE.cyanHot, emissiveIntensity: 1.25,
      roughness: 0.25, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.92,
    });
  }

  _layout() {
    // The journey: a fractured stairway of islands climbing toward the sanctuary.
    const defs = [
      { x: 0, y: 0, z: 0, r: 6.0, act: 0 },
      { x: 15, y: 0.5, z: -8, r: 4.0, act: 0 },
      { x: 29, y: 2, z: -18, r: 4.0, act: 1, wild: true },
      { x: 43, y: 4.5, z: -28, r: 4.5, act: 1, tiles: true },
      { x: 56, y: 8, z: -40, r: 4.0, act: 1, wild: true },
      { x: 64, y: 15, z: -54, r: 3.6, act: 2 },
      { x: 70, y: 23, z: -70, r: 3.6, act: 2 },
      // sanctuary sits at 28.5 (not 32): the final thread must meet the beam
      // from island 6 — a 9-unit climb left the node at ~46°, past comfortable
      // beam pitch; 5.5 keeps the ascent but lets the beam meet it naturally.
      { x: 74, y: 28.5, z: -88, r: 7.0, act: 3, sanctuary: true },
    ];
    this.defs = defs;

    defs.forEach((d, i) => {
      const island = this._island(d, i);
      this.islands.push({ cx: d.x, cz: d.z, r: d.r, topY: d.y, def: d, group: island });
    });

    // loose pebbles drifting in the void near the path
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const d0 = defs[Math.min(defs.length - 2, Math.floor(t * defs.length))];
      const d1 = defs[Math.min(defs.length - 1, Math.floor(t * defs.length) + 1)];
      const px = THREE.MathUtils.lerp(d0.x, d1.x, Math.random()) + (Math.random() - 0.5) * 14;
      const py = THREE.MathUtils.lerp(d0.y, d1.y, Math.random()) - 4 - Math.random() * 8;
      const pz = THREE.MathUtils.lerp(d0.z, d1.z, Math.random()) + (Math.random() - 0.5) * 14;
      const g = new THREE.DodecahedronGeometry(0.18 + Math.random() * 0.4, 0);
      jitterGeometry(g, 0.1);
      const m = new THREE.Mesh(g, Math.random() > 0.75 ? this.crystalMat : this.slateDarkMat);
      m.position.set(px, py, pz);
      this.group.add(m);
      this.pebbles.push({ mesh: m, phase: Math.random() * Math.PI * 2, baseY: py, spin: (Math.random() - 0.5) * 0.4 });
    }
  }

  _island(d, index) {
    const g = new THREE.Group();
    g.position.set(d.x, d.y, d.z);

    // walking top disc
    const top = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r * 0.94, 0.6, 9, 1), this.topMat);
    top.position.y = -0.3;
    top.receiveShadow = true;
    g.add(top);

    // faceted rocky underside
    const underGeo = new THREE.CylinderGeometry(d.r * 0.94, d.r * 0.12, d.r * 1.5, 8, 3);
    jitterGeometry(underGeo, d.r * 0.16);
    const under = new THREE.Mesh(underGeo, this.slateMat);
    under.position.y = -0.6 - d.r * 0.75;
    under.castShadow = true;
    g.add(under);

    // scattered surface rocks
    const rockCount = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < rockCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = d.r * (0.45 + Math.random() * 0.45);
      const s = 0.2 + Math.random() * 0.5;
      const rg = new THREE.IcosahedronGeometry(s, 0);
      jitterGeometry(rg, s * 0.4);
      const rock = new THREE.Mesh(rg, this.slateDarkMat);
      rock.position.set(Math.cos(a) * rr, s * 0.4, Math.sin(a) * rr);
      rock.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      rock.castShadow = true;
      g.add(rock);
    }

    // cyan crystals — resonance / instability markers
    if (d.wild || d.sanctuary || index % 2 === 1) {
      const nCrys = d.wild ? 4 : 2;
      for (let i = 0; i < nCrys; i++) {
        const a = (i / nCrys) * Math.PI * 2 + index;
        const rr = d.r * 0.72;
        const h = 0.8 + Math.random() * 0.9;
        const cg = new THREE.ConeGeometry(0.16 + Math.random() * 0.12, h, 5);
        const crys = new THREE.Mesh(cg, d.wild ? this.crystalMatHot : this.crystalMat);
        crys.position.set(Math.cos(a) * rr, h * 0.5, Math.sin(a) * rr);
        crys.rotation.z = (Math.random() - 0.5) * 0.35;
        g.add(crys);
        this.crystals.push({ mesh: crys, phase: Math.random() * Math.PI * 2, baseY: crys.position.y });
      }
    }

    // carved runes on the surface — pulse when lit
    const runeCount = d.sanctuary ? 5 : 1 + (index % 2);
    for (let i = 0; i < runeCount; i++) {
      const a = (i / runeCount) * Math.PI * 2 + index * 1.7;
      const tex = makeRuneTexture(1234 + index * 97 + i * 31);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0.28,
        color: PALETTE.gold, blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(Math.cos(a) * d.r * 0.55, 0.02, Math.sin(a) * d.r * 0.55);
      g.add(plane);
      this.runes.push({ mesh: plane, phase: Math.random() * Math.PI * 2 });
    }

    // orbiting stone tiles around tile islands
    if (d.tiles) {
      for (let i = 0; i < 7; i++) {
        const tg = new THREE.BoxGeometry(1.1, 0.14, 0.8);
        const tile = new THREE.Mesh(tg, this.slateMat);
        tile.castShadow = true;
        g.add(tile);
        this.tiles.push({
          mesh: tile, center: g.position, radius: d.r + 2.4 + Math.random() * 1.5,
          phase: (i / 7) * Math.PI * 2, speed: 0.12 + Math.random() * 0.06,
        });
      }
    }

    // sanctuary monolith + standing stones
    if (d.sanctuary) {
      const mono = new THREE.Mesh(new THREE.BoxGeometry(2.2, 11, 2.2), this.slateDarkMat);
      mono.position.set(0, 5.5, -d.r * 0.35);
      mono.castShadow = true;
      g.add(mono);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.6, 4), this.slateMat);
      cap.position.set(0, 11.8, -d.r * 0.35);
      cap.rotation.y = Math.PI / 4;
      g.add(cap);

      // glowing rune faces on the monolith
      for (let i = 0; i < 3; i++) {
        const tex = makeRuneTexture(777 + i * 53);
        const mat = new THREE.MeshBasicMaterial({
          map: tex, transparent: true, opacity: 0.38, color: PALETTE.gold,
          blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), mat);
        face.position.set(0, 2.6 + i * 3.1, -d.r * 0.35 + 1.12);
        g.add(face);
        this.runes.push({ mesh: face, phase: i * 2.1 });
      }

      // ring of standing stones
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const st = new THREE.Mesh(
          new THREE.BoxGeometry(0.7, 2.2 + Math.random(), 0.7),
          this.slateMat
        );
        st.position.set(Math.cos(a) * d.r * 0.6, 1.1, Math.sin(a) * d.r * 0.6);
        st.rotation.y = a;
        st.castShadow = true;
        g.add(st);
      }

      // beacon crystal at the summit heart
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), this.crystalMatHot);
      beacon.position.set(0, 2.4, 1.5);
      g.add(beacon);
      this.crystals.push({ mesh: beacon, phase: 0, baseY: 2.4 });
      this.beacon = beacon;
    }

    this.group.add(g);
    return g;
  }

  _dust() {
    const n = 240;
    const pos = new Float32Array(n * 3);
    this.dustSeeds = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * 30, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 30], i * 3);
      this.dustSeeds[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0xffe0a0, size: 0.07, transparent: true, opacity: 0.36,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    this.dust = new THREE.Points(geo, this.dustMat);
    this.scene.add(this.dust);
  }

  update(dt, time, playerPos) {
    // crystals hover-breathe
    for (const c of this.crystals) {
      c.mesh.position.y = c.baseY + Math.sin(time * 1.4 + c.phase) * 0.12;
      c.mesh.rotation.y += dt * 0.4;
    }
    // runes pulse softly
    for (const r of this.runes) {
      r.mesh.material.opacity = 0.2 + 0.16 * (0.5 + 0.5 * Math.sin(time * 1.1 + r.phase));
    }
    // orbiting tiles
    for (const t of this.tiles) {
      const a = t.phase + time * t.speed;
      t.mesh.position.set(
        t.center.x + Math.cos(a) * t.radius - t.center.x,
        Math.sin(time * 0.8 + t.phase) * 0.5 + 0.6,
        t.center.z + Math.sin(a) * t.radius - t.center.z
      );
      t.mesh.rotation.y = -a;
      t.mesh.rotation.z = Math.sin(time * 0.6 + t.phase) * 0.08;
    }
    // pebbles drift
    for (const p of this.pebbles) {
      p.mesh.position.y = p.baseY + Math.sin(time * 0.5 + p.phase) * 0.6;
      p.mesh.rotation.y += dt * p.spin;
    }
    // dust wraps around the player
    const pos = this.dust.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      y += dt * 0.25;
      x += Math.sin(time * 0.4 + this.dustSeeds[i]) * dt * 0.2;
      if (x - playerPos.x > 15) x -= 30; else if (x - playerPos.x < -15) x += 30;
      if (z - playerPos.z > 15) z -= 30; else if (z - playerPos.z < -15) z += 30;
      if (y - playerPos.y > 9) y -= 18; else if (y - playerPos.y < -9) y += 18;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }
}