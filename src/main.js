import '@fontsource/fraunces/400.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import * as THREE from 'three';
import { stripEmoji } from './utils/text.js';
import { setupScene } from './scene/setupScene.js';
import { createIsland } from './scene/createIsland.js';
import { createTree } from './scene/createTree.js';
import { createGifts } from './scene/createGifts.js';
import { createSnow } from './scene/createSnow.js';
import { createFireworks } from './scene/createFireworks.js';
import { createCharacter } from './game/createCharacter.js';
import { createCharacterController } from './game/characterController.js';
import { createPuzzlePieces } from './game/createPuzzlePieces.js';
import { createGameManager } from './game/gameManager.js';
import { setupInteractions } from './animations/interactions.js';
import { festiveAudio } from './assets/audio.js';

/**
 * Unlocks Web Audio API on iOS Safari and Android Chrome on the very first user gesture.
 */
function createAudioUnlocker() {
  let unlocked = false;

  function unlock() {
    if (unlocked || !festiveAudio.enabled) return;
    try {
      const ctx = festiveAudio._ensureContext();
      if (!ctx) return;

      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      festiveAudio.startCarol();
      unlocked = true;
      cleanup();
    } catch {
      // Ignore unlock failures on restricted browsers
    }
  }

  function cleanup() {
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('touchstart', unlock, true);
    window.removeEventListener('touchend', unlock, true);
    window.removeEventListener('click', unlock, true);
  }

  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('touchstart', unlock, { capture: true, passive: true });
  window.addEventListener('touchend', unlock, { capture: true, passive: true });
  window.addEventListener('click', unlock, { capture: true, passive: true });

  return unlock;
}

function getRecipientFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('to');
  if (!raw) return '';
  return raw.trim().slice(0, 40);
}

function copyTextFallback(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

function init() {
  const unlockAudio = createAudioUnlocker();
  const recipientParam = getRecipientFromUrl();
  let activeDisplayName = recipientParam || 'bạn';

  const container = document.getElementById('canvas-container');
  const sceneApi = setupScene(container);
  const { scene, camera, renderer, controls, composer } = sceneApi;

  // --- Shared Diorama Group (keeps feet, beacons, rings & props locked together during bobbing) ---
  const dioramaGroup = new THREE.Group();
  dioramaGroup.name = 'ChristmasDiorama';
  scene.add(dioramaGroup);

  const island = createIsland();
  const tree = createTree();
  tree.initPuzzleMode(); // Start with bare trunk + 6 glowing ghost slots!

  const giftsApi = createGifts(island.getSnowSurfaceY);
  const puzzlePieces = createPuzzlePieces(island.getSnowSurfaceY);
  const snow = createSnow(scene);
  const fireworks = createFireworks(scene, festiveAudio, camera);

  const character = createCharacter('boy', {
    onStep: () => festiveAudio.playStep(),
  });

  dioramaGroup.add(island.group, tree.group, giftsApi.group, puzzlePieces.group, character.group);

  // Build obstacle list for smooth collision sliding
  const dynamicGiftObstacles = giftsApi.gifts.map((g) => ({
    gift: g,
    ob: { x: g.position.x, z: g.position.z, r: 0.5 },
  }));
  const allObstacles = [
    { x: 0, z: 0, r: 1.15 }, // central tree trunk
    ...island.obstacles,
    ...puzzlePieces.pedestalObstacles,
    ...dynamicGiftObstacles.map((d) => d.ob),
  ];

  const characterController = createCharacterController({
    character,
    camera,
    parentGroup: dioramaGroup,
    getSnowSurfaceY: island.getSnowSurfaceY,
    obstacles: allObstacles,
  });

  const joystickEl = document.getElementById('virtual-joystick');
  const joystickKnob = document.getElementById('joystick-knob');
  characterController.bindJoystick(joystickEl, joystickKnob);

  sceneApi.onResizeSubscribe(() => {
    snow.updateDensityForViewport();
  });

  // --- Collect DOM Elements ---
  const metaThemeColor = document.getElementById('meta-theme-color');
  const hudTop = document.getElementById('hud-top');
  const controlsBar = document.getElementById('controls-bar');
  const giftProgress = document.getElementById('gift-progress');
  const giftCountEl = document.getElementById('gift-count');
  const toastEl = document.getElementById('toast');

  const btnTheme = document.getElementById('btn-theme');
  const btnSnow = document.getElementById('btn-snow');
  const btnAudio = document.getElementById('btn-audio');
  const btnShare = document.getElementById('btn-share');

  // Wish Modal
  const wishModal = document.getElementById('wish-modal');
  const wishBackdrop = document.getElementById('wish-backdrop');
  const wishChip = document.getElementById('wish-chip');
  const wishTitle = document.getElementById('wish-title');
  const wishMessage = document.getElementById('wish-message');
  const wishCloseX = document.getElementById('wish-close-x');
  const wishCloseBtn = document.getElementById('wish-close-btn');

  // Share Modal
  const shareModal = document.getElementById('share-modal');
  const shareBackdrop = document.getElementById('share-backdrop');
  const recipientInput = document.getElementById('recipient-input');
  const shareUrlPreview = document.getElementById('share-url-preview');
  const btnCopyLink = document.getElementById('btn-copy-link');
  const shareCloseX = document.getElementById('share-close-x');
  const shareCloseBtn = document.getElementById('share-close-btn');

  // --- Toast ---
  let toastTimer = null;
  function showToast(text, ms = 3400) {
    toastEl.textContent = stripEmoji(text);
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), ms);
  }

  // --- Game Manager ---
  const gameManager = createGameManager({
    sceneApi,
    tree,
    character,
    controller: characterController,
    puzzlePieces,
    fireworks,
    snow,
    audio: festiveAudio,
    initialRecipientName: recipientParam,
    onPlayerNameChange: (name) => {
      activeDisplayName = name || 'bạn';
    },
    showToast,
    dom: {
      hudTop,
      controlsBar,
      joystickEl,
      puzzleProgressPill: document.getElementById('puzzle-progress'),
      puzzleCountEl: document.getElementById('puzzle-count'),
      puzzleDotsEl: document.getElementById('puzzle-dots'),
      btnGuide: document.getElementById('btn-guide'),
      btnHelp: document.getElementById('btn-help'),
      btnOpenQuiz: document.getElementById('btn-open-quiz'),
      charSelectModal: document.getElementById('char-select-modal'),
      charPreviewCanvas: document.getElementById('char-preview-canvas'),
      charTagline: document.getElementById('char-tagline'),
      genderBtnBoy: document.getElementById('btn-gender-boy'),
      genderBtnGirl: document.getElementById('btn-gender-girl'),
      playerNameInput: document.getElementById('player-name-input'),
      btnStartGame: document.getElementById('btn-start-game'),
      tutorialModal: document.getElementById('tutorial-modal'),
      tutorialBackdrop: document.getElementById('tutorial-backdrop'),
      tutorialCloseX: document.getElementById('tutorial-close-x'),
      btnCloseTutorial: document.getElementById('btn-close-tutorial'),
      quizModal: document.getElementById('quiz-modal'),
      quizBackdrop: document.getElementById('quiz-backdrop'),
      quizCard: document.getElementById('quiz-card'),
      quizCloseX: document.getElementById('quiz-close-x'),
      quizChip: document.getElementById('quiz-chip'),
      quizQuestion: document.getElementById('quiz-question'),
      quizOptions: document.getElementById('quiz-options'),
      quizFeedback: document.getElementById('quiz-feedback'),
      victoryModal: document.getElementById('victory-modal'),
      victoryTitle: document.getElementById('victory-title'),
      victoryMessage: document.getElementById('victory-message'),
      victoryBanner: document.getElementById('victory-banner'),
      victoryBannerText: document.getElementById('victory-banner-text'),
      btnGotoWheel: document.getElementById('btn-goto-wheel'),
      btnEnterFreeRoam: document.getElementById('btn-enter-free-roam'),
      btnOpenWheel: document.getElementById('btn-open-wheel'),
      wheelModal: document.getElementById('wheel-modal'),
      wheelBackdrop: document.getElementById('wheel-backdrop'),
      wheelCloseX: document.getElementById('wheel-close-x'),
      wheelPointer: document.getElementById('wheel-pointer'),
      prizeWheelCanvas: document.getElementById('prize-wheel-canvas'),
      wheelStatusMsg: document.getElementById('wheel-status-msg'),
      btnSpinWheel: document.getElementById('btn-spin-wheel'),
      wheelResult: document.getElementById('wheel-result'),
      wheelResultKicker: document.getElementById('wheel-result-kicker'),
      wheelResultTitle: document.getElementById('wheel-result-title'),
      wheelResultDesc: document.getElementById('wheel-result-desc'),
      wheelClaimForm: document.getElementById('wheel-claim-form'),
      claimNameInput: document.getElementById('claim-name-input'),
      claimError: document.getElementById('claim-error'),
      btnClaimPrize: document.getElementById('btn-claim-prize'),
      wheelClaimedBox: document.getElementById('wheel-claimed-box'),
      claimedPlayerName: document.getElementById('claimed-player-name'),
      btnWheelFreeRoam: document.getElementById('btn-wheel-free-roam'),
    },
  });

  // --- Opened Gifts Tracker (Phase 1) ---
  const openedGiftIds = new Set();
  const totalGifts = giftsApi.gifts.length;

  function markGiftOpened(id) {
    if (openedGiftIds.has(id)) return;
    openedGiftIds.add(id);
    giftCountEl.textContent = `${openedGiftIds.size}/${totalGifts}`;
    giftProgress.classList.remove('bump');
    void giftProgress.offsetWidth;
    giftProgress.classList.add('bump');
  }

  // --- Wish Modal ---
  function openWishModal(giftData) {
    wishChip.textContent = giftData.label || 'Hộp quà bí mật';
    wishTitle.textContent = stripEmoji(giftData.title || 'Lời chúc Giáng sinh');
    wishMessage.textContent = (giftData.message || '').replaceAll('{name}', activeDisplayName);
    wishModal.classList.remove('hidden');
  }

  function closeWishModal() {
    wishModal.classList.add('hidden');
  }

  wishBackdrop.addEventListener('click', closeWishModal);
  wishCloseX.addEventListener('click', closeWishModal);
  wishCloseBtn.addEventListener('click', closeWishModal);

  // --- Share Modal ---
  function buildShareUrl(name) {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    const trimmed = name.trim();
    if (trimmed) url.searchParams.set('to', trimmed);
    return url.toString();
  }

  function updateSharePreview() {
    shareUrlPreview.textContent = buildShareUrl(recipientInput.value);
  }

  function openShareModal() {
    closeWishModal();
    recipientInput.value = activeDisplayName !== 'bạn' ? activeDisplayName : recipientParam;
    updateSharePreview();
    btnCopyLink.textContent = 'Sao chép liên kết';
    shareModal.classList.remove('hidden');
  }

  function closeShareModal() {
    shareModal.classList.add('hidden');
  }

  recipientInput.addEventListener('input', updateSharePreview);
  shareBackdrop.addEventListener('click', closeShareModal);
  shareCloseX.addEventListener('click', closeShareModal);
  shareCloseBtn.addEventListener('click', closeShareModal);

  btnCopyLink.addEventListener('click', async () => {
    const url = buildShareUrl(recipientInput.value);
    let copied = false;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        copied = copyTextFallback(url);
      }
    } else {
      copied = copyTextFallback(url);
    }

    btnCopyLink.textContent = copied
      ? 'Đã sao chép'
      : 'Không sao chép được — hãy chọn và copy thủ công';
    window.setTimeout(() => {
      btnCopyLink.textContent = 'Sao chép liên kết';
    }, 2200);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!gameManager.handleEscape()) {
        closeWishModal();
        closeShareModal();
      }
    }
  });

  // --- Unified Interactions ---
  setupInteractions({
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
    audio: festiveAudio,
    onFirstGesture: unlockAudio,
    onGiftOpen: (giftData) => {
      markGiftOpened(giftData.id);
      openWishModal(giftData);
    },
    onTrollDodge: (toastText) => {
      showToast(toastText);
    },
  });

  // --- Bottom Controls ---
  btnTheme.addEventListener('click', () => {
    unlockAudio();
    const nextMode = sceneApi.getTheme() === 'night' ? 'pastelDay' : 'night';
    const isDay = nextMode === 'pastelDay';

    sceneApi.setTheme(nextMode, (themeObj, duration) => {
      tree.tweenThemeLights(themeObj, duration);
    });

    document.documentElement.setAttribute('data-theme', nextMode);
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', isDay ? '#dbeafe' : '#0f172a');
    }

    btnTheme.setAttribute('aria-pressed', String(isDay));
    const label = isDay ? 'Chuyển sang ban đêm' : 'Chuyển sang ban ngày';
    btnTheme.dataset.tip = label;
    btnTheme.setAttribute('aria-label', label);
  });

  btnSnow.addEventListener('click', () => {
    unlockAudio();
    snow.triggerBlizzard();
    festiveAudio.playSnowShake();
    btnSnow.classList.add('active');
    window.setTimeout(() => btnSnow.classList.remove('active'), 1800);
  });

  btnAudio.addEventListener('click', () => {
    const enabled = festiveAudio.toggle();
    if (enabled) unlockAudio();
    btnAudio.setAttribute('aria-pressed', String(enabled));
    const label = enabled ? 'Tắt âm thanh' : 'Bật âm thanh';
    btnAudio.dataset.tip = label;
    btnAudio.setAttribute('aria-label', label);
  });

  btnShare.addEventListener('click', () => {
    unlockAudio();
    openShareModal();
  });

  // --- Render Loop ---
  const clock = new THREE.Clock();
  const followTarget = new THREE.Vector3();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    // Gentle floating island bob (everything inside dioramaGroup moves together => zero foot sliding)
    dioramaGroup.position.y = Math.sin(elapsed * 1.1) * 0.04;

    // Keep gift collision circles synced (follows troll gift after it dodges!)
    for (let i = 0; i < dynamicGiftObstacles.length; i++) {
      const entry = dynamicGiftObstacles[i];
      entry.ob.x = entry.gift.position.x;
      entry.ob.z = entry.gift.position.z;
    }

    island.update(elapsed);
    tree.update(dt, elapsed);
    giftsApi.update(elapsed);
    puzzlePieces.update(elapsed);
    characterController.update(dt, elapsed);
    gameManager.update();
    snow.update(dt, elapsed);
    fireworks.update(dt);

    // Third-person smooth camera tracking during active movement
    if (gameManager.canMove() || gameManager.getState() === 'ASSEMBLING') {
      followTarget.copy(character.group.position);
      followTarget.y += dioramaGroup.position.y + 0.95;
      sceneApi.updateFollowTarget(followTarget, dt);
    }

    controls.update();
    composer.render();
  }

  animate();
}

init();
