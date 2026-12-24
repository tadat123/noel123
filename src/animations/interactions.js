import * as THREE from 'three';
import gsap from 'gsap';

const TAP_MAX_DISTANCE_PX = 6;

/**
 * Unified Phase 1 + Phase 2 PointerEvent Raycaster (< 6px tap threshold):
 * - Direct taps on glowing puzzle pieces (triggers quiz or walks over)
 * - Tap/Click on snow mound surface (moves character with glowing ring)
 * - Hinged gift box opening + troll parabolic dodge
 * - Restored Christmas tree bounce dance + eye tracking + snow wind
 */
export function setupInteractions({
  camera,
  renderer,
  island,
  tree,
  giftsApi,
  puzzlePieces,
  characterController,
  gameManager,
  snow,
  fireworks,
  audio,
  onFirstGesture,
  onFirstInteraction,
  onGiftOpen,
  onTrollDodge,
}) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const interactiveRoots = [puzzlePieces.group, giftsApi.group, tree.group];

  let activePointerId = null;
  let downX = 0;
  let downY = 0;
  let lastMoveX = 0;
  let hoveredGift = null;
  let isTreeAnimating = false;
  let hasInteracted = false;
  const pendingTimers = [];
  const tempWorldPos = new THREE.Vector3();

  function markInteracted() {
    if (!hasInteracted) {
      hasInteracted = true;
      if (typeof onFirstInteraction === 'function') {
        onFirstInteraction();
      }
    }
  }

  function updateNormalizedPointer(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return { nx: 0, ny: 0, rect };
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    pointer.set(nx, ny);
    return { nx, ny, rect };
  }

  function resolveInteractiveTarget(clientX, clientY) {
    updateNormalizedPointer(clientX, clientY);
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(interactiveRoots, true);
    for (let i = 0; i < hits.length; i++) {
      const obj = hits[i].object;
      if (!obj.visible) continue;

      let node = obj;
      let anyHidden = false;
      while (node) {
        if (node.visible === false) {
          anyHidden = true;
          break;
        }
        node = node.parent;
      }
      if (anyHidden) continue;

      node = obj;
      while (node) {
        if (node.userData && node.userData.type === 'puzzlePiece') {
          const pieceEntry = puzzlePieces.getPieceById(node.userData.pieceId);
          if (pieceEntry && !pieceEntry.collected) {
            return {
              type: 'puzzlePiece',
              pieceId: node.userData.pieceId,
              object: node,
              point: hits[i].point,
            };
          }
        }
        if (node.userData && node.userData.type === 'gift') {
          return { type: 'gift', object: node, point: hits[i].point };
        }
        if (
          gameManager.isTreeInteractive() &&
          (node.userData?.type === 'star' || node === tree.group || node.userData?.type === 'tree')
        ) {
          return { type: 'tree', object: tree.group, point: hits[i].point };
        }
        node = node.parent;
      }
    }

    // Fallback: raycast onto snow mound surface for Tap/Click-to-Move
    if (gameManager.canMove() && island.islandMesh) {
      const groundHits = raycaster.intersectObject(island.islandMesh, false);
      if (groundHits.length > 0) {
        return { type: 'ground', point: groundHits[0].point };
      }
    }

    return null;
  }

  // --- Click Restored Tree Dance ---
  function handleTreeClick() {
    markInteracted();
    if (isTreeAnimating) return;
    isTreeAnimating = true;

    audio.playTreeBounce();
    tree.triggerHappySquint(0.95);
    snow.spawnSnowPuffs(new THREE.Vector3(0, 2.7, 0.8), 18);
    if (fireworks) fireworks.launchFanSalvo(4, { volumeScale: 0.85 });

    gsap.killTweensOf(tree.group.scale);
    gsap
      .timeline({
        onComplete: () => {
          isTreeAnimating = false;
        },
      })
      .to(tree.group.scale, {
        x: 1.12,
        y: 0.85,
        z: 1.12,
        duration: 0.1,
        ease: 'power2.out',
      })
      .to(tree.group.scale, {
        x: 1,
        y: 1,
        z: 1,
        duration: 0.7,
        ease: 'elastic.out(1.1, 0.44)',
      });

    tree.tiers.forEach((tier, i) => {
      const dir = i % 2 === 0 ? 1 : -1;
      const baseTilt = tier.userData.baseTiltZ;

      gsap.killTweensOf(tier.rotation);
      gsap
        .timeline({ delay: i * 0.06 })
        .to(tier.rotation, {
          y: dir * 0.24,
          z: baseTilt + dir * 0.08,
          duration: 0.16,
          ease: 'power2.out',
        })
        .to(tier.rotation, {
          y: 0,
          z: baseTilt,
          duration: 0.62,
          ease: 'elastic.out(1.1, 0.42)',
        });
    });
  }

  // --- Click Gift Box (with Troll Dodge) ---
  function handleGiftClick(giftGroup) {
    markInteracted();
    const ud = giftGroup.userData;

    if (ud.isTroll && !ud.dodged) {
      if (ud.isDodging) return;
      ud.isDodging = true;
      ud.dodged = true;

      audio.playBoing();

      if (ud.dodgeTarget) {
        const startY = ud.baseY;
        const target = ud.dodgeTarget;

        gsap.killTweensOf(giftGroup.position);
        gsap.killTweensOf(giftGroup.rotation);

        gsap.to(giftGroup.position, {
          x: target.x,
          z: target.z,
          duration: 0.56,
          ease: 'power1.inOut',
        });

        gsap
          .timeline({
            onComplete: () => {
              ud.baseY = target.y;
              ud.isDodging = false;
            },
          })
          .to(giftGroup.position, {
            y: startY + 1.25,
            duration: 0.26,
            ease: 'power2.out',
          })
          .to(giftGroup.position, {
            y: target.y,
            duration: 0.3,
            ease: 'bounce.out',
          });

        gsap.to(giftGroup.rotation, {
          y: giftGroup.rotation.y + Math.PI * 2,
          z: 0,
          duration: 0.56,
          ease: 'power2.out',
        });
      } else {
        ud.isDodging = false;
      }

      if (typeof onTrollDodge === 'function') {
        onTrollDodge(
          ud.data.trollToast || 'Ối, hộp này nhột quá nó chạy mất rồi! Bấm lại bắt nó đi 😜'
        );
      }
      return;
    }

    if (ud.isDodging) return;

    giftGroup.getWorldPosition(tempWorldPos);
    tempWorldPos.y += ud.boxHeight * 0.5 + 0.15;

    if (!ud.isOpen) {
      ud.isOpen = true;
      ud.readyToFloat = false;
      ud.surpriseGroup.visible = true;

      audio.playGiftOpen();

      gsap.killTweensOf(giftGroup.scale);
      gsap
        .timeline()
        .to(giftGroup.scale, { x: 1.12, y: 0.88, z: 1.12, duration: 0.1, ease: 'power2.out' })
        .to(giftGroup.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'elastic.out(1.1, 0.48)' });

      gsap.to(ud.lidPivot.rotation, {
        x: -1.85,
        duration: 0.68,
        ease: 'back.out(1.7)',
      });

      const floatY = ud.boxHeight * 0.5 + 0.42;
      gsap.fromTo(
        ud.surpriseGroup.scale,
        { x: 0.001, y: 0.001, z: 0.001 },
        { x: 1, y: 1, z: 1, duration: 0.65, delay: 0.08, ease: 'back.out(1.8)' }
      );
      gsap.fromTo(
        ud.surpriseGroup.position,
        { y: 0 },
        {
          y: floatY,
          duration: 0.65,
          delay: 0.08,
          ease: 'back.out(1.8)',
          onComplete: () => {
            ud.readyToFloat = true;
          },
        }
      );

      snow.spawnConfettiBurst(tempWorldPos, 34);
      if (fireworks && gameManager.isFreeRoam()) {
        fireworks.launchSalvo(2, 160);
      }

      const timer = window.setTimeout(() => {
        if (typeof onGiftOpen === 'function') onGiftOpen(ud.data);
      }, 360);
      pendingTimers.push(timer);
      return;
    }

    // Already open: joyful bounce + re-open wish card
    audio.playGiftOpen();
    gsap.killTweensOf(ud.surpriseGroup.scale);
    gsap
      .timeline()
      .to(ud.surpriseGroup.scale, { x: 1.22, y: 1.22, z: 1.22, duration: 0.14, ease: 'power2.out' })
      .to(ud.surpriseGroup.scale, { x: 1, y: 1, z: 1, duration: 0.45, ease: 'elastic.out(1, 0.45)' });
    snow.spawnConfettiBurst(tempWorldPos, 18);

    if (typeof onGiftOpen === 'function') onGiftOpen(ud.data);
  }

  function clearHoveredGift() {
    if (!hoveredGift) return;
    const prev = hoveredGift;
    hoveredGift = null;
    if (!prev.userData.isDodging) {
      gsap.to(prev.position, { y: prev.userData.baseY, duration: 0.22, ease: 'power2.out' });
    }
  }

  const dom = renderer.domElement;

  function onPointerDown(e) {
    activePointerId = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    lastMoveX = e.clientX;
    if (typeof onFirstGesture === 'function') onFirstGesture();
  }

  function onPointerMove(e) {
    const { nx, ny, rect } = updateNormalizedPointer(e.clientX, e.clientY);

    tree.setPointerNormalized(nx, ny);

    if (rect.width > 0) {
      const deltaNormX = (e.clientX - lastMoveX) / rect.width;
      snow.addPointerWind(deltaNormX * 14);
    }
    lastMoveX = e.clientX;

    if (e.pointerType !== 'mouse') return;
    if (!gameManager.isWorldInteractive()) {
      dom.style.cursor = 'default';
      clearHoveredGift();
      return;
    }

    const hit = resolveInteractiveTarget(e.clientX, e.clientY);
    dom.style.cursor =
      hit && hit.type !== 'ground' ? 'pointer' : hit && hit.type === 'ground' ? 'crosshair' : 'grab';

    const nextGift =
      hit && hit.type === 'gift' && !hit.object.userData.isOpen && !hit.object.userData.isDodging
        ? hit.object
        : null;

    if (nextGift !== hoveredGift) {
      clearHoveredGift();
      if (nextGift) {
        hoveredGift = nextGift;
        gsap.to(nextGift.position, {
          y: nextGift.userData.baseY + 0.08,
          duration: 0.22,
          ease: 'back.out(2)',
        });
      }
    }
  }

  function onPointerUp(e) {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    activePointerId = null;

    if (!gameManager.isWorldInteractive()) return;

    // Strict < 6px threshold separates a tap from an OrbitControls drag
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dist >= TAP_MAX_DISTANCE_PX) return;

    const hit = resolveInteractiveTarget(e.clientX, e.clientY);
    if (!hit) return;

    if (hit.type === 'puzzlePiece') {
      markInteracted();
      gameManager.handlePieceTap(hit.pieceId);
    } else if (hit.type === 'gift') {
      handleGiftClick(hit.object);
    } else if (hit.type === 'tree') {
      handleTreeClick();
    } else if (hit.type === 'ground' && gameManager.canMove()) {
      markInteracted();
      characterController.setMoveTarget(hit.point, { stopDistance: 0.18, showRing: true });
    }
  }

  function onPointerCancel() {
    activePointerId = null;
    clearHoveredGift();
  }

  function onPointerLeave() {
    clearHoveredGift();
    tree.setPointerNormalized(0, 0);
  }

  dom.addEventListener('pointerdown', onPointerDown, { passive: true });
  dom.addEventListener('pointermove', onPointerMove, { passive: true });
  dom.addEventListener('pointerup', onPointerUp, { passive: true });
  dom.addEventListener('pointercancel', onPointerCancel, { passive: true });
  dom.addEventListener('pointerleave', onPointerLeave, { passive: true });

  return {
    dispose: () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerCancel);
      dom.removeEventListener('pointerleave', onPointerLeave);
      pendingTimers.forEach((id) => clearTimeout(id));
    },
  };
}
