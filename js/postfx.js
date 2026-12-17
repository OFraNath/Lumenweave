/* Lumenweave — post-processing: subtle UnrealBloom + vignette/grain polish. */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const VignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAmount: { value: 0.32 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAmount;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * uAmount * 2.4;
      c.rgb *= clamp(vig, 0.0, 1.0);
      // faint filmic grain
      float g = fract(sin(dot(vUv * (uTime + 13.0), vec2(12.9898, 78.233))) * 43758.5453);
      c.rgb += (g - 0.5) * 0.012;
      gl_FragColor = c;
    }
  `,
};

export class PostFX {
  constructor(renderer, scene, camera) {
    const size = renderer.getSize(new THREE.Vector2());
    // NOTE: no MSAA here on purpose. Multisampled HalfFloat targets can resolve
    // incorrectly on some drivers (ANGLE/SwiftShader), smearing a black box over
    // the screen when additive transparent geometry (the weave beam) is drawn.
    // Antialiasing is done by the FXAA pass instead (after tone mapping).
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.HalfFloatType,
    });
    this.composer = new EffectComposer(renderer, rt);

    this.composer.addPass(new RenderPass(scene, camera));

    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.45, 0.4, 0.85);
    this.composer.addPass(this.bloom);

    this.vignette = new ShaderPass(VignetteShader);
    this.composer.addPass(this.vignette);

    this.composer.addPass(new OutputPass());

    // FXAA runs last, on tone-mapped sRGB output where it works best.
    this.fxaa = new ShaderPass(FXAAShader);
    this.composer.addPass(this.fxaa);
    this._pixelRatio = renderer.getPixelRatio();
    this.fxaa.material.uniforms.resolution.value.set(
      1 / (size.x * this._pixelRatio), 1 / (size.y * this._pixelRatio)
    );

    // respect high-DPI (EffectComposer defaults pixelRatio to 1 for custom RTs)
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(window.innerWidth, window.innerHeight);

    this._boost = 0;
  }

  /** Temporary bloom swell for cinematic beats. */
  flash(amount = 0.8) { this._boost = Math.max(this._boost, amount); }

  update(dt, time) {
    this._boost = Math.max(0, this._boost - dt * 1.1);
    this.bloom.strength = 0.45 + this._boost * 0.75;
    this.vignette.uniforms.uTime.value = time;
  }

  setSize(w, h) {
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
    const pr = this._pixelRatio ?? 1;
    this.fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
  }

  render() { this.composer.render(); }
}