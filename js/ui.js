/* Lumenweave — diegetic UI: lantern gauge, constellation tracker,
   controller prompts, act cards, title & ending screens. */

export class UI {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      gauge: document.getElementById('gauge'),
      gaugeFill: document.getElementById('gaugeFill'),
      trackerStars: document.getElementById('trackerStars'),
      trackerText: document.getElementById('trackerText'),
      prompt: document.getElementById('prompt'),
      actCard: document.getElementById('actCard'),
      tension: document.getElementById('tension'),
      tensionPct: document.getElementById('tensionPct'),
      title: document.getElementById('title'),
      pressStart: document.getElementById('pressStart'),
      flash: document.getElementById('flash'),
      ending: document.getElementById('ending'),
      replayBtn: document.getElementById('replayBtn'),
    };
    this._promptTimer = null;
    this._actTimer = null;
    this._starsShown = -1;
  }

  showHUD() { this.el.hud.classList.remove('hidden'); }
  hideHUD() { this.el.hud.classList.add('hidden'); }

  /** Gauge fill: charge01 → rect y/height within the 96px viewBox. */
  setCharge(charge01) {
    const h = Math.max(0, Math.min(1, charge01)) * 92;
    this.el.gaugeFill.setAttribute('y', String(96 - h));
    this.el.gaugeFill.setAttribute('height', String(h));
    this.el.gauge.classList.toggle('low', charge01 < 0.22);
  }

  setStrength(pct, litCount) {
    this.el.trackerText.textContent = `BRIDGE STRENGTH: ${pct}%`;
    if (litCount !== this._starsShown) {
      this._starsShown = litCount;
      let s = '';
      for (let i = 0; i < 8; i++) s += i < litCount ? '✦' : '·';
      this.el.trackerStars.textContent = s;
    }
  }

  /** Diegetic prompt; auto-hides after `holdMs` unless refreshed. */
  setPrompt(html, holdMs = 9000) {
    this.el.prompt.innerHTML = html;
    this.el.prompt.classList.remove('hidden');
    clearTimeout(this._promptTimer);
    if (holdMs > 0) {
      this._promptTimer = setTimeout(() => this.el.prompt.classList.add('hidden'), holdMs);
    }
  }

  hidePrompt() {
    clearTimeout(this._promptTimer);
    this.el.prompt.classList.add('hidden');
  }

  showTension(t) {
    if (t <= 0.005) { this.el.tension.classList.add('hidden'); return; }
    this.el.tension.classList.remove('hidden');
    this.el.tensionPct.textContent = `WEAVE ${Math.round(t * 100)}%`;
  }

  showAct(name, line, ms = 4200) {
    this.el.actCard.innerHTML =
      `<div class="act-name">${name}</div><div class="act-line">${line}</div>`;
    this.el.actCard.classList.add('show');
    clearTimeout(this._actTimer);
    this._actTimer = setTimeout(() => this.el.actCard.classList.remove('show'), ms);
  }

  fadeTitle() { this.el.title.classList.add('hidden'); }

  flashRespawn() {
    this.el.flash.classList.add('on');
    setTimeout(() => this.el.flash.classList.remove('on'), 700);
  }

  showEnding() {
    this.el.ending.classList.remove('hidden');
    // staggered reveal: glyph → title → line → button, each fading in turn
    this.el.ending.classList.add('show');
  }

  hideEnding() { this.el.ending.classList.add('hidden'); }

  /** The world slowly darkens beneath the still-swelling score — the UI
      dims only slightly and stays clickable. Must match audio.slowFade. */
  fadeToBlack(seconds = 10) {
    let f = document.getElementById('blackout');
    if (!f) {
      f = document.createElement('div');
      f.id = 'blackout';
      document.body.appendChild(f);
      void f.offsetWidth; // reflow so the transition below actually runs
    }
    f.style.transition = `opacity ${seconds}s ease`;
    f.style.opacity = '1';
    // the ending screen bows down a little, but never out of sight
    this.el.ending.classList.add('dimmed');
  }

  /** Prompt text adapted to the active device (Input instance). */
  static prompts(input) {
    if (input && input.touchActive) {
      return {
        move: 'left thumb to walk',
        weave: 'hold <span class="key">◉</span> to weave bridge',
        pulse: '<span class="key">✦</span> steady wild light',
        finale: 'hold <span class="key">◉</span> raise the lantern to the sky',
        lastSpan: 'the last thread reaches far — weave it from the steps below, or from the island itself',
        misaligned: 'the light did not align — stand where the thread begins, and hold your lantern steady on the node',
        full: '[ hold ◉ to weave bridge | left thumb to walk ]',
        begin: 'tap to begin',
      };
    }
    if (input === true || (input && input.gamepadActive)) {
      return {
        move: '<span class="key">L</span> to walk',
        weave: '<span class="key">Hold RT</span> to weave bridge',
        pulse: '<span class="key">LB</span> steady wild light',
        finale: '<span class="key">Hold RT</span> raise the lantern to the sky',
        lastSpan: 'the last thread reaches far — weave it from the steps below, or from the island itself',
        misaligned: 'the light did not align — stand where the thread begins, and hold your lantern steady on the node',
        full: '[ Hold RT to weave bridge | L to walk ]',
        begin: 'press any button to begin',
      };
    }
    return {
      move: '<span class="key">WASD</span> to walk',
      weave: '<span class="key">Hold Space / Click</span> to weave bridge',
      pulse: '<span class="key">E</span> steady wild light',
      finale: '<span class="key">Hold Space</span> raise the lantern to the sky',
      lastSpan: 'the last thread reaches far — weave it from the steps below, or from the island itself',
      misaligned: 'the light did not align — stand where the thread begins, and hold your lantern steady on the node',
      full: '[ Hold Space to weave bridge | WASD to walk ]',
      begin: 'press any key to begin',
    };
  }
}