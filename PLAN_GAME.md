# Phase 2 Plan: Character Adventure & 6-Piece Christmas Tree Puzzle

## 1. Goal & Compatibility
Upgrade the existing Three.js + GSAP Christmas diorama into a playable 3D treasure-hunt mini-game while keeping all Phase 1 features intact (Claymorphism aesthetic, Day/Night mode, interactive snow, Web Audio, and the 6 gift boxes).
- **Zero external 3D models/audio:** Build both playable characters and the 6 collectible tree pieces procedurally using `src/assets/characterConfig.js` and `src/assets/quizData.json`.

## 2. New Project Files to Add
- `src/assets/characterConfig.js` (provided) — Proportions & colors for Male & Female characters.
- `src/assets/quizData.json` (provided) — 6 tree pieces, island spawn coords, quiz questions, hints.
- `src/game/createCharacter.js` — Procedural Chibi Claymorphism builder for `'boy'` and `'girl'` with articulated `headGroup`, `leftArm`, `rightArm`, `leftLeg`, `rightLeg`, plus `updateAnimation(dt, speed)` and `playCelebrate()`.
- `src/game/characterController.js` — Movement system supporting Desktop (`WASD` / Arrow keys) AND Mobile/Desktop (`Tap-to-Move` on snow surface with glowing ground ring marker + optional mobile virtual joystick). Keeps character clamped inside the snow island radius and smoothly rotates toward movement direction.
- `src/game/createPuzzlePieces.js` — Spawns 6 glowing, bobbing collectible tree pieces around the expanded island with vertical light beacons (`CylinderGeometry` additive translucent beam) + ground glow rings. Also builds 6 translucent ghost/wireframe slot indicators on the central tree trunk.
- `src/game/gameManager.js` — State machine: `SELECT_CHARACTER` -> `TUTORIAL` -> `PLAYING` -> `QUIZ_MODAL` -> `VICTORY` -> `FREE_ROAM`.

## 3. World & Tree Assembly Changes
- **Expanded Snow Island:** Increase snow mound radius from `4.6` to `8.2` (keep the tree & 6 gift boxes in the inner radius `r <= 3.0`, and place the 6 puzzle stations in the outer scenic ring `r = 4.5` to `6.8` with small props like candy canes, mini snowmen, glowing lanterns, and snow boulders).
- **Tree Piece-by-Piece Assembly:**
  - Initially, only the tree trunk is solid; all 5 foliage tiers (`tier-1`..`tier-5`) and the top star (`star`) start hidden (`visible = false`) and replaced by subtle translucent glowing ghost silhouettes on the tree so players see their progress visually.
  - When a player answers a piece's quiz correctly:
    1. Trigger `character.playCelebrate()` and `festiveAudio.playGiftOpen()`.
    2. GSAP animates the collected piece flying in a high parabolic arc from the pickup spot to its exact target slot on the central tree.
    3. Reveal the real solid tier (with its ornaments & lights) using elastic squash-stretch (`ease: "elastic.out(1, 0.45)"`) and burst 3D snow/confetti particles.
  - When `collectedCount === 6`:
    - Reveal the tree's expressive face, run a cinematic 360-degree GSAP camera celebration, turn on full fairy lights + confetti fountain, show Victory Card, and transition to `FREE_ROAM` where players can still walk around and open the 6 Phase 1 gift boxes.

## 4. Camera & Guidance System
- **Character Select Camera:** Close-up studio framing showing the currently selected 3D character rotating gently on a snowy pedestal (switch instantly with GSAP pop tween between Male and Female).
- **Gameplay Camera:** Smooth third-person follow camera (lerp toward `character.position + offset`) while still allowing subtle OrbitControls yaw/zoom adjustment. Automatically adjusts distance for vertical mobile screens (`aspect < 1`).
- **Direction Helper:** A floating mini arrow indicator orbiting near the character's feet (or HUD compass button **"Chỉ đường"**) that always points toward the nearest uncollected tree piece so nobody gets lost.

## 5. Onboarding Tutorial & Quiz UI (Vietnamese, Responsive)
- **Character Select Overlay:** Two cards (`👦 Bé Trai Noel` / `👧 Bé Gái Tuyết`), optional player name input, and primary CTA `"Bắt đầu tìm mảnh 🎄"`.
- **Interactive 3-Step Tutorial Modal** (shown once right after character selection, plus a `?` button in HUD to reopen anytime):
  - Step 1: Di chuyển nhân vật (shows keyboard icons on Desktop, tap-to-walk/joystick visual on Mobile).
  - Step 2: Đi theo cột sáng vàng để tìm 6 mảnh cây thông đang thất lạc.
  - Step 3: Tiến lại gần, bấm **"Mở thử thách"** và trả lời câu hỏi để ghép mảnh về cây thông.
- **HUD Top Bar:** Progress tracker `🎄 0 / 6 mảnh` (with 6 mini glowing dots), **"🧭 Chỉ đường"** button, and **`?` Hướng dẫn** button.
- **Proximity Action Button:** Floating pill button `"✨ Thu thập Mảnh X"` appears cleanly above bottom controls whenever the character walks within `1.6` units of an uncollected piece (or clicking/tapping the glowing piece directly when nearby).
- **Quiz Modal (`width: min(92vw, 460px)`):** Displays piece badge, question text, 4 tappable answer buttons (`min-height: 48px`), gentle shake + hint text on wrong answer (let user retry immediately), and green celebration banner on correct answer.

## 6. Audio Extensions
- Add `playStep()` (very soft snowy crunch/pop), `playWrong()` (gentle low comical wobble), and `playVictoryFanfare()` (merry 6-note Christmas chime melody) into `src/assets/audio.js` using Web Audio API.