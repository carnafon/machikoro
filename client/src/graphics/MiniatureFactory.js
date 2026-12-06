import * as THREE from 'three';
import { CARD_COLORS, ESTABLISHMENTS, LANDMARKS, formatRolls } from '@shared/cards.js';
import { createStackBadgeTexture } from './ProceduralTextures.js';

function shadow(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function makeColorMat(hex, emissive = 0.12) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: emissive,
    roughness: 0.35,
    metalness: 0.15
  });
}

/**
 * Builds a tactile, richly detailed 3D tabletop miniature for any Machi Koro 2 Establishment.
 */
export function buildEstablishmentMiniature(cardId, count, mats) {
  const card = ESTABLISHMENTS[cardId];
  const group = new THREE.Group();
  if (!card) return group;

  const colDef = CARD_COLORS[card.color];
  const colorMat = makeColorMat(colDef.hex, 0.14);

  // Colored card-token plinth base (shows stack height subtly for multiple copies!)
  const baseH = 0.18 + Math.min(count - 1, 4) * 0.08;
  const plinth = shadow(new THREE.Mesh(new THREE.BoxGeometry(2.15, baseH, 2.15), colorMat), true, true);
  plinth.position.y = baseH / 2;
  group.add(plinth);

  const topY = baseH;
  const mini = new THREE.Group();
  mini.position.y = topY;
  group.add(mini);

  if (cardId === 'wheat_field' || cardId === 'corn_field') {
    // Golden crop rows + rustic windmill
    for (let i = -0.68; i <= 0.68; i += 0.34) {
      const row = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 0.18), mats.cropGold));
      row.position.set(0, 0.12, i);
      mini.add(row);
    }
    const silo = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 1.05, 10), mats.creamWall));
    silo.position.set(-0.55, 0.52, -0.5);
    mini.add(silo);
    const roof = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.4, 10), mats.crimson));
    roof.position.set(-0.55, 1.24, -0.5);
    mini.add(roof);
  } else if (cardId === 'flower_garden') {
    const bed = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 1.85), mats.foliage));
    bed.position.y = 0.07;
    mini.add(bed);
    const flowerCols = ['#f472b6', '#facc15', '#c084fc', '#fb7185'];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const fl = shadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), makeColorMat(flowerCols[i % 4], 0.2)));
      fl.position.set(Math.cos(a) * 0.58, 0.28, Math.sin(a) * 0.58);
      mini.add(fl);
    }
  } else if (cardId === 'forest') {
    const spots = [[-0.5, -0.45, 1.1], [0.45, -0.35, 0.95], [0, 0.45, 1.25], [-0.45, 0.5, 0.85]];
    for (const [x, z, s] of spots) {
      const tr = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.5 * s, 6), mats.timber));
      tr.position.set(x, 0.25 * s, z);
      mini.add(tr);
      const cone = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.38 * s, 1.05 * s, 7), mats.foliage));
      cone.position.set(x, 0.82 * s, z);
      mini.add(cone);
    }
  } else if (cardId === 'vineyard' || cardId === 'apple_orchard') {
    const accentFruit = cardId === 'vineyard' ? makeColorMat('#7e22ce', 0.15) : makeColorMat('#ef4444', 0.15);
    for (let r = -0.55; r <= 0.55; r += 0.55) {
      const bush = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.52, 0.34), mats.foliage));
      bush.position.set(0, 0.32, r);
      mini.add(bush);
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), accentFruit);
      berry.position.set(0.35, 0.56, r);
      mini.add(berry);
      const berry2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), accentFruit);
      berry2.position.set(-0.35, 0.56, r);
      mini.add(berry2);
    }
  } else if (cardId === 'mine') {
    const hill = shadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 0), mats.darkSlate));
    hill.scale.set(1.15, 0.95, 1.0);
    hill.position.set(0, 0.58, -0.1);
    mini.add(hill);
    const frame = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.45), mats.timber));
    frame.position.set(0, 0.32, 0.55);
    mini.add(frame);
  } else if (card.color === 'red') {
    // Japanese Eateries: Sushi Bar / Café / Hamburger Stand / Family Restaurant
    const body = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.05, 1.35), mats.creamWall));
    body.position.y = 0.52;
    mini.add(body);

    const roof = shadow(new THREE.Mesh(new THREE.ConeGeometry(1.26, 0.52, 4), mats.crimson));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 1.3;
    mini.add(roof);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.46, 1.4), mats.warmGlow);
    win.position.y = 0.45;
    mini.add(win);

    // Traditional glowing red lantern out front
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), makeColorMat('#ff3b30', 0.8));
    lantern.position.set(0.65, 0.82, 0.78);
    mini.add(lantern);
  } else if (card.color === 'green') {
    // Charming Shops & Industrial Factories
    const isFactory = card.icon === 'factory';
    const h = isFactory ? 1.35 : 1.15;
    const body = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.6, h, 1.45), isFactory ? mats.whiteWall : mats.creamWall));
    body.position.y = h / 2;
    mini.add(body);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.22, 1.53), colorMat);
    trim.position.y = h + 0.08;
    mini.add(trim);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.5, 1.5), mats.warmGlow);
    win.position.y = 0.46;
    mini.add(win);

    if (isFactory) {
      const chimney = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.95, 8), mats.darkSlate));
      chimney.position.set(0.45, h + 0.48, -0.35);
      mini.add(chimney);
    } else {
      const awning = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 0.45), colorMat));
      awning.position.set(0, 0.85, 0.85);
      awning.rotation.x = 0.28;
      mini.add(awning);
    }
  } else {
    // Purple Major Establishments (Stadium / Business Center / Shopping District)
    if (cardId === 'stadium') {
      const bowl = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.82, 0.75, 18), mats.whiteWall));
      bowl.position.y = 0.38;
      mini.add(bowl);
      const field = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.78, 16), mats.foliage);
      field.position.y = 0.4;
      mini.add(field);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.08, 8, 20), colorMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.8;
      mini.add(ring);
    } else {
      const tower = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.28, 2.05, 1.28), mats.darkSlate));
      tower.position.y = 1.02;
      mini.add(tower);
      const glassBand = new THREE.Mesh(new THREE.BoxGeometry(1.34, 1.45, 1.34), mats.glass);
      glassBand.position.y = 1.05;
      mini.add(glassBand);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 1.36), colorMat);
      crown.position.y = 2.08;
      mini.add(crown);
    }
  }

  // Crisp floating dice-number + stack count sprite ("2–3 ×2")
  const badgeTex = createStackBadgeTexture(formatRolls(card.rolls), count, colDef.soft);
  const spriteMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(1.45, 0.66, 1);
  sprite.position.set(0, 2.55, 0);
  sprite.renderOrder = 10;
  group.add(sprite);

  return group;
}

/**
 * Builds a towering golden 3D Monumental Landmark piece for any of the 20 Machi Koro 2 Landmarks!
 */
export function buildLandmarkMiniature(landmarkId, mats) {
  const lm = LANDMARKS[landmarkId];
  const group = new THREE.Group();
  if (!lm) return group;

  // Golden stepped monument pedestal
  const base1 = shadow(new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.34, 24), mats.brass));
  base1.position.y = 0.17;
  group.add(base1);

  const base2 = shadow(new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.4, 0.22, 24), mats.whiteWall));
  base2.position.y = 0.45;
  group.add(base2);

  const m = new THREE.Group();
  m.position.y = 0.56;
  group.add(m);

  if (landmarkId === 'launch_pad') {
    // Iconic Machi Koro 2 Space Rocket!
    const gantry = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 0.45), mats.crimson));
    gantry.position.set(-0.68, 1.8, 0);
    m.add(gantry);
    const body = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 2.8, 14), mats.whiteWall));
    body.position.set(0.22, 1.55, 0);
    m.add(body);
    const nose = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.39, 0.95, 14), mats.crimson));
    nose.position.set(0.22, 3.4, 0);
    m.add(nose);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 10), mats.warmGlow);
    flame.rotation.x = Math.PI;
    flame.position.set(0.22, 0.12, 0);
    m.add(flame);
  } else if (landmarkId === 'amusement_park') {
    // Rotating Golden Ferris Wheel!
    const legL = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.4, 8), mats.darkSlate));
    legL.position.set(-0.55, 1.15, 0);
    legL.rotation.z = -0.25;
    m.add(legL);
    const legR = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.4, 8), mats.darkSlate));
    legR.position.set(0.55, 1.15, 0);
    legR.rotation.z = 0.25;
    m.add(legR);

    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, 2.25, 0);
    wheelGroup.userData.spinWheel = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.09, 10, 24), mats.brass);
    wheelGroup.add(rim);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.05, 0.05), mats.whiteWall);
      spoke.rotation.z = a;
      wheelGroup.add(spoke);
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), makeColorMat(['#ef4444', '#38bdf8', '#facc15'][i % 3], 0.35));
      pod.position.set(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0);
      wheelGroup.add(pod);
    }
    m.add(wheelGroup);
  } else if (landmarkId === 'radio_tower') {
    const tower = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.8, 4), mats.crimson));
    tower.position.y = 1.9;
    m.add(tower);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.65, 4), mats.whiteWall);
    band.position.y = 2.0;
    m.add(band);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), mats.warmGlow);
    tip.position.y = 3.9;
    m.add(tip);
  } else if (landmarkId === 'observatory') {
    const cyl = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 1.4, 18), mats.whiteWall));
    cyl.position.y = 0.7;
    m.add(cyl);
    const dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.96, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.brass));
    dome.position.y = 1.4;
    m.add(dome);
    const scope = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.2, 10), mats.darkSlate));
    scope.position.set(0.35, 2.05, 0.35);
    scope.rotation.z = -0.65;
    m.add(scope);
  } else if (landmarkId === 'temple') {
    // Traditional 3-Tier Japanese Pagoda
    for (let t = 0; t < 3; t++) {
      const s = 1 - t * 0.22;
      const body = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.3 * s, 0.65, 1.3 * s), mats.crimson));
      body.position.y = 0.35 + t * 0.92;
      m.add(body);
      const roof = shadow(new THREE.Mesh(new THREE.ConeGeometry(1.35 * s, 0.44, 4), mats.darkSlate));
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 0.82 + t * 0.92;
      m.add(roof);
    }
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.9, 8), mats.brass);
    spire.position.y = 3.2;
    m.add(spire);
  } else if (landmarkId === 'airport') {
    const shaft = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 2.3, 12), mats.whiteWall));
    shaft.position.y = 1.15;
    m.add(shaft);
    const cab = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.56, 0.75, 12), mats.glass));
    cab.position.y = 2.55;
    m.add(cab);
    const cap = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.16, 12), mats.brass));
    cap.position.y = 2.98;
    m.add(cap);
  } else {
    // Grand Architectural Monumental Pavilion / Glass Landmark Tower
    const main = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.35, 1.55), mats.whiteWall));
    main.position.y = 1.18;
    m.add(main);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.55, 1.15), mats.glass);
    glass.position.y = 1.25;
    m.add(glass);
    const crown = shadow(new THREE.Mesh(new THREE.ConeGeometry(1.22, 0.92, 4), mats.brass));
    crown.rotation.y = Math.PI / 4;
    crown.position.y = 2.8;
    m.add(crown);
  }

  return group;
}
