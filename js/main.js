/* Lumenweave — main orchestration.
   States: title → play → ending. Owns the loop, checkpoints, acts,
   cinematic beats, and the journey from first thread to woven starlight. */

import * as THREE from 'three';
import { PALETTE, TUNING, ACTS } from './config.js';
import { Input } from './input.js';
import { Soundscape } from './audio.js';
import { Sky } from './sky.js';
import { World, bridgePoint } from './world.js';
import { Player } from './player.js';
import { Weaver } from './weave.js';
import { Companion } from './companion.js';
import { CinematicCamera } from './camera.js';
import { UI } from './ui.js';
import { PostFX } from './postfx.js';

class Game {
  constructor() {
    this.state = 'title';
    this.time = 0;
    this.clock = new THREE.Clock();

    // ---------- renderer ----------
    this.canvas = document.getElementById('game');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // ---------- scene ----------
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(PALETTE.indigo, 0.013);

    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 900);
    this.camera.position.set(0, 6, 12);

    // lights: cold moonlight + indigo ambient; the lantern is the warm heart
    this.hemi = new THREE.HemisphereLight(0x3a4a7a, 0x0c0f1e, 0.34);
    this.scene.add(this.hemi);

    this.moon = new THREE.DirectionalLight(PALETTE.moon, 0.55);
    this.moon.position.set(-30, 50, 20);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(2048, 2048);
    this.moon.shadow.camera.left = -30;
    this.moon.shadow.camera.right = 30;
    this.moon.shadow.camera.top = 30;
    this.moon.shadow.camera.bottom = -30;
    this.moon.shadow.camera.far = 140;
    this.moon.shadow.bias = -0.0004;
    this.scene.add(this.moon);
    this.scene.add(this.moon.target);

    // ---------- systems ----------
    this.input = new Input();
    this.audio = new Soundscape();
    this.sky = new Sky(this.scene);
    this.world = new World(this.scene);
    this.player = new Player(this.scene, this.world);
    this.weaver = new Weaver(this.scene, this.world);
    this.companion = new Companion(this.scene);
    this.camDir = new CinematicCamera(this.camera);
    this.ui = new UI();
    this.postfx = new PostFX(this.renderer, this.scene, this.camera);

    // ---------- journey state ----------
    this.checkpoint = new THREE.Vector3(0, 0, 0);
    this.checkpointIsland = 0;
    this.actsShown = new Set([0]);
    this.lockedCount = 0;
    this.finaleStarted = false;
    this.endingAt = 0;
    this.promptState = 'full';
    this._firstWeaveHinted = false;
    this._misalignedHintedFor = -1; // span index already coached ("light did not align")
    this._darkenAt = 0;             // ending: when the world slowly fades to black

    this.ui.el.replayBtn.addEventListener('click', () => {
      // remember the rebirth so the new page rises slowly from the dark
      try { sessionStorage.setItem('lumenweave-reborn', '1'); } catch (_) {}
      this.ui.el.replayBtn.disabled = true;
      const end = this.ui.el.ending;
      end.style.transition = 'opacity .9s ease';
      end.style.opacity = '0';
      setTimeout(() => window.location.reload(), 950);
    });
    window.addEventListener('resize', () => this._onResize());

    this.ui.setPrompt(UI.prompts(this.input).full, 0);
    this.ui.setStrength(0, 0);
    this.ui.setCharge(1);

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postfx.setSize(w, h);
  }

  // ---------- title ----------
  _tryBegin() {
    if (this.state !== 'title') return;
    this.state = 'play';
    this.audio.init();
    this.ui.fadeTitle();
    this.ui.showHUD();
    const p = UI.prompts(this.input);
    this.ui.setPrompt(p.full, 11000);
    this.ui.showAct(ACTS[0].name, ACTS[0].line);
    this.audio.chime(261.63, 0.14);
  }

  // ---------- beats ----------
  _onSpanLocked(span) {
    this.lockedCount++;
    this.sky.ignite(span.index);
    this.audio.chime(392 + span.index * 24, 0.24);
    this.audio.setMusicLevel(this.lockedCount); // the score grows one voice per span
    this.postfx.flash(1.0);
    this.input.rumble(1, 0);

    const mid = bridgePoint(span.bridge.a, span.bridge.b, 0.5, new THREE.Vector3());
    this.camDir.hold(mid, 1.5);
    this.camDir.pulseVista(1);

    const pct = Math.round((this.lockedCount / this.weaver.total) * 100);
    this.ui.setStrength(pct, this.lockedCount);
    this.ui.showTension(0);

    // companion rejoices then settles
    this.companion.dartTo(mid);

    const allDone = this.lockedCount >= this.weaver.total;
    if (!allDone) {
      const next = this.weaver.activeSpan;
      if (next && next.wild && !this._wildHinted) {
        this._wildHinted = true;
        const p = UI.prompts(this.input);
        setTimeout(() => {
          if (this.state === 'play') this.ui.setPrompt(p.pulse, 9000);
        }, 3500);
      }
      // one span left — the last thread climbs steep; coach the angle
      if (this.lockedCount === this.weaver.total - 1 && !this._lastSpanHinted) {
        this._lastSpanHinted = true;
        const p = UI.prompts(this.input);
        setTimeout(() => {
          if (this.state === 'play') this.ui.setPrompt(p.lastSpan, 12000);
        }, 4000);
      }
    }
  }

  _updateActCards() {
    // act follows the island the player currently stands on / heads toward
    const targetIsland = Math.min(
      this.world.defs.length - 1,
      this.weaver.activeIndex + 1
    );
    const act = this.world.defs[targetIsland].act;
    if (!this.actsShown.has(act) && act > 0) {
      this.actsShown.add(act);
      const a = ACTS[Math.min(act, ACTS.length - 1)];
      this.ui.showAct(a.name, a.line);
      this.audio.chime(329.63, 0.12);
    }
  }

  _checkCheckpoint() {
    const p = this.player.pos;
    for (let i = 0; i < this.world.islands.length; i++) {
      const isl = this.world.islands[i];
      const dx = p.x - isl.cx, dz = p.z - isl.cz;
      if (dx * dx + dz * dz < isl.r * isl.r * 0.55 && Math.abs(p.y - isl.topY) < 1.2) {
        if (i > this.checkpointIsland) {
          this.checkpointIsland = i;
          this.checkpoint.set(isl.cx, isl.topY, isl.cz);
        }
      }
    }
  }

  _respawn() {
    this.audio.fall();
    this.ui.flashRespawn();
    this.player.respawnTo(this.checkpoint);
    // gentle forgiveness: keep half the current weave
    const span = this.weaver.activeSpan;
    if (span) span.tension *= 0.5;
    this.weaver.tension = span ? span.tension : 0;
    this.companion.mode = 'orbit';
    this.postfx.flash(0.6);
  }

  _maybeStartFinale() {
    if (this.finaleStarted) return;
    if (this.lockedCount < this.weaver.total) return;
    // player must stand on the sanctuary
    const isl = this.world.islands[this.world.islands.length - 1];
    const p = this.player.pos;
    const dx = p.x - isl.cx, dz = p.z - isl.cz;
    if (dx * dx + dz * dz < isl.r * isl.r && Math.abs(p.y - isl.topY) < 1.5) {
      this.finaleStarted = true;
      this.weaver.beginFinale();
      this.ui.setPrompt(UI.prompts(this.input).finale, 0);
      this.ui.showAct(ACTS[3].name, ACTS[3].line, 5000);
      this.audio.finale();
      this.companion.ascend();
    }
  }

  _startEnding() {
    this.state = 'ending';
    this.ui.hideHUD();
    this.sky.igniteAll();
    this.audio.finale();
    this.audio.beginEndingMusic();   // the score swells into a triumphant flourish
    this.weaver.beam.visible = false;      // the vertical sky beam has taken over
    this.weaver.filaments.visible = false;
    this.ui.setStrength(100, this.weaver.total + 1); // the eighth star completes the crown
    this.postfx.flash(1.4);
    this.endingAt = this.time + 9;
    // the text arrives, is read in silence with the full score swelling,
    // then — 13 s later — everything slowly darkens
    this._darkenAt = this.endingAt + 13;
  }

  // ---------- loop ----------
  _loop() {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;
    const now = this.time;

    this.input.update(dt);

    if (this.state === 'title') {
      if (this.input.anyPressed) this._tryBegin();
      this.sky.update(dt);
      this.world.update(dt, now, this.player.pos);
      this.companion.update(dt, now, this.player.pos, this.player.facing, false, 0);
      this.player.setLantern(1, 0);
      this.camDir.update(dt, this.player.pos, this.player.facing, false, 0, null, 'title');
      this.postfx.update(dt, now);
      this.postfx.render();
      return;
    }

    if (this.state === 'play') {
      // ---- weaving & player ----
      const events = this.weaver.update(dt, this.input, this.player, now);

      if (events.locked !== null) {
        this._onSpanLocked(this.weaver.spans[events.locked]);
        this._updateActCards();
      }

      // freeze walking while a cinematic camera hold is framing the beat
      this.player.update(dt, this.input, this.camDir.yaw, this.camDir.holdTime > 0);

      // companion behavior
      if (events.aiming && this.weaver.activeSpan) {
        this.companion.dartTo(this.weaver.activeSpan.nodePos);
      }

      // void recovery
      if (this.player.pos.y < this.checkpoint.y - TUNING.killDepth) {
        this._respawn();
      }

      this._checkCheckpoint();
      if (!this.finaleStarted) this._maybeStartFinale();

      // charge / lantern / audio sync
      this.player.setLantern(this.weaver.charge01(), this.weaver.tension);
      this.ui.setCharge(this.weaver.charge01());

      const strength = Math.round(
        ((this.lockedCount + (this.weaver.activeSpan ? this.weaver.activeSpan.tension : 0))
          / this.weaver.total) * 100
      );
      this.ui.setStrength(Math.min(100, strength), this.lockedCount);
      this.ui.showTension(events.weaving ? this.weaver.tension : 0);

      // contextual prompts
      this._updatePrompt(events);

      // haptics follow tension & instability
      let rumble = this.weaver.tension * 0.7;
      const span = this.weaver.activeSpan;
      if (span && span.wild && now > this.weaver.stabilizedUntil && events.weaving) {
        rumble += 0.15 + 0.1 * Math.sin(now * 9); // unstable void whisper
      }
      this.input.rumble(rumble, dt);

      this.audio.update(dt, {
        weaving: events.weaving,
        tension: this.weaver.tension,
        speed: this.player.speed / TUNING.walkSpeed,
        grounded: this.player.grounded,
        onBridge: this.player.onBridge,
        distanceMoved: this.player.distanceMoved,
        progress: this.lockedCount / this.weaver.total,
      });
      this.player.distanceMoved = 0;

      // finale completion
      if (events.finaleDone) this._startEnding();

      // camera + lights follow
      const aimTarget = this.weaver.activeSpan ? this.weaver.activeSpan.nodePos : null;
      this.camDir.update(dt, this.player.pos, this.player.facing, events.weaving, this.weaver.tension, aimTarget, 'play');
      this.moon.position.set(this.player.pos.x - 30, this.player.pos.y + 50, this.player.pos.z + 20);
      this.moon.target.position.copy(this.player.pos);

      // ambient story lighting: warmer & brighter as the sky mends
      const mend = this.lockedCount / this.weaver.total;
      this.hemi.intensity = 0.34 + mend * 0.24;
      this.scene.fog.density = 0.013 - mend * 0.002;

      this.sky.update(dt);
      this.world.update(dt, now, this.player.pos);
      this.companion.update(dt, now, this.player.pos, this.player.facing, events.weaving, this.weaver.tension);
      this.weaver.updateVisuals(dt, now);
      this.postfx.update(dt, now);
      this.postfx.render();
      return;
    }

    // ---- ending ----
    // keep the audio world alive in this state — the score swells here
    this.audio.update(dt, {
      weaving: false, tension: 0, speed: 0, grounded: true, onBridge: false,
      distanceMoved: 0, progress: 1,
    });
    this.sky.update(dt);
    this.world.update(dt, now, this.player.pos);
    this.companion.update(dt, now, this.player.pos, this.player.facing, false, 0.6);
    this.player.setLantern(1, 0.6);
    this.weaver.updateVisuals(dt, now);
    this.camDir.update(dt, this.player.pos, this.player.facing, false, 0, null, 'ending');
    this.postfx.update(dt, now);
    this.postfx.render();

    if (this.time > this.endingAt && this.ui.el.ending.classList.contains('hidden')) {
      this.ui.showEnding();
    }
    // after the text has been read: the world slowly dims to black
    if (this._darkenAt && this.time > this._darkenAt) {
      this._darkenAt = 0;
      this.ui.fadeToBlack();
      this.audio.slowFade(10);
    }
  }

  _updatePrompt(events) {
    if (this.finaleStarted) return;
    const p = UI.prompts(this.input);
    const span = this.weaver.activeSpan;

    if (span && events.aiming && !this._firstWeaveHinted) {
      this._firstWeaveHinted = true;
      this.ui.setPrompt(p.weave, 8000);
    }
    if (this._firstWeaveHinted && this.lockedCount === 0 && span && !events.aiming) {
      // player wandered off the thread — re-guide
      if (Math.random() < 0.004) this.ui.setPrompt(p.weave, 4000);
    }
    // the light never lands while the player keeps trying — coach once per span
    if (span && events.missTime > TUNING.missHintAfter && this._misalignedHintedFor !== span.index) {
      this._misalignedHintedFor = span.index;
      this.ui.setPrompt(p.misaligned, 9000);
    }
  }
}

// boot
try {
  window.__lumenweave = new Game();
  // returning from an ending via "Weave again": the title emerges
  // slowly from the dark instead of popping back in
  try {
    if (sessionStorage.getItem('lumenweave-reborn')) {
      sessionStorage.removeItem('lumenweave-reborn');
      const veil = document.createElement('div');
      veil.id = 'blackout';
      veil.style.zIndex = '40'; // over everything, title included
      veil.style.opacity = '1';
      document.body.appendChild(veil);
      void veil.offsetWidth; // reflow so the fade actually runs
      veil.style.transition = 'opacity 4.5s ease';
      veil.style.opacity = '0';
      setTimeout(() => veil.remove(), 5200);
    }
  } catch (_) { /* storage blocked — just start normally */ }
} catch (err) {
  const el = document.getElementById('pressStart');
  if (el) el.textContent = 'the lantern failed to ignite — see console';
  console.error(err);
}