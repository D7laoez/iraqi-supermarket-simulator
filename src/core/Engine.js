import * as THREE from 'three';
import { QUALITY_PRESETS } from './config.js';

// Owns renderer, scene, camera and quality presets.
export class Engine {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;
    this.canvas.id = 'game-canvas';

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.05, 220);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, 1.62, 3.2);

    this.quality = 'medium';
    this.shadows = true;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  setQuality(name, shadowsEnabled = true) {
    const q = QUALITY_PRESETS[name] || QUALITY_PRESETS.medium;
    this.quality = name;
    this.shadows = shadowsEnabled;
    const dpr = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.renderer.shadowMap.autoUpdate = true;
    this.scene.fog = q.fog ? this._fog || null : null;
    this.resize();
    return q;
  }

  setFog(fog) {
    this._fog = fog;
    if (QUALITY_PRESETS[this.quality]?.fog) this.scene.fog = fog;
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
