import * as THREE from 'three';
import { canvasTexture } from './kit.js';

const BOX_SIZE = 1.5;

function questionTexture() {
  return canvasTexture(256, 256, (context, size) => {
    context.fillStyle = '#f2e8d5';
    context.fillRect(0, 0, size, size);
    context.strokeStyle = '#191922';
    context.lineWidth = 14;
    context.strokeRect(7, 7, size - 14, size - 14);
    context.fillStyle = '#e8b23e';
    context.beginPath();
    context.arc(size / 2, size / 2, 82, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#191922';
    context.lineWidth = 9;
    context.stroke();
    context.fillStyle = '#191922';
    context.font = 'bold 126px "Microsoft YaHei", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('?', size / 2, size / 2 + 6);
  });
}

export class ItemBoxView {
  constructor(scene, boxes) {
    this.group = new THREE.Group();
    this.group.name = 'item-boxes';
    this.texture = questionTexture();
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture, roughness: 0.86, metalness: 0.02,
      emissive: '#6d4a12', emissiveIntensity: 0.35,
    });
    this.geometry = new THREE.BoxGeometry(BOX_SIZE, BOX_SIZE, BOX_SIZE);
    this.meshes = boxes.map((box, index) => {
      const mesh = new THREE.Mesh(this.geometry, this.material);
      mesh.name = box.id;
      mesh.position.set(box.x, 1.25, box.z);
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.userData.phase = index * 0.55;
      this.group.add(mesh);
      return mesh;
    });
    // 每个箱子再加一圈纸带，让它在暗场景里仍有轮廓。
    this.bands = boxes.map((box) => {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(1.02, 0.055, 5, 20),
        new THREE.MeshBasicMaterial({ color: '#191922' }),
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(box.x, 0.5, box.z);
      this.group.add(band);
      return band;
    });
    scene.add(this.group);
  }

  update(boxes, time) {
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const mesh = this.meshes[i];
      const visible = box.cooldown <= 0;
      mesh.visible = visible;
      this.bands[i].visible = visible;
      if (!visible) continue;
      mesh.position.y = 1.25 + Math.sin(time * 2.4 + mesh.userData.phase) * 0.16;
      mesh.rotation.y = time * 0.8 + mesh.userData.phase;
      this.bands[i].position.y = mesh.position.y - 0.75;
      this.bands[i].rotation.z = time * 0.4;
    }
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.group.traverse((object) => {
      if (object.isMesh && object.geometry !== this.geometry) {
        object.geometry.dispose();
        if (object.material?.dispose) object.material.dispose();
      }
    });
    this.group.removeFromParent();
  }
}
