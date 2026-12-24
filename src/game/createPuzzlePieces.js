import * as THREE from 'three';
import gsap from 'gsap';
import quizData from '../assets/quizData.json';
import { PALETTE } from '../assets/palette.js';

const TREE_TIER_SLOTS = [
  { radius: 1.95, height: 1.26, y: 1.1, tiltZ: 0.025 },
  { radius: 1.62, height: 1.16, y: 1.88, tiltZ: -0.028 },
  { radius: 1.3, height: 1.06, y: 2.62, tiltZ: 0.024 },
  { radius: 0.96, height: 0.96, y: 3.3, tiltZ: -0.022 },
  { radius: 0.62, height: 0.9, y: 3.92, tiltZ: 0.018 },
];

function createMiniBellTierGeometry(radius, height) {
  const controlPoints = [
    new THREE.Vector2(0, -0.04 * height),
    new THREE.Vector2(radius * 0.78, -0.05 * height),
    new THREE.Vector2(radius, 0.08 * height),
    new THREE.Vector2(radius * 0.88, 0.24 * height),
    new THREE.Vector2(radius * 0.6, 0.58 * height),
    new THREE.Vector2(radius * 0.28, 0.88 * height),
    new THREE.Vector2(0, height),
  ];
  const pts = new THREE.SplineCurve(controlPoints).getPoints(24);
  pts.forEach((p) => {
    p.x = Math.max(0, p.x);
  });
  pts[0].x = 0;
  pts[pts.length - 1].x = 0;
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return geo;
}

function createStarGeo(outerR = 0.34, innerR = 0.16, depth = 0.08) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.032,
    bevelSegments: 4,
  });
  geo.center();
  return geo;
}

/**
 * Spawns the 6 translucent ghost slot silhouettes on the central tree trunk
 * AND the 6 outer glowing collectible puzzle stations with vertical light beacons.
 */
export function createPuzzlePieces(getSnowSurfaceY) {
  const group = new THREE.Group();
  group.name = 'PuzzlePiecesSystem';

  const ghostSlotsGroup = new THREE.Group();
  ghostSlotsGroup.name = 'TreeGhostSlots';
  group.add(ghostSlotsGroup);

  const ghostSlots = new Map();
  const ghostPulseItems = [];

  // --- 1. Six Translucent Ghost Silhouettes on Central Tree ---
  TREE_TIER_SLOTS.forEach((slot, idx) => {
    const slotGroup = new THREE.Group();
    slotGroup.position.set(0, slot.y, 0);
    slotGroup.rotation.z = slot.tiltZ;

    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(
      createMiniBellTierGeometry(slot.radius * 0.96, slot.height * 0.96),
      ghostMat
    );
    slotGroup.add(mesh);

    const rimMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(slot.radius * 0.88, slot.radius * 0.95, 32),
      rimMat
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.05;
    slotGroup.add(rim);

    ghostSlotsGroup.add(slotGroup);
    ghostSlots.set(`tier-${idx}`, slotGroup);
    ghostPulseItems.push({ mats: [ghostMat, rimMat], bases: [0.18, 0.34], phase: idx * 0.7 });
  });

  // Top Star ghost slot
  const starGhostGroup = new THREE.Group();
  starGhostGroup.position.set(0, 4.98, 0);
  const starGhostMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const starGhostMesh = new THREE.Mesh(createStarGeo(0.44, 0.2, 0.08), starGhostMat);
  starGhostGroup.add(starGhostMesh);
  ghostSlotsGroup.add(starGhostGroup);
  ghostSlots.set('star', starGhostGroup);
  ghostPulseItems.push({ mats: [starGhostMat], bases: [0.24], phase: 3.5 });

  // --- 2. Six Outer Collectible Stations from quizData.json ---
  const pieces = [];
  const pieceMap = new Map();
  const pedestalObstacles = [];

  quizData.forEach((item, idx) => {
    const [sx, , sz] = item.spawnPosition;
    const groundY = getSnowSurfaceY(sx, sz);

    const stationGroup = new THREE.Group();
    stationGroup.name = `Station_${item.id}`;
    stationGroup.position.set(sx, groundY, sz);

    // Subtle snow/ice pedestal disc
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.48, 0.14, 20),
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.65,
        metalness: 0.05,
      })
    );
    pedestal.position.y = 0.05;
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    stationGroup.add(pedestal);

    // Pulsing ground glow ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: item.beaconColor,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.64, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    stationGroup.add(ring);

    // Tall vertical additive light beacon
    const beaconMat = new THREE.MeshBasicMaterial({
      color: item.beaconColor,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.46, 7.2, 24, 1, true),
      beaconMat
    );
    beacon.position.y = 3.6;
    stationGroup.add(beacon);

    // Floating, rotating 3D collectible miniature piece
    const collectible = new THREE.Group();
    collectible.position.set(0, 0.72, 0);

    if (item.targetPart === 'star') {
      const starMat = new THREE.MeshStandardMaterial({
        color: PALETTE.tree.star,
        emissive: 0xffb703,
        emissiveIntensity: 1.5,
        roughness: 0.24,
        metalness: 0.15,
      });
      const starMesh = new THREE.Mesh(createStarGeo(0.36, 0.16, 0.09), starMat);
      starMesh.castShadow = true;
      collectible.add(starMesh);
    } else {
      const tierIdx = Math.min(4, Math.max(0, Number(item.targetPart.split('-')[1]) || 0));
      const tierMat = new THREE.MeshStandardMaterial({
        color: PALETTE.tree.foliageTiers[tierIdx],
        emissive: item.beaconColor,
        emissiveIntensity: 0.28,
        roughness: 0.58,
        metalness: 0.05,
      });
      const miniTier = new THREE.Mesh(createMiniBellTierGeometry(0.38, 0.36), tierMat);
      miniTier.position.y = -0.15;
      miniTier.castShadow = true;
      collectible.add(miniTier);

      // 3 tiny glossy ornaments around the miniature tier
      const dotGeo = new THREE.SphereGeometry(0.055, 10, 8);
      for (let d = 0; d < 3; d++) {
        const a = (d / 3) * Math.PI * 2;
        const orb = new THREE.Mesh(
          dotGeo,
          new THREE.MeshStandardMaterial({
            color: PALETTE.ornaments[(tierIdx + d) % PALETTE.ornaments.length],
            roughness: 0.18,
            metalness: 0.15,
          })
        );
        orb.position.set(Math.cos(a) * 0.31, -0.05, Math.sin(a) * 0.31);
        collectible.add(orb);
      }
    }

    // Tag all collectible meshes + ring/pedestal so tapping directly on the piece works easily
    const markInteractive = (obj) => {
      obj.userData = { ...obj.userData, type: 'puzzlePiece', pieceId: item.id };
    };
    markInteractive(collectible);
    collectible.traverse((child) => {
      if (child.isMesh) markInteractive(child);
    });
    markInteractive(pedestal);

    stationGroup.add(collectible);
    group.add(stationGroup);

    const entry = {
      id: item.id,
      data: item,
      stationGroup,
      collectible,
      beacon,
      beaconMat,
      ring,
      ringMat,
      worldPos: new THREE.Vector3(sx, groundY, sz),
      collected: false,
      phase: idx * 0.9,
    };

    pieces.push(entry);
    pieceMap.set(item.id, entry);
    pedestalObstacles.push({ x: sx, z: sz, r: 0.42 });
  });

  function hideGhostSlot(targetPart) {
    const slot = ghostSlots.get(targetPart);
    if (slot) slot.visible = false;
  }

  function collectAllInstant() {
    pieces.forEach((entry) => {
      entry.collected = true;
      entry.collectible.visible = false;
      entry.beacon.visible = false;
      entry.ring.visible = false;
      hideGhostSlot(entry.data.targetPart);
    });
  }

  function getNearestUncollected(fromPos) {
    let best = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (p.collected) continue;
      const dx = p.worldPos.x - fromPos.x;
      const dz = p.worldPos.z - fromPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = p;
      }
    }
    return best ? { piece: best, distance: Math.sqrt(bestDistSq) } : null;
  }

  /**
   * Animates a collected piece flying in a high parabolic arc straight into its central tree slot.
   */
  function flyPieceToTree(pieceId, targetLocalPos, onArrive) {
    const entry = pieceMap.get(pieceId);
    if (!entry) return;

    entry.collected = true;

    // Fade out vertical light beacon & ground ring
    gsap.to(entry.beaconMat, { opacity: 0, duration: 0.4, onComplete: () => (entry.beacon.visible = false) });
    gsap.to(entry.ringMat, { opacity: 0, duration: 0.4, onComplete: () => (entry.ring.visible = false) });

    // Re-parent collectible directly into group so flight coords are in diorama local space
    const startLocal = entry.stationGroup.position
      .clone()
      .add(entry.collectible.position);
    group.add(entry.collectible);
    entry.collectible.position.copy(startLocal);

    const progress = { t: 0 };
    const startRotY = entry.collectible.rotation.y;

    gsap.to(progress, {
      t: 1,
      duration: 0.95,
      ease: 'power2.inOut',
      onUpdate: () => {
        const t = progress.t;
        const x = THREE.MathUtils.lerp(startLocal.x, targetLocalPos.x, t);
        const z = THREE.MathUtils.lerp(startLocal.z, targetLocalPos.z, t);
        const y =
          THREE.MathUtils.lerp(startLocal.y, targetLocalPos.y, t) +
          Math.sin(t * Math.PI) * 2.6;
        entry.collectible.position.set(x, y, z);
        entry.collectible.rotation.y = startRotY + t * Math.PI * 4;
        const s = 1 + Math.sin(t * Math.PI) * 0.45;
        entry.collectible.scale.setScalar(s);
      },
      onComplete: () => {
        entry.collectible.visible = false;
        hideGhostSlot(entry.data.targetPart);
        if (typeof onArrive === 'function') onArrive(entry);
      },
    });
  }

  function update(elapsed) {
    // Breath pulse on remaining ghost slots
    ghostPulseItems.forEach((item) => {
      const wave = 0.78 + 0.25 * Math.sin(elapsed * 2.2 + item.phase);
      item.mats.forEach((mat, i) => {
        mat.opacity = item.bases[i] * wave;
      });
    });

    // Spin & bob uncollected pieces + pulse rings/beacons
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (p.collected) continue;

      p.collectible.position.y = 0.72 + Math.sin(elapsed * 2.5 + p.phase) * 0.14;
      p.collectible.rotation.y = elapsed * 1.45 + p.phase;

      const ringScale = 0.94 + Math.sin(elapsed * 3.0 + p.phase) * 0.08;
      p.ring.scale.setScalar(ringScale);
      p.beaconMat.opacity = 0.16 + 0.07 * Math.sin(elapsed * 2.1 + p.phase);
    }

    // Subtle rotation on top star ghost slot
    starGhostMesh.rotation.y = elapsed * 0.6;
  }

  return {
    group,
    pieces,
    getPieceById: (id) => pieceMap.get(id),
    pedestalObstacles,
    getNearestUncollected,
    hideGhostSlot,
    collectAllInstant,
    flyPieceToTree,
    update,
  };
}
