/**
 * BLOOMSTONE — voxelTargetHighlight
 * The crosshair's eyes: a pulsing wireframe around the targeted voxel and a
 * seed-colored ghost cube showing exactly where the next structure takes root.
 */

import * as THREE from 'three';

export class VoxelTargetHighlight {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'VoxelTargetHighlight';
    scene.add(this.group);

    this.targetGroup = new THREE.Group();
    const box = new THREE.BoxGeometry(1.012, 1.012, 1.012);
    const edges = new THREE.EdgesGeometry(box);
    this.targetEdgeMaterial = new THREE.LineBasicMaterial({
      color: 0xa8fff4,
      transparent: true,
      opacity: 0.95,
      depthTest: true,
      depthWrite: false,
    });
    this.targetLines = new THREE.LineSegments(edges, this.targetEdgeMaterial);
    this.targetFillMaterial = new THREE.MeshBasicMaterial({
      color: 0x7dfff0,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const fill = new THREE.Mesh(box, this.targetFillMaterial);
    this.targetGroup.add(this.targetLines, fill);
    this.targetGroup.visible = false;
    this.group.add(this.targetGroup);

    this.plantGroup = new THREE.Group();
    const ghostGeometry = new THREE.BoxGeometry(0.98, 0.98, 0.98);
    this.plantEdgeMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthTest: true,
      depthWrite: false,
    });
    this.plantLines = new THREE.LineSegments(new THREE.EdgesGeometry(ghostGeometry), this.plantEdgeMaterial);
    this.plantFillMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    this.plantFill = new THREE.Mesh(ghostGeometry, this.plantFillMaterial);
    this.plantGroup.add(this.plantLines, this.plantFill);
    this.plantGroup.visible = false;
    this.group.add(this.plantGroup);

    this.target = null;
    this.plantAnchor = null;
    this.time = 0;
    this.disposables = [box, edges, ghostGeometry, this.targetEdgeMaterial, this.targetFillMaterial, this.plantEdgeMaterial, this.plantFillMaterial];
  }

  showTarget(hit) {
    this.target = hit;
    this.targetGroup.visible = Boolean(hit);
    if (hit) {
      this.targetGroup.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    }
  }

  showPlantAnchor(anchor, color = '#6ff7e6') {
    this.plantAnchor = anchor;
    this.plantGroup.visible = Boolean(anchor);
    if (anchor) {
      const threeColor = new THREE.Color(color);
      this.plantGroup.position.set(anchor.x + 0.5, anchor.y + 0.5, anchor.z + 0.5);
      this.plantEdgeMaterial.color.copy(threeColor);
      this.plantFillMaterial.color.copy(threeColor);
    }
  }

  hide() {
    this.target = null;
    this.plantAnchor = null;
    this.targetGroup.visible = false;
    this.plantGroup.visible = false;
  }

  update(dt) {
    this.time += dt;
    if (this.targetGroup.visible) {
      const pulse = 0.8 + Math.sin(this.time * 8) * 0.12;
      this.targetEdgeMaterial.opacity = pulse;
      this.targetFillMaterial.opacity = 0.035 + Math.sin(this.time * 3) * 0.02;
      const scale = 1 + Math.sin(this.time * 5) * 0.008;
      this.targetGroup.scale.setScalar(scale);
    }
    if (this.plantGroup.visible) {
      this.plantEdgeMaterial.opacity = 0.55 + Math.sin(this.time * 5 + 1) * 0.25;
      this.plantFillMaterial.opacity = 0.08 + Math.sin(this.time * 3 + 1) * 0.035;
      this.plantFill.rotation.y += dt * 0.55;
      this.plantLines.rotation.y += dt * 0.2;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    for (const item of this.disposables) item.dispose?.();
  }
}
