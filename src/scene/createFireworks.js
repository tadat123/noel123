import * as THREE from 'three';

const FIREWORK_COLORS = [0xe8533f, 0xf2c14e, 0xfff4dc, 0x5fb98e, 0xf08a4b];

function createSparkTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 248, 220, 0.92)');
  grad.addColorStop(0.65, 'rgba(255, 220, 160, 0.35)');
  grad.addColorStop(1, 'rgba(255, 220, 160, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3D Sky Fireworks System with bloom-ready additive starbursts,
 * ascending rocket heads, pooled PointLight flash, and clean GPU disposal.
 */
export function createFireworks(scene, audio) {
  const sparkTex = createSparkTexture();
  const rocketGeo = new THREE.SphereGeometry(0.085, 8, 8);
  const flashLight = new THREE.PointLight(0xffd166, 0, 18, 1.5);
  flashLight.position.set(0, 7.2, 0);
  scene.add(flashLight);

  const rockets = [];
  const bursts = [];
  const timers = [];

  const colorA = new THREE.Color();
  const colorGold = new THREE.Color(0xfff3bf);

  function spawnBurst(origin, colorHex) {
    const count = 60;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = [];

    colorA.setHex(colorHex);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;

      // Spherical starburst distribution with slight speed variation
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const speed = 2.6 + Math.random() * 2.8;

      velocities.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed + 0.35,
          Math.sin(phi) * Math.sin(theta) * speed
        )
      );

      // Mix primary firework color with bright warm gold/white tips
      const tipMix = i % 3 === 0 ? 0.55 : Math.random() * 0.25;
      const r = THREE.MathUtils.lerp(colorA.r, colorGold.r, tipMix);
      const g = THREE.MathUtils.lerp(colorA.g, colorGold.g, tipMix);
      const b = THREE.MathUtils.lerp(colorA.b, colorGold.b, tipMix);

      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      map: sparkTex,
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    scene.add(points);

    // Flash pooled PointLight at burst position
    flashLight.position.copy(origin);
    flashLight.color.setHex(colorHex);
    flashLight.intensity = 6.0;

    if (audio && typeof audio.playFireworkBurst === 'function') {
      audio.playFireworkBurst();
    }

    bursts.push({
      points,
      geo,
      mat,
      velocities,
      age: 0,
      maxAge: 1.55,
      phase: Math.random() * Math.PI * 2,
    });
  }

  function launchFirework(opts = {}) {
    const colorHex =
      opts.color !== undefined
        ? opts.color
        : FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];

    const radius = opts.radius ?? 4.5 + Math.random() * 3.0;
    const angle = opts.angle ?? Math.random() * Math.PI * 2;
    const x = opts.x ?? Math.cos(angle) * radius;
    const z = opts.z ?? Math.sin(angle) * radius;
    const peakY = opts.peakY ?? 6.2 + Math.random() * 2.6;
    const startY = 0.6;
    const flightDuration = 0.55 + Math.random() * 0.17;

    const rocketMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const rocketMesh = new THREE.Mesh(rocketGeo, rocketMat);
    rocketMesh.position.set(x, startY, z);
    scene.add(rocketMesh);

    if (audio && typeof audio.playFireworkLaunch === 'function') {
      audio.playFireworkLaunch();
    }

    rockets.push({
      mesh: rocketMesh,
      mat: rocketMat,
      startPos: new THREE.Vector3(x, startY, z),
      peakY,
      colorHex,
      age: 0,
      duration: flightDuration,
    });
  }

  function launchSalvo(count = 3, staggerMs = 260) {
    for (let i = 0; i < count; i++) {
      const delay = i * staggerMs;
      if (delay === 0) {
        launchFirework();
      } else {
        const id = window.setTimeout(() => launchFirework(), delay);
        timers.push(id);
      }
    }
  }

  function startCelebrationShow(waves = 10) {
    // First 2 fireworks immediately for instant excitement
    launchFirework({ angle: -Math.PI * 0.72, radius: 5.5, peakY: 7.4 });
    launchFirework({ angle: -Math.PI * 0.25, radius: 5.8, peakY: 8.1 });

    let elapsedDelay = 480;
    for (let i = 2; i < waves; i++) {
      const id = window.setTimeout(() => launchFirework(), elapsedDelay);
      timers.push(id);
      elapsedDelay += 450 + Math.random() * 300;
    }
  }

  function update(dt) {
    // Smoothly decay pooled burst PointLight
    if (flashLight.intensity > 0.01) {
      flashLight.intensity *= Math.exp(-5.8 * dt);
    } else {
      flashLight.intensity = 0;
    }

    // Update ascending rockets
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.duration);
      // Fast upward launch decelerating near apex
      const eased = 1 - Math.pow(1 - t, 2);
      r.mesh.position.set(
        r.startPos.x,
        THREE.MathUtils.lerp(r.startPos.y, r.peakY, eased),
        r.startPos.z
      );

      if (t >= 1) {
        const burstPos = r.mesh.position.clone();
        scene.remove(r.mesh);
        r.mat.dispose();
        rockets.splice(i, 1);
        spawnBurst(burstPos, r.colorHex);
      }
    }

    // Update expanding/fading starburst particles
    for (let b = bursts.length - 1; b >= 0; b--) {
      const burst = bursts[b];
      burst.age += dt;
      const life = burst.age / burst.maxAge;

      if (life >= 1) {
        scene.remove(burst.points);
        burst.geo.dispose();
        burst.mat.dispose();
        bursts.splice(b, 1);
        continue;
      }

      const posArr = burst.geo.attributes.position.array;
      const drag = Math.exp(-1.65 * dt);

      for (let i = 0; i < burst.velocities.length; i++) {
        const v = burst.velocities[i];
        v.multiplyScalar(drag);
        v.y -= 2.35 * dt; // soft firework droop gravity
        posArr[i * 3] += v.x * dt;
        posArr[i * 3 + 1] += v.y * dt;
        posArr[i * 3 + 2] += v.z * dt;
      }

      burst.geo.attributes.position.needsUpdate = true;

      // Subtle twinkle fade toward end of burst
      const twinkle = life > 0.55 ? 0.8 + 0.2 * Math.sin(burst.age * 28 + burst.phase) : 1;
      burst.mat.opacity = Math.max(0, (1 - Math.pow(life, 1.5)) * twinkle);
      burst.mat.size = 0.42 * (1 - life * 0.45);
    }
  }

  function dispose() {
    timers.forEach((id) => clearTimeout(id));
    timers.length = 0;

    rockets.forEach((r) => {
      scene.remove(r.mesh);
      r.mat.dispose();
    });
    rockets.length = 0;

    bursts.forEach((b) => {
      scene.remove(b.points);
      b.geo.dispose();
      b.mat.dispose();
    });
    bursts.length = 0;

    scene.remove(flashLight);
    rocketGeo.dispose();
    sparkTex.dispose();
  }

  return {
    launchFirework,
    launchSalvo,
    startCelebrationShow,
    update,
    dispose,
  };
}
