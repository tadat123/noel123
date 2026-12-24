# Project Plan: Cute 3D Interactive Christmas Tree (Three.js + GSAP)

## 1. Objective & Art Direction
Build a charming, interactive 3D Christmas diorama web app in **Soft 3D / Claymorphism** style using **Vite + Vanilla Three.js + GSAP**.
- **Aesthetic:** Chubby rounded proportions, matte clay-like materials (`roughness: 0.65–0.75`) contrasted with glossy ornaments (`roughness: 0.15–0.25`) and warm glowing lights.
- **Zero external media dependencies:** Use only procedural geometries (`three` + `three/addons`) and the pre-built modules inside `src/assets/` (`palette.js`, `wishes.json`, `textures.js`, `audio.js`).

## 2. Tech Stack & Imports
- `vite`, `three` (r165+), `gsap`
- Standard addon paths:
  - `three/addons/controls/OrbitControls.js`
  - `three/addons/geometries/RoundedBoxGeometry.js`
  - `three/addons/postprocessing/EffectComposer.js`
  - `three/addons/postprocessing/RenderPass.js`
  - `three/addons/postprocessing/UnrealBloomPass.js`
  - `three/addons/postprocessing/OutputPass.js`

## 3. 3D Asset Blueprints (Exact Proportions)

### A. Snow Island (`createIsland.js`)
- Floating snow mound: Squashed `SphereGeometry(4.6, 48, 32)` scaled `(1, 0.28, 1)` positioned at `y = -0.75`, with a subtle darker icy/wood rim underneath.
- Props: 2–3 decorative chubby candy canes (`TubeGeometry` with hook curve + `createCandyCaneTexture()`) and a tiny smiling snowman (2 stacked spheres, orange cone nose, coal eyes) tucked to the side at `(-2.6, 0.3, 1.1)`.

### B. Claymorphism Christmas Tree (`createTree.js`)
- Wrap entire tree in `treeGroup` at `(0, 0, 0)`.
- **Trunk:** `CylinderGeometry(0.32, 0.44, 0.9, 24)`, brown matte clay.
- **5 Layered Tiers:** Each tier is its own `THREE.Group` (`tiers[0..4]`) so GSAP can twist/bounce them with stagger.
  - Shape each tier with a custom rounded `LatheGeometry` profile (bell/cone shape with a puffy rounded bottom rim) so edges never look sharp.
  - Slightly alternate tilt (`rotation.z` between `-0.03` and `0.03`) for playful charm.
  - Bottom to top radii: `1.95, 1.62, 1.30, 0.96, 0.62`.
- **Expressive Face (`faceGroup` attached to Tier 1/2 front `+Z`):**
  - 2 glossy black eyes (`SphereGeometry(0.11)`) + tiny white highlight dots (`SphereGeometry(0.035)`).
  - 2 flat rosy cheeks (`SphereGeometry(0.14)` scaled `(1.3, 0.65, 0.35)`).
  - Cute smile arc (`TorusGeometry(0.15, 0.032, 12, 24, Math.PI)` rotated `Math.PI` on Z).
  - Blinking loop every 3–5 seconds (`scale.y: 0.1`, `duration: 0.08`, `yoyo: true`, `repeat: 1`).
  - Subtle eye pupils/face tracking toward mouse cursor.
- **Decorations (parented to each tier):**
  - Glossy ornaments (`SphereGeometry(0.13)`) in festive palette distributed around tier perimeters.
  - Spiral warm fairy lights (emissive spheres with `emissiveIntensity: 2.2` to trigger subtle bloom).
- **Top Star (`starGroup`):**
  - 5-pointed rounded star using `ExtrudeGeometry` with `bevelEnabled: true`, warm golden-yellow emissive material + subtle `PointLight`.

### C. Interactive Gift Boxes (`createGifts.js`)
- Load definitions from `src/assets/wishes.json` (6 gifts) and arrange them neatly around the front/sides of the tree on the snow mound.
- Each gift is a `THREE.Group` with `userData = { type: 'gift', id, isOpen: false, isTroll, dodged: false }`:
  - `baseMesh`: `RoundedBoxGeometry(w, h, d, 4, 0.08)` using procedural pattern textures from `src/assets/textures.js`.
  - Crossed ribbons (`RoundedBoxGeometry` strips) wrapping base and lid.
  - `lidPivot`: A `THREE.Group` placed strictly at the **back-top edge** (`y = h/2, z = -d/2`) so animating `lidPivot.rotation.x` to `-1.85` swings the lid open cleanly.
  - `bowGroup` on top of the lid: 2 tilted `TorusGeometry` loops + 1 center knot sphere.
  - `surpriseGroup` hidden inside (`scale: 0.001`), built procedurally per `surpriseType` (`snowman`, `candy`, `bell`, `bear`, `heart`, `star`) + 3D confetti burst particles on open.
- Idle animation: gentle staggered wobble (`rotation.z`) inviting clicks.

### D. Interactive Snow (`createSnow.js`)
- `THREE.InstancedMesh` of 400 soft low-poly spheres (`IcosahedronGeometry(0.055, 1)`).
- Each snowflake falls with sinusoidal X/Z drift.
- Mouse horizontal velocity adds gentle wind drift.
- Expose `triggerBlizzard()` method that GSAP-tweens a `windStrength` uniform/variable up for 2 seconds and decays smoothly.

## 4. GSAP Animations & Interactions (`interactions.js`)
1. **Intro Sequence (`playIntro`):**
   - Tiers drop in & squash-stretch (`scale`, `position.y`, `ease: "elastic.out(1, 0.48)"`, `stagger: 0.12`).
   - Ornaments pop in (`scale: 0 -> 1`, `ease: "back.out(2)"`, `stagger: 0.025`).
   - Star spirals down onto the peak and illuminates lights.
   - Gifts bounce up around the base.
2. **Click Tree:**
   - Guard against overlapping clicks (`isAnimating` flag or `gsap.killTweensOf`).
   - Tree squashes down (`scale.set(1.12, 0.85, 1.12)`) then springs up while tiers twist out-of-phase (`stagger: 0.06`).
   - Eyes curve into happy squint briefly, play `audio.playTreeBounce()`, and shed a mini burst of snow puffs.
3. **Click Gift:**
   - **Normal Gift:** Lid snaps open (`ease: "back.out(1.7)"`), surprise pops up and floats/rotates, confetti explodes, play `audio.playGiftOpen()`, show glassmorphism wish card modal (replace `{name}` with URL param `?to=...`, fallback `"bạn"`).
   - **Troll Gift (`isTroll: true` & `!dodged`):** First click plays `audio.playBoing()`, hops in a parabolic arc to a nearby empty spot on the mound, and shows a playful toast ("Ối, hộp này biết chạy! Bấm lại xem bắt được không!"). Second click opens normally.
4. **Day / Night Mode Toggle:**
   - Smoothly GSAP-tween background color, fog, `HemisphereLight`, `DirectionalLight`, `UnrealBloomPass.strength`, and fairy light `emissiveIntensity` between `PALETTE.night` and `PALETTE.pastelDay`.

## 5. UI Overlay (`index.html` + `main.css`)
- Clean Vietnamese UI, minimal glassmorphism pills at bottom center:
  - Button: `🌙 Đêm / ☀️ Pastel` (Toggle lighting theme)
  - Button: `❄️ Lắc tuyết` (Trigger blizzard)
  - Button: `🔊 Âm thanh` (Toggle Web Audio, muted or auto-unlocked on first user click)
  - Button: `🎁 Tạo link tặng bạn` (Opens small input to generate `?to=TenBan` shareable URL & copy to clipboard)
- Top-left subtle hint badge: `"Chạm vào cây thông hoặc mở hộp quà 🎄"` (fades softly after interaction).
- Gift Wish Modal: Centered floating card with gift title, personalized wish, and close button.

## 6. Execution Phases & Verification
- **Phase 1:** Scaffold Vite project, install `three` and `gsap`, verify `src/assets/*` imports cleanly.
- **Phase 2:** Build `setupScene.js`, `createIsland.js`, and `createTree.js` with clay materials and lighting.
- **Phase 3:** Build `createGifts.js` (hinged lids + surprises) and `createSnow.js` (`InstancedMesh`).
- **Phase 4:** Implement `interactions.js` (GSAP Intro, Raycaster hover cursor, tree dance, gift open, troll dodge, day/night tween).
- **Phase 5:** Polish UI overlay, `?to=` URL personalization, responsive resize, and Bloom tuning (`threshold: 0.85` so white snow never blows out).
- **Verification:** Run `npm run build` to ensure zero bundling errors and check console for zero Three.js warnings.