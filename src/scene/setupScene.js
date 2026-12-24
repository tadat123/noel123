import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { PALETTE } from '../assets/palette.js';

/**
 * Sets up Scene, Camera, Renderer, OrbitControls, expanded-island shadows,
 * anti-blowout UnrealBloomPass, smooth third-person follow camera,
 * direction swing, celebratory 360 orbit, and Day/Night tweening.
 */
export function setupScene(container) {
  let width = container.clientWidth || window.innerWidth;
  let height = container.clientHeight || window.innerHeight;

  const isMobileViewport = () =>
    window.matchMedia('(max-width: 767px), (pointer: coarse)').matches;

  // --- Scene ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night.bg);
  scene.fog = new THREE.FogExp2(PALETTE.night.fog, 0.017);

  // --- Camera ---
  const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 130);

  // --- Renderer ---
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96; // prevents white snow clipping in pastelDay
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  // --- OrbitControls ---
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.minPolarAngle = Math.PI * 0.16;
  controls.maxPolarAngle = Math.PI * 0.5;
  controls.minDistance = 6.0;
  controls.maxDistance = 24;

  // --- Lights ---
  const hemiLight = new THREE.HemisphereLight(
    PALETTE.night.hemiSky,
    PALETTE.night.hemiGround,
    PALETTE.night.hemiIntensity
  );
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(
    PALETTE.night.dirColor,
    PALETTE.night.dirIntensity
  );
  dirLight.position.set(8.5, 14, 9.5);
  dirLight.castShadow = true;
  const shadowSize = isMobileViewport() ? 1024 : 2048;
  dirLight.shadow.mapSize.set(shadowSize, shadowSize);
  dirLight.shadow.camera.left = -9.4;
  dirLight.shadow.camera.right = 9.4;
  dirLight.shadow.camera.top = 9.4;
  dirLight.shadow.camera.bottom = -9.4;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 38;
  dirLight.shadow.bias = -0.0005;
  dirLight.shadow.normalBias = 0.02;
  scene.add(dirLight);

  // Soft rim fill light for clean clay silhouette separation
  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.42);
  rimLight.position.set(-8, 5.5, -8);
  scene.add(rimLight);

  // --- Post-processing (EffectComposer + UnrealBloomPass + OutputPass) ---
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    PALETTE.night.bloomStrength,
    0.42,
    0.88 // threshold >= 0.85 so white snow stays smooth and never blows out
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // --- Responsive Framing & Follow-Camera Helpers ---
  const spherical = new THREE.Spherical();
  const offset = new THREE.Vector3();
  const followTarget = new THREE.Vector3(0, 1.35, 0);
  const prevTarget = new THREE.Vector3();
  const targetDelta = new THREE.Vector3();
  let isCameraCinematic = false;
  let activeOrbitTween = null;

  function getIdealFollowParams(aspect, h) {
    if (aspect < 1) {
      const portraitT = THREE.MathUtils.clamp((1 - aspect) / 0.55, 0, 1);
      return {
        fov: THREE.MathUtils.clamp(47 + (1 - aspect) * 7, 47, 52),
        dist: THREE.MathUtils.lerp(12.2, 16.2, portraitT),
        polar: THREE.MathUtils.lerp(1.09, 1.04, portraitT),
        targetYOffset: 0.95,
      };
    }
    const isShortLandscape = h < 480;
    return {
      fov: isShortLandscape ? 48 : 46,
      dist: isShortLandscape ? 11.4 : 10.2,
      polar: 1.12,
      targetYOffset: 0.92,
    };
  }

  function updateResponsiveCamera(isInitial = false) {
    const aspect = width / height;
    const params = getIdealFollowParams(aspect, height);

    camera.fov = params.fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    controls.maxDistance = Math.max(20, params.dist * 1.45);

    if (isInitial) {
      controls.target.set(0, 1.65, 0);
      followTarget.copy(controls.target);
      spherical.set(params.dist * 1.15, params.polar, 0.14);
      offset.setFromSpherical(spherical);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    } else if (!isCameraCinematic) {
      // Gently keep framing distance proportional on rotate/resize
      const curAzimuth = controls.getAzimuthalAngle();
      spherical.set(params.dist, params.polar, curAzimuth);
      offset.setFromSpherical(spherical);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    }
  }

  updateResponsiveCamera(true);

  function snapFollowTarget(worldTarget) {
    const aspect = width / height;
    const params = getIdealFollowParams(aspect, height);
    controls.target.copy(worldTarget);
    followTarget.copy(worldTarget);
    spherical.set(params.dist, params.polar, 0.14);
    offset.setFromSpherical(spherical);
    camera.position.copy(worldTarget).add(offset);
    controls.update();
  }

  /**
   * Smoothly follows character position while preserving player's OrbitControls yaw & zoom.
   */
  function updateFollowTarget(desiredTarget, dt) {
    if (isCameraCinematic) return;
    prevTarget.copy(followTarget);
    const alpha = 1 - Math.exp(-6.5 * dt);
    followTarget.lerp(desiredTarget, alpha);

    targetDelta.subVectors(followTarget, prevTarget);
    controls.target.add(targetDelta);
    camera.position.add(targetDelta);
  }

  /**
   * Gently swings the camera behind the character looking toward a world point (used by "Chỉ đường").
   */
  function swingCameraToward(fromPoint, toPoint, duration = 0.75) {
    if (isCameraCinematic) return;
    const dx = toPoint.x - fromPoint.x;
    const dz = toPoint.z - fromPoint.z;
    if (Math.hypot(dx, dz) < 0.05) return;

    // Camera sits opposite the direction to the target so player looks straight toward it
    const targetAzimuth = Math.atan2(-dx, -dz);
    const curAzimuth = controls.getAzimuthalAngle();
    let diff = targetAzimuth - curAzimuth;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const params = getIdealFollowParams(width / height, height);
    const state = {
      azimuth: curAzimuth,
      dist: camera.position.distanceTo(controls.target),
      polar: controls.getPolarAngle(),
    };

    if (activeOrbitTween) activeOrbitTween.kill();
    activeOrbitTween = gsap.to(state, {
      azimuth: curAzimuth + diff,
      dist: THREE.MathUtils.clamp(state.dist, params.dist * 0.9, params.dist * 1.15),
      polar: params.polar,
      duration,
      ease: 'power2.inOut',
      onUpdate: () => {
        spherical.set(state.dist, state.polar, state.azimuth);
        offset.setFromSpherical(spherical);
        camera.position.copy(controls.target).add(offset);
      },
      onComplete: () => {
        activeOrbitTween = null;
      },
    });
  }

  /**
   * Cinematic 360-degree celebratory orbit around the restored Christmas tree.
   */
  function runVictoryCameraOrbit(treeCenterVec3, onComplete) {
    if (activeOrbitTween) activeOrbitTween.kill();
    isCameraCinematic = true;
    controls.enabled = false;

    const aspect = width / height;
    const startTarget = controls.target.clone();
    const startAzimuth = controls.getAzimuthalAngle();
    const startDist = camera.position.distanceTo(controls.target);
    const targetDist = aspect < 1 ? 13.8 : 10.6;

    const state = {
      tx: startTarget.x,
      ty: startTarget.y,
      tz: startTarget.z,
      azimuth: startAzimuth,
      dist: startDist,
      polar: controls.getPolarAngle(),
    };

    activeOrbitTween = gsap.to(state, {
      tx: treeCenterVec3.x,
      ty: treeCenterVec3.y,
      tz: treeCenterVec3.z,
      azimuth: startAzimuth + Math.PI * 2,
      dist: targetDist,
      polar: aspect < 1 ? 1.12 : 1.18,
      duration: 3.15,
      ease: 'power2.inOut',
      onUpdate: () => {
        controls.target.set(state.tx, state.ty, state.tz);
        followTarget.set(state.tx, state.ty, state.tz);
        spherical.set(state.dist, state.polar, state.azimuth);
        offset.setFromSpherical(spherical);
        camera.position.copy(controls.target).add(offset);
        camera.lookAt(controls.target);
      },
      onComplete: () => {
        isCameraCinematic = false;
        controls.enabled = true;
        controls.update();
        activeOrbitTween = null;
        if (typeof onComplete === 'function') onComplete();
      },
    });
  }

  // --- Theme Transition (night <-> pastelDay) ---
  let currentTheme = 'night';
  const targetBg = new THREE.Color();
  const targetFog = new THREE.Color();
  const targetHemiSky = new THREE.Color();
  const targetHemiGround = new THREE.Color();
  const targetDirColor = new THREE.Color();

  function setTheme(mode, onUpdateExtras) {
    const isDay = mode === 'pastelDay';
    currentTheme = isDay ? 'pastelDay' : 'night';
    const theme = PALETTE[currentTheme];
    const duration = 0.85;
    const ease = 'power2.inOut';

    targetBg.setHex(theme.bg);
    targetFog.setHex(theme.fog);
    targetHemiSky.setHex(theme.hemiSky);
    targetHemiGround.setHex(theme.hemiGround);
    targetDirColor.setHex(theme.dirColor);

    gsap.killTweensOf(scene.background);
    gsap.killTweensOf(scene.fog.color);
    gsap.killTweensOf(scene.fog);
    gsap.killTweensOf(hemiLight.color);
    gsap.killTweensOf(hemiLight.groundColor);
    gsap.killTweensOf(hemiLight);
    gsap.killTweensOf(dirLight.color);
    gsap.killTweensOf(dirLight);
    gsap.killTweensOf(bloomPass);

    gsap.to(scene.background, {
      r: targetBg.r,
      g: targetBg.g,
      b: targetBg.b,
      duration,
      ease,
    });
    gsap.to(scene.fog.color, {
      r: targetFog.r,
      g: targetFog.g,
      b: targetFog.b,
      duration,
      ease,
    });
    gsap.to(scene.fog, {
      density: isDay ? 0.01 : 0.017,
      duration,
      ease,
    });

    gsap.to(hemiLight.color, {
      r: targetHemiSky.r,
      g: targetHemiSky.g,
      b: targetHemiSky.b,
      duration,
      ease,
    });
    gsap.to(hemiLight.groundColor, {
      r: targetHemiGround.r,
      g: targetHemiGround.g,
      b: targetHemiGround.b,
      duration,
      ease,
    });
    gsap.to(hemiLight, {
      intensity: theme.hemiIntensity,
      duration,
      ease,
    });

    gsap.to(dirLight.color, {
      r: targetDirColor.r,
      g: targetDirColor.g,
      b: targetDirColor.b,
      duration,
      ease,
    });
    gsap.to(dirLight, {
      intensity: theme.dirIntensity,
      duration,
      ease,
    });

    gsap.to(bloomPass, {
      strength: theme.bloomStrength,
      threshold: isDay ? 0.98 : 0.88,
      duration,
      ease,
    });

    gsap.to(rimLight, {
      intensity: isDay ? 0.28 : 0.42,
      duration,
      ease,
    });

    if (typeof onUpdateExtras === 'function') {
      onUpdateExtras(theme, duration);
    }

    return currentTheme;
  }

  // --- Resize & Orientation Sync ---
  const resizeListeners = [];
  let orientationTimer = null;

  function onResize() {
    const nextW = container.clientWidth || window.innerWidth;
    const nextH = container.clientHeight || window.innerHeight;
    if (!nextW || !nextH) return;

    width = nextW;
    height = nextH;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    composer.setSize(width, height);
    bloomPass.resolution.set(width, height);

    updateResponsiveCamera(false);
    resizeListeners.forEach((fn) => fn(width, height));
  }

  function onOrientationChange() {
    onResize();
    if (orientationTimer) clearTimeout(orientationTimer);
    orientationTimer = setTimeout(onResize, 120);
  }

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onOrientationChange);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onResize);
  }

  return {
    scene,
    camera,
    renderer,
    controls,
    composer,
    bloomPass,
    lights: { hemiLight, dirLight, rimLight },
    setTheme,
    getTheme: () => currentTheme,
    snapFollowTarget,
    updateFollowTarget,
    swingCameraToward,
    runVictoryCameraOrbit,
    isCinematic: () => isCameraCinematic,
    onResizeSubscribe: (fn) => resizeListeners.push(fn),
    dispose: () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrientationChange);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', onResize);
      }
      if (orientationTimer) clearTimeout(orientationTimer);
      if (activeOrbitTween) activeOrbitTween.kill();
      controls.dispose();
      renderer.dispose();
    },
  };
}
