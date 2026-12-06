import * as THREE from 'three';
import { BUILDINGS } from '@shared/catalog.js';
import { TILE_SIZE } from '@shared/cityLayout.js';

const HALF = TILE_SIZE / 2;

function setShadows(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function makeAccentMaterial(hex, emissiveStrength = 0.45) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: emissiveStrength,
    roughness: 0.25,
    metalness: 0.3
  });
}

function addMarbleBase(group, mats, thickness = 0.22) {
  const base = setShadows(
    new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.08, thickness, TILE_SIZE - 0.08), mats.marble),
    false,
    true
  );
  base.position.y = thickness / 2;
  group.add(base);
}

function addCornerPillars(group, mats, height, inset = 0.25, mat = mats.steel) {
  const geo = new THREE.CylinderGeometry(0.11, 0.12, height, 10);
  const pos = [
    [-HALF + inset, -HALF + inset],
    [HALF - inset, -HALF + inset],
    [-HALF + inset, HALF - inset],
    [HALF - inset, HALF - inset]
  ];
  for (const [x, z] of pos) {
    const p = setShadows(new THREE.Mesh(geo, mat), true, true);
    p.position.set(x, height / 2, z);
    group.add(p);
  }
}

function addOrnamentalTree(group, mats, x, z, scale = 1) {
  const trunk = setShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.12 * scale, 1.0 * scale, 7), mats.trunk));
  trunk.position.set(x, 0.6 * scale, z);
  group.add(trunk);

  const crown1 = setShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 * scale, 1), mats.foliage));
  crown1.position.set(x, 1.35 * scale, z);
  group.add(crown1);

  const crown2 = setShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 * scale, 1), mats.foliage));
  crown2.position.set(x + 0.22 * scale, 1.65 * scale, z - 0.12 * scale);
  group.add(crown2);
}

function addLevelUpgrades(group, mats, level, baseHeight, accentMat) {
  if (level >= 2) {
    // Architectural golden crown trim
    const trim = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.18, 0.16, TILE_SIZE - 0.18), mats.gold);
    trim.position.y = baseHeight + 0.12;
    group.add(trim);
  }
  if (level >= 3) {
    // Sleek rooftop glass penthouse / illuminated prestige beacon
    const pent = setShadows(new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.25, 2.1), mats.tintedGlass));
    pent.position.y = baseHeight + 0.85;
    group.add(pent);

    const halo = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.14, 2.22), accentMat);
    halo.position.y = baseHeight + 1.5;
    group.add(halo);
  }
}

/**
 * Builds an architecturally detailed 3D tile mesh group for any building in the catalog.
 */
export function buildTileModel(buildingId, level = 1, mats, rotation = 0) {
  const def = BUILDINGS[buildingId];
  const group = new THREE.Group();
  if (!def) return group;

  const accentMat = makeAccentMaterial(def.accent || '#38bdf8', 0.55);
  const h = def.height || 5.0;

  if (buildingId === 'marble_hall') {
    addMarbleBase(group, mats, 0.24);
    addCornerPillars(group, mats, 4.2, 0.28, mats.steel);

    // Glass skylight roof truss
    const roofFrame = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.1, 0.16, TILE_SIZE - 0.1), mats.darkSteel);
    roofFrame.position.y = 4.28;
    group.add(roofFrame);

    const skylight = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.55, 0.12, TILE_SIZE - 0.55), mats.glass);
    skylight.position.y = 4.38;
    group.add(skylight);

    // Center bench & planter
    const bench = setShadows(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 0.55), mats.wood));
    bench.position.set(0, 0.42, 0);
    group.add(bench);
  } else if (buildingId === 'atrium_skylight') {
    addMarbleBase(group, mats, 0.26);
    addCornerPillars(group, mats, 5.4, 0.26, mats.steel);

    // Monumental glass dome with metallic ribs
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.12, 8, 24), mats.steel);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 5.45;
    group.add(ring);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.72, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mats.glass
    );
    dome.position.y = 5.45;
    group.add(dome);

    // Decorative central golden chandelier sphere
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), mats.gold);
    orb.position.y = 4.65;
    group.add(orb);

    // Corner planters
    addOrnamentalTree(group, mats, -1.25, -1.25, 0.65);
    addOrnamentalTree(group, mats, 1.25, 1.25, 0.65);
  } else if (buildingId === 'entrance_plaza') {
    addMarbleBase(group, mats, 0.26);
    // Cantilevered architectural glass canopy
    const canopy = setShadows(new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 3.6), mats.glass));
    canopy.position.set(0, 4.4, 0);
    group.add(canopy);

    const archTop = setShadows(new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.42, 0.5), mats.darkSteel));
    archTop.position.set(0, 4.65, 1.5);
    group.add(archTop);

    const neonBar = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 0.12), accentMat);
    neonBar.position.set(0, 4.65, 1.78);
    group.add(neonBar);

    // Revolving glass doors cylinder
    const door = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.8, 16), mats.glass);
    door.position.set(0, 1.65, 0.2);
    group.add(door);

    addCornerPillars(group, mats, 4.4, 0.3, mats.steel);
  } else if (buildingId === 'parking_hub') {
    // Sleek dark concrete asphalt deck + solar roof bay + parked cars
    const deck = setShadows(new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.1, 0.2, TILE_SIZE - 0.1), mats.asphalt), false, true);
    deck.position.y = 0.1;
    group.add(deck);

    const shelter = setShadows(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 2.2), mats.tintedGlass));
    shelter.position.set(0, 3.1, -0.5);
    group.add(shelter);
    addCornerPillars(group, mats, 3.0, 0.55, mats.darkSteel);

    // Glowing Blue P Totem
    const totem = setShadows(new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 0.45), mats.darkSteel));
    totem.position.set(1.45, 1.9, 1.45);
    group.add(totem);
    const pSign = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.55), accentMat);
    pSign.position.set(1.45, 3.5, 1.45);
    group.add(pSign);

    // 2 Stylized parked luxury cars
    const carColors = ['#e2e8f0', '#38bdf8'];
    carColors.forEach((col, i) => {
      const carMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.2, metalness: 0.7 });
      const body = setShadows(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 2.0), carMat));
      body.position.set(-0.75 + i * 1.4, 0.48, -0.35);
      group.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.35, 1.1), mats.tintedGlass);
      cabin.position.set(-0.75 + i * 1.4, 0.82, -0.42);
      group.add(cabin);
    });
  } else if (buildingId === 'fountain_garden') {
    addMarbleBase(group, mats, 0.24);
    // Tiered architectural granite basin
    const outerRim = setShadows(new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 0.52, 24), mats.whiteConcrete));
    outerRim.position.y = 0.48;
    group.add(outerRim);

    const waterPool = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.42, 24), mats.water);
    waterPool.position.y = 0.58;
    group.add(waterPool);

    const spire = setShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.5, 14), mats.steel));
    spire.position.y = 1.25;
    group.add(spire);

    // Animated water jet mesh (tagged for subtle pulsing in SceneManager)
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.4, 12), mats.water);
    jet.position.y = 2.4;
    jet.rotation.x = Math.PI;
    jet.userData.isWaterJet = true;
    group.add(jet);

    // Four lush corner trees
    addOrnamentalTree(group, mats, -1.45, -1.45, 0.62);
    addOrnamentalTree(group, mats, 1.45, -1.45, 0.62);
    addOrnamentalTree(group, mats, -1.45, 1.45, 0.62);
    addOrnamentalTree(group, mats, 1.45, 1.45, 0.62);
  } else if (def.kind === 'service') {
    // Sleek Architectural Service Pavilions
    addMarbleBase(group, mats, 0.24);
    const wallMat = buildingId === 'security_desk' ? mats.darkMarble : mats.whiteConcrete;
    const shell = setShadows(new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 3.2), wallMat));
    shell.position.y = 1.84;
    group.add(shell);

    // Glass front window band
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 3.28), mats.glass);
    win.position.y = 1.75;
    group.add(win);

    // Glowing service band
    const band = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.24, 3.3), accentMat);
    band.position.y = 3.5;
    group.add(band);

    if (buildingId === 'solar_climate') {
      // Tilted solar array on roof
      const solarMat = new THREE.MeshStandardMaterial({
        color: '#1d4ed8',
        roughness: 0.14,
        metalness: 0.85,
        envMapIntensity: 1.8
      });
      for (let i = -1; i <= 1; i++) {
        const panel = setShadows(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 2.7), solarMat));
        panel.position.set(i * 1.0, 4.05, 0);
        panel.rotation.z = -0.35;
        group.add(panel);
      }
    } else if (buildingId === 'lounge_wifi') {
      // Warm rooftop pergola
      for (let i = -1.2; i <= 1.21; i += 0.6) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.14, 0.18), mats.wood);
        slat.position.set(0, 3.72, i);
        group.add(slat);
      }
    }

    addLevelUpgrades(group, mats, level, 3.55, accentMat);
  } else {
    // === COMMERCIAL SHOPS (Ultra-detailed multi-layered architectural storefronts) ===
    addMarbleBase(group, mats, 0.24);

    const bodyHeight = h - 0.6;
    const shellMat =
      def.facadeStyle === 'luxury' || def.facadeStyle === 'tech' || def.facadeStyle === 'cinema'
        ? mats.darkMarble
        : def.facadeStyle === 'cafe'
          ? mats.wood
          : mats.whiteConcrete;

    // Main structural volume (recessed slightly for architectural articulation)
    const body = setShadows(new THREE.Mesh(new THREE.BoxGeometry(3.55, bodyHeight, 3.55), shellMat));
    body.position.y = 0.24 + bodyHeight / 2;
    group.add(body);

    // Warm illuminated interior vitrine box (visible through glass curtain walls!)
    const interior = new THREE.Mesh(new THREE.BoxGeometry(3.05, bodyHeight * 0.56, 3.6), mats.warmInterior);
    interior.position.y = 0.24 + bodyHeight * 0.34;
    group.add(interior);

    // Reflective exterior display glass windows on all 4 facades
    const glassWrapX = new THREE.Mesh(new THREE.BoxGeometry(3.64, bodyHeight * 0.62, 2.8), mats.glass);
    glassWrapX.position.y = 0.24 + bodyHeight * 0.34;
    group.add(glassWrapX);

    const glassWrapZ = new THREE.Mesh(new THREE.BoxGeometry(2.8, bodyHeight * 0.62, 3.64), mats.glass);
    glassWrapZ.position.y = 0.24 + bodyHeight * 0.34;
    group.add(glassWrapZ);

    // Sleek rooftop parapet frame
    const parapet = setShadows(new THREE.Mesh(new THREE.BoxGeometry(3.74, 0.34, 3.74), mats.darkSteel));
    parapet.position.y = 0.24 + bodyHeight + 0.12;
    group.add(parapet);

    // Glowing architectural storefront brand frieze
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(3.78, 0.24, 3.78), accentMat);
    frieze.position.y = 0.24 + bodyHeight - 0.22;
    group.add(frieze);

    // Style-specific bespoke architectural touches
    if (def.facadeStyle === 'cinema') {
      // Dramatic vertical cinema marquee tower
      const tower = setShadows(new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 0.5), mats.darkSteel));
      tower.position.set(0, bodyHeight + 1.4, 1.55);
      group.add(tower);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.1, 0.56), accentMat);
      blade.position.set(0, bodyHeight + 1.4, 1.55);
      group.add(blade);
    } else if (def.facadeStyle === 'luxury') {
      // Golden architectural colonnade mullions
      addCornerPillars(group, mats, bodyHeight + 0.3, 0.12, mats.gold);
    } else if (def.facadeStyle === 'cafe' || def.facadeStyle === 'grill') {
      // Cantilevered warm canopy awning
      const awning = setShadows(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.72), accentMat));
      awning.position.set(0, 2.9, 1.98);
      awning.rotation.x = 0.22;
      group.add(awning);
    } else if (def.facadeStyle === 'tech') {
      // Sleek minimalist silver rooftop fin
      const fin = setShadows(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 0.18), mats.steel));
      fin.position.set(0, bodyHeight + 0.72, 0);
      group.add(fin);
    }

    addLevelUpgrades(group, mats, level, 0.24 + bodyHeight + 0.28, accentMat);
  }

  group.rotation.y = (rotation * Math.PI) / 2;
  return group;
}
