/* Lumenweave — controller-first input.
   Gamepad: L-stick walk · RT analog weave · R-stick beam aim · LB pulse · A pulse.
   Keyboard/mouse fallback: WASD · Space/LMB weave · mouse aim · E pulse. */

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