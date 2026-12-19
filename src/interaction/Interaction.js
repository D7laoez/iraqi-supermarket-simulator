import * as THREE from 'three';

// Raycasts from the camera centre against interactable meshes and returns the nearest
// one within its own max distance and the spec's interaction cap.
export class Interaction {
  constructor(camera) {
    this.camera = camera;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 4.5;
    this._center = new THREE.Vector2(0, 0);
    this._meshes = [];
  }

  update(interactables, maxGlobal = 3.0) {
    const meshes = this._meshes;
    meshes.length = 0;
    for (const it of interactables) {
      if (!it.mesh || !it.mesh.parent) continue;
      if (it.enabled && !it.enabled()) continue;
      meshes.push(it.mesh);
    }
    this.raycaster.setFromCamera(this._center, this.camera);
    const hits = this.raycaster.intersectObjects(meshes, false);
    for (const hit of hits) {
      const item = hit.object.userData.interactable;
      if (!item) continue;
      const limit = Math.min(item.maxDist ?? 2.6, maxGlobal);
      if (hit.distance > limit) continue;
      let label = '';
      try {
        label = item.label ? item.label(hit) : '';
      } catch (err) {
        console.error('[Interaction] label failed', err);
      }
      if (!label) continue;
      return { item, hit, label, distance: hit.distance };
    }
    return { item: null, hit: null, label: '', distance: Infinity };
  }
}
