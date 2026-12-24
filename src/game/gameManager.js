import * as THREE from 'three';
import gsap from 'gsap';
import { CHARACTER_CONFIG } from '../assets/characterConfig.js';
import { stripEmoji } from '../utils/text.js';
import { createCharacterPreviewStage } from './createCharacter.js';
import { createPrizeWheel } from './createPrizeWheel.js';
import { getSpinStatus } from '../services/spinService.js';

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
  fireworks,
  snow,
  audio,
  initialRecipientName = '',
  onPlayerNameChange,
  showToast,
  dom,
}) {
  let state = 'SELECT_CHARACTER';
  let stateBeforeTutorial = 'PLAYING';
  let selectedGender = 'boy';
  let playerName = initialRecipientName || '';
  let activeQuizPiece = null;
  let nearbyPiece = null;
  let lastNearbyId = null;
  let collectedCount = 0;
  let quizLocked = false;
  let startUnlocked = false;
  const totalPieces = puzzlePieces.pieces.length;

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
      dom.puzzleCountEl.textContent = `${collectedCount}/${totalPieces}`;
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

  function getMerryChristmasGreeting() {
    return playerName ? `Merry Christmas, ${playerName}` : 'Merry Christmas';
  }

  function setVictoryBannerVisible(visible) {
    if (!dom.victoryBanner) return;
    if (visible) {
      if (dom.victoryBannerText) {
        dom.victoryBannerText.textContent = getMerryChristmasGreeting();
      }
      dom.victoryBanner.classList.remove('hidden');
      document.body.classList.add('has-victory-banner');
    } else {
      dom.victoryBanner.classList.add('hidden');
      document.body.classList.remove('has-victory-banner');
    }
  }

  // --- Tutorial Modal ---
  function openTutorial(fromState) {
    stateBeforeTutorial = fromState || state;
    state = 'TUTORIAL';
    if (collectedCount >= totalPieces) {
      setVictoryBannerVisible(false);
    }
    setControlsActive();
    dom.tutorialModal.classList.remove('hidden');
  }

  function closeTutorial() {
    dom.tutorialModal.classList.add('hidden');
    state = stateBeforeTutorial === 'FREE_ROAM' ? 'FREE_ROAM' : 'PLAYING';
    if (collectedCount >= totalPieces) {
      setVictoryBannerVisible(true);
    }
    setControlsActive();
  }

  // --- Start Adventure from Character Select ---
  function confirmCharacterStart() {
    if (!startUnlocked) return;
    const rawInput = dom.playerNameInput
      ? dom.playerNameInput.value
      : initialRecipientName || '';
    playerName = stripEmoji(rawInput).trim().slice(0, 40);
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
    const optionKeys = ['A', 'B', 'C', 'D'];
    dom.quizChip.textContent = `Mảnh ${data.order}/6 · ${data.stationName}`;
    dom.quizQuestion.textContent = data.question;
    dom.quizFeedback.textContent = '';
    dom.quizFeedback.className = 'quiz-feedback hidden';

    dom.quizOptions.innerHTML = '';
    data.options.forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-option';

      const keySpan = document.createElement('span');
      keySpan.className = 'quiz-option-key';
      keySpan.textContent = optionKeys[idx] || String(idx + 1);

      const textSpan = document.createElement('span');
      textSpan.className = 'quiz-option-text';
      textSpan.textContent = optText;

      btn.append(keySpan, textSpan);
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

      const allBtns = dom.quizOptions.querySelectorAll('.quiz-option');
      allBtns.forEach((b) => (b.disabled = true));

      dom.quizFeedback.textContent = data.successNote || 'Chính xác.';
      dom.quizFeedback.className = 'quiz-feedback is-success';

      const pieceToAssemble = activeQuizPiece;
      window.setTimeout(() => {
        dom.quizModal.classList.add('hidden');
        activeQuizPiece = null;
        quizLocked = false;
        assemblePiece(pieceToAssemble);
      }, 900);
    } else {
      audio.playWrong();
      btnEl.classList.add('is-wrong');
      btnEl.disabled = true;
      dom.quizCard.classList.remove('shake');
      void dom.quizCard.offsetWidth;
      dom.quizCard.classList.add('shake');

      dom.quizFeedback.textContent = data.hint || 'Chưa đúng, thử lại nhé.';
      dom.quizFeedback.className = 'quiz-feedback is-hint';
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

  // --- Prize Wheel Setup ---
  let prizeWheel = null;
  if (dom.prizeWheelCanvas) {
    prizeWheel = createPrizeWheel({
      canvasEl: dom.prizeWheelCanvas,
      pointerEl: dom.wheelPointer,
      spinBtnEl: dom.btnSpinWheel,
      statusMsgEl: dom.wheelStatusMsg,
      resultBoxEl: dom.wheelResult,
      resultKickerEl: dom.wheelResultKicker,
      resultTitleEl: dom.wheelResultTitle,
      resultDescEl: dom.wheelResultDesc,
      claimFormEl: dom.wheelClaimForm,
      claimNameInputEl: dom.claimNameInput,
      claimErrorEl: dom.claimError,
      claimBtnEl: dom.btnClaimPrize,
      claimedBoxEl: dom.wheelClaimedBox,
      claimedNameEl: dom.claimedPlayerName,
      audio,
      getRawPlayerName: () => playerName,
      onNameClaimed: (claimedName) => {
        playerName = claimedName;
        if (typeof onPlayerNameChange === 'function') {
          onPlayerNameChange(claimedName);
        }
        if (dom.playerNameInput) {
          dom.playerNameInput.value = claimedName;
        }
      },
      onPrizeWon: () => {
        if (fireworks) fireworks.launchFanSalvo(5);
        snow.spawnConfettiBurst(new THREE.Vector3(0, 4.4, 0.5), 40);
      },
      showToast,
    });
  }

  function triggerVictorySequence() {
    state = 'VICTORY';
    setControlsActive();
    controller.setGuideVisible(false);
    dom.btnOpenQuiz?.classList.add('hidden');
    dom.btnGuide?.classList.add('hidden');
    dom.btnOpenWheel?.classList.remove('hidden');

    const greeting = getMerryChristmasGreeting();
    setVictoryBannerVisible(true);

    audio.playVictoryFanfare();
    character.playCelebrate();
    tree.activateFullTreeCelebration(sceneApi.getTheme());

    // Launch grand 3D sky fireworks show + continuous ambient bursts around the restored tree!
    if (fireworks) {
      fireworks.startCelebrationShow();
    }

    // Burst 4 celebratory confetti fountains around the restored tree
    snow.spawnConfettiBurst(new THREE.Vector3(0, 5.1, 0), 42);
    window.setTimeout(() => snow.spawnConfettiBurst(new THREE.Vector3(-1.8, 3.2, 1.2), 32), 400);
    window.setTimeout(() => snow.spawnConfettiBurst(new THREE.Vector3(1.8, 3.4, -0.8), 32), 850);
    window.setTimeout(() => snow.spawnConfettiBurst(new THREE.Vector3(0, 3.8, -1.6), 36), 1400);

    const treeCenter = new THREE.Vector3(0, 2.35, 0);
    sceneApi.runVictoryCameraOrbit(treeCenter, () => {
      setVictoryBannerVisible(false);
      if (dom.victoryTitle) {
        dom.victoryTitle.textContent = greeting;
      }
      if (dom.victoryMessage) {
        dom.victoryMessage.textContent = playerName
          ? `Chúc ${playerName} một mùa Giáng sinh ấm áp và an lành. Dưới gốc cây còn sáu hộp quà, và một vòng quay đang chờ.`
          : 'Bạn đã tìm đủ sáu mảnh cho cây thông. Dưới gốc cây còn sáu hộp quà, và một vòng quay đang chờ.';
      }
      dom.victoryModal.classList.remove('hidden');
    });
  }

  function openWheelModal() {
    dom.victoryModal?.classList.add('hidden');
    setVictoryBannerVisible(false);
    state = 'WHEEL_MODAL';
    setControlsActive();
    dom.wheelModal?.classList.remove('hidden');
    if (prizeWheel && !prizeWheel.isSpinning()) {
      prizeWheel.prepareModal();
    }
    if (fireworks) {
      fireworks.launchSalvo(2, 280);
    }
  }

  function closeWheelModal() {
    dom.wheelModal?.classList.add('hidden');
    enterFreeRoam();
  }

  function enterFreeRoam() {
    dom.victoryModal.classList.add('hidden');
    dom.wheelModal?.classList.add('hidden');
    state = 'FREE_ROAM';
    setVictoryBannerVisible(true);
    setControlsActive();
    showToast?.(
      'Giờ bạn có thể đi dạo, chạm vào cây thông hoặc mở các hộp quà dưới gốc cây.',
      4200
    );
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
  dom.btnGotoWheel?.addEventListener('click', openWheelModal);
  dom.btnOpenWheel?.addEventListener('click', () => {
    if (collectedCount >= totalPieces && (state === 'FREE_ROAM' || state === 'VICTORY')) {
      openWheelModal();
    }
  });
  dom.wheelCloseX?.addEventListener('click', closeWheelModal);
  dom.wheelBackdrop?.addEventListener('click', closeWheelModal);
  dom.btnWheelFreeRoam?.addEventListener('click', closeWheelModal);
  dom.btnEnterFreeRoam?.addEventListener('click', enterFreeRoam);

  // Keyboard shortcuts: E/Enter to open nearby challenge, 1-4 / A-D to answer quiz
  const onKeydown = (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.repeat) return;

    if (state === 'PLAYING' && nearbyPiece && (e.code === 'KeyE' || e.code === 'Enter')) {
      e.preventDefault();
      openQuiz(nearbyPiece);
      return;
    }

    if (state === 'QUIZ_MODAL' && !quizLocked) {
      const keyMap = {
        Digit1: 0,
        Digit2: 1,
        Digit3: 2,
        Digit4: 3,
        KeyA: 0,
        KeyB: 1,
        KeyC: 2,
        KeyD: 3,
      };
      const idx = keyMap[e.code];
      if (idx !== undefined) {
        const btns = dom.quizOptions.querySelectorAll('.quiz-option');
        const target = btns[idx];
        if (target && !target.disabled) {
          target.click();
        }
      }
    }
  };
  window.addEventListener('keydown', onKeydown);

  // Per-frame proximity & arrow update
  function update() {
    if (state !== 'PLAYING') {
      lastNearbyId = null;
      nearbyPiece = null;
      dom.btnOpenQuiz?.classList.add('hidden');
      controller.setGuideTarget(null);
      return;
    }

    const nearest = puzzlePieces.getNearestUncollected(character.group.position);
    if (!nearest) {
      lastNearbyId = null;
      nearbyPiece = null;
      dom.btnOpenQuiz?.classList.add('hidden');
      controller.setGuideTarget(null);
      return;
    }

    controller.setGuideTarget(nearest.piece.worldPos);

    if (nearest.distance <= PROXIMITY_TRIGGER_DIST) {
      nearbyPiece = nearest.piece;
      if (dom.btnOpenQuiz && lastNearbyId !== nearest.piece.id) {
        lastNearbyId = nearest.piece.id;
        dom.btnOpenQuiz.textContent = `Mở thử thách · Mảnh ${nearest.piece.data.order}`;
        const kbdEl = document.createElement('kbd');
        kbdEl.className = 'only-desktop';
        kbdEl.textContent = 'E';
        dom.btnOpenQuiz.appendChild(kbdEl);
      }
      dom.btnOpenQuiz?.classList.remove('hidden');
    } else {
      lastNearbyId = null;
      nearbyPiece = null;
      dom.btnOpenQuiz?.classList.add('hidden');
    }
  }

  function handleEscape() {
    if (state === 'WHEEL_MODAL') {
      closeWheelModal();
      return true;
    }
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

  function applyReturnedPlayer(status) {
    const claimedName = stripEmoji(status.player_name || '').trim().slice(0, 40);
    if (claimedName) {
      playerName = claimedName;
      if (typeof onPlayerNameChange === 'function') {
        onPlayerNameChange(claimedName);
      }
      if (dom.playerNameInput) dom.playerNameInput.value = claimedName;
    }

    if (previewStage) {
      previewStage.dispose();
      previewStage = null;
    }

    character.setGender(selectedGender, false);
    dom.charSelectModal?.classList.add('hidden');
    dom.hudTop?.classList.remove('hud-hidden');
    dom.controlsBar?.classList.remove('hud-hidden');

    puzzlePieces.collectAllInstant();
    puzzlePieces.pieces.forEach((piece) => {
      tree.revealPart(piece.data.targetPart);
    });
    collectedCount = totalPieces;
    setProgressUI();

    const target = character.group.position.clone();
    target.y += 0.95;
    sceneApi.snapFollowTarget(target);
    triggerVictorySequence();
  }

  async function checkReturningPlayer() {
    if (dom.btnStartGame) {
      dom.btnStartGame.disabled = true;
      dom.btnStartGame.textContent = 'Đang kiểm tra quà…';
    }

    let status = null;
    try {
      status = await getSpinStatus();
    } catch {
      status = null;
    }

    if (status && status.has_spun) {
      applyReturnedPlayer(status);
      return;
    }

    startUnlocked = true;
    if (dom.btnStartGame) {
      dom.btnStartGame.disabled = false;
      dom.btnStartGame.textContent = 'Bắt đầu';
    }
  }

  // Initially hide gameplay HUD & joystick until character is selected
  setControlsActive();
  setProgressUI();
  checkReturningPlayer();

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
      window.removeEventListener('keydown', onKeydown);
      if (previewStage) previewStage.dispose();
      if (prizeWheel) prizeWheel.dispose();
    },
  };
}
