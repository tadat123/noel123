import gsap from 'gsap';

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
 * Interactive Retina Canvas 2D Prize Spin Wheel with paper/ink print style,
 * GSAP deceleration, peg-click Web Audio ticks, and pointer bounce.
 */
export function createPrizeWheel({
  canvasEl,
  pointerEl,
  spinBtnEl,
  resultBoxEl,
  resultKickerEl,
  resultTitleEl,
  resultDescEl,
  audio,
  getPlayerName,
  onPrizeWon,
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
  let lastPegIdx = Math.floor((wheelState.angleDeg + 90) / 60);
  let activeTween = null;

  function kickPointer() {
    if (!pointerEl) return;
    pointerEl.classList.remove('tick');
    void pointerEl.offsetWidth;
    pointerEl.classList.add('tick');
  }

  function spin() {
    if (isSpinning) return;
    isSpinning = true;

    if (spinBtnEl) {
      spinBtnEl.disabled = true;
      spinBtnEl.textContent = 'Đang quay…';
    }
    if (resultBoxEl) {
      resultBoxEl.classList.add('hidden');
    }

    const winIdx = Math.floor(Math.random() * PRIZES.length);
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

        const name = (typeof getPlayerName === 'function' ? getPlayerName() : '') || 'bạn';
        if (resultKickerEl) {
          resultKickerEl.textContent = `Phần quà của ${name}`;
        }
        if (resultTitleEl) {
          resultTitleEl.textContent = winningPrize.label;
        }
        if (resultDescEl) resultDescEl.textContent = winningPrize.desc;
        if (resultBoxEl) {
          resultBoxEl.classList.remove('hidden');
          resultBoxEl.classList.remove('pop');
          void resultBoxEl.offsetWidth;
          resultBoxEl.classList.add('pop');
        }

        if (spinBtnEl) {
          spinBtnEl.disabled = false;
          spinBtnEl.textContent = 'Quay lần nữa';
        }

        if (typeof onPrizeWon === 'function') {
          onPrizeWon(winningPrize);
        }
      },
    });
  }

  if (spinBtnEl) {
    spinBtnEl.addEventListener('click', spin);
  }

  return {
    spin,
    isSpinning: () => isSpinning,
    resetButton: () => {
      if (!isSpinning && spinBtnEl) {
        spinBtnEl.disabled = false;
        spinBtnEl.textContent = 'Quay';
      }
    },
    dispose: () => {
      if (activeTween) activeTween.kill();
      if (spinBtnEl) spinBtnEl.removeEventListener('click', spin);
    },
  };
}
