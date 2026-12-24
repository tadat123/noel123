import * as THREE from 'three';
import { PALETTE } from '../assets/palette.js';
import { createCandyCaneTexture } from '../assets/textures.js';

export const MOUND_RADIUS = 8.2;
const MOUND_SCALE_Y = 0.16;
const MOUND_CENTER_Y = -0.77;

/**
 * Exact Y coordinate on the top surface of the expanded squashed snow sphere mound.
 * At (0, 0) => +0.542 (matches Phase 1 central tree & gifts height).
 * At r = 5.6..6.1 (outer puzzle stations) => ~ +0.16.
 */
export function getSnowSurfaceY(x, z) {
  const maxR = MOUND_RADIUS - 0.08;
  const rSq = Math.min(x * x + z * z, maxR * maxR);
  return (
    MOUND_CENTER_Y +
    MOUND_RADIUS * MOUND_SCALE_Y * Math.sqrt(1 - rSq / (MOUND_RADIUS * MOUND_RADIUS))
  );
}

function buildCandyCane(material, height = 1.65) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, height * 0.68, 0),
    new THREE.Vector3(0.05, height * 0.88, 0),
    new THREE.Vector3(0.24, height, 0),
    new THREE.Vector3(0.46, height * 0.9, 0),
    new THREE.Vector3(0.5, height * 0.72, 0),
  ]);

  const radius = 0.105;
  const group = new THREE.Group();

  const tubeGeo = new THREE.TubeGeometry(curve, 32, radius, 14, false);
  const tube = new THREE.Mesh(tubeGeo, material);
  tube.castShadow = true;
  tube.receiveShadow = true;
  group.add(tube);

  const capGeo = new THREE.SphereGeometry(radius, 12, 10);
  const startCap = new THREE.Mesh(capGeo, material);
  startCap.position.copy(curve.points[0]);
  const endCap = new THREE.Mesh(capGeo, material);
  endCap.position.copy(curve.points[curve.points.length - 1]);
  group.add(startCap, endCap);

  return group;
}

function buildTinySnowman(snowMat, scarfColor = 0xff6b7a, scale = 1.0) {
  const group = new THREE.Group();
  group.name = 'MiniSnowman';

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 20), snowMat);
  body.position.y = 0.27;
  body.scale.set(1.06, 0.94, 1.06);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 20), snowMat);
  head.position.y = 0.66;
  head.castShadow = true;
  head.receiveShadow = true;
  group.add(head);

  const scarfMat = new THREE.MeshStandardMaterial({
    color: scarfColor,
    roughness: 0.72,
    metalness: 0.02,
  });
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.052, 12, 24), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.5;
  scarf.castShadow = true;
  group.add(scarf);

  const scarfTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.14, 6, 10), scarfMat);
  scarfTail.position.set(0.14, 0.4, 0.12);
  scarfTail.rotation.z = -0.38;
  group.add(scarfTail);

  const coalMat = new THREE.MeshStandardMaterial({
    color: PALETTE.tree.eye,
    roughness: 0.18,
    metalness: 0.08,
  });
  const eyeGeo = new THREE.SphereGeometry(0.028, 12, 10);
  const leftEye = new THREE.Mesh(eyeGeo, coalMat);
  leftEye.position.set(-0.072, 0.7, 0.185);
  const rightEye = new THREE.Mesh(eyeGeo, coalMat);
  rightEye.position.set(0.072, 0.7, 0.185);
  group.add(leftEye, rightEye);

  const smileGeo = new THREE.SphereGeometry(0.014, 8, 8);
  const smilePts = [
    [-0.06, 0.615, 0.182],
    [-0.032, 0.595, 0.194],
    [0, 0.588, 0.198],
    [0.032, 0.595, 0.194],
    [0.06, 0.615, 0.182],
  ];
  smilePts.forEach(([x, y, z]) => {
    const dot = new THREE.Mesh(smileGeo, coalMat);
    dot.position.set(x, y, z);
    group.add(dot);
  });

  const noseMat = new THREE.MeshStandardMaterial({
    color: 0xff8c42,
    roughness: 0.68,
    metalness: 0.02,
  });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.16, 12), noseMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.655, 0.255);
  nose.castShadow = true;
  group.add(nose);

  group.scale.setScalar(scale);
  return group;
}

function buildIceLantern(glowColor = 0x9be7ff) {
  const group = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.68,
    metalness: 0.08,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.14, 14), postMat);
  base.position.y = 0.07;
  base.castShadow = true;

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.65, 12), postMat);
  post.position.y = 0.42;
  post.castShadow = true;

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), glowMat);
  bulb.position.y = 0.82;

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.16, 14), postMat);
  cap.position.y = 0.99;
  cap.castShadow = true;

  group.add(base, post, bulb, cap);
  return { group, glowMat };
}

function buildSnowGatePillar(snowMat, iceMat) {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 16), iceMat);
  plinth.position.y = 0.11;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 1.05, 16), snowMat);
  column.position.y = 0.72;
  column.castShadow = true;
  column.receiveShadow = true;

  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xffb703,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), lanternMat);
  orb.position.y = 1.38;

  group.add(plinth, column, orb);
  return { group, glowMat: lanternMat };
}

function buildSnowBoulder(snowMat, scale = [0.46, 0.32, 0.42]) {
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), snowMat);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildIceCrystal(iceMat, height = 0.82, radius = 0.24) {
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(radius, 0), iceMat);
  mesh.scale.set(1, height / radius, 1);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Builds the expanded Claymorphism floating snow island (radius 8.2),
 * keeps the center clear for the tree & 6 gift boxes, and adds scenic
 * outer-ring props themed around the 6 puzzle stations.
 */
export function createIsland() {
  const group = new THREE.Group();
  group.name = 'SnowIsland';

  const obstacles = [];
  const snowmen = [];
  const glowMats = [];

  // --- Matte Snow Mound (radius 8.2) ---
  const snowMat = new THREE.MeshStandardMaterial({
    color: PALETTE.snow,
    roughness: 0.76,
    metalness: 0.0,
  });

  const moundGeo = new THREE.SphereGeometry(MOUND_RADIUS, 64, 40);
  const mound = new THREE.Mesh(moundGeo, snowMat);
  mound.name = 'SnowMoundSurface';
  mound.scale.set(1, MOUND_SCALE_Y, 1);
  mound.position.y = MOUND_CENTER_Y;
  mound.receiveShadow = true;
  mound.userData = { type: 'snowGround' };
  group.add(mound);

  // --- Subtle Darker Icy Rim & Clay Earth Core Underneath ---
  const iceRimMat = new THREE.MeshStandardMaterial({
    color: PALETTE.iceRim,
    roughness: 0.55,
    metalness: 0.05,
  });
  const iceDomeGeo = new THREE.SphereGeometry(
    8.14,
    56,
    28,
    0,
    Math.PI * 2,
    Math.PI * 0.48,
    Math.PI * 0.52
  );
  const iceRim = new THREE.Mesh(iceDomeGeo, iceRimMat);
  iceRim.scale.set(1, 0.24, 1);
  iceRim.position.y = -0.8;
  iceRim.receiveShadow = true;
  group.add(iceRim);

  const underBaseMat = new THREE.MeshStandardMaterial({
    color: PALETTE.tree.trunk,
    roughness: 0.78,
    metalness: 0.02,
  });
  const underCore = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 2.5, 1.25, 36), underBaseMat);
  underCore.position.y = -1.72;
  group.add(underCore);

  const underCap = new THREE.Mesh(new THREE.SphereGeometry(2.5, 28, 16), underBaseMat);
  underCap.scale.set(1, 0.4, 1);
  underCap.position.y = -2.35;
  group.add(underCap);

  // Translucent crystal material for outer props
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
    roughness: 0.22,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });

  // --- Station 1 ("Góc Đèn Lồng Băng", [-5.2, _, 2.4]): 2 Ice Lanterns ---
  const lanternCoords = [
    { x: -6.1, z: 3.0, color: 0x7ae5ff },
    { x: -5.9, z: 1.5, color: 0x9be7ff },
  ];
  lanternCoords.forEach(({ x, z, color }) => {
    const lantern = buildIceLantern(color);
    lantern.group.position.set(x, getSnowSurfaceY(x, z) - 0.04, z);
    group.add(lantern.group);
    glowMats.push({ mat: lantern.glowMat, base: 1.5, phase: x + z });
    obstacles.push({ x, z, r: 0.38 });
  });

  // --- Station 2 ("Đồi Người Tuyết", [-4.6, _, -3.5]): Main Snowman + Buddy ---
  const mainSnowman = buildTinySnowman(snowMat, 0xff6b7a, 1.0);
  mainSnowman.position.set(-2.7, getSnowSurfaceY(-2.7, 1.15) - 0.03, 1.15);
  mainSnowman.rotation.y = 0.48;
  group.add(mainSnowman);
  snowmen.push(mainSnowman);
  obstacles.push({ x: -2.7, z: 1.15, r: 0.48 });

  const buddySnowman = buildTinySnowman(snowMat, 0x4cc9f0, 0.88);
  buddySnowman.position.set(-5.5, getSnowSurfaceY(-5.5, -4.3) - 0.03, -4.3);
  buddySnowman.rotation.y = 0.9;
  group.add(buddySnowman);
  snowmen.push(buddySnowman);
  obstacles.push({ x: -5.5, z: -4.3, r: 0.45 });

  // --- Station 3 ("Cổng Tuyết Phía Bắc", [0.4, _, -5.8]): 2 Gate Pillars ---
  const gatePillars = [
    { x: -0.55, z: -6.65 },
    { x: 1.35, z: -6.65 },
  ];
  gatePillars.forEach(({ x, z }) => {
    const pillar = buildSnowGatePillar(snowMat, iceRimMat);
    pillar.group.position.set(x, getSnowSurfaceY(x, z) - 0.04, z);
    group.add(pillar.group);
    glowMats.push({ mat: pillar.glowMat, base: 1.45, phase: x * 2 });
    obstacles.push({ x, z, r: 0.42 });
  });

  // --- Station 4 ("Rừng Kẹo Gậy", [5.1, _, -2.6]): 4 Striped Candy Canes ---
  const candyTex = createCandyCaneTexture();
  const candyMat = new THREE.MeshStandardMaterial({
    map: candyTex,
    roughness: 0.28,
    metalness: 0.04,
  });

  const candyCanes = [];
  const caneConfigs = [
    { x: 5.9, z: -3.3, height: 1.95, rotY: -2.1, rotZ: -0.14, rotX: -0.06 },
    { x: 6.1, z: -1.9, height: 1.55, rotY: -1.5, rotZ: -0.12, rotX: 0.08 },
    { x: -3.2, z: -1.4, height: 1.82, rotY: 0.55, rotZ: 0.16, rotX: -0.06 },
    { x: 3.2, z: -1.3, height: 1.72, rotY: -2.35, rotZ: -0.14, rotX: -0.08 },
  ];
  caneConfigs.forEach((cfg) => {
    const cane = buildCandyCane(candyMat, cfg.height);
    const surfY = getSnowSurfaceY(cfg.x, cfg.z) - 0.06;
    cane.position.set(cfg.x, surfY, cfg.z);
    cane.rotation.set(cfg.rotX, cfg.rotY, cfg.rotZ);
    group.add(cane);
    candyCanes.push(cane);
    obstacles.push({ x: cfg.x, z: cfg.z, r: 0.34 });
  });

  // --- Station 5 ("Trạm Băng Giá Đông", [5.4, _, 2.8]) & Station 6 ("Bệ Đá Bí Ẩn Phía Nam", [0.2, _, 5.6]) ---
  const bouldersAndCrystals = [
    { x: 6.3, z: 3.5, type: 'boulder', scale: [0.54, 0.36, 0.48], r: 0.55 },
    { x: 5.9, z: 1.8, type: 'crystal', height: 0.85, radius: 0.25, r: 0.4 },
    { x: -0.7, z: 6.45, type: 'boulder', scale: [0.46, 0.32, 0.44], r: 0.48 },
    { x: 1.1, z: 6.45, type: 'crystal', height: 0.8, radius: 0.24, r: 0.38 },
  ];

  bouldersAndCrystals.forEach((cfg) => {
    const y = getSnowSurfaceY(cfg.x, cfg.z);
    if (cfg.type === 'boulder') {
      const boulder = buildSnowBoulder(snowMat, cfg.scale);
      boulder.position.set(cfg.x, y + cfg.scale[1] * 0.26, cfg.z);
      boulder.rotation.y = cfg.x * 0.8 + cfg.z * 0.3;
      group.add(boulder);
    } else {
      const crystal = buildIceCrystal(crystalMat, cfg.height, cfg.radius);
      crystal.position.set(cfg.x, y + cfg.height * 0.42, cfg.z);
      crystal.rotation.z = cfg.x > 0 ? -0.14 : 0.14;
      group.add(crystal);
    }
    obstacles.push({ x: cfg.x, z: cfg.z, r: cfg.r });
  });

  // Decorative low pebbles near outer rim (non-blocking tiny accents)
  const tinyPebbleCoords = [
    [-6.6, -1.2],
    [-3.1, -6.2],
    [3.5, -5.8],
    [-3.6, 5.7],
    [4.1, 5.3],
  ];
  tinyPebbleCoords.forEach(([x, z], i) => {
    const p = buildSnowBoulder(snowMat, [0.22 + (i % 2) * 0.08, 0.14, 0.2]);
    p.position.set(x, getSnowSurfaceY(x, z) + 0.02, z);
    group.add(p);
  });

  function update(elapsed) {
    snowmen.forEach((sm, i) => {
      sm.rotation.z = Math.sin(elapsed * 1.9 + i * 1.3) * 0.035;
    });
    glowMats.forEach((item) => {
      item.mat.emissiveIntensity =
        item.base * (0.88 + 0.12 * Math.sin(elapsed * 2.4 + item.phase));
    });
  }

  return {
    group,
    islandMesh: mound,
    candyCanes,
    snowman: mainSnowman,
    obstacles,
    getSnowSurfaceY,
    update,
  };
}
