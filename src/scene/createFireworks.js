import * as THREE from 'three';

const FIREWORK_PALETTES = [
  { primary: 0xff3b3b, secondary: 0xffd166 }, // Ruby Red & Gold
  { primary: 0xffc947, secondary: 0xfff6d6 }, // Warm Gold & Champagne
  { primary: 0x2dd4bf, secondary: 0xfde047 }, // Emerald & Gold
  { primary: 0xff5ca8, secondary: 0xffe599 }, // Rose Pink & Gold
  { primary: 0x38bdf8, secondary: 0xe0f2fe }, // Ice Cyan & White
  { primary: 0xa855f7, secondary: 0xfde047 }, // Violet & Gold
];

const BURST_STYLES = ['double', 'willow', 'ring', 'crackle'];
const CRACKLE_MIX = [0xff3b3b, 0xffd166, 0x2dd4bf, 0xfff6d6];
const MAX_TRAIL = 420;
const TRAIL_MAX_AGE = 0.38;
const LAUNCH_AUDIO_GAP_MS = 95;
const BURST_AUDIO_GAP_MS = 85;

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
  grad.addColorStop(0.24, 'rgba(255, 250, 228, 0.95)');
  grad.addColorStop(0.62, 'rgba(255, 224, 155, 0.4)');
  grad.addColorStop(1, 'rgba(255, 220, 150, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Grand 3D Sky Fireworks System featuring camera-aware backdrop framing,
 * rising comet spark trails, 4 HDR bloom-ready burst styles, 2 pooled sky flash lights,
 * choreographed multi-wave finale, and continuous ambient festive sky show.
 */
export function createFireworks(scene, audio, camera = null) {
  const sparkTex = createSparkTexture();
  const rocketGeo = new THREE.SphereGeometry(0.09, 8, 8);

  // 2 pre-allocated pooled sky flash PointLights (avoids runtime shader recompilation)
  const flashLights = [
    new THREE.PointLight(0xffd166, 0, 22, 1.4),
    new THREE.PointLight(0xff5ca8, 0, 22, 1.4),
  ];
  flashLights[0].position.set(-3, 5.2, -3);
  flashLights[1].position.set(3, 5.2, -3);
  scene.add(flashLights[0], flashLights[1]);
  let nextFlashIdx = 0;

  // Single-draw-call rising comet spark trail ring buffer
  const trailPositions = new Float32Array(MAX_TRAIL * 3);
  const trailColors = new Float32Array(MAX_TRAIL * 3);
  const trailMeta = new Array(MAX_TRAIL);
  for (let i = 0; i < MAX_TRAIL; i++) {
    trailPositions[i * 3] = 0;
    trailPositions[i * 3 + 1] = -999;
    trailPositions[i * 3 + 2] = 0;
    trailColors[i * 3] = 0;
    trailColors[i * 3 + 1] = 0;
    trailColors[i * 3 + 2] = 0;
    trailMeta[i] = {
      active: false,
      age: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      baseR: 1,
      baseG: 0.9,
      baseB: 0.65,
    };
  }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const trailMat = new THREE.PointsMaterial({
    map: sparkTex,
    size: 0.24,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const trailPoints = new THREE.Points(trailGeo, trailMat);
  trailPoints.frustumCulled = false;
  scene.add(trailPoints);
  let trailCursor = 0;

  const rockets = [];
  const bursts = [];
  const timers = [];
  let ambientTimer = null;
  let lastLaunchAudioAt = 0;
  let lastBurstAudioAt = 0;

  const colorA = new THREE.Color();
  const colorB = new THREE.Color();
  const colorGold = new THREE.Color(0xfff0c2);
  const tmpAxis = new THREE.Vector3();
  const tmpU = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  function getViewBackdropAngle() {
    if (!camera) return -Math.PI / 2;
    return Math.atan2(-camera.position.z, -camera.position.x);
  }

  function emitTrailSpark(x, y, z, colorHex) {
    const idx = trailCursor;
    trailCursor = (trailCursor + 1) % MAX_TRAIL;

    colorA.setHex(colorHex);
    const hdr = 1.15;
    const baseR = THREE.MathUtils.lerp(colorA.r, colorGold.r, 0.45) * hdr;
    const baseG = THREE.MathUtils.lerp(colorA.g, colorGold.g, 0.45) * hdr;
    const baseB = THREE.MathUtils.lerp(colorA.b, colorGold.b, 0.45) * hdr;

    trailPositions[idx * 3] = x + (Math.random() - 0.5) * 0.08;
    trailPositions[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.06;
    trailPositions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.08;

    trailColors[idx * 3] = baseR;
    trailColors[idx * 3 + 1] = baseG;
    trailColors[idx * 3 + 2] = baseB;

    const m = trailMeta[idx];
    m.active = true;
    m.age = 0;
    m.vx = (Math.random() - 0.5) * 0.25;
    m.vy = -0.35 - Math.random() * 0.35;
    m.vz = (Math.random() - 0.5) * 0.25;
    m.baseR = baseR;
    m.baseG = baseG;
    m.baseB = baseB;
  }

  function maybePlayLaunchAudio(volumeScale = 1) {
    if (!audio || typeof audio.playFireworkLaunch !== 'function') return;
    const now = performance.now();
    if (now - lastLaunchAudioAt < LAUNCH_AUDIO_GAP_MS) return;
    lastLaunchAudioAt = now;
    audio.playFireworkLaunch(volumeScale);
  }

  function maybePlayBurstAudio(volumeScale = 1) {
    if (!audio || typeof audio.playFireworkBurst !== 'function') return;
    const now = performance.now();
    if (now - lastBurstAudioAt < BURST_AUDIO_GAP_MS) return;
    lastBurstAudioAt = now;
    audio.playFireworkBurst(volumeScale);
  }

  function addSphericalVelocity(out, speed) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2 * Math.PI;
    const phi = Math.acos(2 * v - 1);
    out.push(
      new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 0.32,
        Math.sin(phi) * Math.sin(theta) * speed
      )
    );
  }

  function writeHdrColor(colors, idx, hexColor, mixGoldAmt, hdrMult) {
    colorA.setHex(hexColor);
    const r = THREE.MathUtils.lerp(colorA.r, colorGold.r, mixGoldAmt) * hdrMult;
    const g = THREE.MathUtils.lerp(colorA.g, colorGold.g, mixGoldAmt) * hdrMult;
    const b = THREE.MathUtils.lerp(colorA.b, colorGold.b, mixGoldAmt) * hdrMult;
    colors[idx * 3] = r;
    colors[idx * 3 + 1] = g;
    colors[idx * 3 + 2] = b;
  }

  function spawnBurst(origin, palette, style = 'double', volumeScale = 1) {
    const velocities = [];
    let positions;
    let colors;
    let size = 0.56;
    let maxAge = 1.75;
    let dragRate = 1.48;
    let gravity = 2.15;
    let strobe = false;

    if (style === 'willow') {
      const count = 115;
      positions = new Float32Array(count * 3);
      colors = new Float32Array(count * 3);
      size = 0.58;
      maxAge = 2.25;
      dragRate = 1.05;
      gravity = 2.0;

      for (let i = 0; i < count; i++) {
        positions[i * 3] = origin.x;
        positions[i * 3 + 1] = origin.y;
        positions[i * 3 + 2] = origin.z;
        addSphericalVelocity(velocities, 2.0 + Math.random() * 1.8);
        const useAccent = i % 5 === 0;
        const hex = useAccent ? palette.primary : 0xffd166;
        const hdr = 1.42 + Math.random() * 0.23;
        writeHdrColor(colors, i, hex, useAccent ? 0.15 : 0.35, hdr);
      }
    } else if (style === 'ring') {
      const ringCount = 68;
      const coreCount = 44;
      const total = ringCount + coreCount;
      positions = new Float32Array(total * 3);
      colors = new Float32Array(total * 3);
      size = 0.54;
      maxAge = 1.7;

      // Random tilted plane basis for Saturn ring
      tmpAxis
        .set((Math.random() - 0.5) * 1.2, 1, (Math.random() - 0.5) * 1.2)
        .normalize();
      tmpU.set(1, 0, 0);
      if (Math.abs(tmpU.dot(tmpAxis)) > 0.9) tmpU.set(0, 0, 1);
      tmpU.cross(tmpAxis).normalize();
      tmpV.crossVectors(tmpAxis, tmpU).normalize();

      for (let i = 0; i < ringCount; i++) {
        positions[i * 3] = origin.x;
        positions[i * 3 + 1] = origin.y;
        positions[i * 3 + 2] = origin.z;
        const a = (i / ringCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.04;
        const speed = 3.2 + Math.random() * 0.5;
        tmpDir
          .copy(tmpU)
          .multiplyScalar(Math.cos(a))
          .addScaledVector(tmpV, Math.sin(a))
          .multiplyScalar(speed);
        tmpDir.y += 0.28;
        velocities.push(tmpDir.clone());
        writeHdrColor(colors, i, palette.primary, 0.12, 1.48 + Math.random() * 0.17);
      }

      for (let i = ringCount; i < total; i++) {
        positions[i * 3] = origin.x;
        positions[i * 3 + 1] = origin.y;
        positions[i * 3 + 2] = origin.z;
        addSphericalVelocity(velocities, 1.15 + Math.random() * 1.05);
        writeHdrColor(colors, i, palette.secondary, 0.28, 1.52 + Math.random() * 0.13);
      }
    } else if (style === 'crackle') {
      const count = 110;
      positions = new Float32Array(count * 3);
      colors = new Float32Array(count * 3);
      size = 0.56;
      maxAge = 1.8;
      strobe = true;

      for (let i = 0; i < count; i++) {
        positions[i * 3] = origin.x;
        positions[i * 3 + 1] = origin.y;
        positions[i * 3 + 2] = origin.z;
        addSphericalVelocity(velocities, 2.4 + Math.random() * 2.2);
        const hex = i % 2 === 0 ? palette.primary : CRACKLE_MIX[i % CRACKLE_MIX.length];
        writeHdrColor(colors, i, hex, 0.18, 1.4 + Math.random() * 0.25);
      }
    } else {
      // 'double' chrysanthemum
      const outerCount = 96;
      const innerCount = 40;
      const total = outerCount + innerCount;
      positions = new Float32Array(total * 3);
      colors = new Float32Array(total * 3);
      size = 0.56;
      maxAge = 1.75;

      for (let i = 0; i < outerCount; i++) {
        positions[i * 3] = origin.x;
        positions[i * 3 + 1] = origin.y;
        positions[i * 3 + 2] = origin.z;
        addSphericalVelocity(velocities, 2.5 + Math.random() * 1.9);
        const hdr = 1.38 + Math.random() * 0.27;
        writeHdrColor(colors, i, palette.primary, i % 4 === 0 ? 0.35 : 0.1, hdr);
      }

      for (let i = outerCount; i < total; i++) {
        positions[i * 3] = origin.x;
        positions[i * 3 + 1] = origin.y;
        positions[i * 3 + 2] = origin.z;
        addSphericalVelocity(velocities, 1.1 + Math.random() * 0.9);
        writeHdrColor(colors, i, palette.secondary, 0.4, 1.55);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      map: sparkTex,
      size,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);

    // Flash alternating pooled sky PointLight
    const light = flashLights[nextFlashIdx];
    nextFlashIdx = (nextFlashIdx + 1) % flashLights.length;
    light.position.copy(origin);
    colorB.setHex(palette.primary);
    light.color.copy(colorB);
    light.intensity = 7.5;

    maybePlayBurstAudio(volumeScale);

    bursts.push({
      points,
      geo,
      mat,
      velocities,
      age: 0,
      maxAge,
      baseSize: size,
      dragRate,
      gravity,
      strobe,
      phase: Math.random() * Math.PI * 2,
    });
  }

  function launchFirework(opts = {}) {
    const palette =
      opts.palette ||
      (opts.color !== undefined
        ? { primary: opts.color, secondary: 0xffd166 }
        : FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)]);

    const style =
      opts.style || BURST_STYLES[Math.floor(Math.random() * BURST_STYLES.length)];

    let angle;
    if (opts.angle !== undefined) {
      angle = opts.angle;
    } else if (Math.random() < 0.75) {
      const viewAngle = getViewBackdropAngle();
      angle = viewAngle + (Math.random() - 0.5) * 2.15;
    } else {
      angle = Math.random() * Math.PI * 2;
    }

    const radius = opts.radius ?? 3.2 + Math.random() * 2.9;
    const x = opts.x ?? Math.cos(angle) * radius;
    const z = opts.z ?? Math.sin(angle) * radius;
    const peakY = opts.peakY ?? 3.6 + Math.random() * 2.0;
    const startY = 0.45;
    const flightDuration = 0.48 + Math.random() * 0.16;
    const volumeScale = opts.volumeScale ?? 1;

    const rocketMat = new THREE.MeshBasicMaterial({ color: palette.primary });
    const rocketMesh = new THREE.Mesh(rocketGeo, rocketMat);
    rocketMesh.position.set(x, startY, z);
    scene.add(rocketMesh);

    maybePlayLaunchAudio(volumeScale);

    rockets.push({
      mesh: rocketMesh,
      mat: rocketMat,
      startPos: new THREE.Vector3(x, startY, z),
      driftX: (Math.random() - 0.5) * 0.55,
      driftZ: (Math.random() - 0.5) * 0.55,
      peakY,
      palette,
      style,
      volumeScale,
      age: 0,
      duration: flightDuration,
    });
  }

  function scheduleTimer(fn, delayMs) {
    if (delayMs <= 0) {
      fn();
      return;
    }
    const id = window.setTimeout(() => {
      const idx = timers.indexOf(id);
      if (idx !== -1) timers.splice(idx, 1);
      fn();
    }, delayMs);
    timers.push(id);
  }

  function launchSalvo(count = 3, staggerMs = 200, opts = {}) {
    for (let i = 0; i < count; i++) {
      scheduleTimer(() => launchFirework(opts), i * staggerMs);
    }
  }

  function launchFanSalvo(count = 5, opts = {}) {
    const viewAngle = getViewBackdropAngle();
    const volumeScale = opts.volumeScale ?? 1;
    const mid = (count - 1) / 2;

    for (let i = 0; i < count; i++) {
      const norm = count > 1 ? i / (count - 1) : 0.5;
      const offset = (norm - 0.5) * 1.7; // [-0.85, +0.85] rad fan
      const centerWeight = count > 1 ? 1 - Math.abs(i - mid) / mid : 1;
      const peakY = 3.8 + centerWeight * 1.8;
      const radius = 3.9 + (1 - centerWeight) * 1.1;
      const style = opts.style || BURST_STYLES[i % BURST_STYLES.length];
      const palette = FIREWORK_PALETTES[(i + Math.floor(Math.random() * 2)) % FIREWORK_PALETTES.length];

      scheduleTimer(
        () =>
          launchFirework({
            angle: viewAngle + offset,
            radius,
            peakY,
            style,
            palette,
            volumeScale,
          }),
        i * 70
      );
    }
  }

  function stopAmbientShow() {
    if (ambientTimer !== null) {
      clearTimeout(ambientTimer);
      ambientTimer = null;
    }
  }

  function clearAllTimers() {
    stopAmbientShow();
    timers.forEach((id) => clearTimeout(id));
    timers.length = 0;
  }

  function scheduleNextAmbientWave() {
    const delay = 1400 + Math.random() * 900;
    ambientTimer = window.setTimeout(() => {
      ambientTimer = null;
      const count = 1 + Math.floor(Math.random() * 3);
      launchSalvo(count, 210, { volumeScale: 0.42 });
      scheduleNextAmbientWave();
    }, delay);
  }

  function startCelebrationShow() {
    clearAllTimers();

    // Opening 5-rocket Grand Fan immediately behind the lit tree
    launchFanSalvo(5, { volumeScale: 1.0 });

    // Choreographed rapid waves (~22 more shells) across the 360° orbit and modal reveal
    const waves = [
      { delay: 480, count: 2, stagger: 140, opts: { style: 'double', volumeScale: 0.9 } },
      { delay: 980, count: 3, stagger: 130, opts: { style: 'ring', volumeScale: 0.9 } },
      { delay: 1520, count: 2, stagger: 120, opts: { style: 'willow', volumeScale: 0.85 } },
      { delay: 2050, count: 3, stagger: 120, opts: { style: 'crackle', volumeScale: 0.9 } },
      { delay: 2580, count: 2, stagger: 110, opts: { style: 'double', volumeScale: 0.9 } },
    ];

    waves.forEach(({ delay, count, stagger, opts }) => {
      scheduleTimer(() => launchSalvo(count, stagger, opts), delay);
    });

    // Grand Finale 5-rocket fan right as the 360° orbit completes (3.15s)
    scheduleTimer(() => launchFanSalvo(5, { volumeScale: 1.0 }), 3100);

    // Follow-up celebratory salvos
    scheduleTimer(() => launchSalvo(2, 160, { style: 'willow', volumeScale: 0.72 }), 4200);
    scheduleTimer(() => launchSalvo(2, 150, { style: 'crackle', volumeScale: 0.68 }), 5400);
    scheduleTimer(() => launchSalvo(3, 180, { volumeScale: 0.62 }), 6600);

    // Seamless continuous festive sky show during Victory & Free Roam
    scheduleTimer(() => scheduleNextAmbientWave(), 7800);
  }

  function update(dt) {
    // Decay both pooled burst PointLights smoothly
    for (let i = 0; i < flashLights.length; i++) {
      const fl = flashLights[i];
      if (fl.intensity > 0.01) {
        fl.intensity *= Math.exp(-5.2 * dt);
      } else {
        fl.intensity = 0;
      }
    }

    // Update rising comet trail ring buffer
    let trailDirty = false;
    for (let i = 0; i < MAX_TRAIL; i++) {
      const m = trailMeta[i];
      if (!m.active) continue;
      trailDirty = true;
      m.age += dt;
      if (m.age >= TRAIL_MAX_AGE) {
        m.active = false;
        trailPositions[i * 3 + 1] = -999;
        continue;
      }
      const fade = 1 - m.age / TRAIL_MAX_AGE;
      trailPositions[i * 3] += m.vx * dt;
      trailPositions[i * 3 + 1] += m.vy * dt;
      trailPositions[i * 3 + 2] += m.vz * dt;
      trailColors[i * 3] = m.baseR * fade * fade;
      trailColors[i * 3 + 1] = m.baseG * fade * fade;
      trailColors[i * 3 + 2] = m.baseB * fade * fade;
    }

    // Update ascending rockets and emit comet spark trails
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.duration);
      const eased = 1 - Math.pow(1 - t, 2);

      const x = r.startPos.x + r.driftX * eased;
      const y = THREE.MathUtils.lerp(r.startPos.y, r.peakY, eased);
      const z = r.startPos.z + r.driftZ * eased;
      r.mesh.position.set(x, y, z);

      const sparkCount = t < 0.85 ? 3 : 2;
      for (let s = 0; s < sparkCount; s++) {
        emitTrailSpark(x, y, z, r.palette.primary);
      }
      trailDirty = true;

      if (t >= 1) {
        const burstPos = r.mesh.position.clone();
        scene.remove(r.mesh);
        r.mat.dispose();
        rockets.splice(i, 1);
        spawnBurst(burstPos, r.palette, r.style, r.volumeScale);
      }
    }

    if (trailDirty) {
      trailGeo.attributes.position.needsUpdate = true;
      trailGeo.attributes.color.needsUpdate = true;
    }

    // Update expanding / fading starburst particles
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
      const drag = Math.exp(-burst.dragRate * dt);

      for (let i = 0; i < burst.velocities.length; i++) {
        const v = burst.velocities[i];
        v.multiplyScalar(drag);
        v.y -= burst.gravity * dt;
        posArr[i * 3] += v.x * dt;
        posArr[i * 3 + 1] += v.y * dt;
        posArr[i * 3 + 2] += v.z * dt;
      }
      burst.geo.attributes.position.needsUpdate = true;

      let twinkle = 1;
      if (burst.strobe && life > 0.4) {
        twinkle = 0.45 + 0.55 * Math.abs(Math.sin(burst.age * 38 + burst.phase));
      } else if (life > 0.5) {
        twinkle = 0.78 + 0.22 * Math.sin(burst.age * 28 + burst.phase);
      }

      burst.mat.opacity = Math.max(0, (1 - Math.pow(life, 1.45)) * twinkle);
      burst.mat.size = burst.baseSize * (1 - life * 0.42);
    }
  }

  function dispose() {
    clearAllTimers();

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

    scene.remove(trailPoints);
    trailGeo.dispose();
    trailMat.dispose();

    flashLights.forEach((fl) => scene.remove(fl));
    rocketGeo.dispose();
    sparkTex.dispose();
  }

  return {
    launchFirework,
    launchSalvo,
    launchFanSalvo,
    startCelebrationShow,
    stopAmbientShow,
    update,
    dispose,
  };
}
