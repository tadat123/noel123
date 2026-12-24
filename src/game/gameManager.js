import * as THREE from 'three';
import gsap from 'gsap';
import { CHARACTER_CONFIG } from '../assets/characterConfig.js';
import { createCharacterPreviewStage } from './createCharacter.js';

const PROXIMITY_TRIGGER_DIST = 1.6;
const DIRECT_TAP_DIST = 2.0;

/**
 * State Machine managing the Phase 2 Adventure Mini-Game:
 * SELECT_CHARACTER -> TUTORIAL -> PLAYING -> QUIZ_MODAL -> ASSEMBLING -> VICTORY -> FREE_ROAM
 */
export function createGameManager({
  sceneApi,
  tree,
  character,
  controller,
  puzzlePieces,
  snow,
  audio,
  initialRecipientName = '',
  onPlayerNameChange,
  dom,
}) {
  let state = 'SELECT_CHARACTER';
  let stateBeforeTutorial = 'PLAYING';
  let selectedGender = 'boy';
  let playerName = initialRecipientName || '';
  let activeQuizPiece = null;
  let nearbyPiece = null;
  let collectedCount = 0;
  let quizLocked = false;
  const totalPieces = puzzlePieces.pieces.length;

  const isTouchDevice = () =>
    window.matchMedia('(pointer: coarse), (max-width: 767px)').matches;

  // --- Character Select Live 3D Preview Stage ---
  let previewStage = null;
  if (dom.charPreviewCanvas) {
    previewStage = createCharacterPreviewStage(dom.charPreviewCanvas, selectedGender);
  }

  if (dom.playerNameInput && initialRecipientName) {
    dom.playerNameInput.value = initialRecipientName;
  }

  function updateGenderUI(gender) {
    const cfg = CHARACTER_CONFIG[gender] || CHARACTER_CONFIG.boy;
    if (dom.genderBtnBoy) {
      dom.genderBtnBoy.classList.toggle('active', gender === 'boy');
      dom.genderBtnBoy.setAttribute('aria-pressed', String(gender === 'boy'));
    }
    if (dom.genderBtnGirl) {
      dom.genderBtnGirl.classList.toggle('active', gender === 'girl');
      dom.genderBtnGirl.setAttribute('aria-pressed', String(gender === 'girl'));
    }
    if (dom.charTagline) {
      dom.charTagline.textContent = cfg.tagline;
    }
  }

  updateGenderUI(selectedGender);

  function selectGender(gender) {
    if (selectedGender === gender) return;
    selectedGender = gender === 'girl' ? 'girl' : 'boy';
    updateGenderUI(selectedGender);
    audio.playTreeBounce();
    if (previewStage) previewStage.setGender(selectedGender);
    character.setGender(selectedGender, false);
  }

  function setControlsActive() {
    const canMove = state === 'PLAYING' || state === 'FREE_ROAM';
    controller.setEnabled(canMove);
    if (dom.joystickEl) {
      dom.joystickEl.classList.toggle('hidden', !canMove);
    }
  }

  function setProgressUI() {
    if (dom.puzzleCountEl) {
      dom.puzzleCountEl.textContent = `${collectedCount} / ${totalPieces}`;
    }
    if (dom.puzzleDotsEl) {
      const dots = dom.puzzleDotsEl.querySelectorAll('.progress-dot');
      dots.forEach((dot, i) => {
        dot.classList.toggle('collected', i < collectedCount);
      });
    }
    if (dom.puzzleProgressPill) {
      dom.puzzleProgressPill.classList.remove('bump');
      void dom.puzzleProgressPill.offsetWidth;
      dom.puzzleProgressPill.classList.add('bump');
    }
  }

  // --- Tutorial Modal ---
  function updateTutorialCopy() {
    if (!dom.tutStep1Desc) return;
    if (isTouchDevice()) {
      dom.tutStep1Desc.textContent =
        'Chạm trực tiếp lên mặt tuyết để nhân vật tự đi tới, hoặc kéo Joystick ảo ở góc dưới trái.';
    } else {
      dom.tutStep1Desc.textContent =
        'Dùng phím WASD / Mũi tên để di chuyển, hoặc Click thẳng lên mặt tuyết để nhân vật đi tới.';
    }
  }

  function openTutorial(fromState) {
    stateBeforeTutorial = fromState || state;
    state = 'TUTORIAL';
    setControlsActive();
    updateTutorialCopy();
    dom.tutorialModal.classList.remove('hidden');
  }

  function closeTutorial() {
    dom.tutorialModal.classList.add('hidden');
    state = stateBeforeTutorial === 'FREE_ROAM' ? 'FREE_ROAM' : 'PLAYING';
    setControlsActive();
  }

  // --- Start Adventure from Character Select ---
  function confirmCharacterStart() {
    const rawName = (dom.playerNameInput?.value || '').trim().slice(0, 40);
    playerName = rawName || initialRecipientName || '';
    if (typeof onPlayerNameChange === 'function') {
      onPlayerNameChange(playerName || 'bạn');
    }

    // Dispose preview renderer cleanly to free GPU resources
    if (previewStage) {
      previewStage.dispose();
      previewStage = null;
    }

    character.setGender(selectedGender, false);
    dom.charSelectModal.classList.add('hidden');
    dom.hudTop?.classList.remove('hud-hidden');
    dom.controlsBar?.classList.remove('hud-hidden');

    // Frame gameplay camera smoothly on the player character
    const target = character.group.position.clone();
    target.y += 0.95;
    sceneApi.snapFollowTarget(target);

    audio.playSnowShake();
    openTutorial('PLAYING');
  }

  // --- Quiz Modal ---
  function openQuiz(pieceEntry) {
    if (!pieceEntry || pieceEntry.collected || state !== 'PLAYING') return;
    activeQuizPiece = pieceEntry;
    quizLocked = false;
    state = 'QUIZ_MODAL';
    setControlsActive();
    controller.clearMoveTarget();
    dom.btnOpenQuiz?.classList.add('hidden');

    const data = pieceEntry.data;
    dom.quizChip.textContent = `${data.pieceName} • ${data.stationName}`;
    dom.quizQuestion.textContent = data.question;
    dom.quizFeedback.textContent = '';
    dom.quizFeedback.className = 'quiz-feedback hidden';

    dom.quizOptions.innerHTML = '';
    data.options.forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-option-btn';
      btn.textContent = optText;
      btn.addEventListener('click', () => handleAnswer(idx, btn));
      dom.quizOptions.appendChild(btn);
    });

    dom.quizModal.classList.remove('hidden');
  }

  function closeQuizModal() {
    dom.quizModal.classList.add('hidden');
    activeQuizPiece = null;
    quizLocked = false;
    if (state === 'QUIZ_MODAL') {
      state = collectedCount >= totalPieces ? 'FREE_ROAM' : 'PLAYING';
      setControlsActive();
    }
  }

  function handleAnswer(selectedIdx, btnEl) {
    if (!activeQuizPiece || quizLocked) return;
    const data = activeQuizPiece.data;

    if (selectedIdx === data.correctIndex) {
      quizLocked = true;
      audio.playGiftOpen();
      btnEl.classList.add('is-correct');

      const allBtns = dom.quizOptions.querySelectorAll('.quiz-option-btn');
      allBtns.forEach((b) => (b.disabled = true));

      dom.quizFeedback.textContent = data.successNote || 'Chính xác!';
      dom.quizFeedback.className = 'quiz-feedback is-success';

      const pieceToAssemble = activeQuizPiece;
      window.setTimeout(() => {
        dom.quizModal.classList.add('hidden');
        activeQuizPiece = null;
        quizLocked = false;
        assemblePiece(pieceToAssemble);
      }, 650);
    } else {
      audio.playWrong();
      btnEl.classList.add('is-wrong');
      dom.quizCard.classList.remove('shake');
      void dom.quizCard.offsetWidth;
      dom.quizCard.classList.add('shake');

      dom.quizFeedback.textContent = data.hint || 'Chưa đúng rồi, thử chọn lại nhé!';
      dom.quizFeedback.className = 'quiz-feedback is-hint';

      window.setTimeout(() => {
        btnEl.classList.remove('is-wrong');
      }, 480);
    }
  }

  function assemblePiece(pieceEntry) {
    state = 'ASSEMBLING';
    setControlsActive();
    character.playCelebrate();

    const targetLocalPos = tree.getPartLocalTarget(pieceEntry.data.targetPart);
    const burstWorldPos = tree.getPartWorldTarget(pieceEntry.data.targetPart);

    puzzlePieces.flyPieceToTree(pieceEntry.id, targetLocalPos, () => {
      collectedCount += 1;
      tree.revealPart(pieceEntry.data.targetPart);
      audio.playTreeBounce();
      snow.spawnConfettiBurst(burstWorldPos, 36);
      snow.spawnSnowPuffs(burstWorldPos, 16);
      setProgressUI();

      if (collectedCount >= totalPieces) {
        triggerVictorySequence();
      } else {
        state = 'PLAYING';
        setControlsActive();
      }
    });
  }

  function triggerVictorySequence() {
    state = 'VICTORY';
    setControlsActive();
    controller.setGuideVisible(false);
    dom.btnOpenQuiz?.classList.add('hidden');
    dom.btnGuide?.classList.add('hidden');

    audio.playVictoryFanfare();
    character.playCelebrate();
    tree.activateFullTreeCelebration(sceneApi.getTheme());

    // Burst 3 celebratory confetti fountains around the restored tree
    snow.spawnConfettiBurst(new THREE.Vector3(0, 5.1, 0), 42);
    window.setTimeout(() => snow.spawnConfettiBurst(new THREE.Vector3(-1.8, 3.2, 1.2), 32), 450);
    window.setTimeout(() => snow.spawnConfettiBurst(new THREE.Vector3(1.8, 3.4, -0.8), 32), 900);

    const treeCenter = new THREE.Vector3(0, 2.35, 0);
    sceneApi.runVictoryCameraOrbit(treeCenter, () => {
      const winner = playerName || 'bạn';
      if (dom.victoryMessage) {
        dom.victoryMessage.textContent = `Chúc mừng ${winner} đã tìm đủ cả 6 mảnh và thắp sáng lại cây thông Giáng sinh! Bây giờ bạn có thể đi dạo tự do và mở cả 6 hộp quà bí mật dưới gốc cây nhé!`;
      }
      dom.victoryModal.classList.remove('hidden');
    });
  }

  function enterFreeRoam() {
    dom.victoryModal.classList.add('hidden');
    state = 'FREE_ROAM';
    setControlsActive();
    dom.hintBadge?.classList.remove('faded');
    if (dom.hintBadge) {
      dom.hintBadge.textContent = 'Đi dạo tự do • Chạm cây thông hoặc mở 6 hộp quà nhé! 🎁';
    }
  }

  // --- Direct 3D Tap on Puzzle Piece ---
  function handlePieceTap(pieceId) {
    if (state !== 'PLAYING') return;
    const entry = puzzlePieces.getPieceById(pieceId);
    if (!entry || entry.collected) return;

    const charPos = character.group.position;
    const dist = Math.hypot(entry.worldPos.x - charPos.x, entry.worldPos.z - charPos.z);

    if (dist <= DIRECT_TAP_DIST) {
      openQuiz(entry);
    } else {
      controller.setMoveTarget(entry.worldPos, {
        stopDistance: 1.15,
        showRing: true,
        onArrive: () => {
          if (state === 'PLAYING' && !entry.collected) {
            openQuiz(entry);
          }
        },
      });
    }
  }

  function guideToNearestPiece() {
    if (state !== 'PLAYING') return;
    const nearest = puzzlePieces.getNearestUncollected(character.group.position);
    if (!nearest) return;
    controller.setGuideTarget(nearest.piece.worldPos);
    controller.pulseGuide();
    sceneApi.swingCameraToward(character.group.position, nearest.piece.worldPos, 0.75);
    audio.playSnowShake();
  }

  // --- Wire UI Buttons ---
  dom.genderBtnBoy?.addEventListener('click', () => selectGender('boy'));
  dom.genderBtnGirl?.addEventListener('click', () => selectGender('girl'));
  dom.btnStartGame?.addEventListener('click', confirmCharacterStart);
  dom.playerNameInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmCharacterStart();
  });

  dom.btnCloseTutorial?.addEventListener('click', closeTutorial);
  dom.tutorialBackdrop?.addEventListener('click', closeTutorial);
  dom.tutorialCloseX?.addEventListener('click', closeTutorial);

  dom.btnHelp?.addEventListener('click', () => {
    if (state === 'PLAYING' || state === 'FREE_ROAM') {
      openTutorial(state);
    }
  });

  dom.btnGuide?.addEventListener('click', guideToNearestPiece);

  dom.btnOpenQuiz?.addEventListener('click', () => {
    if (nearbyPiece && state === 'PLAYING') {
      openQuiz(nearbyPiece);
    }
  });

  dom.quizCloseX?.addEventListener('click', closeQuizModal);
  dom.quizBackdrop?.addEventListener('click', closeQuizModal);
  dom.btnEnterFreeRoam?.addEventListener('click', enterFreeRoam);

  // Per-frame proximity & arrow update
  function update() {
    if (state !== 'PLAYING') {
      dom.btnOpenQuiz?.classList.add('hidden');
      controller.setGuideTarget(null);
      return;
    }

    const nearest = puzzlePieces.getNearestUncollected(character.group.position);
    if (!nearest) {
      nearbyPiece = null;
      dom.btnOpenQuiz?.classList.add('hidden');
      controller.setGuideTarget(null);
      return;
    }

    controller.setGuideTarget(nearest.piece.worldPos);

    if (nearest.distance <= PROXIMITY_TRIGGER_DIST) {
      nearbyPiece = nearest.piece;
      if (dom.btnOpenQuiz) {
        dom.btnOpenQuiz.textContent = `✨ Mở thử thách — Mảnh ${nearest.piece.data.order}`;
        dom.btnOpenQuiz.classList.remove('hidden');
      }
    } else {
      nearbyPiece = null;
      dom.btnOpenQuiz?.classList.add('hidden');
    }
  }

  function handleEscape() {
    if (state === 'QUIZ_MODAL') {
      closeQuizModal();
      return true;
    }
    if (state === 'TUTORIAL') {
      closeTutorial();
      return true;
    }
    return false;
  }

  // Initially hide gameplay HUD & joystick until character is selected
  setControlsActive();
  setProgressUI();

  return {
    getState: () => state,
    canMove: () => state === 'PLAYING' || state === 'FREE_ROAM',
    isWorldInteractive: () => state === 'PLAYING' || state === 'FREE_ROAM',
    isTreeInteractive: () => state === 'FREE_ROAM',
    isFreeRoam: () => state === 'FREE_ROAM',
    getPlayerName: () => playerName || 'bạn',
    handlePieceTap,
    handleEscape,
    guideToNearestPiece,
    update,
    dispose: () => {
      if (previewStage) previewStage.dispose();
    },
  };
}
