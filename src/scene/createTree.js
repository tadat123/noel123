import * as THREE from 'three';
import gsap from 'gsap';
import { PALETTE } from '../assets/palette.js';

/**
 * Custom rounded bell/cone LatheGeometry profile with a puffy clay bottom rim.
 */
function createRoundedTierLathe(radius, height, isTopTier = false) {
  const controlPoints = [
    new THREE.Vector2(0, -0.04 * height),
    new THREE.Vector2(radius * 0.75, -0.05 * height),
    new THREE.Vector2(radius * 0.98, 0.0),
    new THREE.Vector2(radius * 1.0, 0.09 * height),
    new THREE.Vector2(radius * 0.91, 0.22 * height),
    new THREE.Vector2(radius * 0.64, 0.55 * height),
    new THREE.Vector2(radius * 0.34, 0.85 * height),
    new THREE.Vector2(isTopTier ? 0.07 : radius * 0.18, 0.97 * height),
    new THREE.Vector2(0, height),
  ];

  const curve = new THREE.SplineCurve(controlPoints);
  const pts = curve.getPoints(32);
  pts.forEach((pt) => {
    pt.x = Math.max(0, pt.x);
  });
  pts[0].x = 0;
  pts[pts.length - 1].x = 0;

  const geo = new THREE.LatheGeometry(pts, 40);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a rounded 5-pointed star using beveled ExtrudeGeometry.
 */
function createStarGeometry(outerR = 0.44, innerR = 0.2, depth = 0.1) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.045,
    bevelSegments: 5,
  });
  geo.center();
  return geo;
}

/**
 * Evaluates approximate outer radius of a tier lathe at normalized height t in [0, 1].
 */
function getTierRadiusAt(baseRadius, t) {
  if (t < 0.1) return baseRadius * THREE.MathUtils.lerp(0.98, 1.0, t / 0.1);
  if (t < 0.22) return baseRadius * THREE.MathUtils.lerp(1.0, 0.91, (t - 0.1) / 0.12);
  if (t < 0.55) return baseRadius * THREE.MathUtils.lerp(0.91, 0.64, (t - 0.22) / 0.33);
  if (t < 0.85) return baseRadius * THREE.MathUtils.lerp(0.64, 0.34, (t - 0.55) / 0.3);
  return baseRadius * THREE.MathUtils.lerp(0.34, 0.16, (t - 0.85) / 0.15);
}

/**
 * Builds the Claymorphism 5-tier Christmas tree with expressive blinking/tracking face,
 * glossy ornaments, spiral emissive fairy lights, and a glowing beveled top star.
 */
export function createTree() {
  const treeGroup = new THREE.Group();
  treeGroup.name = 'ChristmasTree';
  treeGroup.position.set(0, 0, 0);

  // --- Trunk ---
  const trunkMat = new THREE.MeshStandardMaterial({
    color: PALETTE.tree.trunk,
    roughness: 0.74,
    metalness: 0.03,
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.9, 24), trunkMat);
  trunk.position.y = 0.88;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  trunk.userData = { type: 'tree' };
  treeGroup.add(trunk);

  // --- 5 Layered Clay Tiers ---
  const tierSpecs = [
    { radius: 1.95, height: 1.26, y: 1.1, tiltZ: 0.025, ornCount: 7 },
    { radius: 1.62, height: 1.16, y: 1.88, tiltZ: -0.028, ornCount: 6 },
    { radius: 1.3, height: 1.06, y: 2.62, tiltZ: 0.024, ornCount: 5 },
    { radius: 0.96, height: 0.96, y: 3.3, tiltZ: -0.022, ornCount: 4 },
    { radius: 0.62, height: 0.9, y: 3.92, tiltZ: 0.018, ornCount: 3 },
  ];

  const tiers = [];
  const ornaments = [];
  const fairyMaterials = [];
  const fairyBulbs = [];

  const ornamentGeo = new THREE.SphereGeometry(0.13, 20, 16);
  const capGeo = new THREE.CylinderGeometry(0.036, 0.045, 0.055, 10);
  const goldCapMat = new THREE.MeshStandardMaterial({
    color: PALETTE.tree.star,
    roughness: 0.25,
    metalness: 0.55,
  });

  const fairyGeo = new THREE.SphereGeometry(0.062, 12, 10);

  tierSpecs.forEach((spec, idx) => {
    const tierGroup = new THREE.Group();
    tierGroup.name = `TreeTier_${idx}`;
    tierGroup.position.set(0, spec.y, 0);
    tierGroup.rotation.z = spec.tiltZ;
    tierGroup.userData = {
      type: 'tree',
      baseY: spec.y,
      baseTiltZ: spec.tiltZ,
      index: idx,
    };

    const foliageMat = new THREE.MeshStandardMaterial({
      color: PALETTE.tree.foliageTiers[idx],
      roughness: 0.7,
      metalness: 0.03,
    });

    const isTop = idx === tierSpecs.length - 1;
    const tierMesh = new THREE.Mesh(
      createRoundedTierLathe(spec.radius, spec.height, isTop),
      foliageMat
    );
    tierMesh.castShadow = true;
    tierMesh.receiveShadow = true;
    tierMesh.userData = { type: 'tree' };
    tierGroup.add(tierMesh);

    // Glossy ornaments parented to this tier
    for (let o = 0; o < spec.ornCount; o++) {
      const angle = (o / spec.ornCount) * Math.PI * 2 + idx * 0.62 + 0.15;
      const wrappedAngle = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      // Skip front +Z face sector on Tier 1 so ornaments never overlap the face
      if (idx === 1 && wrappedAngle >= 0.95 && wrappedAngle <= 2.19) {
        continue;
      }

      const hFrac = 0.24 + (o % 2) * 0.2;
      const r = getTierRadiusAt(spec.radius, hFrac) + 0.05;

      const ornGroup = new THREE.Group();
      const color = PALETTE.ornaments[(idx * 3 + o) % PALETTE.ornaments.length];
      const ornMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.18,
        metalness: 0.15,
      });

      const ball = new THREE.Mesh(ornamentGeo, ornMat);
      ball.castShadow = true;
      ball.userData = { type: 'tree' };

      const cap = new THREE.Mesh(capGeo, goldCapMat);
      cap.position.y = 0.125;
      ornGroup.add(ball, cap);

      ornGroup.position.set(
        Math.cos(wrappedAngle) * r,
        hFrac * spec.height,
        Math.sin(wrappedAngle) * r
      );
      const baseScale = Math.max(0.76, 1.0 - idx * 0.06);
      ornGroup.scale.setScalar(baseScale);
      ornGroup.userData = { type: 'tree', baseScale };

      tierGroup.add(ornGroup);
      ornaments.push(ornGroup);
    }

    // Spiral warm fairy lights parented to this tier
    const bulbCount = [8, 7, 7, 6, 4][idx];
    for (let b = 0; b < bulbCount; b++) {
      const localT = (b + 0.5) / bulbCount;
      const angle = (idx * 1.1 + localT * 1.15) * Math.PI * 2;
      const wrappedAngle = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (idx === 1 && wrappedAngle >= 0.85 && wrappedAngle <= 2.29) {
        continue;
      }

      const hFrac = 0.16 + localT * 0.62;
      const r = getTierRadiusAt(spec.radius, hFrac) + 0.045;

      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff4cc,
        emissive: 0xffc45c,
        emissiveIntensity: PALETTE.night.fairyEmissive,
        roughness: 0.2,
        metalness: 0.0,
      });

      const bulb = new THREE.Mesh(fairyGeo, bulbMat);
      bulb.position.set(
        Math.cos(wrappedAngle) * r,
        hFrac * spec.height,
        Math.sin(wrappedAngle) * r
      );
      bulb.userData = { type: 'tree', phase: (idx * 7 + b) * 0.6 };

      tierGroup.add(bulb);
      fairyBulbs.push(bulb);
      fairyMaterials.push(bulbMat);
    }

    treeGroup.add(tierGroup);
    tiers.push(tierGroup);
  });

  // --- Expressive Cute Face (attached to Tier 1 front +Z) ---
  const faceGroup = new THREE.Group();
  faceGroup.name = 'TreeFace';
  faceGroup.position.set(0, 0.44, 1.23);
  faceGroup.rotation.x = -0.35;
  faceGroup.userData = { type: 'tree' };

  const eyeMat = new THREE.MeshStandardMaterial({
    color: PALETTE.tree.eye,
    roughness: 0.15,
    metalness: 0.08,
  });
  const highlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: PALETTE.tree.cheeks,
    roughness: 0.7,
    metalness: 0.0,
  });
  const smileMat = new THREE.MeshStandardMaterial({
    color: PALETTE.tree.eye,
    roughness: 0.35,
  });

  const makeEye = (xOffset) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.09, 0.04);

    const openMesh = new THREE.Group();
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), eyeMat);
    pupil.scale.set(1, 1.04, 0.85);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), highlightMat);
    dot.position.set(-0.032, 0.038, 0.095);
    openMesh.add(pupil, dot);

    // Happy squint arc shown briefly when clicking the tree
    const squintArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.028, 10, 20, Math.PI),
      eyeMat
    );
    squintArc.position.y = -0.02;
    squintArc.visible = false;

    pivot.add(openMesh, squintArc);
    pivot.userData = { openMesh, squintArc, baseX: xOffset, baseY: 0.09 };
    return pivot;
  };

  const leftEye = makeEye(-0.29);
  const rightEye = makeEye(0.29);
  faceGroup.add(leftEye, rightEye);

  // Rosy clay cheeks
  const cheekGeo = new THREE.SphereGeometry(0.14, 16, 12);
  const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
  leftCheek.scale.set(1.3, 0.65, 0.35);
  leftCheek.position.set(-0.5, -0.06, -0.03);
  leftCheek.rotation.y = -0.32;

  const rightCheek = new THREE.Mesh(cheekGeo, cheekMat);
  rightCheek.scale.set(1.3, 0.65, 0.35);
  rightCheek.position.set(0.5, -0.06, -0.03);
  rightCheek.rotation.y = 0.32;
  faceGroup.add(leftCheek, rightCheek);

  // Cute smile arc
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.032, 12, 24, Math.PI),
    smileMat
  );
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.07, 0.05);
  faceGroup.add(smile);

  tiers[1].add(faceGroup);

  // --- Blinking loop (every 3-5 seconds) ---
  let isSquinting = false;
  let blinkCall = null;
  let squintRestoreCall = null;

  function scheduleBlink() {
    if (blinkCall) blinkCall.kill();
    const delay = 3 + Math.random() * 2;
    blinkCall = gsap.delayedCall(delay, () => {
      if (!isSquinting) {
        gsap.to([leftEye.scale, rightEye.scale], {
          y: 0.1,
          duration: 0.08,
          yoyo: true,
          repeat: 1,
          ease: 'power1.inOut',
        });
      }
      scheduleBlink();
    });
  }
  scheduleBlink();

  function triggerHappySquint(duration = 0.9) {
    isSquinting = true;
    leftEye.userData.openMesh.visible = false;
    rightEye.userData.openMesh.visible = false;
    leftEye.userData.squintArc.visible = true;
    rightEye.userData.squintArc.visible = true;

    gsap.killTweensOf(smile.scale);
    gsap.fromTo(
      smile.scale,
      { x: 1.25, y: 1.35, z: 1 },
      { x: 1, y: 1, z: 1, duration: 0.55, ease: 'elastic.out(1.2, 0.45)' }
    );

    if (squintRestoreCall) squintRestoreCall.kill();
    squintRestoreCall = gsap.delayedCall(duration, () => {
      isSquinting = false;
      leftEye.userData.openMesh.visible = true;
      rightEye.userData.openMesh.visible = true;
      leftEye.userData.squintArc.visible = false;
      rightEye.userData.squintArc.visible = false;
    });
  }

  // --- Pointer Eye/Face Tracking ---
  const targetLook = { x: 0, y: 0 };
  const currentLook = { x: 0, y: 0 };

  function setPointerNormalized(nx, ny) {
    targetLook.x = THREE.MathUtils.clamp(nx, -1, 1);
    targetLook.y = THREE.MathUtils.clamp(ny, -1, 1);
  }

  // --- Top Star ---
  const starGroup = new THREE.Group();
  starGroup.name = 'TopStar';
  starGroup.position.set(0, 4.98, 0);
  starGroup.userData = { type: 'star', baseY: 4.98 };

  const starMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.tree.star,
    emissive: 0xffb703,
    emissiveIntensity: 1.6,
    roughness: 0.28,
    metalness: 0.15,
  });

  // Child mesh handles idle spin/bob so GSAP intro on starGroup never conflicts
  const starSpinMesh = new THREE.Mesh(createStarGeometry(0.44, 0.2, 0.1), starMaterial);
  starSpinMesh.castShadow = true;
  starSpinMesh.userData = { type: 'star' };
  starGroup.add(starSpinMesh);

  const starLight = new THREE.PointLight(
    PALETTE.tree.star,
    PALETTE.night.treeGlowIntensity,
    9,
    1.5
  );
  starLight.position.set(0, -0.2, 0.3);
  starGroup.add(starLight);

  treeGroup.add(starGroup);

  // --- Theme Transition & Puzzle Assembly State ---
  let lightsEnabled = true;
  const themeState = {
    fairyEmissive: PALETTE.night.fairyEmissive,
    starEmissive: 1.6,
    starLightIntensity: PALETTE.night.treeGlowIntensity,
  };

  function tweenThemeLights(themeObj, duration = 0.85) {
    const isDay = themeObj === PALETTE.pastelDay;
    gsap.killTweensOf(themeState);
    gsap.killTweensOf(starLight);

    gsap.to(themeState, {
      fairyEmissive: themeObj.fairyEmissive,
      starEmissive: isDay ? 0.65 : 1.6,
      starLightIntensity: themeObj.treeGlowIntensity,
      duration,
      ease: 'power2.inOut',
    });

    if (lightsEnabled) {
      gsap.to(starLight, {
        intensity: themeObj.treeGlowIntensity,
        duration,
        ease: 'power2.inOut',
      });
    }
  }

  function initPuzzleMode() {
    trunk.visible = true;
    trunk.scale.set(1, 1, 1);
    tiers.forEach((tier) => {
      tier.visible = false;
      tier.scale.set(1, 1, 1);
    });
    starGroup.visible = false;
    starGroup.scale.set(1, 1, 1);
    faceGroup.visible = false;
    lightsEnabled = false;
    starLight.intensity = 0.15;
  }

  function getPartLocalTarget(targetPart, outVec = new THREE.Vector3()) {
    if (targetPart === 'star') {
      return outVec.set(0, starGroup.userData.baseY, 0);
    }
    const idx = Math.min(4, Math.max(0, Number(String(targetPart).split('-')[1]) || 0));
    const tier = tiers[idx];
    return outVec.set(0, tier.userData.baseY + 0.45, 0);
  }

  function getPartWorldTarget(targetPart, outVec = new THREE.Vector3()) {
    getPartLocalTarget(targetPart, outVec);
    return treeGroup.localToWorld(outVec);
  }

  function revealPart(targetPart) {
    if (targetPart === 'star') {
      starGroup.visible = true;
      gsap.killTweensOf(starGroup.scale);
      gsap.fromTo(
        starGroup.scale,
        { x: 0.15, y: 0.15, z: 0.15 },
        { x: 1, y: 1, z: 1, duration: 0.88, ease: 'elastic.out(1, 0.45)' }
      );
      return;
    }
    const idx = Math.min(4, Math.max(0, Number(String(targetPart).split('-')[1]) || 0));
    const tier = tiers[idx];
    if (!tier) return;
    tier.visible = true;
    gsap.killTweensOf(tier.scale);
    gsap.fromTo(
      tier.scale,
      { x: 0.25, y: 0.25, z: 0.25 },
      { x: 1, y: 1, z: 1, duration: 0.88, ease: 'elastic.out(1, 0.45)' }
    );
  }

  function activateFullTreeCelebration(currentThemeMode = 'night') {
    const themeObj = PALETTE[currentThemeMode] || PALETTE.night;
    lightsEnabled = true;

    gsap.killTweensOf(starLight);
    gsap.to(starLight, {
      intensity: themeObj.treeGlowIntensity,
      duration: 0.6,
      ease: 'power2.out',
    });

    faceGroup.visible = true;
    gsap.killTweensOf(faceGroup.scale);
    gsap.fromTo(
      faceGroup.scale,
      { x: 0.1, y: 0.1, z: 0.1 },
      { x: 1, y: 1, z: 1, duration: 0.65, ease: 'back.out(2)' }
    );
    triggerHappySquint(1.8);
  }

  function update(dt, elapsed) {
    // Smooth eye & face tracking toward mouse / touch cursor
    const lerpAlpha = 1 - Math.exp(-7 * dt);
    currentLook.x += (targetLook.x - currentLook.x) * lerpAlpha;
    currentLook.y += (targetLook.y - currentLook.y) * lerpAlpha;

    leftEye.position.x = leftEye.userData.baseX + currentLook.x * 0.045;
    leftEye.position.y = leftEye.userData.baseY + currentLook.y * 0.03;
    rightEye.position.x = rightEye.userData.baseX + currentLook.x * 0.045;
    rightEye.position.y = rightEye.userData.baseY + currentLook.y * 0.03;

    faceGroup.rotation.y = currentLook.x * 0.14;
    faceGroup.rotation.x = -0.35 - currentLook.y * 0.08;

    // Gentle fairy light twinkle wave (dimmed until all 6 pieces assembled)
    for (let i = 0; i < fairyBulbs.length; i++) {
      const bulb = fairyBulbs[i];
      if (!lightsEnabled) {
        fairyMaterials[i].emissiveIntensity = 0.08;
      } else {
        const wave = 0.78 + 0.22 * Math.sin(elapsed * 2.8 + bulb.userData.phase);
        fairyMaterials[i].emissiveIntensity = themeState.fairyEmissive * wave;
      }
    }

    // Gentle idle spin & bob on child starSpinMesh
    starSpinMesh.rotation.y = Math.sin(elapsed * 0.9) * 0.35;
    starSpinMesh.position.y = Math.sin(elapsed * 2.2) * 0.045;
    starMaterial.emissiveIntensity = lightsEnabled
      ? themeState.starEmissive * (0.92 + 0.08 * Math.sin(elapsed * 3.1))
      : themeState.starEmissive * 0.65;
  }

  function dispose() {
    if (blinkCall) blinkCall.kill();
    if (squintRestoreCall) squintRestoreCall.kill();
  }

  return {
    group: treeGroup,
    trunk,
    tiers,
    ornaments,
    faceGroup,
    fairyMaterials,
    starGroup,
    starMaterial,
    starLight,
    setPointerNormalized,
    triggerHappySquint,
    tweenThemeLights,
    initPuzzleMode,
    getPartLocalTarget,
    getPartWorldTarget,
    revealPart,
    activateFullTreeCelebration,
    update,
    dispose,
  };
}
