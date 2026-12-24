import * as THREE from 'three';
import gsap from 'gsap';
import { PALETTE } from '../assets/palette.js';

const MAX_SNOW_COUNT = 450;
const X_SPAN = 22;
const Z_SPAN = 22;
const Y_MIN = -1.8;
const Y_MAX = 9.5;

/**
 * Interactive snow system using THREE.InstancedMesh (400 soft low-poly spheres),
 * pointer wind drift, GSAP-tweened blizzard, and zero-leak 3D confetti & snow puff bursts.
 */
export function createSnow(scene) {
  const snowGeo = new THREE.IcosahedronGeometry(0.055, 1);
  const snowMat = new THREE.MeshStandardMaterial({
    color: PALETTE.snow,
    roughness: 0.7,
    metalness: 0.0,
  });

  const instancedSnow = new THREE.InstancedMesh(snowGeo, snowMat, MAX_SNOW_COUNT);
  instancedSnow.name = 'InstancedSnow';
  instancedSnow.frustumCulled = false;

  const isSmallMobile = () => window.innerWidth < 640;
  instancedSnow.count = isSmallMobile() ? 280 : MAX_SNOW_COUNT;

  const flakes = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < MAX_SNOW_COUNT; i++) {
    const flake = {
      x: (Math.random() - 0.5) * X_SPAN,
      y: Y_MIN + Math.random() * (Y_MAX - Y_MIN),
      z: (Math.random() - 0.5) * Z_SPAN,
      speed: 0.55 + Math.random() * 0.85,
      ampX: 0.18 + Math.random() * 0.35,
      ampZ: 0.14 + Math.random() * 0.28,
      freq: 0.65 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      scale: 0.65 + Math.random() * 0.75,
    };
    flakes.push(flake);

    dummy.position.set(flake.x, flake.y, flake.z);
    dummy.scale.setScalar(flake.scale);
    dummy.updateMatrix();
    instancedSnow.setMatrixAt(i, dummy.matrix);
  }
  instancedSnow.instanceMatrix.needsUpdate = true;
  scene.add(instancedSnow);

  // Wind & Blizzard state
  let pointerWind = 0;
  const blizzardState = { windStrength: 0, speedBoost: 1 };

  function addPointerWind(deltaNormalizedX) {
    pointerWind = THREE.MathUtils.clamp(pointerWind + deltaNormalizedX, -3.5, 3.5);
  }

  function triggerBlizzard() {
    gsap.killTweensOf(blizzardState);
    gsap
      .timeline()
      .to(blizzardState, {
        windStrength: 4.8,
        speedBoost: 2.6,
        duration: 0.35,
        ease: 'power2.out',
      })
      .to(blizzardState, {
        windStrength: 0,
        speedBoost: 1,
        duration: 1.4,
        delay: 1.65,
        ease: 'power2.out',
      });
  }

  function updateDensityForViewport() {
    instancedSnow.count = isSmallMobile() ? 280 : MAX_SNOW_COUNT;
  }

  // --- Shared Assets for Zero-Leak Particle Bursts ---
  const confettiGeo = new THREE.BoxGeometry(0.06, 0.02, 0.08);
  const confettiMats = PALETTE.ornaments.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.35,
        metalness: 0.12,
      })
  );

  const puffGeo = new THREE.IcosahedronGeometry(0.065, 1);
  const puffMat = new THREE.MeshStandardMaterial({
    color: PALETTE.snow,
    roughness: 0.72,
    metalness: 0.0,
  });

  const activeBursts = [];

  function spawnConfettiBurst(origin, count = 34) {
    const burstGroup = new THREE.Group();
    const particles = [];

    for (let i = 0; i < count; i++) {
      const mat = confettiMats[i % confettiMats.length];
      const mesh = new THREE.Mesh(confettiGeo, mat);
      mesh.position.copy(origin);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);

      const theta = Math.random() * Math.PI * 2;
      const horiz = 0.8 + Math.random() * 1.9;
      particles.push({
        mesh,
        vx: Math.cos(theta) * horiz,
        vy: 2.2 + Math.random() * 2.4,
        vz: Math.sin(theta) * horiz,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
      });
      burstGroup.add(mesh);
    }

    scene.add(burstGroup);
    activeBursts.push({ group: burstGroup, particles, age: 0, maxAge: 1.25, gravity: 6.2 });
  }

  function spawnSnowPuffs(origin, count = 18) {
    const burstGroup = new THREE.Group();
    const particles = [];

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(puffGeo, puffMat);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const radius = 0.35 + Math.random() * 0.7;
      mesh.position.set(
        origin.x + Math.cos(angle) * radius,
        origin.y + (Math.random() - 0.5) * 1.1,
        origin.z + Math.sin(angle) * radius
      );

      particles.push({
        mesh,
        vx: Math.cos(angle) * (0.65 + Math.random() * 0.85),
        vy: 0.4 + Math.random() * 0.9,
        vz: Math.sin(angle) * (0.65 + Math.random() * 0.85),
        rx: 0,
        ry: 0,
      });
      burstGroup.add(mesh);
    }

    scene.add(burstGroup);
    activeBursts.push({ group: burstGroup, particles, age: 0, maxAge: 0.95, gravity: 2.6 });
  }

  function update(dt, elapsed) {
    // Decay pointer wind smoothly
    pointerWind *= Math.exp(-2.8 * dt);

    const activeCount = instancedSnow.count;
    const totalWindX = pointerWind + blizzardState.windStrength;
    const halfX = X_SPAN / 2;
    const halfZ = Z_SPAN / 2;

    for (let i = 0; i < activeCount; i++) {
      const f = flakes[i];
      f.x += (totalWindX + Math.sin(elapsed * f.freq + f.phase) * f.ampX) * dt;
      f.y -= f.speed * blizzardState.speedBoost * dt;
      f.z +=
        (blizzardState.windStrength * 0.25 +
          Math.cos(elapsed * f.freq * 0.85 + f.phase) * f.ampZ) *
        dt;

      if (f.y < Y_MIN) {
        f.y = Y_MAX;
        f.x = (Math.random() - 0.5) * X_SPAN;
        f.z = (Math.random() - 0.5) * Z_SPAN;
      }
      if (f.x > halfX) f.x -= X_SPAN;
      if (f.x < -halfX) f.x += X_SPAN;
      if (f.z > halfZ) f.z -= Z_SPAN;
      if (f.z < -halfZ) f.z += Z_SPAN;

      dummy.position.set(f.x, f.y, f.z);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      instancedSnow.setMatrixAt(i, dummy.matrix);
    }
    instancedSnow.instanceMatrix.needsUpdate = true;

    // Update active confetti / snow puff bursts (shared geometry & materials -> no leak)
    for (let b = activeBursts.length - 1; b >= 0; b--) {
      const burst = activeBursts[b];
      burst.age += dt;
      const life = burst.age / burst.maxAge;

      if (life >= 1) {
        scene.remove(burst.group);
        activeBursts.splice(b, 1);
        continue;
      }

      const scaleFactor = Math.max(0.01, 1 - life * life);
      for (let i = 0; i < burst.particles.length; i++) {
        const p = burst.particles[i];
        p.vy -= burst.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.y += p.ry * dt;
        p.mesh.scale.setScalar(scaleFactor);
      }
    }
  }

  return {
    mesh: instancedSnow,
    addPointerWind,
    triggerBlizzard,
    spawnConfettiBurst,
    spawnSnowPuffs,
    updateDensityForViewport,
    update,
  };
}
