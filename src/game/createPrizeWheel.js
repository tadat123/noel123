import gsap from 'gsap';
import {
  getSpinStatus,
  spinWheelRemote,
  claimPrizeRemote,
} from '../services/spinService.js';

export const PRIZES = [
  {
    id: 'cake',
    label: 'Bánh',
    color: '#C2362B',
    textColor: '#FBF5E9',
    desc: 'Một phần bánh ngọt cho buổi tối Giáng sinh.',
  },
  {
    id: 'candy',
    label: 'Kẹo',
    color: '#FBF5E9',
    textColor: '#2A1F17',
    desc: 'Một túi kẹo nhỏ, đủ ngọt cho cả mùa đông.',
  },
  {
    id: 'milk',
    label: 'Sữa',
    color: '#2F5D46',
    textColor: '#FBF5E9',
    desc: 'Một hộp sữa ấm cho ngày trời lạnh.',
  },
  {
    id: 'soda',
    label: 'Nước ngọt',
    color: '#C2362B',
    textColor: '#FBF5E9',
    desc: 'Một lon nước ngọt để cụng ly mừng lễ.',
  },
  {
    id: 'keychain',
    label: 'Móc khóa',
    color: '#FBF5E9',
    textColor: '#2A1F17',
    desc: 'Một chiếc móc khóa nhỏ để mang theo bên mình.',
  },
  {
    id: 'hug',
    label: '1 cái ôm',
    color: '#2F5D46',
    textColor: '#FBF5E9',
    desc: 'Một cái ôm thật chặt. Đổi được bất cứ lúc nào.',
  },
];

/**
 * Computes target rotation angle (degrees) so slice `winIndex` lands cleanly
 * under the fixed top 12-o'clock pointer (270° in Canvas coordinates).
 */
export function computeWinningAngleDeg(currentAngleDeg, winIndex, jitterDeg = 0, fullTurns = 5) {
  const sliceCount = PRIZES.length;
  const sliceSpan = 360 / sliceCount; // 60°
  const sliceCenterDeg = winIndex * sliceSpan + sliceSpan / 2;
  const desiredMod = (((270 - sliceCenterDeg + jitterDeg) % 360) + 360) % 360;
  const curMod = ((currentAngleDeg % 360) + 360) % 360;
  const deltaMod = (desiredMod - curMod + 360) % 360;
  return currentAngleDeg + fullTurns * 360 + deltaMod;
}

/**
 * Interactive Retina Canvas 2D Prize Spin Wheel backed by Supabase RPC:
 * - Strictly 1 spin per IP address (server-selected prize).
 * - Mandatory player name entry required to claim the prize.
 */
export function createPrizeWheel({
  canvasEl,
  pointerEl,
  spinBtnEl,
  statusMsgEl,
  resultBoxEl,
  resultKickerEl,
  resultTitleEl,
  resultDescEl,
  claimFormEl,
  claimNameInputEl,
  claimErrorEl,
  claimBtnEl,
  claimedBoxEl,
  claimedNameEl,
  audio,
  getRawPlayerName,
  onNameClaimed,
  onPrizeWon,
  showToast,
}) {
  const LOGICAL_SIZE = 340;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvasEl.width = LOGICAL_SIZE * dpr;
  canvasEl.height = LOGICAL_SIZE * dpr;

  const ctx = canvasEl.getContext('2d');
  ctx.scale(dpr, dpr);

  function drawWheel() {
    const cx = LOGICAL_SIZE / 2;
    const cy = LOGICAL_SIZE / 2;
    const outerR = LOGICAL_SIZE / 2 - 4;
    const sliceR = outerR - 12;
    const sliceAngle = (Math.PI * 2) / PRIZES.length;

    ctx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Outer ink ring
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = '#2A1F17';
    ctx.fill();

    // 6 alternating printed slices
    PRIZES.forEach((prize, i) => {
      const startA = i * sliceAngle;
      const endA = startA + sliceAngle;
      const midA = startA + sliceAngle / 2;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, sliceR, startA, endA);
      ctx.closePath();
      ctx.fillStyle = prize.color;
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2A1F17';
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(midA);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 18px "Fraunces", Georgia, serif';
      ctx.fillStyle = prize.textColor;
      ctx.fillText(prize.label, sliceR * 0.6, 0);
      ctx.restore();
    });

    // 12 gold brass pegs along outer rim
    for (let p = 0; p < 12; p++) {
      const a = (p / 12) * Math.PI * 2;
      const px = cx + Math.cos(a) * (outerR - 6);
      const py = cy + Math.sin(a) * (outerR - 6);

      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#D9A441';
      ctx.fill();
    }

    // Center cream hub with ink stroke and gold pin
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#FBF5E9';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#2A1F17';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#D9A441';
    ctx.fill();
  }

  drawWheel();
  if (document.fonts && document.fonts.load) {
    document.fonts.load('600 18px "Fraunces"').then(drawWheel).catch(() => {});
  }

  const wheelState = { angleDeg: 0 };
  let isSpinning = false;
  let isClaiming = false;
  let lastPegIdx = Math.floor((wheelState.angleDeg + 90) / 60);
  let activeTween = null;

  function findPrizeIndex(prizeId) {
    const idx = PRIZES.findIndex((p) => p.id === prizeId);
    return idx >= 0 ? idx : 0;
  }

  function snapToPrize(prizeId) {
    const idx = findPrizeIndex(prizeId);
    wheelState.angleDeg = computeWinningAngleDeg(0, idx, 0, 0);
    lastPegIdx = Math.floor((wheelState.angleDeg + 90) / 60);
    canvasEl.style.transform = `rotate(${wheelState.angleDeg.toFixed(2)}deg)`;
  }

  function setStatus(text, isError = false) {
    if (!statusMsgEl) return;
    if (!text) {
      statusMsgEl.textContent = '';
      statusMsgEl.className = 'wheel-status hidden';
      return;
    }
    statusMsgEl.textContent = text;
    statusMsgEl.className = isError ? 'wheel-status is-error' : 'wheel-status';
  }

  function setClaimError(text) {
    if (!claimErrorEl) return;
    if (!text) {
      claimErrorEl.textContent = '';
      claimErrorEl.classList.add('hidden');
      return;
    }
    claimErrorEl.textContent = text;
    claimErrorEl.classList.remove('hidden');
  }

  function kickPointer() {
    if (!pointerEl) return;
    pointerEl.classList.remove('tick');
    void pointerEl.offsetWidth;
    pointerEl.classList.add('tick');
  }

  function renderOutcome(record, { alreadySpunNotice = false } = {}) {
    const prize = PRIZES[findPrizeIndex(record.prize_id)];

    // Permanently hide spin button once this IP has used its 1 spin
    if (spinBtnEl) {
      spinBtnEl.classList.add('hidden');
      spinBtnEl.disabled = true;
    }

    if (resultTitleEl) resultTitleEl.textContent = prize.label;
    if (resultDescEl) resultDescEl.textContent = prize.desc;

    if (record.is_claimed) {
      if (resultKickerEl) {
        resultKickerEl.textContent = alreadySpunNotice
          ? 'Lượt quay của IP này đã dùng'
          : 'Đã ghi nhận phần quà';
      }
      claimFormEl?.classList.add('hidden');
      claimedBoxEl?.classList.remove('hidden');
      if (claimedNameEl) claimedNameEl.textContent = record.player_name || '';
      setClaimError('');
    } else {
      if (resultKickerEl) {
        resultKickerEl.textContent = alreadySpunNotice
          ? 'IP này đã quay — chưa xác nhận tên'
          : 'Quay thành công — điền tên để nhận quà';
      }
      claimedBoxEl?.classList.add('hidden');
      claimFormEl?.classList.remove('hidden');
      setClaimError('');
      if (claimBtnEl) {
        claimBtnEl.disabled = false;
        claimBtnEl.textContent = 'Nhận quà';
      }
      if (claimNameInputEl && claimNameInputEl.value.trim() === '') {
        const raw = typeof getRawPlayerName === 'function' ? getRawPlayerName() : '';
        if (raw) claimNameInputEl.value = raw;
      }
    }

    if (resultBoxEl) {
      resultBoxEl.classList.remove('hidden');
      resultBoxEl.classList.remove('pop');
      void resultBoxEl.offsetWidth;
      resultBoxEl.classList.add('pop');
    }
  }

  async function prepareModal() {
    if (isSpinning) return;

    setStatus('Đang kiểm tra lượt quay…', false);
    if (spinBtnEl) {
      spinBtnEl.classList.remove('hidden');
      spinBtnEl.disabled = true;
      spinBtnEl.textContent = 'Quay';
    }
    resultBoxEl?.classList.add('hidden');

    try {
      const status = await getSpinStatus();
      setStatus('');
      if (status && status.has_spun) {
        snapToPrize(status.prize_id);
        renderOutcome(status, { alreadySpunNotice: true });
      } else if (spinBtnEl) {
        spinBtnEl.classList.remove('hidden');
        spinBtnEl.disabled = false;
        spinBtnEl.textContent = 'Quay';
      }
    } catch (err) {
      setStatus(err.message || 'Không kiểm tra được lượt quay.', true);
      if (spinBtnEl) {
        spinBtnEl.classList.remove('hidden');
        spinBtnEl.disabled = false;
        spinBtnEl.textContent = 'Quay';
      }
    }
  }

  async function spin() {
    if (isSpinning) return;
    isSpinning = true;

    setStatus('');
    if (spinBtnEl) {
      spinBtnEl.disabled = true;
      spinBtnEl.textContent = 'Đang lấy lượt…';
    }
    resultBoxEl?.classList.add('hidden');

    let res;
    try {
      res = await spinWheelRemote();
    } catch (err) {
      isSpinning = false;
      setStatus(err.message || 'Không kết nối được máy chủ nhận quà.', true);
      if (spinBtnEl) {
        spinBtnEl.classList.remove('hidden');
        spinBtnEl.disabled = false;
        spinBtnEl.textContent = 'Quay';
      }
      return;
    }

    if (res.already_spun) {
      isSpinning = false;
      snapToPrize(res.prize_id);
      renderOutcome(res, { alreadySpunNotice: true });
      showToast?.('Địa chỉ IP này đã sử dụng lượt quay rồi.');
      return;
    }

    if (spinBtnEl) {
      spinBtnEl.textContent = 'Đang quay…';
    }

    const winIdx = findPrizeIndex(res.prize_id);
    const winningPrize = PRIZES[winIdx];
    const jitterDeg = (Math.random() - 0.5) * 32;
    const fullTurns = 5 + Math.floor(Math.random() * 2);
    const targetAngleDeg = computeWinningAngleDeg(
      wheelState.angleDeg,
      winIdx,
      jitterDeg,
      fullTurns
    );

    if (activeTween) activeTween.kill();

    activeTween = gsap.to(wheelState, {
      angleDeg: targetAngleDeg,
      duration: 4.6,
      ease: 'power4.out',
      onUpdate: () => {
        canvasEl.style.transform = `rotate(${wheelState.angleDeg.toFixed(2)}deg)`;
        const pegIdx = Math.floor((wheelState.angleDeg + 90) / 60);
        if (pegIdx !== lastPegIdx) {
          lastPegIdx = pegIdx;
          if (audio && typeof audio.playWheelTick === 'function') {
            audio.playWheelTick();
          }
          kickPointer();
        }
      },
      onComplete: () => {
        activeTween = null;
        isSpinning = false;

        if (audio && typeof audio.playPrizeWin === 'function') {
          audio.playPrizeWin();
        }

        renderOutcome(res, { alreadySpunNotice: false });

        if (!res.is_claimed && claimNameInputEl && claimNameInputEl.value.trim() === '') {
          claimNameInputEl.focus();
        }

        if (typeof onPrizeWon === 'function') {
          onPrizeWon(winningPrize);
        }
      },
    });
  }

  async function submitClaim() {
    if (isClaiming) return;
    const name = (claimNameInputEl?.value || '').trim();

    if (!name) {
      setClaimError('Vui lòng nhập tên của bạn để nhận quà.');
      if (claimFormEl) {
        claimFormEl.classList.remove('shake');
        void claimFormEl.offsetWidth;
        claimFormEl.classList.add('shake');
      }
      audio?.playWrong?.();
      claimNameInputEl?.focus();
      return;
    }

    isClaiming = true;
    setClaimError('');
    if (claimBtnEl) {
      claimBtnEl.disabled = true;
      claimBtnEl.textContent = 'Đang lưu…';
    }

    try {
      const res = await claimPrizeRemote(name);
      audio?.playGiftOpen?.();
      onNameClaimed?.(res.player_name);
      renderOutcome(res, { alreadySpunNotice: false });
      showToast?.(`Đã ghi nhận quà cho ${res.player_name}.`);
    } catch (err) {
      setClaimError(err.message || 'Không lưu được tên. Vui lòng thử lại.');
      if (claimBtnEl) {
        claimBtnEl.disabled = false;
        claimBtnEl.textContent = 'Nhận quà';
      }
    } finally {
      isClaiming = false;
    }
  }

  const onClaimKeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitClaim();
    }
  };

  if (spinBtnEl) spinBtnEl.addEventListener('click', spin);
  if (claimBtnEl) claimBtnEl.addEventListener('click', submitClaim);
  if (claimNameInputEl) claimNameInputEl.addEventListener('keydown', onClaimKeydown);

  return {
    prepareModal,
    spin,
    isSpinning: () => isSpinning,
    dispose: () => {
      if (activeTween) activeTween.kill();
      if (spinBtnEl) spinBtnEl.removeEventListener('click', spin);
      if (claimBtnEl) claimBtnEl.removeEventListener('click', submitClaim);
      if (claimNameInputEl) claimNameInputEl.removeEventListener('keydown', onClaimKeydown);
    },
  };
}
