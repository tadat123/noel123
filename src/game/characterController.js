import * as THREE from 'three';
import gsap from 'gsap';

const MOVE_SPEED = 3.5;
const MAX_WALK_RADIUS = 7.42;
const JOYSTICK_MAX_PX = 34;

function shortestAngleDiff(current, target) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Unified character movement controller:
 * - Desktop WASD / Arrow keys (camera-relative)
 * - Tap / Click-to-Move on snow surface with glowing ground ring marker
 * - Mobile / Tablet virtual joystick (multi-touch safe)
 * - Smooth obstacle sliding + island radius clamp
 * - Floating 3D direction arrow orbiting character's feet toward nearest piece
 */
export function createCharacterController({
  character,
  camera,
  parentGroup,
  getSnowSurfaceY,
  obstacles = [],
}) {
  // Spawn character cleanly in front of the central tree facing the player
  const startX = 0;
  const startZ = 3.15;
  character.group.position.set(startX, getSnowSurfaceY(startX, startZ), startZ);
  character.group.rotation.y = 0;

  // --- Glowing Ground Target Ring (Tap-to-Move indicator) ---
  const targetMarker = new THREE.Group();
  targetMarker.visible = false;

  const markerRingMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const markerRing = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.31, 28), markerRingMat);
  markerRing.rotation.x = -Math.PI / 2;

  const markerDiscMat = new THREE.MeshBasicMaterial({
    color: 0xffe599,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const markerDisc = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), markerDiscMat);
  markerDisc.rotation.x = -Math.PI / 2;

  targetMarker.add(markerRing, markerDisc);
  parentGroup.add(targetMarker);

  // --- 3D Floating Direction Arrow orbiting character's feet ---
  const arrowPivot = new THREE.Group();
  arrowPivot.name = 'DirectionArrowPivot';

  const arrowMeshGroup = new THREE.Group();
  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0x4cc9f0,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.12,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 12), arrowMat);
  cone.rotation.x = Math.PI / 2;
  cone.position.z = 0.12;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.16, 10), arrowMat);
  stem.rotation.x = Math.PI / 2;
  stem.position.z = -0.06;

  arrowMeshGroup.add(cone, stem);
  arrowMeshGroup.position.set(0, 0, 0.78);
  arrowPivot.add(arrowMeshGroup);
  parentGroup.add(arrowPivot);

  let enabled = false;
  let guideVisible = true;
  let guideTargetPos = null;
  let moveTarget = null;
  let moveStopDist = 0.18;
  let onArriveCallback = null;

  // --- Keyboard State ---
  const keys = new Set();
  const onKeyDown = (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      keys.add(code);
    }
  };
  const onKeyUp = (e) => {
    keys.delete(e.code);
  };
  const onWindowBlur = () => {
    keys.clear();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);

  // --- Virtual Joystick State ---
  const joystickVec = { x: 0, y: 0 };
  let joystickCleanup = null;

  function bindJoystick(containerEl, knobEl) {
    if (!containerEl || !knobEl) return;
    let activeId = null;
    let centerX = 0;
    let centerY = 0;

    const resetKnob = () => {
      activeId = null;
      joystickVec.x = 0;
      joystickVec.y = 0;
      knobEl.style.transform = 'translate(-50%, -50%)';
    };

    const updateFromPointer = (clientX, clientY) => {
      const dx = clientX - centerX;
      const dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, JOYSTICK_MAX_PX);
      const angle = Math.atan2(dy, dx);
      const ox = Math.cos(angle) * clamped;
      const oy = Math.sin(angle) * clamped;

      joystickVec.x = ox / JOYSTICK_MAX_PX;
      joystickVec.y = oy / JOYSTICK_MAX_PX;
      knobEl.style.transform = `translate(calc(-50% + ${ox.toFixed(1)}px), calc(-50% + ${oy.toFixed(1)}px))`;
    };

    const handleDown = (e) => {
      e.stopPropagation();
      activeId = e.pointerId;
      const rect = containerEl.getBoundingClientRect();
      centerX = rect.left + rect.width / 2;
      centerY = rect.top + rect.height / 2;
      if (containerEl.setPointerCapture) {
        try {
          containerEl.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
      updateFromPointer(e.clientX, e.clientY);
    };

    const handleMove = (e) => {
      if (activeId !== e.pointerId) return;
      e.stopPropagation();
      updateFromPointer(e.clientX, e.clientY);
    };

    const handleUp = (e) => {
      if (activeId !== e.pointerId) return;
      e.stopPropagation();
      resetKnob();
    };

    containerEl.addEventListener('pointerdown', handleDown);
    containerEl.addEventListener('pointermove', handleMove);
    containerEl.addEventListener('pointerup', handleUp);
    containerEl.addEventListener('pointercancel', handleUp);

    joystickCleanup = () => {
      containerEl.removeEventListener('pointerdown', handleDown);
      containerEl.removeEventListener('pointermove', handleMove);
      containerEl.removeEventListener('pointerup', handleUp);
      containerEl.removeEventListener('pointercancel', handleUp);
    };
  }

  function clearMoveTarget() {
    moveTarget = null;
    onArriveCallback = null;
    targetMarker.visible = false;
  }

  function setMoveTarget(worldVec3, { stopDistance = 0.18, onArrive = null, showRing = true } = {}) {
    // Clamp inside walkable snow island radius
    let tx = worldVec3.x;
    let tz = worldVec3.z;
    const dist = Math.hypot(tx, tz);
    if (dist > MAX_WALK_RADIUS) {
      const s = MAX_WALK_RADIUS / dist;
      tx *= s;
      tz *= s;
    }

    moveTarget = new THREE.Vector2(tx, tz);
    moveStopDist = stopDistance;
    onArriveCallback = onArrive;

    targetMarker.visible = showRing;
    targetMarker.position.set(tx, getSnowSurfaceY(tx, tz) + 0.035, tz);
  }

  function resolveCollisions(pos) {
    // Slide smoothly around obstacles (central tree, gifts, pedestals, outer props)
    const charRadius = 0.28;
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      const dx = pos.x - ob.x;
      const dz = pos.z - ob.z;
      const minDist = ob.r + charRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.00001) {
        const d = Math.sqrt(distSq);
        const push = (minDist - d) / d;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }

    // Clamp to outer walkable snow island edge
    const r = Math.hypot(pos.x, pos.z);
    if (r > MAX_WALK_RADIUS) {
      const s = MAX_WALK_RADIUS / r;
      pos.x *= s;
      pos.z *= s;
    }
  }

  function pulseGuide() {
    gsap.killTweensOf(arrowMeshGroup.scale);
    gsap.fromTo(
      arrowMeshGroup.scale,
      { x: 1.75, y: 1.75, z: 1.75 },
      { x: 1, y: 1, z: 1, duration: 0.75, ease: 'elastic.out(1.2, 0.4)' }
    );
  }

  const camForward = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const moveDir = new THREE.Vector2();

  function update(dt, elapsed) {
    const pos = character.group.position;
    let currentSpeed = 0;

    if (enabled) {
      // 1. Gather keyboard + joystick inputs
      let inX = joystickVec.x;
      let inY = joystickVec.y;

      if (keys.has('KeyA') || keys.has('ArrowLeft')) inX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) inX += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) inY -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) inY += 1;

      const inputMag = Math.hypot(inX, inY);

      if (inputMag > 0.08) {
        // Manual movement cancels any active tap-to-move target
        clearMoveTarget();

        const clampedMag = Math.min(1, inputMag);
        const nx = inX / inputMag;
        const ny = inY / inputMag;

        // Camera-relative horizontal basis
        camera.getWorldDirection(camForward);
        camForward.y = 0;
        if (camForward.lengthSq() < 0.0001) camForward.set(0, 0, -1);
        camForward.normalize();
        camRight.crossVectors(camForward, worldUp).normalize();

        moveDir.set(
          camRight.x * nx - camForward.x * ny,
          camRight.z * nx - camForward.z * ny
        );
        if (moveDir.lengthSq() > 0.0001) {
          moveDir.normalize();
          currentSpeed = MOVE_SPEED * clampedMag;
          pos.x += moveDir.x * currentSpeed * dt;
          pos.z += moveDir.y * currentSpeed * dt;

          const targetYaw = Math.atan2(moveDir.x, moveDir.y);
          character.group.rotation.y +=
            shortestAngleDiff(character.group.rotation.y, targetYaw) *
            (1 - Math.exp(-12 * dt));
        }
      } else if (moveTarget) {
        // 2. Tap / Click-to-Move auto steering
        const dx = moveTarget.x - pos.x;
        const dz = moveTarget.y - pos.z;
        const dist = Math.hypot(dx, dz);

        if (dist <= moveStopDist) {
          const cb = onArriveCallback;
          clearMoveTarget();
          if (typeof cb === 'function') cb();
        } else {
          const dirX = dx / dist;
          const dirZ = dz / dist;
          currentSpeed = MOVE_SPEED * (dist < 0.55 ? 0.65 : 1.0);
          const step = Math.min(dist, currentSpeed * dt);
          pos.x += dirX * step;
          pos.z += dirZ * step;

          const targetYaw = Math.atan2(dirX, dirZ);
          character.group.rotation.y +=
            shortestAngleDiff(character.group.rotation.y, targetYaw) *
            (1 - Math.exp(-12 * dt));
        }
      }
    }

    // Clamp & slide cleanly around obstacles + stick feet to snow slope
    resolveCollisions(pos);
    pos.y = getSnowSurfaceY(pos.x, pos.z);

    // Animate target ground ring pulse
    if (targetMarker.visible) {
      const s = 0.92 + Math.sin(elapsed * 5.2) * 0.14;
      markerRing.scale.setScalar(s);
      markerRingMat.opacity = 0.65 + 0.25 * Math.sin(elapsed * 5.2);
    }

    // Update 3D floating direction arrow pointing toward nearest uncollected piece
    arrowPivot.visible = guideVisible && Boolean(guideTargetPos);
    if (arrowPivot.visible) {
      arrowPivot.position.set(pos.x, pos.y + 0.22, pos.z);
      const ang = Math.atan2(guideTargetPos.x - pos.x, guideTargetPos.z - pos.z);
      arrowPivot.rotation.y +=
        shortestAngleDiff(arrowPivot.rotation.y, ang) * (1 - Math.exp(-10 * dt));
      arrowMeshGroup.position.y = Math.sin(elapsed * 4.2) * 0.045;
    }

    // Update character rig animation
    character.updateAnimation(dt, currentSpeed, elapsed);
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    if (joystickCleanup) joystickCleanup();
  }

  return {
    bindJoystick,
    setEnabled: (flag) => {
      enabled = flag;
      if (!flag) {
        keys.clear();
        clearMoveTarget();
      }
    },
    setGuideTarget: (posVec3) => {
      guideTargetPos = posVec3;
    },
    setGuideVisible: (flag) => {
      guideVisible = flag;
    },
    setMoveTarget,
    clearMoveTarget,
    pulseGuide,
    addObstacle: (ob) => obstacles.push(ob),
    update,
    dispose,
  };
}
