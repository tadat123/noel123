import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import wishes from '../assets/wishes.json';
import { createGiftWrapTexture, createCandyCaneTexture } from '../assets/textures.js';
import { PALETTE } from '../assets/palette.js';

/**
 * Procedural 3D surprises hidden inside each of the 6 gift boxes.
 * Supports: 'star', 'snowman', 'bell', 'bear', 'heart', 'candy'.
 */
function createSurprise(type, sharedCandyTex) {
  const group = new THREE.Group();

  if (type === 'star') {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      const r = i % 2 === 0 ? 0.24 : 0.11;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 4,
    });
    geo.center();

    const mat = new THREE.MeshStandardMaterial({
      color: PALETTE.tree.star,
      emissive: 0xffb703,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.2,
    });
    group.add(new THREE.Mesh(geo, mat));
  } else if (type === 'snowman') {
    const snowMat = new THREE.MeshStandardMaterial({
      color: PALETTE.snow,
      roughness: 0.72,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), snowMat);
    body.position.y = -0.06;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 14), snowMat);
    head.position.y = 0.15;

    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.028, 10, 18),
      new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.65 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.06;

    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.025, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0xff8c42, roughness: 0.65 })
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.15, 0.14);

    const eyeMat = new THREE.MeshStandardMaterial({ color: PALETTE.tree.eye, roughness: 0.2 });
    const eyeGeo = new THREE.SphereGeometry(0.02, 10, 8);
    const eL = new THREE.Mesh(eyeGeo, eyeMat);
    eL.position.set(-0.045, 0.18, 0.105);
    const eR = new THREE.Mesh(eyeGeo, eyeMat);
    eR.position.set(0.045, 0.18, 0.105);

    group.add(body, head, scarf, nose, eL, eR);
  } else if (type === 'bell') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xd99b26,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.6,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
      goldMat
    );
    dome.position.y = 0.06;

    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.18, 20, 1, true), goldMat);
    skirt.material.side = THREE.DoubleSide;
    skirt.position.y = -0.05;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 10, 22), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.14;

    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), goldMat);
    clapper.position.y = -0.18;

    const bowMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 });
    const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.022, 8, 14), bowMat);
    bowL.position.set(-0.06, 0.22, 0);
    bowL.rotation.z = 0.4;
    const bowR = bowL.clone();
    bowR.position.x = 0.06;
    bowR.rotation.z = -0.4;

    group.add(dome, skirt, rim, clapper, bowL, bowR);
  } else if (type === 'bear') {
    const furMat = new THREE.MeshStandardMaterial({ color: 0xb07d52, roughness: 0.78 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf4e4d0, roughness: 0.76 });
    const darkMat = new THREE.MeshStandardMaterial({ color: PALETTE.tree.eye, roughness: 0.2 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), furMat);
    body.scale.set(1, 0.95, 0.88);
    body.position.y = -0.07;

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), creamMat);
    belly.scale.set(1, 1, 0.5);
    belly.position.set(0, -0.08, 0.11);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), furMat);
    head.position.y = 0.16;

    const earGeo = new THREE.SphereGeometry(0.058, 12, 10);
    const innerEarGeo = new THREE.SphereGeometry(0.032, 10, 8);
    [-0.11, 0.11].forEach((ex) => {
      const ear = new THREE.Mesh(earGeo, furMat);
      ear.position.set(ex, 0.28, 0);
      const inner = new THREE.Mesh(innerEarGeo, creamMat);
      inner.position.set(ex, 0.28, 0.035);
      group.add(ear, inner);
    });

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), creamMat);
    snout.scale.set(1.15, 0.82, 0.72);
    snout.position.set(0, 0.13, 0.125);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), darkMat);
    nose.position.set(0, 0.145, 0.165);

    const eyeGeo = new THREE.SphereGeometry(0.02, 10, 8);
    const eL = new THREE.Mesh(eyeGeo, darkMat);
    eL.position.set(-0.05, 0.19, 0.128);
    const eR = new THREE.Mesh(eyeGeo, darkMat);
    eR.position.set(0.05, 0.19, 0.128);

    group.add(body, belly, head, snout, nose, eL, eR);
  } else if (type === 'heart') {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.09);
    shape.bezierCurveTo(0, 0.21, -0.22, 0.21, -0.22, 0.03);
    shape.bezierCurveTo(-0.22, -0.14, 0, -0.22, 0, -0.31);
    shape.bezierCurveTo(0, -0.22, 0.22, -0.14, 0.22, 0.03);
    shape.bezierCurveTo(0.22, 0.21, 0, 0.21, 0, 0.09);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.04,
      bevelSegments: 4,
    });
    geo.center();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xff5d8f,
      emissive: 0xff3b7f,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    });
    group.add(new THREE.Mesh(geo, mat));
  } else if (type === 'candy') {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.05, -0.22, 0),
      new THREE.Vector3(-0.05, 0.12, 0),
      new THREE.Vector3(-0.02, 0.23, 0),
      new THREE.Vector3(0.08, 0.26, 0),
      new THREE.Vector3(0.16, 0.19, 0),
      new THREE.Vector3(0.16, 0.09, 0),
    ]);
    const mat = new THREE.MeshStandardMaterial({
      map: sharedCandyTex,
      roughness: 0.28,
    });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.048, 12, false), mat);
    const capGeo = new THREE.SphereGeometry(0.048, 10, 8);
    const c1 = new THREE.Mesh(capGeo, mat);
    c1.position.copy(curve.points[0]);
    const c2 = new THREE.Mesh(capGeo, mat);
    c2.position.copy(curve.points[curve.points.length - 1]);

    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.058, 0.018, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0x2a9d8f, roughness: 0.45 })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(-0.05, -0.02, 0);

    group.add(tube, c1, c2, collar);
  }

  return group;
}

/**
 * Builds the 6 interactive Claymorphism gift boxes from src/assets/wishes.json
 * with properly hinged back-edge lids (lidPivot) and procedural surprises.
 */
export function createGifts(getSnowSurfaceY) {
  const group = new THREE.Group();
  group.name = 'GiftBoxes';

  const sharedCandyTex = createCandyCaneTexture();
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0x1f192d,
    roughness: 0.9,
  });

  const gifts = [];

  wishes.forEach((item, idx) => {
    const [w, h, d] = item.size;
    const [px, , pz] = item.position;
    const baseY = getSnowSurfaceY(px, pz) + h * 0.5 - 0.055;

    const giftGroup = new THREE.Group();
    giftGroup.name = item.id;
    giftGroup.position.set(px, baseY, pz);
    giftGroup.rotation.y = item.rotationY || 0;

    let dodgeTarget = null;
    if (item.dodgePosition) {
      const [dx, , dz] = item.dodgePosition;
      dodgeTarget = new THREE.Vector3(
        dx,
        getSnowSurfaceY(dx, dz) + h * 0.5 - 0.055,
        dz
      );
    }

    // Wrap texture — note argument order: (baseColor, accentColor, pattern)
    const wrapTex = createGiftWrapTexture(item.boxColor, item.ribbonColor, item.pattern);
    const boxMat = new THREE.MeshStandardMaterial({
      map: wrapTex,
      roughness: 0.68,
      metalness: 0.04,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: item.ribbonColor,
      roughness: 0.35,
      metalness: 0.08,
    });

    // --- Base Mesh ---
    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 4, 0.08),
      boxMat
    );
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    giftGroup.add(baseMesh);

    // Subtle dark cavity top plane so box looks hollow when opened
    const cavity = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.84, d * 0.84),
      innerMat
    );
    cavity.rotation.x = -Math.PI / 2;
    cavity.position.y = h / 2 + 0.002;
    giftGroup.add(cavity);

    // Crossed base ribbons
    const ribThickness = Math.min(w, d) * 0.19;
    const baseRibX = new THREE.Mesh(
      new RoundedBoxGeometry(w + 0.022, h + 0.01, ribThickness, 2, 0.012),
      ribbonMat
    );
    const baseRibZ = new THREE.Mesh(
      new RoundedBoxGeometry(ribThickness, h + 0.01, d + 0.022, 2, 0.012),
      ribbonMat
    );
    giftGroup.add(baseRibX, baseRibZ);

    // --- Hinged Lid Pivot (strictly at back-top edge: y = h/2, z = -d/2) ---
    const lidH = Math.max(0.12, h * 0.22);
    const lidW = w + 0.06;
    const lidD = d + 0.06;

    const lidPivot = new THREE.Group();
    lidPivot.name = `${item.id}-lidPivot`;
    lidPivot.position.set(0, h / 2, -d / 2);

    const lidMesh = new THREE.Mesh(
      new RoundedBoxGeometry(lidW, lidH, lidD, 4, 0.04),
      boxMat
    );
    lidMesh.position.set(0, lidH / 2, d / 2);
    lidMesh.castShadow = true;
    lidMesh.receiveShadow = true;
    lidPivot.add(lidMesh);

    // Crossed lid ribbons
    const lidRibX = new THREE.Mesh(
      new RoundedBoxGeometry(lidW + 0.02, lidH + 0.014, ribThickness, 2, 0.01),
      ribbonMat
    );
    lidRibX.position.set(0, lidH / 2, d / 2);

    const lidRibZ = new THREE.Mesh(
      new RoundedBoxGeometry(ribThickness, lidH + 0.014, lidD + 0.02, 2, 0.01),
      ribbonMat
    );
    lidRibZ.position.set(0, lidH / 2, d / 2);
    lidPivot.add(lidRibX, lidRibZ);

    // Bow Group on top of lid (2 tilted Torus loops + 1 center knot sphere)
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, lidH + 0.015, d / 2);

    const loopRadius = Math.min(w, d) * 0.14;
    const loopGeo = new THREE.TorusGeometry(loopRadius, 0.032, 10, 20);
    const loopL = new THREE.Mesh(loopGeo, ribbonMat);
    loopL.position.set(-loopRadius * 0.85, 0.035, 0);
    loopL.rotation.set(0.32, 0.25, 0.42);
    loopL.castShadow = true;

    const loopR = new THREE.Mesh(loopGeo, ribbonMat);
    loopR.position.set(loopRadius * 0.85, 0.035, 0);
    loopR.rotation.set(0.32, -0.25, -0.42);
    loopR.castShadow = true;

    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), ribbonMat);
    knot.position.y = 0.028;
    bowGroup.add(loopL, loopR, knot);
    lidPivot.add(bowGroup);

    giftGroup.add(lidPivot);

    // --- Hidden Surprise Inside ---
    const surpriseGroup = createSurprise(item.surpriseType, sharedCandyTex);
    surpriseGroup.position.set(0, 0, 0);
    surpriseGroup.scale.setScalar(0.001);
    surpriseGroup.visible = false;
    giftGroup.add(surpriseGroup);

    giftGroup.userData = {
      type: 'gift',
      id: item.id,
      isOpen: false,
      isTroll: Boolean(item.isTroll),
      dodged: false,
      isDodging: false,
      readyToFloat: false,
      data: item,
      lidPivot,
      surpriseGroup,
      boxHeight: h,
      baseY,
      dodgeTarget,
      wobblePhase: idx * 1.15,
    };

    group.add(giftGroup);
    gifts.push(giftGroup);
  });

  function update(elapsed) {
    for (let i = 0; i < gifts.length; i++) {
      const gift = gifts[i];
      const ud = gift.userData;

      if (!ud.isOpen && !ud.isDodging) {
        // Gentle staggered wobble inviting clicks/taps
        gift.rotation.z = Math.sin(elapsed * 2.3 + ud.wobblePhase) * 0.032;
      } else if (ud.isOpen) {
        gift.rotation.z = 0;
        if (ud.readyToFloat && ud.surpriseGroup.visible) {
          ud.surpriseGroup.position.y =
            ud.boxHeight * 0.5 + 0.42 + Math.sin(elapsed * 2.8 + ud.wobblePhase) * 0.06;
          ud.surpriseGroup.rotation.y = elapsed * 1.5;
        }
      }
    }
  }

  return {
    group,
    gifts,
    getGiftById: (id) => gifts.find((g) => g.userData.id === id),
    update,
  };
}
