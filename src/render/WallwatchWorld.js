import * as THREE from 'three';
import { seededRandom } from '../core/math.js';
import { Batch, canvasTexture, mesh, metal, ribbon, sign } from './kit.js';

const SHOULDER_HALF_WIDTH = 12.6;

// Map geometry and props recovered from the team's two-map standalone build.
export class WallwatchWorld {
  constructor(parent, track, obstacles) {
    this.parent = parent;
    this.track = track;
    this.obstacles = obstacles;
    this.random = seededRandom(61823);
    this.mat = {
      desk: metal('#697354', 0.98, 0),
      shoulder: metal('#817c68', 0.94, 0),
      road: metal('#757b75', 0.83, 0.03),
      lane: metal('#e8d8ae', 0.72, 0),
      stone: metal('#c8bda1', 0.95, 0),
      stoneDark: metal('#9d9480', 0.96, 0),
      plaster: metal('#f0e2c0', 0.94, 0),
      plasterOchre: metal('#d9b36c', 0.94, 0),
      plasterRose: metal('#d9a08b', 0.94, 0),
      plasterBlue: metal('#a9b8b3', 0.94, 0),
      colossal: metal('#e7e3d6', 0.98, 0),
      colossalTrim: metal('#b7b6ac', 0.96, 0),
      timber: metal('#563126', 0.9, 0),
      roof: metal('#ad4434', 0.88, 0),
      roofBrown: metal('#85543e', 0.9, 0),
      roofDark: metal('#7c342c', 0.9, 0),
      roofBlue: metal('#426a72', 0.91, 0),
      ink: metal('#31464c', 0.86, 0),
      window: metal('#345159', 0.72, 0.06),
      gold: metal('#d3ac4f', 0.79, 0.04),
      leaf: metal('#667b50', 0.96, 0),
      leafLight: metal('#829866', 0.96, 0),
      cloth: metal('#8f302b', 0.9, 0),
      hay: metal('#c49a53', 0.96, 0),
      silhouette: metal('#a99880', 0.98, 0),
      };
    let cobble = canvasTexture(512, 512, (context, width, height) => {
        context.fillStyle = '#767970';
        context.fillRect(0, 0, width, height);
        for (let row = 0; row < 22; row++)
          for (let tile = 0; tile < 22; tile++) {
            let tileWidth = 23 + this.random() * 2,
              stagger = row % 2 ? 11 : 0;
            context.fillStyle =
              (row + tile) % 5 === 0 ? '#64675f' : '#85867b';
            context.fillRect(
              tile * 24 + stagger + 1,
              row * 24 + 1,
              tileWidth,
              20,
              );
            context.fillStyle = '#a4a09055';
            context.fillRect(tile * 24 + stagger + 3, row * 24 + 3, tileWidth - 5, 2);
          }
      });
    cobble.wrapS = cobble.wrapT = THREE.RepeatWrapping;
    cobble.repeat.set(2.5, 16);
    this.mat.road.map = cobble;
    this.mat.road.needsUpdate = true;
    let wallTexture = canvasTexture(512, 1024, (context, width, height) => {
      context.fillStyle = '#e4e1d4';
      context.fillRect(0, 0, width, height);
      for (let mark = 0; mark < 95; mark++) {
        let x = this.random() * width,
          y = this.random() * height,
          length = 8 + this.random() * 64;
        context.strokeStyle = this.random() < 0.72
          ? '#92958d38'
          : '#ffffff70';
        context.lineWidth = 0.6 + this.random() * 2.4;
        context.beginPath();
        context.moveTo(x, y);
        context.bezierCurveTo(
          x + length * 0.2,
          y + length,
          x - length * 0.16,
          y + length * 1.4,
          x + length * 0.32,
          y + length * 2,
          );
        context.stroke();
      }
      for (let grain = 0; grain < 800; grain++)
        {
          context.fillStyle =
            this.random() < 0.5 ? '#737b7520' : '#ffffff25';
          context.fillRect(
            this.random() * width,
            this.random() * height,
            1 + this.random() * 5,
            1 + this.random() * 9,
            );
        }
      for (let band = 0; band < 7; band++) {
        let x = 18 + this.random() * (width - 36);
        context.fillStyle = '#69716a2b';
        context.fillRect(x, 0, 8 + this.random() * 22, height);
      }
    });
    wallTexture.wrapS = wallTexture.wrapT = THREE.RepeatWrapping;
    wallTexture.repeat.set(1.2, 2.3);
    this.mat.colossal.map = wallTexture;
    this.mat.colossal.needsUpdate = true;
    this.roofGeometry = new THREE.BufferGeometry();
    this.roofGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0,
          -0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0,
          0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 1, 0,
          0.5, 0, -0.5, -0.5, 1, 0, 0.5, 1, 0,
          0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0,
          -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0,
        ]),
        3,
      ),
      );
    this.roofGeometry.computeVertexNormals();
    this.ground();
    this.road();
    this.startGrid();
    this.streetDetails();
    this.town();
    this.backdropTown();
    this.colossalWalls();
    this.walls();
    this.landmarks();
    this.nature();
    this.trackProps();
  }
  at(fraction, lateral = 0) {
    return this.track.pose(fraction * this.track.length, lateral);
  }
  ground() {
    let ground = mesh(
      this.parent,
      new THREE.PlaneGeometry(720, 720),
      this.mat.desk,
      -50,
      -0.42,
      5,
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
  }
  road() {
    let { track: track, mat: materials, parent: parent } = this;
    parent.add(ribbon(track, 0, track.length, -SHOULDER_HALF_WIDTH, SHOULDER_HALF_WIDTH, -0.2, -0.2, materials.shoulder));
    parent.add(ribbon(track, 0, track.length, -7.1, 7.1, 0, 0, materials.road));
    parent.add(ribbon(track, 0, track.length, -7.16, -6.72, 0.035, 0.035, materials.lane));
    parent.add(ribbon(track, 0, track.length, 6.72, 7.16, 0.035, 0.035, materials.lane));
    let markings = new Batch(parent);
    for (let s = 0; s < track.length; s += 4.4) {
      let center = track.pose(s);
      markings.box(
        Math.floor(s / 4.4) % 2 ? materials.lane : materials.stoneDark,
        center.x,
        0.025,
        center.z,
        0.1,
        0.025,
        2.35,
        center.yaw,
      );
      for (let side of [-1, 1]) {
        let verge = track.pose(s, side * 7.42);
        markings.box(
          Math.floor(s / 4.4) % 2 ? materials.roof : materials.lane,
          verge.x,
          0.045,
          verge.z,
          0.45,
          0.075,
          2.4,
          verge.yaw,
        );
      }
    }
    markings.flush();
  }
  startGrid() {
    let { track: track, mat: materials } = this,
      markings = new Batch(this.parent);
    for (let column = 0; column < 14; column++) {
      let front = track.pose(0, column - 6.5),
        back = track.pose(-0.52, column - 6.5);
      markings.box(
        column % 2 === 0 ? materials.lane : materials.ink,
        front.x,
        0.045,
        front.z,
        0.96,
        0.05,
        0.44,
        front.yaw,
        );
      markings.box(
        column % 2 === 0 ? materials.ink : materials.lane,
        back.x,
        0.044,
        back.z,
        0.96,
        0.05,
        0.44,
        back.yaw,
        );
    }
    markings.flush();
  }
  streetDetails() {
    let { track: track, mat: materials, parent: parent } = this,
      fittings = new Batch(parent);
    for (let s = 34; s < track.length - 24; s += 38) {
      let center = track.pose(s);
      for (let side of [-1, 1]) {
        let pole = track.pose(s, side * 8.2);
        fittings.box(materials.timber, pole.x, 2.7, pole.z, 0.16, 5.4, 0.16, pole.yaw);
      }
      fittings.box(materials.timber, center.x, 5.35, center.z, 16.8, 0.13, 0.13, center.yaw);
      for (let lateral = -7; lateral <= 7; lateral += 1.55) {
        let flag = track.pose(s, lateral);
        fittings.box(
          Math.round(lateral * 2) % 2 ? materials.cloth : materials.gold,
          flag.x,
          4.92,
          flag.z,
          0.32,
          0.62,
          0.16,
          flag.yaw,
        );
      }
    }
    for (let s = 12; s < track.length - 10; s += 11.5)
      for (let side of [-1, 1]) {
        let lamp = track.pose(s, side * 8.35);
        fittings.box(materials.timber, lamp.x, 1.1, lamp.z, 0.14, 2.2, 0.14, lamp.yaw);
        fittings.box(materials.gold, lamp.x, 2.32, lamp.z, 0.48, 0.56, 0.48, lamp.yaw);
        fittings.box(materials.ink, lamp.x, 2.57, lamp.z, 0.62, 0.12, 0.62, lamp.yaw);
      }
    fittings.flush();
  }
  house(s, side, variant, batch, row = 0) {
    let { track: track, mat: materials, parent: parent } = this,
      setback = 18.2 + row * 8.6 + this.random() * (row ? 4.6 : 1.55),
      center = track.pose(s, side * setback),
      width = 3.35 + this.random() * (row ? 2.7 : 1.3),
      height =
        4.4 +
        row * 1.25 +
        this.random() * (row ? 3.8 : 2.5),
      depth = 3.15 + this.random() * (row ? 3.1 : 1.1),
      yaw = center.yaw + (side * Math.PI) / 2,
      roofRadius = Math.hypot(width + 1.15, depth + 1.15) * 0.5,
      plasters = [
        materials.plaster,
        materials.plaster,
        materials.plasterOchre,
        materials.plasterRose,
        materials.plasterBlue,
      ],
      roofs = [materials.roof, materials.roof, materials.roofBrown, materials.roofDark, materials.roofBlue],
      plaster = plasters[variant % plasters.length],
      parts = batch ?? new Batch(parent),
      front = track.pose(s, side * (setback - depth * 0.56));
    if (track.project(center.x, center.z).distance < 13.4 + roofRadius) return;
    parts.box(materials.stoneDark, center.x, 0.16, center.z, width + 0.5, 0.34, depth + 0.4, yaw);
    parts.box(plaster, center.x, height / 2 + 0.27, center.z, width, height, depth, yaw);
    parts.box(materials.timber, center.x, height * 0.52, center.z, width + 0.08, 0.22, depth + 0.1, yaw);
    parts.box(materials.timber, center.x, height * 0.78, center.z, width + 0.06, 0.17, depth + 0.08, yaw);
    for (let offset of [-0.34, 0, 0.34])
      parts.box(
        materials.timber,
        center.x + center.fx * width * offset,
        height * 0.52 + 0.27,
        center.z + center.fz * width * offset,
        0.18,
        height * 0.92,
        depth + 0.12,
        yaw,
      );
    for (let offset of [-0.2, 0.2])
      {
        parts.box(
          materials.timber,
          front.x + front.fx * width * offset,
          height * 0.37,
          front.z + front.fz * width * offset,
          0.16,
          height * 0.35,
          0.16,
          yaw,
          0,
          offset < 0 ? -0.62 : 0.62,
          );
        parts.box(
          materials.timber,
          front.x + front.fx * width * offset,
          height * 0.69,
          front.z + front.fz * width * offset,
          0.16,
          height * 0.35,
          0.16,
          yaw,
          0,
          offset < 0 ? 0.62 : -0.62,
          );
      }
    let roofHeight = variant % 4 === 0 ? 2.75 : 2.05;
    for (let level of row ? [-0.3, 0.3] : [-0.27, 0.27])
      for (let sideOffset of [0.38, 0.68])
        {
          parts.box(
            materials.ink,
            front.x + front.fx * width * level,
            height * sideOffset,
            front.z + front.fz * width * level,
            0.72,
            0.96,
            0.14,
            yaw,
            );
          parts.box(
            materials.lane,
            front.x + front.fx * width * level,
            height * sideOffset,
            front.z + front.fz * width * level,
            0.11,
            0.8,
            0.17,
            yaw,
            );
        }
    parts.box(materials.timber, front.x, 1.35, front.z, width * 0.92, 0.2, 0.18, yaw);
    parts.box(materials.cloth, front.x, 2.25, front.z, width * 0.76, 0.18, 0.38, yaw);
    parts.box(materials.ink, front.x, 0.91, front.z, 0.72, 1.58, 0.16, yaw);
    parts.box(materials.timber, center.x, height + 0.22, center.z, width + 0.8, 0.2, depth + 0.8, yaw);
    parts.add(
      this.roofGeometry,
      roofs[variant % roofs.length],
      center.x,
      height + 0.32,
      center.z,
      width + 1.15,
      roofHeight,
      depth + 1.15,
      yaw,
    );
    if (variant % 3 === 0) {
      let chimney = track.pose(s, side * (setback + depth * 0.18));
      parts.box(
        materials.stoneDark,
        chimney.x,
        height + roofHeight + 1.25,
        chimney.z,
        0.72,
        2.6,
        0.72,
        yaw,
        );
      parts.box(
        materials.stone,
        chimney.x,
        height + roofHeight + 2.62,
        chimney.z,
        0.95,
        0.24,
        0.95,
        yaw,
        );
    }
    if (variant % 5 === 0)
      parts.box(
        materials.lane,
        front.x,
        height + 1.1,
        front.z,
        Math.min(2.4, width * 0.45),
        0.72,
        0.7,
        yaw,
      );
    if (!batch) parts.flush();
  }
  town() {
    let parts = new Batch(this.parent),
      variant = 0;
    for (let s = 19; s < this.track.length - 14; s += 6.9)
      for (let side of [-1, 1]) {
        let station = s + this.random() * 1.8;
        if (variant++ % 15 !== 0) this.house(station, side, variant, parts);
        if (variant % 2 === 0 && s > 27)
          this.house(station + 3.2, side, variant + 13, parts, 1);
        if (variant % 3 === 0 && s > 45)
          this.house(station + 6.1, side, variant + 29, parts, 2);
      }
    parts.flush();
  }
  backdropTown() {
    let parts = new Batch(this.parent),
      plasters = [
        this.mat.plaster,
        this.mat.plasterOchre,
        this.mat.plasterRose,
        this.mat.plasterBlue,
        this.mat.stone,
      ],
      roofs = [
        this.mat.roof,
        this.mat.roofBrown,
        this.mat.roofDark,
        this.mat.roofBlue,
      ];
    for (let gridX = -138; gridX < 36; gridX += 9.5)
      for (let gridZ = -116; gridZ < 128; gridZ += 9.5) {
        if (this.random() < 0.35) continue;
        let x = gridX + this.random() * 5,
          z = gridZ + this.random() * 5;
        if (this.track.project(x, z).distance < 27) continue;
        let width = 2.8 + this.random() * 2.2,
          depth = 3.0 + this.random() * 2.1,
          height = 2.6 + this.random() * 2.35,
          yaw = this.random() * 0.18 - 0.09;
        parts.box(
          plasters[Math.floor(this.random() * plasters.length)],
          x,
          height / 2,
          z,
          width,
          height,
          depth,
          yaw,
          );
        parts.box(
          this.mat.timber,
          x,
          height * 0.58,
          z,
          width + 0.08,
          0.16,
          depth + 0.08,
          yaw,
          );
        parts.box(
          this.mat.timber,
          x - width * 0.32,
          height * 0.5,
          z,
          0.12,
          height * 0.86,
          depth + 0.1,
          yaw,
          );
        parts.box(
          this.mat.timber,
          x + width * 0.32,
          height * 0.5,
          z,
          0.12,
          height * 0.86,
          depth + 0.1,
          yaw,
          );
        parts.box(
          this.mat.window,
          x - width * 0.16,
          height * 0.62,
          z + depth * 0.52,
          0.58,
          0.72,
          0.1,
          yaw,
          );
        parts.box(
          this.mat.window,
          x + width * 0.16,
          height * 0.62,
          z + depth * 0.52,
          0.58,
          0.72,
          0.1,
          yaw,
          );
        parts.add(
          this.roofGeometry,
          roofs[Math.floor(this.random() * roofs.length)],
          x,
          height,
          z,
          width + 0.9,
          1.25 + this.random() * 0.8,
          depth + 0.9,
          yaw,
          );
      }
    parts.flush();
  }
  colossalWalls() {
    let { mat: materials, parent: parent } = this,
      parts = new Batch(parent),
      ring = [
        [-300, -150],
        [-230, -215],
        [-80, -240],
        [90, -220],
        [150, -110],
        [160, 110],
        [85, 220],
        [-80, 240],
        [-235, 180],
        [-300, 10],
      ],
      travel = 0;
    for (let edge = 0; edge < ring.length; edge++) {
      let start = ring[edge],
        end = ring[(edge + 1) % ring.length],
        dx = end[0] - start[0],
        dz = end[1] - start[1],
        span = Math.hypot(dx, dz),
        yaw = Math.atan2(dx, -dz),
        segments = Math.ceil(span / 10),
        interval = span / segments;
      for (let segment = 0; segment < segments; segment++) {
        let fraction = (segment + 0.5) / segments,
          x = start[0] + dx * fraction,
          z = start[1] + dz * fraction,
          height =
            72 +
            Math.sin((travel + segment * interval) * 0.011) * 7 +
            Math.sin((travel + segment * interval) * 0.034 + 1.2) * 2.4;
        parts.box(
          materials.colossal,
          x,
          height / 2 - 0.1,
          z,
          3.8,
          height,
          interval + 3.4,
          yaw,
          );
        parts.box(
          materials.colossalTrim,
          x,
          height + 0.4,
          z,
          4.5,
          0.9,
          interval + 3.6,
          yaw,
          );
      }
      let towers = Math.max(1, Math.round(span / 82));
      for (let tower = 1; tower < towers; tower++) {
        let fraction = tower / towers,
          x = start[0] + dx * fraction,
          z = start[1] + dz * fraction,
          height =
            80 +
            Math.sin((travel + span * fraction) * 0.009 + 0.7) * 6;
        parts.box(materials.colossalTrim, x, height / 2 - 0.3, z, 9.5, height, 9.5, yaw);
        parts.box(
          materials.colossalTrim,
          x,
          height + 0.55,
          z,
          11.2,
          1.1,
          11.2,
          yaw,
          );
      }
      travel += span;
    }
    for (let corner of ring) {
      let height =
        82 +
        Math.sin((corner[0] - corner[1]) * 0.021) * 4 +
        Math.cos((corner[0] + corner[1]) * 0.013) * 3;
      parts.box(
        materials.colossalTrim,
        corner[0],
        height / 2 - 0.4,
        corner[1],
        13,
        height,
        13,
        0,
        );
      parts.box(materials.colossalTrim, corner[0], height + 0.55, corner[1], 15.2, 1.2, 15.2, 0);
    }
    parts.flush();
  }
  walls() {
    let { track: track, mat: materials, parent: parent } = this,
      sections = [
        [0.09, 0.24, -1],
        [0.25, 0.43, 1],
        [0.44, 0.63, -1],
        [0.64, 0.84, 1],
        [0.85, 0.975, -1],
      ],
      parts = new Batch(parent);
    const segmentRadius = Math.hypot(1.86, 7.75) / 2;
    const towerRadius = 3.2;
    // Check the whole course: an offset from one bend can land on the next bend.
    const clearsRoad = (position, radius) =>
      track.project(position.x, position.z).distance >= SHOULDER_HALF_WIDTH + radius;
    for (let [start, end, side] of sections)
      for (let s = start * track.length; s < end * track.length; s += 7.2) {
        const wall = track.pose(s, side * 23.3);
        if (!clearsRoad(wall, segmentRadius)) continue;
        const height = 3.3 + Math.sin(s * 0.07) * 0.3;
        parts.box(materials.stone, wall.x, height / 2, wall.z, 1.55, height, 7.5, wall.yaw);
        parts.box(materials.stoneDark, wall.x, height + 0.28, wall.z, 1.86, 0.56, 7.75, wall.yaw);
        parts.box(materials.lane, wall.x, height + 0.72, wall.z, 2.12, 0.9, 1.35, wall.yaw);
      }
    parts.flush();
    for (let [start, end, side] of sections)
      for (let s = start * track.length + 18; s < end * track.length; s += 31) {
        const position = track.pose(s, side * 26.2);
        if (!clearsRoad(position, towerRadius)) continue;
        const tower = mesh(parent, new THREE.CylinderGeometry(2.5, 2.9, 9.5, 8), materials.stone, position.x, 4.75, position.z, position.yaw);
        tower.castShadow = true;
        const roof = mesh(parent, new THREE.CylinderGeometry(0.05, towerRadius, 4.1, 8), materials.roofBlue, position.x, 11.6, position.z, position.yaw);
        roof.castShadow = true;
      }
  }
  marketStall(s, side) {
    let position = this.track.pose(s, side * 10.7),
      yaw = position.yaw + (side * Math.PI) / 2,
      parts = new Batch(this.parent);
    parts.box(this.mat.timber, position.x, 1.48, position.z, 4.8, 0.35, 2.5, yaw);
    parts.box(this.mat.hay, position.x, 1.83, position.z, 4.35, 0.68, 2.2, yaw);
    parts.box(this.mat.timber, position.x, 3.42, position.z, 5.4, 0.27, 2.9, yaw);
    parts.box(this.mat.cloth, position.x, 3.83, position.z, 5.8, 0.24, 3.25, yaw);
    parts.box(this.mat.timber, position.x - position.fx * 2.25, 1.85, position.z - position.fz * 2.25, 0.18, 4.1, 0.18, yaw);
    parts.box(this.mat.timber, position.x + position.fx * 2.25, 1.85, position.z + position.fz * 2.25, 0.18, 4.1, 0.18, yaw);
    parts.flush();
  }
  landmarks() {
    let { track: track, mat: materials, parent: parent } = this;
    sign(
      parent,
      'WALLWATCH',
      'CHAPTER 06  /  PAPER GARRISON',
      '#c04435',
      11.8,
      2.65,
      0,
      6.25,
      -4.7,
      Math.PI,
      0,
    );
    let gate = this.at(0.071, 0),
      parts = new Batch(parent);
    for (let side of [-1, 1]) {
      let tower = this.at(0.071, side * 12.4),
        towerBody = mesh(parent, new THREE.CylinderGeometry(2.5, 3.25, 8.1, 8), this.mat.stone, tower.x, 4.05, tower.z, gate.yaw),
        towerRoof = mesh(parent, new THREE.CylinderGeometry(0.06, 3.7, 3.4, 8), this.mat.roofBlue, tower.x, 9.65, tower.z, gate.yaw);
      towerBody.castShadow = true;
      towerRoof.castShadow = true;
    }
    parts.box(materials.stoneDark, gate.x, 6.15, gate.z, 24.8, 1.25, 2.45, gate.yaw);
    parts.box(materials.stone, gate.x, 5.35, gate.z, 15.2, 0.72, 2.8, gate.yaw);
    parts.box(materials.lane, gate.x, 5.0, gate.z, 8.2, 1.05, 2.55, gate.yaw);
    parts.flush();
    for (let offset = -10.5; offset <= 10.5; offset += 3)
      parts.box(
        materials.stone,
        gate.x + gate.fx * offset,
        7.28,
        gate.z + gate.fz * offset,
        1.2,
        1.15,
        2.7,
        gate.yaw,
      );
    parts.flush();
    let gateRoof = mesh(
      parent,
      this.roofGeometry,
      materials.roof,
      gate.x,
      6.7,
      gate.z,
      gate.yaw,
    );
    gateRoof.scale.set(10.8, 2.4, 4.5);
    gateRoof.castShadow = true;
    sign(
      parent,
      'GATEHOUSE',
      'MARKET QUARTER AHEAD',
      '#d3ac4f',
      7.4,
      1.65,
      this.at(0.1, 0).x,
      6.75,
      this.at(0.1, 0).z,
      this.at(0.1, 0).yaw + Math.PI,
      0,
    );
    for (let fraction = 0.291; fraction < 0.362; fraction += 0.0118)
      {
        this.marketStall(fraction * this.track.length, -1);
        this.marketStall((fraction + 0.004) * this.track.length, 1);
      }
    let bell = this.at(0.536, -17),
      bellBody = mesh(parent, new THREE.CylinderGeometry(3.0, 3.4, 18.5, 8), materials.stone, bell.x, 9.2, bell.z, bell.yaw);
    bellBody.castShadow = true;
    let bellRoof = mesh(parent, new THREE.CylinderGeometry(0.06, 4.2, 7.2, 4), materials.roofBlue, bell.x, 22.1, bell.z, bell.yaw);
    bellRoof.castShadow = true;
    for (let side of [-1, 1]) {
      let position = this.at(0.69, side * 14.2),
        turret = mesh(parent, new THREE.CylinderGeometry(2.3, 2.7, 10.4, 8), this.mat.stone, position.x, 5.2, position.z, position.yaw);
      turret.castShadow = true;
    }
    let silhouettes = new Batch(parent);
    for (let landmark of [
      [0.37, -48, 1.05],
      [0.51, 52, 0.82],
      [0.74, -58, 1.2],
      [0.91, 49, 0.92],
    ]) {
      let position = this.at(landmark[0], landmark[1] * Math.sign(landmark[1])),
        scale = landmark[2];
      silhouettes.box(this.mat.silhouette, position.x, 12 * scale, position.z, 10 * scale, 24 * scale, 2.4, 0);
      silhouettes.box(this.mat.silhouette, position.x, 27 * scale, position.z, 7 * scale, 7 * scale, 2.2, 0);
      silhouettes.box(this.mat.silhouette, position.x, 17 * scale, position.z, 30 * scale, 3.2 * scale, 2.0, 0);
      silhouettes.box(this.mat.silhouette, position.x, 4 * scale, position.z, 22 * scale, 8 * scale, 2.0, 0);
    }
    silhouettes.flush();
  }
  nature() {
    let { track: track, mat: materials, parent: parent } = this,
      parts = new Batch(parent),
      index = 0;
    for (let s = 18; s < track.length - 18; s += 22.5)
      for (let side of [-1, 1]) {
        let position = track.pose(s + this.random() * 4, side * (39 + this.random() * 12));
        if (track.project(position.x, position.z).distance < 36) continue;
        let scale = 2.2 + this.random() * 1.8;
        parts.box(materials.timber, position.x, 1.65, position.z, 0.52, 3.3, 0.52, 0);
        let crown = mesh(
          parent,
          new THREE.SphereGeometry(1.3, 9, 6),
          index++ % 2 ? materials.leaf : materials.leafLight,
          position.x,
          4.9,
          position.z,
          0,
        );
        crown.scale.set(scale * 1.15, scale * 1.42, scale * 1.15);
        crown.castShadow = true;
        let crownSmall = mesh(
          parent,
          new THREE.SphereGeometry(1.1, 8, 5),
          index++ % 2 ? materials.leafLight : materials.leaf,
          position.x + 0.7,
          6.6,
          position.z - 0.35,
          0,
        );
        crownSmall.scale.set(scale * 0.72, scale * 0.82, scale * 0.72);
        crownSmall.castShadow = true;
      }
    parts.flush();
  }
  trackProps() {
    for (let obstacle of this.obstacles) {
      let bale = mesh(
        this.parent,
        new THREE.CylinderGeometry(obstacle.radius * 0.9, obstacle.radius, 1.45, 10),
        this.mat.hay,
        obstacle.x,
        0.72,
        obstacle.z,
        obstacle.yaw,
      );
      bale.castShadow = true;
      bale.receiveShadow = true;
    }
  }
}
