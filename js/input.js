/* Lumenweave — controller-first input.
   Gamepad: L-stick walk · RT analog weave · R-stick beam aim · LB pulse · A pulse.
   Keyboard/mouse fallback: WASD · Space/LMB weave · mouse aim · E pulse.
   Touch (phones): left-thumb stick walk · right-half drag beam aim ·
   hold ◉ weave · ✦ pulse. */

import * as THREE from 'three';

const DEAD = 0.16;

function dz(v) {
  const a = Math.abs(v);
  if (a < DEAD) return 0;
  return Math.sign(v) * (a - DEAD) / (1 - DEAD);
}

export class Input {
  constructor() {
    this.move = new THREE.Vector2(0, 0);      // x strafe, y forward
    this.aim = new THREE.Vector2(0, 0);       // beam aim offset (radians-ish units)
    this.weave = 0;                           // 0..1 analog trigger
    this.pulsePressed = false;                // edge-triggered
    this.anyPressed = false;                  // edge (for title screen)
    this.gamepadActive = false;

    this._keys = new Set();
    this._mouseDown = false;
    this._mouseDX = 0;
    this._mouseDY = 0;
    this._prevPulse = false;
    this._prevAny = false;
    this._rumbleTimer = 0;
    this._gp = null;

    // touch state (additive channel — see _touchDown/_touchMove/_touchUp)
    this.touchActive = false;
    this._touch = {
      stickId: null, baseX: 0, baseY: 0, moveX: 0, moveY: 0,
      aimId: null, aimX: 0, aimY: 0, dx: 0, dy: 0,
      weaveId: null, pulseId: null, tap: false,
    };
    this._stickBase = null;
    this._stickKnob = null;

    window.addEventListener('keydown', (e) => {
      this._keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this._keys.delete(e.code));
    window.addEventListener('mousedown', (e) => { if (e.button === 0) this._mouseDown = true; });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this._mouseDown = false; });
    window.addEventListener('mousemove', (e) => {
      this._mouseDX += e.movementX || 0;
      this._mouseDY += e.movementY || 0;
    });
    window.addEventListener('gamepadconnected', (e) => { this._gp = e.gamepad; });
    window.addEventListener('gamepaddisconnected', () => { this._gp = null; });

    // touch — only engages once a real finger arrives, so desktop stays clean
    window.addEventListener('pointerdown', (e) => this._touchDown(e), { passive: false });
    window.addEventListener('pointermove', (e) => this._touchMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this._touchUp(e));
    window.addEventListener('pointercancel', (e) => this._touchUp(e));
  }

  // ---------------- touch controls ----------------

  _touchDown(e) {
    if (e.pointerType !== 'touch') return;
    e.preventDefault();
    if (!this.touchActive) {
      this.touchActive = true;
      this._buildTouchUI();
      document.body.classList.add('touch');
    }
    const t = this._touch;
    const el = e.target && e.target.closest ? e.target.closest('[data-touch]') : null;
    const act = el ? el.getAttribute('data-touch') : null;
    t.tap = true; // any-press edge (starts the game from the title)

    if (act === 'weave') {
      t.weaveId = e.pointerId;
      el.classList.add('on');
    } else if (act === 'pulse') {
      t.pulseId = e.pointerId;
      el.classList.add('on');
    } else if (e.clientX < window.innerWidth * 0.45 && t.stickId === null) {
      // dynamic joystick: materializes where the thumb lands
      t.stickId = e.pointerId;
      t.baseX = e.clientX;
      t.baseY = e.clientY;
      t.moveX = 0;
      t.moveY = 0;
      this._stickBase.style.left = e.clientX + 'px';
      this._stickBase.style.top = e.clientY + 'px';
      this._stickBase.classList.add('on');
      this._stickKnob.style.transform = 'translate(-50%, -50%)';
    } else if (t.aimId === null) {
      // right half: drag anywhere to steer the beam
      t.aimId = e.pointerId;
      t.aimX = e.clientX;
      t.aimY = e.clientY;
    }
  }

  _touchMove(e) {
    if (e.pointerType !== 'touch') return;
    const t = this._touch;
    if (e.pointerId === t.stickId) {
      e.preventDefault();
      const R = 64; // px of travel for full deflection
      let dx = e.clientX - t.baseX;
      let dy = e.clientY - t.baseY;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
      t.moveX = dx / R;
      t.moveY = -dy / R; // screen-down is backward
      this._stickKnob.style.transform =
        `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    } else if (e.pointerId === t.aimId) {
      e.preventDefault();
      t.dx += e.clientX - t.aimX;
      t.dy += e.clientY - t.aimY;
      t.aimX = e.clientX;
      t.aimY = e.clientY;
    }
  }

  _touchUp(e) {
    const t = this._touch;
    if (e.pointerType !== 'touch') return;
    if (e.pointerId === t.stickId) {
      t.stickId = null;
      t.moveX = 0;
      t.moveY = 0;
      this._stickBase.classList.remove('on');
    }
    if (e.pointerId === t.aimId) t.aimId = null;
    if (e.pointerId === t.weaveId) {
      t.weaveId = null;
      const b = document.querySelector('[data-touch="weave"]');
      if (b) b.classList.remove('on');
    }
    if (e.pointerId === t.pulseId) {
      t.pulseId = null;
      const b = document.querySelector('[data-touch="pulse"]');
      if (b) b.classList.remove('on');
    }
  }

  _buildTouchUI() {
    const wrap = document.createElement('div');
    wrap.id = 'touch-ui';
    wrap.innerHTML =
      '<div id="stick-base"><div id="stick-knob"></div></div>' +
      '<div class="t-btn" data-touch="pulse">✦</div>' +
      '<div class="t-btn" data-touch="weave">WEAVE</div>';
    document.body.appendChild(wrap);
    this._stickBase = wrap.querySelector('#stick-base');
    this._stickKnob = wrap.querySelector('#stick-knob');
  }

  /** Call once per frame BEFORE reading state. */
  update(dt) {
    this.anyPressed = false;

    // --- gamepad ---
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) if (p && p.connected) { gp = p; break; }
    this._gp = gp;

    let mx = 0, my = 0, ax = 0, ay = 0, weave = 0, pulse = false, any = false;

    if (gp) {
      this.gamepadActive = true;
      mx = dz(gp.axes[0] || 0);
      my = -dz(gp.axes[1] || 0);
      ax = dz(gp.axes[2] || 0);
      ay = -dz(gp.axes[3] || 0);
      const rt = gp.buttons[7];
      weave = rt ? (typeof rt.value === 'number' ? rt.value : (rt.pressed ? 1 : 0)) : 0;
      pulse = !!(gp.buttons[4] && gp.buttons[4].pressed) || !!(gp.buttons[0] && gp.buttons[0].pressed);
      any = gp.buttons.some((b) => b && (b.pressed || b.value > 0.3));
    }

    // --- touch (additive) ---
    const t = this._touch;
    if (this.touchActive) {
      mx += t.moveX;
      my += t.moveY;
      if (t.weaveId !== null) weave = Math.max(weave, 1);
      if (t.pulseId !== null) pulse = true;
      ax += t.dx * 0.005;
      ay += -t.dy * 0.005;
      t.dx = 0;
      t.dy = 0;
      if (t.tap) { any = true; t.tap = false; }
    }

    // --- keyboard / mouse fallback (additive) ---
    const k = this._keys;
    if (k.has('KeyW') || k.has('ArrowUp')) my += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (k.has('Space') || this._mouseDown) weave = Math.max(weave, 1);
    if (k.has('KeyE') || k.has('ShiftLeft')) pulse = true;
    if (k.size > 0 || this._mouseDown) any = true;

    // mouse steering feeds the same aim channel as the right stick
    ax += this._mouseDX * 0.004;
    ay += -this._mouseDY * 0.004;
    this._mouseDX = 0;
    this._mouseDY = 0;

    // smooth locomotion
    const s = 1 - Math.pow(0.0001, dt);
    this.move.x += (THREE.MathUtils.clamp(mx, -1, 1) - this.move.x) * s;
    this.move.y += (THREE.MathUtils.clamp(my, -1, 1) - this.move.y) * s;

    // beam aim: integrate stick/mouse steering while weaving, ease home when released
    if (weave > 0.05) {
      this.aim.x = THREE.MathUtils.clamp(this.aim.x + ax * dt * 2.4, -0.9, 0.9);
      this.aim.y = THREE.MathUtils.clamp(this.aim.y + ay * dt * 1.6, -0.55, 0.55);
    } else {
      this.aim.x *= Math.pow(0.05, dt);
      this.aim.y *= Math.pow(0.05, dt);
    }

    this.weave = weave;
    this.pulsePressed = pulse && !this._prevPulse;
    this._prevPulse = pulse;
    this.anyPressed = any && !this._prevAny;
    this._prevAny = any;
  }

  /** Rumble proportional to intensity 0..1 (throttled). */
  rumble(intensity, dt) {
    this._rumbleTimer -= dt;
    if (!this._gp || !this._gp.vibrationActuator) return;
    if (this._rumbleTimer > 0) return;
    this._rumbleTimer = 0.09;
    const i = THREE.MathUtils.clamp(intensity, 0, 1);
    try {
      this._gp.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: 120,
        weakMagnitude: i * 0.55,
        strongMagnitude: i * 0.35,
      });
    } catch (_) { /* unsupported — silent */ }
  }
}