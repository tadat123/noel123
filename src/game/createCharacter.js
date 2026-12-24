import * as THREE from 'three';
import gsap from 'gsap';
import { CHARACTER_CONFIG } from '../assets/characterConfig.js';

function clayMat(color, roughness = 0.72, metalness = 0.03) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function createBow(color, scale = 1.0) {
  const bow = new THREE.Group();
  const mat = clayMat(color, 0.42, 0.12);
  const loopGeo = new THREE.TorusGeometry(0.068, 0.022, 10, 16);

  const l = new THREE.Mesh(loopGeo, mat);
  l.position.set(-0.055, 0.015, 0);
  l.rotation.set(0.2, 0.25, 0.45);
  const r = new THREE.Mesh(loopGeo, mat);
  r.position.set(0.055, 0.015, 0);
  r.rotation.set(0.2, -0.25, -0.45);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), mat);

  bow.add(l, r, knot);
  bow.scale.setScalar(scale);
  return bow;
}

/**
 * Builds one articulated Chibi Claymorphism character rig from CHARACTER_CONFIG[gender].
 * Feet touch localY = 0; total height ~ 1.12 units.
 */
function buildCharacterRig(gender) {
  const cfg = CHARACTER_CONFIG[gender] || CHARACTER_CONFIG.boy;
  const { colors, style } = cfg;

  const rig = new THREE.Group();
  rig.name = `CharacterRig_${gender}`;

  const bodyPivot = new THREE.Group();
  rig.add(bodyPivot);

  const skinMat = clayMat(colors.skin, 0.68, 0.02);
  const cheekMat = clayMat(colors.cheeks, 0.74, 0.0);
  const hairMat = clayMat(colors.hair, 0.74, 0.03);
  const hatMainMat = clayMat(colors.hatMain, 0.72, 0.03);
  const hatTrimMat = clayMat(colors.hatTrim, 0.78, 0.02);
  const coatMat = clayMat(colors.coat, 0.7, 0.03);
  const coatTrimMat = clayMat(colors.coatTrim, 0.8, 0.01);
  const pantsMat = clayMat(colors.pants, 0.74, 0.02);
  const bootMat = clayMat(colors.boots, 0.56, 0.08);
  const gloveMat = clayMat(colors.gloves, 0.72, 0.02);
  const eyeMat = clayMat(0x1a1a24, 0.15, 0.08);
  const whiteBasic = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // --- Legs (hip pivots at y = 0.26) ---
  const makeLeg = (side) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.095, 0.26, 0);

    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.058, 0.16, 14),
      pantsMat
    );
    upper.position.y = -0.08;
    upper.castShadow = true;

    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.06, 6, 12), bootMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.198, 0.032);
    boot.castShadow = true;
    boot.receiveShadow = true;

    const ankle = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), bootMat);
    ankle.position.set(0, -0.18, 0);
    ankle.castShadow = true;

    legPivot.add(upper, boot, ankle);
    return legPivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // --- Torso / Outfit ---
  const torsoGroup = new THREE.Group();
  bodyPivot.add(torsoGroup);

  if (style.outfitType === 'flaredDress') {
    const dress = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.27, 0.37, 24),
      coatMat
    );
    dress.position.y = 0.415;
    dress.castShadow = true;
    dress.receiveShadow = true;
    torsoGroup.add(dress);

    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.038, 10, 24), coatTrimMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.245;
    hem.castShadow = true;
    torsoGroup.add(hem);

    const capeMat = clayMat(colors.cape || 0xfff1e6, 0.74, 0.02);
    const cape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.225, 0.13, 22),
      capeMat
    );
    cape.position.y = 0.54;
    cape.castShadow = true;
    torsoGroup.add(cape);

    const clasp = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 10),
      clayMat(colors.hatTrim, 0.32, 0.35)
    );
    clasp.position.set(0, 0.555, 0.155);
    torsoGroup.add(clasp);
  } else {
    // 'coatAndPants'
    const coat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.205, 0.34, 20),
      coatMat
    );
    coat.position.y = 0.42;
    coat.castShadow = true;
    coat.receiveShadow = true;
    torsoGroup.add(coat);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.036, 10, 22), coatTrimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.26;
    trim.castShadow = true;
    torsoGroup.add(trim);

    // 2 cute snow-white coat buttons
    const btnGeo = new THREE.SphereGeometry(0.025, 10, 8);
    [0.45, 0.36].forEach((by) => {
      const btn = new THREE.Mesh(btnGeo, coatTrimMat);
      btn.position.set(0, by, 0.175);
      torsoGroup.add(btn);
    });
  }

  // Optional Scarf (boy)
  if (style.hasScarf) {
    const scarfMat = clayMat(colors.scarf, 0.72, 0.02);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.044, 12, 22), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.57;
    scarf.castShadow = true;
    torsoGroup.add(scarf);

    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.15, 6, 10), scarfMat);
    tail.position.set(0.095, 0.47, 0.145);
    tail.rotation.set(-0.22, 0, -0.25);
    tail.castShadow = true;
    torsoGroup.add(tail);
  }

  // --- Arms (shoulder pivots at y = 0.54) ---
  const makeArm = (side) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.19, 0.54, 0);
    armPivot.rotation.z = side * 0.24;

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.16, 6, 12), coatMat);
    sleeve.position.y = -0.09;
    sleeve.castShadow = true;

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.022, 8, 16), coatTrimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.175;

    const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), gloveMat);
    mitten.position.y = -0.21;
    mitten.castShadow = true;

    armPivot.add(sleeve, cuff, mitten);
    armPivot.userData.restZ = side * 0.24;
    return armPivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  // --- Head Group (neck pivot at y = 0.60) ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.6, 0);
  bodyPivot.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.215, 24, 20), skinMat);
  headMesh.position.y = 0.19;
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Eyes (+ optional eyelashes for girl)
  const makeEye = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.082, 0.2, 0.188);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), eyeMat);
    pupil.scale.set(1, 1.08, 0.72);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), whiteBasic);
    glint.position.set(-0.01, 0.014, 0.025);
    pivot.add(pupil, glint);

    if (style.hasEyelashes) {
      const lashGeo = new THREE.CapsuleGeometry(0.006, 0.024, 4, 6);
      const lash1 = new THREE.Mesh(lashGeo, eyeMat);
      lash1.position.set(side * 0.032, 0.024, 0.012);
      lash1.rotation.z = side * -0.95;
      const lash2 = new THREE.Mesh(lashGeo, eyeMat);
      lash2.position.set(side * 0.036, 0.008, 0.01);
      lash2.rotation.z = side * -1.25;
      pivot.add(lash1, lash2);
    }

    return pivot;
  };

  const leftEye = makeEye(-1);
  const rightEye = makeEye(1);
  headGroup.add(leftEye, rightEye);

  // Rosy cheeks
  const cheekGeo = new THREE.SphereGeometry(0.044, 12, 10);
  const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
  leftCheek.scale.set(1.25, 0.72, 0.35);
  leftCheek.position.set(-0.135, 0.148, 0.155);
  leftCheek.rotation.y = -0.5;
  const rightCheek = leftCheek.clone();
  rightCheek.position.x = 0.135;
  rightCheek.rotation.y = 0.5;
  headGroup.add(leftCheek, rightCheek);

  // Tiny button nose & cute smile
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), clayMat(0xf4b698, 0.68));
  nose.position.set(0, 0.165, 0.214);
  headGroup.add(nose);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.01, 8, 16, Math.PI),
    eyeMat
  );
  smile.rotation.z = Math.PI;
  smile.position.set(0, 0.142, 0.195);
  headGroup.add(smile);

  // --- Hair ---
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.222, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.68),
    hairMat
  );
  hairBack.position.set(0, 0.205, -0.025);
  hairBack.rotation.x = -0.52;
  hairBack.castShadow = true;
  headGroup.add(hairBack);

  if (style.hairType === 'twinBuns') {
    // Parted cute bangs
    [-0.08, 0.08].forEach((bx) => {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.08, 6, 10), hairMat);
      bang.position.set(bx, 0.33, 0.135);
      bang.rotation.set(0.35, 0, bx < 0 ? 0.55 : -0.55);
      headGroup.add(bang);
    });

    // Twin round buns with gold bands
    const bandMat = clayMat(colors.hatTrim, 0.35, 0.25);
    [-1, 1].forEach((side) => {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 14), hairMat);
      bun.position.set(side * 0.23, 0.18, -0.03);
      bun.castShadow = true;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 8, 16), bandMat);
      band.position.set(side * 0.17, 0.185, -0.02);
      band.rotation.y = Math.PI / 2;
      headGroup.add(bun, band);
    });
  } else {
    // 'shortFringe'
    [-0.085, 0, 0.085].forEach((fx, i) => {
      const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.07, 6, 10), hairMat);
      tuft.position.set(fx, 0.335 - Math.abs(i - 1) * 0.015, 0.14);
      tuft.rotation.set(0.45, 0, (i - 1) * -0.28);
      headGroup.add(tuft);
    });
  }

  // --- Hat ---
  if (style.hatType === 'beretBow') {
    const beret = new THREE.Mesh(new THREE.SphereGeometry(0.235, 22, 16), hatMainMat);
    beret.scale.set(1.12, 0.48, 1.1);
    beret.position.set(0.02, 0.4, -0.015);
    beret.rotation.set(-0.16, 0, -0.18);
    beret.castShadow = true;
    headGroup.add(beret);

    const goldBow = createBow(colors.hatTrim, 1.05);
    goldBow.position.set(-0.08, 0.44, 0.16);
    goldBow.rotation.set(-0.2, 0.35, 0.15);
    headGroup.add(goldBow);
  } else {
    // 'beanieCone' tilted knit hat + fluffy white brim & pom-pom
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.052, 12, 24), hatTrimMat);
    brim.rotation.x = Math.PI / 2 - 0.16;
    brim.position.set(0, 0.345, -0.005);
    brim.castShadow = true;
    headGroup.add(brim);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.215, 0.36, 22), hatMainMat);
    cone.position.set(-0.03, 0.515, -0.045);
    cone.rotation.set(-0.28, 0, 0.24);
    cone.castShadow = true;
    headGroup.add(cone);

    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), hatTrimMat);
    pom.position.set(-0.085, 0.68, -0.1);
    pom.castShadow = true;
    headGroup.add(pom);
  }

  return {
    rig,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftEye,
    rightEye,
  };
}

/**
 * Playable character wrapper with pre-built 'boy' & 'girl' rigs,
 * smooth GSAP gender switching, walk/idle animation, eye blinking, and celebrate jump.
 */
export function createCharacter(initialGender = 'boy', { onStep } = {}) {
  const group = new THREE.Group();
  group.name = 'PlayerCharacter';

  const rigs = {
    boy: buildCharacterRig('boy'),
    girl: buildCharacterRig('girl'),
  };

  group.add(rigs.boy.rig, rigs.girl.rig);

  let currentGender = initialGender === 'girl' ? 'girl' : 'boy';
  rigs.boy.rig.visible = currentGender === 'boy';
  rigs.girl.rig.visible = currentGender === 'girl';

  let walkPhase = 0;
  let lastStepHalfCycle = -1;
  let isCelebrating = false;
  let blinkTimer = 2.8 + Math.random() * 2;
  let isBlinking = false;

  function setGender(gender, animate = true) {
    const next = gender === 'girl' ? 'girl' : 'boy';
    currentGender = next;
    rigs.boy.rig.visible = next === 'boy';
    rigs.girl.rig.visible = next === 'girl';

    if (animate) {
      const activeRig = rigs[next].rig;
      gsap.killTweensOf(activeRig.scale);
      gsap.killTweensOf(activeRig.rotation);
      gsap.fromTo(
        activeRig.scale,
        { x: 0.65, y: 0.65, z: 0.65 },
        { x: 1, y: 1, z: 1, duration: 0.5, ease: 'back.out(1.9)' }
      );
      gsap.fromTo(
        activeRig.rotation,
        { y: -Math.PI * 1.4 },
        { y: 0, duration: 0.5, ease: 'power2.out' }
      );
    }
  }

  function playCelebrate() {
    const active = rigs[currentGender];
    isCelebrating = true;

    gsap.killTweensOf(active.bodyPivot.position);
    gsap.killTweensOf(active.leftArm.rotation);
    gsap.killTweensOf(active.rightArm.rotation);

    // Raise both arms in joy!
    gsap.to(active.leftArm.rotation, { x: -2.6, z: -0.22, duration: 0.22, ease: 'back.out(2)' });
    gsap.to(active.rightArm.rotation, { x: -2.6, z: 0.22, duration: 0.22, ease: 'back.out(2)' });

    // Double joyful hop
    gsap
      .timeline({
        onComplete: () => {
          isCelebrating = false;
          gsap.to(active.leftArm.rotation, {
            x: 0,
            z: active.leftArm.userData.restZ,
            duration: 0.3,
          });
          gsap.to(active.rightArm.rotation, {
            x: 0,
            z: active.rightArm.userData.restZ,
            duration: 0.3,
          });
        },
      })
      .to(active.bodyPivot.position, { y: 0.38, duration: 0.22, ease: 'power2.out' })
      .to(active.bodyPivot.position, { y: 0, duration: 0.2, ease: 'bounce.out' })
      .to(active.bodyPivot.position, { y: 0.32, duration: 0.22, ease: 'power2.out' })
      .to(active.bodyPivot.position, { y: 0, duration: 0.24, ease: 'bounce.out' });
  }

  function updateAnimation(dt, speed, elapsed) {
    const active = rigs[currentGender];

    // Natural eye blinking every 3-5s
    blinkTimer -= dt;
    if (blinkTimer <= 0 && !isBlinking) {
      isBlinking = true;
      active.leftEye.scale.y = 0.12;
      active.rightEye.scale.y = 0.12;
      blinkTimer = 0.11;
    } else if (blinkTimer <= 0 && isBlinking) {
      isBlinking = false;
      active.leftEye.scale.y = 1;
      active.rightEye.scale.y = 1;
      blinkTimer = 3.0 + Math.random() * 2.0;
    }

    if (isCelebrating) return;

    const lerpA = 1 - Math.exp(-12 * dt);

    if (speed > 0.08) {
      const freq = 9.5 + Math.min(speed, 4) * 1.4;
      walkPhase += dt * freq;

      const swing = Math.sin(walkPhase);
      const stride = Math.min(1, speed / 2.2);

      active.leftLeg.rotation.x = swing * 0.58 * stride;
      active.rightLeg.rotation.x = -swing * 0.58 * stride;

      active.leftArm.rotation.x = -swing * 0.55 * stride;
      active.rightArm.rotation.x = swing * 0.55 * stride;

      // Cheerful bounce & slight forward lean
      active.bodyPivot.position.y = Math.abs(Math.cos(walkPhase)) * 0.085 * stride;
      active.bodyPivot.rotation.x = 0.09 * stride;
      active.headGroup.rotation.z = swing * 0.05 * stride;

      // Step SFX on each footfall zero-crossing
      const halfCycle = Math.floor(walkPhase / Math.PI);
      if (halfCycle !== lastStepHalfCycle) {
        lastStepHalfCycle = halfCycle;
        if (typeof onStep === 'function') onStep();
      }
    } else {
      // Idle gentle breathing & soft head sway
      lastStepHalfCycle = -1;
      active.leftLeg.rotation.x = THREE.MathUtils.lerp(active.leftLeg.rotation.x, 0, lerpA);
      active.rightLeg.rotation.x = THREE.MathUtils.lerp(active.rightLeg.rotation.x, 0, lerpA);
      active.leftArm.rotation.x = THREE.MathUtils.lerp(active.leftArm.rotation.x, 0, lerpA);
      active.rightArm.rotation.x = THREE.MathUtils.lerp(active.rightArm.rotation.x, 0, lerpA);
      active.bodyPivot.rotation.x = THREE.MathUtils.lerp(active.bodyPivot.rotation.x, 0, lerpA);
      active.bodyPivot.position.y = Math.sin(elapsed * 2.4) * 0.018;
      active.headGroup.rotation.z = Math.sin(elapsed * 1.4) * 0.035;
    }
  }

  return {
    group,
    getGender: () => currentGender,
    setGender,
    updateAnimation,
    playCelebrate,
  };
}

/**
 * Dedicated lightweight 3D preview stage rendered inside the Character Select modal canvas.
 * Supports smooth live rotation, drag-spin, GSAP gender swap, and clean GPU disposal.
 */
export function createCharacterPreviewStage(canvasEl, initialGender = 'boy') {
  const renderer = new THREE.WebGLRenderer({
    canvas: canvasEl,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  camera.position.set(0, 0.92, 3.15);
  camera.lookAt(0, 0.56, 0);

  // Soft 3-point clay lighting
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.35);
  const key = new THREE.DirectionalLight(0xfff7ed, 1.5);
  key.position.set(2.5, 4, 3);
  const rim = new THREE.DirectionalLight(0x93c5fd, 0.9);
  rim.position.set(-2.5, 2, -2);
  scene.add(hemi, key, rim);

  // Cute snowy turntable pedestal
  const pedestalGeo = new THREE.CylinderGeometry(0.68, 0.78, 0.18, 32);
  const pedestalMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.75,
    metalness: 0.0,
  });
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.position.y = -0.09;
  scene.add(pedestal);

  const ringGeo = new THREE.TorusGeometry(0.7, 0.032, 10, 32);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.45,
    metalness: 0.08,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.02;
  scene.add(ring);

  const character = createCharacter(initialGender);
  scene.add(character.group);

  let disposed = false;
  let rafId = null;
  let isDragging = false;
  let lastX = 0;
  let spinOffset = 0;

  function resize() {
    if (disposed) return;
    const rect = canvasEl.getBoundingClientRect();
    const w = Math.max(120, rect.width || 220);
    const h = Math.max(120, rect.height || 220);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  const onPointerDown = (e) => {
    isDragging = true;
    lastX = e.clientX;
  };
  const onPointerMove = (e) => {
    if (!isDragging) return;
    spinOffset += (e.clientX - lastX) * 0.015;
    lastX = e.clientX;
  };
  const onPointerUp = () => {
    isDragging = false;
  };

  canvasEl.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('resize', resize);

  const clock = new THREE.Clock();

  function tick() {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    if (!isDragging) {
      spinOffset += dt * 0.72;
    }
    character.group.rotation.y = spinOffset;
    character.updateAnimation(dt, 0, elapsed);
    renderer.render(scene, camera);
  }
  tick();

  function setGender(gender) {
    character.setGender(gender, true);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (rafId !== null) cancelAnimationFrame(rafId);

    canvasEl.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('resize', resize);

    scene.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      }
    });
    renderer.dispose();
  }

  return { setGender, resize, dispose };
}
