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
 * Builds a tactile, richly detailed 3D tabletop miniature for any Machi Bilbao Establishment.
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

  if (cardId === 'wheat_field') {
    // Baserri de Artxanda: Classic whitewashed Basque farmhouse with crimson beams & crop rows
    for (let i = -0.68; i <= 0.68; i += 0.36) {
      const row = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 0.16), mats.cropGold));
      row.position.set(0, 0.09, i);
      mini.add(row);
    }
    const house = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.78), mats.whiteWall));
    house.position.set(-0.32, 0.38, -0.35);
    mini.add(house);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.1, 0.82), mats.crimson);
    beam.position.set(-0.32, 0.45, -0.35);
    mini.add(beam);
    const roof = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.74, 0.46, 4), mats.crimson));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(-0.32, 0.96, -0.35);
    mini.add(roof);
  } else if (cardId === 'corn_field') {
    // Huerta de Gernika: Green pepper garden rows + rustic stone shed
    const pepperMat = makeColorMat('#16a34a', 0.16);
    for (let i = -0.6; i <= 0.6; i += 0.4) {
      const row = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.24, 0.22), mats.foliage));
      row.position.set(0, 0.12, i);
      mini.add(row);
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), pepperMat);
      p1.position.set(0.42, 0.28, i);
      mini.add(p1);
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), pepperMat);
      p2.position.set(-0.42, 0.28, i);
      mini.add(p2);
    }
    const silo = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.85, 10), mats.sandstone));
    silo.position.set(-0.52, 0.42, -0.45);
    mini.add(silo);
    const roof = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 10), mats.crimson));
    roof.position.set(-0.52, 1.0, -0.45);
    mini.add(roof);
  } else if (cardId === 'flower_garden') {
    // Jardines de Albia: Manicured garden + central Bilbao stone fountain
    const bed = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 1.85), mats.foliage));
    bed.position.y = 0.07;
    mini.add(bed);
    const basin = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.18, 12), mats.sandstone));
    basin.position.y = 0.22;
    mini.add(basin);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 12), mats.water);
    water.position.y = 0.3;
    mini.add(water);
    const flowerCols = ['#f472b6', '#facc15', '#c084fc', '#fb7185'];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const fl = shadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), makeColorMat(flowerCols[i % 4], 0.2)));
      fl.position.set(Math.cos(a) * 0.64, 0.26, Math.sin(a) * 0.64);
      mini.add(fl);
    }
  } else if (cardId === 'forest') {
    // Monte Pagasarri: Green Basque mountain pines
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
    // Viñedo de Txakoli (bright green-gold grapes) / Manzanal de Sagardoa (crimson cider apples)
    const accentFruit = cardId === 'vineyard' ? makeColorMat('#a3e635', 0.18) : makeColorMat('#ef4444', 0.16);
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
    // Minas de Miribilla: Reddish Bizkaia iron-ore hill + timber shaft frame
    const hill = shadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 0), mats.ironOre));
    hill.scale.set(1.15, 0.95, 1.0);
    hill.position.set(0, 0.58, -0.1);
    mini.add(hill);
    const frame = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.45), mats.timber));
    frame.position.set(0, 0.32, 0.55);
    mini.add(frame);
    const entrance = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.48), mats.darkSlate);
    entrance.position.set(0, 0.24, 0.56);
    mini.add(entrance);
  } else if (card.color === 'red') {
    // Bilbao Hostelería: Bar de Pintxos / Café Iruña / Bar de Pozas / Asador del Casco Viejo
    const body = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.12, 1.38), mats.sandstone));
    body.position.y = 0.56;
    mini.add(body);

    const roof = shadow(new THREE.Mesh(new THREE.ConeGeometry(1.26, 0.48, 4), mats.crimson));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 1.34;
    mini.add(roof);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.48, 1.42), mats.warmGlow);
    win.position.y = 0.46;
    mini.add(win);

    // Bilbao crimson-and-white striped terrace awning
    const awning = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 0.48), mats.crimson));
    awning.position.set(0, 0.86, 0.85);
    awning.rotation.x = 0.3;
    mini.add(awning);

    // Classic wrought-iron Bilbao streetlamp beside entrance
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 6), mats.darkSlate);
    post.position.set(0.72, 0.48, 0.78);
    mini.add(post);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), mats.warmGlow);
    globe.position.set(0.72, 1.0, 0.78);
    mini.add(globe);
  } else if (card.color === 'green') {
    // Bilbao Shops & Industries (Pastelería de Carolinas, Astilleros con Grúa, Mercado de la Ribera, Bodega, Lonja)
    const isFactory = card.icon === 'factory';
    const h = isFactory ? 1.3 : 1.15;
    const body = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.6, h, 1.45), isFactory ? mats.whiteWall : mats.sandstone));
    body.position.y = h / 2;
    mini.add(body);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.22, 1.53), colorMat);
    trim.position.y = h + 0.08;
    mini.add(trim);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.5, 1.5), mats.warmGlow);
    win.position.y = 0.46;
    mini.add(win);

    if (cardId === 'furniture_factory') {
      // Astilleros de la Ría: Iconic red Grúa Carola shipyard gantry jib!
      const craneMast = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, 0.22), mats.crimson));
      craneMast.position.set(0.45, h + 0.52, -0.2);
      mini.add(craneMast);
      const jib = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.14, 0.16), mats.crimson));
      jib.position.set(0.05, h + 0.98, -0.2);
      jib.rotation.z = 0.22;
      mini.add(jib);
    } else if (cardId === 'fruit_market') {
      // Mercado de la Ribera: Art-Deco copper-green vaulted market roof
      const vault = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.58, 12, 1, false, 0, Math.PI), mats.copperGreen));
      vault.rotation.z = Math.PI / 2;
      vault.rotation.y = Math.PI / 2;
      vault.position.y = h + 0.18;
      mini.add(vault);
    } else if (isFactory) {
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
    // Purple Major Bilbao Emblems: San Mamés, Torre Iberdrola, Gran Vía Don Diego
    if (cardId === 'stadium') {
      // San Mamés ("La Catedral"): Iconic luminous white-and-crimson stadium bowl!
      const bowl = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.86, 0.82, 20), mats.whiteWall));
      bowl.position.y = 0.41;
      mini.add(bowl);
      const field = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.85, 16), mats.foliage);
      field.position.y = 0.43;
      mini.add(field);
      const redBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.93, 0.09, 8, 22),
        makeColorMat('#e11d48', 0.65)
      );
      redBand.rotation.x = Math.PI / 2;
      redBand.position.y = 0.56;
      mini.add(redBand);
      const roofRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.08, 8, 22), mats.whiteWall);
      roofRing.rotation.x = Math.PI / 2;
      roofRing.position.y = 0.86;
      mini.add(roofRing);
    } else if (cardId === 'business_center') {
      // Torre Iberdrola: Iconic tapered triangular glass skyscraper!
      const core = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.94, 2.35, 3), mats.darkSlate));
      core.position.y = 1.18;
      mini.add(core);
      const glassShell = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 1.0, 2.18, 3), mats.glass);
      glassShell.position.y = 1.18;
      mini.add(glassShell);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.54, 0.16, 3), colorMat);
      crown.position.y = 2.4;
      mini.add(crown);
    } else {
      // Gran Vía Don Diego: Grand Bilbao Ensanche mansion block with copper dome
      const facade = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.65, 1.42), mats.sandstone));
      facade.position.y = 0.82;
      mini.add(facade);
      const windows = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.05, 1.12), mats.warmGlow);
      windows.position.y = 0.85;
      mini.add(windows);
      const dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.copperGreen));
      dome.position.y = 1.65;
      mini.add(dome);
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.35, 8), mats.brass);
      finial.position.y = 2.32;
      mini.add(finial);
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
 * Builds a towering 3D Monumental Landmark piece for any of the 20 Machi Bilbao Monuments!
 */
export function buildLandmarkMiniature(landmarkId, mats) {
  const lm = LANDMARKS[landmarkId];
  const group = new THREE.Group();
  if (!lm) return group;

  // Golden stepped Bilbao monument pedestal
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
    // Museo Guggenheim Bilbao: Undulating gleaming titanium sails & sculptural atrium!
    const boat = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.68, 2.2, 14), mats.titanium));
    boat.rotation.z = Math.PI / 2;
    boat.scale.set(0.95, 1.0, 0.72);
    boat.position.set(0, 0.58, 0.12);
    m.add(boat);

    const atrium = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.74, 2.45, 10), mats.titanium));
    atrium.position.set(-0.18, 1.22, -0.05);
    atrium.rotation.z = 0.14;
    m.add(atrium);

    const sail1 = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.88, 18, 14, 0, Math.PI, 0, Math.PI * 0.75), mats.titanium));
    sail1.scale.set(1.25, 1.45, 0.72);
    sail1.position.set(0.32, 1.25, 0.1);
    sail1.rotation.y = 0.6;
    m.add(sail1);

    const sail2 = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 12, 0, Math.PI, 0, Math.PI * 0.7), mats.titanium));
    sail2.scale.set(1.1, 1.65, 0.68);
    sail2.position.set(-0.42, 1.55, -0.15);
    sail2.rotation.y = -1.1;
    m.add(sail2);

    const glassWall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.85, 0.42), mats.glass);
    glassWall.position.set(0.08, 1.0, 0.55);
    m.add(glassWall);

    const crownGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mats.brass);
    crownGlow.position.set(-0.15, 2.85, 0);
    m.add(crownGlow);
  } else if (landmarkId === 'amusement_park') {
    // Feria de Aste Nagusia: Rotating Festive Ferris Wheel!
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
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), makeColorMat(['#e11d48', '#38bdf8', '#facc15'][i % 3], 0.35));
      pod.position.set(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0);
      wheelGroup.add(pod);
    }
    m.add(wheelGroup);
  } else if (landmarkId === 'radio_tower') {
    // Antena de Artxanda: Tall red-and-white Artxanda broadcast spire
    const tower = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.8, 4), mats.crimson));
    tower.position.y = 1.9;
    m.add(tower);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.5, 0.65, 4), mats.whiteWall);
    band.position.y = 2.0;
    m.add(band);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), mats.warmGlow);
    tip.position.y = 3.9;
    m.add(tip);
  } else if (landmarkId === 'observatory') {
    // Funicular de Artxanda: Inclined hill ramp + iconic red Bilbao Funicular cabin!
    const slope = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.25, 2.3), mats.darkSlate));
    slope.position.set(0, 0.92, 0);
    slope.rotation.x = 0.56;
    m.add(slope);

    const upperStation = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 0.72), mats.sandstone));
    upperStation.position.set(0, 1.55, -0.78);
    m.add(upperStation);
    const stationRoof = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.42, 4), mats.crimson));
    stationRoof.rotation.y = Math.PI / 4;
    stationRoof.position.set(0, 2.22, -0.78);
    m.add(stationRoof);

    // Classic crimson Funicular car climbing the tracks
    const cabin = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.58, 1.02), mats.crimson));
    cabin.position.set(0, 1.15, 0.16);
    cabin.rotation.x = 0.56;
    m.add(cabin);
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.26, 0.78), mats.warmGlow);
    cabWin.position.set(0, 1.22, 0.16);
    cabWin.rotation.x = 0.56;
    m.add(cabWin);
  } else if (landmarkId === 'temple') {
    // Basílica de Begoña: Bilbao sandstone basilica nave + iconic bell tower spire!
    const nave = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.15, 1.58), mats.sandstone));
    nave.position.set(0, 0.58, 0.08);
    m.add(nave);
    const roof = shadow(new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.58, 4), mats.darkSlate));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 1.44, 0.08);
    m.add(roof);
    const bellTower = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.64, 2.55, 0.64), mats.sandstone));
    bellTower.position.set(0, 1.42, -0.32);
    m.add(bellTower);
    const spire = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 4), mats.brass));
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, 3.2, -0.32);
    m.add(spire);
    const roseWin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 12), mats.warmGlow);
    roseWin.rotation.x = Math.PI / 2;
    roseWin.position.set(0, 0.85, 0.88);
    m.add(roseWin);
  } else if (landmarkId === 'airport') {
    // Aeropuerto de Loiu ("La Paloma" by Calatrava): Soaring white wings + glass terminal!
    const terminal = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.96, 1.05, 14), mats.glass));
    terminal.position.y = 0.54;
    m.add(terminal);
    const wingL = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.18, 0.95), mats.whiteWall));
    wingL.position.set(-0.62, 1.42, 0);
    wingL.rotation.z = 0.42;
    m.add(wingL);
    const wingR = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.18, 0.95), mats.whiteWall));
    wingR.position.set(0.62, 1.42, 0);
    wingR.rotation.z = -0.42;
    m.add(wingR);
    const beak = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 6), mats.whiteWall));
    beak.rotation.x = Math.PI / 2.6;
    beak.position.set(0, 1.65, 0.68);
    m.add(beak);
  } else if (landmarkId === 'soda_plant') {
    // Puente Zubizuri: Calatrava's iconic inclined white parabolic footbridge over the Ría!
    const waterStrip = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.08, 24), mats.water);
    waterStrip.position.y = 0.05;
    m.add(waterStrip);
    const deck = shadow(new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 0.58), mats.glass));
    deck.position.y = 0.62;
    m.add(deck);
    const arch = shadow(new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.11, 10, 24, Math.PI), mats.whiteWall));
    arch.position.set(0, 0.58, 0);
    arch.rotation.x = 0.28;
    m.add(arch);
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.28;
      const h = Math.sqrt(Math.max(0.05, 1.12 * 1.12 - x * x));
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, h, 4), mats.titanium);
      cable.position.set(x, 0.62 + h * 0.48, h * 0.13);
      m.add(cable);
    }
  } else if (landmarkId === 'tech_startup') {
    // Metro Bilbao ("Fosterito"): Iconic ribbed glass tube arch + glowing red Metro rings!
    const fosterito = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.76, 1.75, 16, 1, false, 0, Math.PI),
      mats.glass
    );
    fosterito.rotation.z = Math.PI / 2;
    fosterito.rotation.y = Math.PI / 2;
    fosterito.rotation.x = -0.34;
    fosterito.position.set(0, 0.55, 0.12);
    m.add(fosterito);

    for (let r = -0.58; r <= 0.58; r += 0.38) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.045, 8, 18, Math.PI), mats.titanium);
      rib.position.set(0, 0.55 + r * 0.32, 0.12 + r);
      m.add(rib);
    }

    // Iconic red Metro Bilbao 3-ring sign post
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.25, 8), mats.titanium);
    pole.position.set(0.85, 1.12, 0.45);
    m.add(pole);
    const metroRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 18), makeColorMat('#e11d48', 0.55));
    metroRing.position.set(0.85, 2.28, 0.45);
    m.add(metroRing);
  } else if (landmarkId === 'publisher') {
    // Teatro Arriaga: Neo-baroque sandstone theater with twin copper-green domed turrets!
    const body = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.5, 1.38), mats.sandstone));
    body.position.y = 0.75;
    m.add(body);
    const archGlow = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 1.44), mats.warmGlow);
    archGlow.position.y = 0.52;
    m.add(archGlow);
    for (const sx of [-0.62, 0.62]) {
      const turret = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.95, 12), mats.sandstone));
      turret.position.set(sx, 0.98, 0.42);
      m.add(turret);
      const dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), mats.copperGreen));
      dome.position.set(sx, 1.95, 0.42);
      m.add(dome);
    }
    const centerRoof = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 1.1), mats.copperGreen));
    centerRoof.position.y = 1.66;
    m.add(centerRoof);
  } else if (landmarkId === 'park') {
    // Parque de Doña Casilda: Lush green park, duck pond & classical white pergola!
    const lawn = shadow(new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.26, 0.16, 20), mats.foliage));
    lawn.position.y = 0.08;
    m.add(lawn);
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.18, 16), mats.water);
    pond.position.set(0.15, 0.1, 0.2);
    m.add(pond);
    const pergolaTop = shadow(new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.1, 8, 16, Math.PI), mats.whiteWall));
    pergolaTop.rotation.x = Math.PI / 2;
    pergolaTop.position.set(0, 1.22, -0.15);
    m.add(pergolaTop);
    for (let i = 0; i < 4; i++) {
      const a = (i / 3) * Math.PI;
      const col = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.15, 8), mats.whiteWall));
      col.position.set(Math.cos(a) * 0.72, 0.62, -0.15 - Math.sin(a) * 0.72);
      m.add(col);
    }
    for (const [tx, tz] of [[-0.75, 0.42], [0.78, -0.38]]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6), mats.timber);
      trunk.position.set(tx, 0.35, tz);
      m.add(trunk);
      const canopy = shadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), mats.foliage));
      canopy.position.set(tx, 0.85, tz);
      m.add(canopy);
    }
  } else if (landmarkId === 'city_hall') {
    // Ayuntamiento de Bilbao: Grand sandstone hall with clock tower & golden spire
    const hall = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.82, 1.38, 1.32), mats.sandstone));
    hall.position.y = 0.69;
    m.add(hall);
    const hallRoof = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.32, 1.36), mats.darkSlate));
    hallRoof.position.y = 1.54;
    m.add(hallRoof);
    const tower = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.35, 0.66), mats.sandstone));
    tower.position.y = 2.05;
    m.add(tower);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.72, 14), mats.warmGlow);
    clock.rotation.x = Math.PI / 2;
    clock.position.y = 2.28;
    m.add(clock);
    const spire = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.75, 4), mats.brass));
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 3.1;
    m.add(spire);
  } else {
    // Grand Bilbao Architectural Monument (Bellas Artes, Azkuna Zentroa, Diputación, Zubiarte, Altos Hornos, EiTB...)
    const main = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.25, 1.52), mats.sandstone));
    main.position.y = 1.12;
    m.add(main);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.48, 1.12), mats.glass);
    glass.position.y = 1.22;
    m.add(glass);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.2, 1.6), mats.copperGreen);
    band.position.y = 2.26;
    m.add(band);
    const crown = shadow(new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.88, 4), mats.brass));
    crown.rotation.y = Math.PI / 4;
    crown.position.y = 2.8;
    m.add(crown);
  }

  return group;
}
