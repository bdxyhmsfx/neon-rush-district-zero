import * as THREE from 'three';

const MAX_MINES = 8;

// 道具的 3D 反馈：地雷、护盾环、尾流光绳。
// 数据仍由 Race 持有；这里只做“把状态映射成场景物体”。
export class ItemFx {
  constructor(scene, karts) {
    this.group = new THREE.Group();
    this.group.name = 'item-fx';
    this.mineGeometry = new THREE.ConeGeometry(0.62, 0.72, 6);
    this.mineMaterial = new THREE.MeshBasicMaterial({ color: '#ffd166' });
    this.mines = Array.from({ length: MAX_MINES }, () => {
      const mesh = new THREE.Mesh(this.mineGeometry, this.mineMaterial);
      mesh.visible = false;
      mesh.rotation.x = Math.PI;
      this.group.add(mesh);
      return mesh;
    });

    this.shieldGeometry = new THREE.TorusGeometry(1.55, 0.075, 5, 28);
    this.shieldMaterial = new THREE.MeshBasicMaterial({
      color: '#8bffb0', transparent: true, opacity: 0.82, depthWrite: false,
    });
    this.shields = karts.map(() => {
      const mesh = new THREE.Mesh(this.shieldGeometry, this.shieldMaterial);
      mesh.rotation.x = Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    });

    this.hooks = karts.map(() => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({
        color: '#ff8ac8', transparent: true, opacity: 0.72, depthWrite: false,
      }));
      line.visible = false;
      this.group.add(line);
      return line;
    });

    scene.add(this.group);
  }

  update(race, time) {
    for (let i = 0; i < this.mines.length; i++) {
      const mine = race.mines[i];
      const mesh = this.mines[i];
      mesh.visible = Boolean(mine);
      if (!mine) continue;
      const pulse = mine.age < mine.armed ? 0.55 : 0.92 + Math.sin(time * 8 + i) * 0.1;
      mesh.position.set(mine.x, 0.36, mine.z);
      mesh.rotation.y = time * 1.4 + i;
      mesh.scale.setScalar(pulse);
    }

    for (let i = 0; i < this.shields.length; i++) {
      const kart = race.karts[i];
      const mesh = this.shields[i];
      mesh.visible = Boolean(kart && kart.shield > 0);
      if (!mesh.visible) continue;
      mesh.position.set(kart.x, 1.0 + Math.sin(time * 4 + i) * 0.08, kart.z);
      mesh.scale.setScalar(0.92 + Math.sin(time * 5 + i) * 0.06);
    }

    for (let i = 0; i < this.hooks.length; i++) {
      const kart = race.karts[i];
      const line = this.hooks[i];
      const target = kart && kart.hook > 0 ? race.karts[kart.hookTarget] : null;
      line.visible = Boolean(target);
      if (!target) continue;
      const position = line.geometry.attributes.position;
      position.setXYZ(0, kart.x, 1.15, kart.z);
      position.setXYZ(1, target.x, 1.15, target.z);
      position.needsUpdate = true;
    }
  }
}
