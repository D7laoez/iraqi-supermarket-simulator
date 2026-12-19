import * as THREE from 'three';
import { QUALITY_PRESETS } from './config.js';

// Owns renderer, scene, camera and quality presets.
// Shadows are rendered ON DEMAND (shadowMap.autoUpdate = false) and the resolution
// scale can be lowered at runtime by the adaptive performance guard.
export class Engine {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;
    this.canvas.id = 'game-canvas';
    this.canvas.tabIndex = 0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.05, 240);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, 1.62, 3.2);

    this.quality = 'medium';
    this.shadows = true;
    this.basePixelRatio = 1;
    this.renderScale = 1;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  setQuality(name, shadowsEnabled = true) {
    const q = QUALITY_PRESETS[name] || QUALITY_PRESETS.medium;
    this.quality = name;
    this.shadows = shadowsEnabled;
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.fog = q.fog ? this._fog || null : null;
    this.applyPixelRatio();
    this.resize();
    return q;
  }

  setFog(fog) {
    this._fog = fog;
    if (QUALITY_PRESETS[this.quality]?.fog) this.scene.fog = fog;
  }

  // Adaptive resolution (0.6 .. 1.0) on top of the preset pixel ratio.
  setRenderScale(scale) {
    const s = Math.max(0.6, Math.min(1, scale));
    if (Math.abs(s - this.renderScale) < 0.001) return;
    this.renderScale = s;
    this.applyPixelRatio();
  }

  applyPixelRatio() {
    this.renderer.setPixelRatio(Math.max(0.5, this.basePixelRatio * this.renderScale));
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
