import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ChairSlot } from '../../types';
import {
  BALLOON_POS,
  CREDENZA_POS,
  PLANT_LOCATIONS,
  PODIUM_OFFSET,
  STAGE_POSITION,
  TABLE_CENTER,
  TABLE_SIZE,
} from '../../data/seed';
import {
  clayMat,
  createContactShadowTexture,
  createLaptopScreenTexture,
  createRugTexture,
  glossyToyMat,
} from './toyMaterials';

export interface ChairVisual {
  id: string;
  group: THREE.Group;
  hoverRing: THREE.Mesh;
  hitTarget: THREE.Object3D;
  seatTopY: number;
}

export interface RoomAnimatedRefs {
  stageRing: THREE.Mesh;
  stageOuterRing: THREE.Mesh;
  stageCone: THREE.Mesh;
  stageLight: THREE.PointLight;
  lampGlowLight: THREE.PointLight;
  floatingBalloon: THREE.Group;
  clockMinuteHand: THREE.Object3D;
  clockHourHand: THREE.Object3D;
  rocketGroup: THREE.Group;
  whiteboardFrame: THREE.Mesh;
  whiteboardScreen: THREE.Mesh;
  whiteboardHoverGlow: THREE.Mesh;
  podiumHitTarget: THREE.Object3D;
  tableTopHitTarget: THREE.Object3D;
  floorMesh: THREE.Mesh;
  chairs: ChairVisual[];
}

function addShadowBlob(
  parent: THREE.Object3D,
  tex: THREE.CanvasTexture,
  w: number,
  d: number,
  x = 0,
  z = 0,
  opacity = 0.55
): void {
  const geo = new THREE.PlaneGeometry(w, d);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.012, z);
  parent.add(mesh);
}

/**
 * Builds the entire clay-toy conference room environment matching the reference image:
 * rounded beveled silhouettes, matte-satin PBR finishes, dark slate studio floor,
 * and playful miniature startup props (laptop, lamp, rocket, globe, highlighters, pitcher, duck).
 */
export function buildWarRoomProps(
  scene: THREE.Scene,
  chairsConfig: ChairSlot[],
  whiteboardTexture: THREE.CanvasTexture
): RoomAnimatedRefs {
  const shadowTex = createContactShadowTexture();

  // ---- Back architectural wall (spacious studio backdrop so edges don't interrupt camera) ----
  const backWall = new THREE.Mesh(
    new RoundedBoxGeometry(24.0, 6.4, 0.55, 4, 0.16),
    clayMat('#393e4e', { roughness: 0.88 })
  );
  backWall.position.set(0.1, 3.15, -5.95);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Subtle rounded oak baseboard strip
  const baseboard = new THREE.Mesh(
    new RoundedBoxGeometry(23.8, 0.28, 0.62, 3, 0.08),
    clayMat('#c79b73', { roughness: 0.72 })
  );
  baseboard.position.set(0.1, 0.14, -5.92);
  baseboard.receiveShadow = true;
  scene.add(baseboard);

  // Subtle wall trim rail on far left & right edge
  const leftPillar = new THREE.Mesh(
    new RoundedBoxGeometry(0.45, 6.45, 0.7, 3, 0.14),
    clayMat('#464d63', { roughness: 0.8 })
  );
  leftPillar.position.set(-11.85, 3.15, -5.92);
  leftPillar.castShadow = true;
  scene.add(leftPillar);

  const rightPillar = new THREE.Mesh(
    new RoundedBoxGeometry(0.45, 6.45, 0.7, 3, 0.14),
    clayMat('#464d63', { roughness: 0.8 })
  );
  rightPillar.position.set(12.05, 3.15, -5.92);
  rightPillar.castShadow = true;
  scene.add(rightPillar);

  // ---- Floor placeholder (for raycast walking) ----
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 38),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0.005;
  scene.add(floorMesh);

  // ---- Plush Rounded Rug (oriented straight along the 90-deg table + spaced 10 chairs) ----
  const rugTex = createRugTexture();
  const rug = new THREE.Mesh(
    new RoundedBoxGeometry(8.2, 0.06, 9.8, 4, 0.03),
    new THREE.MeshStandardMaterial({
      map: rugTex,
      roughness: 0.96,
      metalness: 0,
    })
  );
  rug.position.set(TABLE_CENTER.x, 0.03, TABLE_CENTER.z);
  rug.receiveShadow = true;
  scene.add(rug);

  // ---- Central Conference Table (Rotated 90° straight front-to-back for 5+5 spaced chairs) ----
  const tableGroup = new THREE.Group();
  tableGroup.position.set(TABLE_CENTER.x, 0, TABLE_CENTER.z);
  scene.add(tableGroup);

  addShadowBlob(tableGroup, shadowTex, 3.6, 8.2, 0, 0, 0.65);

  const tableTop = new THREE.Mesh(
    new RoundedBoxGeometry(TABLE_SIZE.width, 0.22, TABLE_SIZE.length, 5, 0.09),
    clayMat('#ece2d3', { roughness: 0.65 })
  );
  tableTop.position.y = 1.04;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  tableGroup.add(tableTop);

  // Soft slate-blue chamfered under-apron
  const apron = new THREE.Mesh(
    new RoundedBoxGeometry(TABLE_SIZE.width - 0.6, 0.14, TABLE_SIZE.length - 0.72, 4, 0.06),
    clayMat('#49516a', { roughness: 0.72 })
  );
  apron.position.y = 0.89;
  apron.castShadow = true;
  tableGroup.add(apron);

  // 4 chunky tapered toy wood legs spaced along the straight table
  const legPositions: [number, number][] = [
    [-0.76, -2.95],
    [0.76, -2.95],
    [-0.76, 2.95],
    [0.76, 2.95],
  ];
  legPositions.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 0.92, 20),
      clayMat('#be8e67', { roughness: 0.68 })
    );
    leg.position.set(lx, 0.46, lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    tableGroup.add(leg);

    // Cute cream rubber leg cap
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.145, 0.09, 20),
      clayMat('#f4efe8', { roughness: 0.55 })
    );
    cap.position.set(lx, 0.045, lz);
    tableGroup.add(cap);
  });

  // Recessed central hub pod running neatly down the straight table
  const hubBase = new THREE.Mesh(
    new RoundedBoxGeometry(0.46, 0.05, 1.38, 4, 0.025),
    clayMat('#394054', { roughness: 0.5 })
  );
  hubBase.position.set(0, 1.16, 0);
  tableGroup.add(hubBase);

  const hubGlow = new THREE.Mesh(
    new RoundedBoxGeometry(0.08, 0.03, 0.92, 3, 0.015),
    clayMat('#65b5ff', { emissive: '#65b5ff', emissiveIntensity: 0.95, roughness: 0.2 })
  );
  hubGlow.position.set(0, 1.185, 0);
  tableGroup.add(hubGlow);

  // ---- Tabletop Miniature Props arranged cleanly along the straight table ----
  const tableSurfaceY = 1.15;

  // 1. Open Sky-Blue Toy Laptop (front-left seat)
  const laptop = buildToyLaptop();
  laptop.position.set(-0.48, tableSurfaceY, -1.95);
  laptop.rotation.y = Math.PI / 2 - 0.14;
  tableGroup.add(laptop);

  // 2. Coral Red Hardcover Notebook + Crisp White Notepads
  const redBook = buildToyNotebook('#e54e55', '#fff8f0');
  redBook.position.set(0.55, tableSurfaceY, -1.45);
  redBook.rotation.y = -0.22;
  tableGroup.add(redBook);

  const notePaper = new THREE.Mesh(
    new RoundedBoxGeometry(0.46, 0.045, 0.56, 3, 0.015),
    clayMat('#f7f8fc', { roughness: 0.85 })
  );
  notePaper.position.set(-0.42, tableSurfaceY + 0.022, 1.12);
  notePaper.rotation.y = 0.14;
  notePaper.castShadow = true;
  tableGroup.add(notePaper);

  // Tiny paperclip on white notes
  const clip = new THREE.Mesh(
    new THREE.TorusGeometry(0.06, 0.012, 8, 16),
    clayMat('#94a3b8', { metalness: 0.65, roughness: 0.3 })
  );
  clip.rotation.x = Math.PI / 2;
  clip.position.set(-0.52, tableSurfaceY + 0.052, 0.94);
  tableGroup.add(clip);

  // 3. Sunny Yellow Gooseneck Desk Lamp (back-right edge)
  const { group: lampGroup, light: lampGlowLight } = buildToyDeskLamp();
  lampGroup.position.set(0.68, tableSurfaceY, -2.52);
  lampGroup.rotation.y = -2.1;
  tableGroup.add(lampGroup);

  // 4. Pastel Highlighter Trio (pink, mint, yellow)
  const markerColors = ['#ec699e', '#57d1a5', '#ffc84a'];
  markerColors.forEach((mc, i) => {
    const marker = buildToyHighlighter(mc);
    marker.position.set(0.44 + i * 0.12, tableSurfaceY + 0.032, 1.72);
    marker.rotation.set(Math.PI / 2, 0, 0.35 + i * 0.12);
    tableGroup.add(marker);
  });

  // 5. Blue Translucent Water Pitcher + 2 Tiny Ceramic Mugs
  const pitcher = buildWaterPitcher();
  pitcher.position.set(0.0, tableSurfaceY, -1.0);
  tableGroup.add(pitcher);

  const mug1 = buildToyMug('#ff8e52');
  mug1.position.set(-0.62, tableSurfaceY, 0.25);
  tableGroup.add(mug1);

  const mug2 = buildToyMug('#9f85ff');
  mug2.position.set(0.62, tableSurfaceY, 0.72);
  tableGroup.add(mug2);

  // 6. Chunky Grey Calculator
  const calc = buildToyCalculator();
  calc.position.set(-0.46, tableSurfaceY, 2.28);
  calc.rotation.y = 0.22;
  tableGroup.add(calc);

  // 7. Pencil Holder Cup with colorful pencils
  const pencilCup = buildPencilCup();
  pencilCup.position.set(0.48, tableSurfaceY, 2.48);
  tableGroup.add(pencilCup);

  // ---- Clickable Toy Swivel Chairs ----
  const chairs: ChairVisual[] = chairsConfig.map((slot) => {
    const chairVis = buildToyChair(slot, shadowTex);
    scene.add(chairVis.group);
    return chairVis;
  });

  // ---- Speaker Stage / Podium (front-left) ----
  const stageGroup = new THREE.Group();
  stageGroup.position.set(STAGE_POSITION.x, 0, STAGE_POSITION.z);
  scene.add(stageGroup);

  addShadowBlob(stageGroup, shadowTex, 3.8, 3.0, 0.05, 0.1, 0.6);

  // Raised rounded clay platform
  const stagePlatform = new THREE.Mesh(
    new THREE.CylinderGeometry(1.48, 1.58, 0.22, 48),
    clayMat('#43495f', { roughness: 0.7 })
  );
  stagePlatform.position.set(0.15, 0.11, 0.15);
  stagePlatform.receiveShadow = true;
  stagePlatform.castShadow = true;
  stageGroup.add(stagePlatform);

  // Warm rim ring on stage platform
  const stageRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.49, 0.045, 16, 48),
    clayMat('#6c7696', { roughness: 0.45 })
  );
  stageRim.rotation.x = Math.PI / 2;
  stageRim.position.set(0.15, 0.22, 0.15);
  stageGroup.add(stageRim);

  // Active Spotlight Pulse Rings
  const stageRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.92, 48),
    new THREE.MeshBasicMaterial({
      color: '#ffc84a',
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  stageRing.rotation.x = -Math.PI / 2;
  stageRing.position.set(0, 0.235, 0);
  stageGroup.add(stageRing);

  const stageOuterRing = new THREE.Mesh(
    new THREE.RingGeometry(1.12, 1.24, 48),
    new THREE.MeshBasicMaterial({
      color: '#65b5ff',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  stageOuterRing.rotation.x = -Math.PI / 2;
  stageOuterRing.position.set(0, 0.234, 0);
  stageGroup.add(stageOuterRing);

  // Soft volumetric spotlight cone above stage
  const stageCone = new THREE.Mesh(
    new THREE.ConeGeometry(1.65, 4.4, 36, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ffe5a3',
      transparent: true,
      opacity: 0.05,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  stageCone.position.set(0, 2.42, 0);
  stageGroup.add(stageCone);

  const stageLight = new THREE.PointLight('#ffdca0', 0.4, 7, 1.6);
  stageLight.position.set(0, 2.9, 0.35);
  stageGroup.add(stageLight);

  // Podium Lectern (uses shared PODIUM_OFFSET so hitbox & mesh match)
  const podium = buildToyPodium();
  podium.position.set(PODIUM_OFFSET.x, 0.22, PODIUM_OFFSET.z);
  podium.rotation.y = 0.58;
  stageGroup.add(podium);

  // ---- Front Wall Whiteboard / Strategy Screen ----
  const wbGroup = new THREE.Group();
  wbGroup.position.set(1.05, 3.0, -5.42);
  scene.add(wbGroup);

  const whiteboardFrame = new THREE.Mesh(
    new RoundedBoxGeometry(6.95, 3.22, 0.22, 4, 0.1),
    clayMat('#2b3040', { roughness: 0.55 })
  );
  whiteboardFrame.castShadow = true;
  whiteboardFrame.userData = { role: 'whiteboard' };
  wbGroup.add(whiteboardFrame);

  const whiteboardScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(6.48, 2.86),
    new THREE.MeshStandardMaterial({
      map: whiteboardTexture,
      roughness: 0.35,
      metalness: 0.02,
      emissive: new THREE.Color('#eef4ff'),
      emissiveMap: whiteboardTexture,
      emissiveIntensity: 0.22,
    })
  );
  whiteboardScreen.position.z = 0.12;
  whiteboardScreen.userData = { role: 'whiteboard' };
  wbGroup.add(whiteboardScreen);

  const whiteboardHoverGlow = new THREE.Mesh(
    new RoundedBoxGeometry(7.16, 3.42, 0.06, 4, 0.12),
    new THREE.MeshBasicMaterial({
      color: '#65b5ff',
      transparent: true,
      opacity: 0.0,
    })
  );
  whiteboardHoverGlow.position.z = -0.04;
  wbGroup.add(whiteboardHoverGlow);

  // Whiteboard marker tray + tiny pastel markers
  const tray = new THREE.Mesh(
    new RoundedBoxGeometry(3.2, 0.12, 0.24, 3, 0.04),
    clayMat('#49526c', { roughness: 0.6 })
  );
  tray.position.set(0, -1.66, 0.18);
  wbGroup.add(tray);

  ['#65b5ff', '#ff768a', '#57d1a5'].forEach((col, i) => {
    const m = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.036, 0.18, 6, 12),
      clayMat(col, { roughness: 0.45 })
    );
    m.rotation.z = Math.PI / 2;
    m.position.set(-0.75 + i * 0.38, -1.56, 0.21);
    wbGroup.add(m);
  });
  const eraser = new THREE.Mesh(
    new RoundedBoxGeometry(0.28, 0.1, 0.13, 3, 0.03),
    clayMat('#57b89c', { roughness: 0.78 })
  );
  eraser.position.set(0.82, -1.55, 0.21);
  wbGroup.add(eraser);

  // ---- Cozy Wall Details (Clock + Framed Pastel Art) ----
  const { group: clockGroup, hourHand, minuteHand } = buildToyClock();
  clockGroup.position.set(-4.3, 3.5, -5.48);
  scene.add(clockGroup);

  const art1 = buildFramedArt('#ff964f', '#ffe5be');
  art1.position.set(6.05, 3.35, -5.49);
  scene.add(art1);

  const art2 = buildFramedArt('#65b5ff', '#d6ecff');
  art2.position.set(-6.35, 2.75, -5.49);
  art2.scale.setScalar(0.86);
  scene.add(art2);

  // ---- Side Credenza / Display Shelf (matches shared CREDENZA_POS hitbox) ----
  const credenza = new THREE.Group();
  credenza.position.set(CREDENZA_POS.x, 0, CREDENZA_POS.z);
  credenza.rotation.y = -0.35;
  scene.add(credenza);

  addShadowBlob(credenza, shadowTex, 3.2, 1.5, 0, 0, 0.55);

  const cabinet = new THREE.Mesh(
    new RoundedBoxGeometry(2.65, 1.05, 0.96, 4, 0.1),
    clayMat('#d4a77f', { roughness: 0.72 })
  );
  cabinet.position.y = 0.66;
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  credenza.add(cabinet);

  // Cabinet doors accent
  [-0.64, 0.64].forEach((dx) => {
    const door = new THREE.Mesh(
      new RoundedBoxGeometry(1.12, 0.82, 0.08, 3, 0.04),
      clayMat('#e6c6a7', { roughness: 0.68 })
    );
    door.position.set(dx, 0.66, 0.47);
    credenza.add(door);

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 16),
      clayMat('#464d63', { roughness: 0.45 })
    );
    knob.position.set(dx > 0 ? dx - 0.35 : dx + 0.35, 0.66, 0.53);
    credenza.add(knob);
  });

  // Short rounded legs under credenza
  [
    [-1.08, -0.3],
    [1.08, -0.3],
    [-1.08, 0.3],
    [1.08, 0.3],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.06, 0.22, 16),
      clayMat('#464d63', { roughness: 0.6 })
    );
    leg.position.set(lx, 0.11, lz);
    credenza.add(leg);
  });

  // Rocket Ship (signature Aerolette toy prop from reference row 6!)
  const rocketGroup = buildAeroletteRocket();
  rocketGroup.position.set(-0.72, 1.19, 0.02);
  rocketGroup.rotation.y = 0.32;
  credenza.add(rocketGroup);

  // Cute Globe (from reference row 6!)
  const globe = buildToyGlobe();
  globe.position.set(0.28, 1.19, -0.02);
  credenza.add(globe);

  // Cute Yellow Rubber Duck Easter Egg (from reference row 7!)
  const duck = buildToyDuck();
  duck.position.set(0.95, 1.19, 0.12);
  duck.rotation.y = -0.7;
  credenza.add(duck);

  // ---- Potted Chunky Plants (positions match shared PLANT_LOCATIONS hitboxes) ----
  PLANT_LOCATIONS.forEach((pl) => {
    const plant = buildPottedPlant(pl.scale, pl.pot, pl.leaf);
    plant.position.set(pl.x, 0, pl.z);
    addShadowBlob(plant, shadowTex, 1.55 * pl.scale, 1.55 * pl.scale, 0, 0, 0.5);
    scene.add(plant);
  });

  // ---- Playful Sunny Orange Floating Balloon (shares BALLOON_POS hitbox) ----
  const floatingBalloon = buildToyBalloon('#ffab38');
  floatingBalloon.position.set(BALLOON_POS.x, 2.65, BALLOON_POS.z);
  scene.add(floatingBalloon);

  return {
    stageRing,
    stageOuterRing,
    stageCone,
    stageLight,
    lampGlowLight,
    floatingBalloon,
    clockMinuteHand: minuteHand,
    clockHourHand: hourHand,
    rocketGroup,
    whiteboardFrame,
    whiteboardScreen,
    whiteboardHoverGlow,
    podiumHitTarget: podium,
    tableTopHitTarget: tableTop,
    floorMesh,
    chairs,
  };
}

function buildToyChair(slot: ChairSlot, shadowTex: THREE.CanvasTexture): ChairVisual {
  const group = new THREE.Group();
  group.position.set(slot.position.x, 0, slot.position.z);
  group.rotation.y = slot.rotation;
  group.userData = { role: 'chair', chairId: slot.id };

  addShadowBlob(group, shadowTex, 1.25, 1.25, 0, 0, 0.48);

  // Tight box hitbox matching the exact physical chair cushion & backrest
  const hitTarget = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 1.18, 0.82),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitTarget.position.set(0, 0.68, -0.02);
  hitTarget.userData = { role: 'chair', chairId: slot.id };
  group.add(hitTarget);

  // Hover indicator ring on floor
  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.7, 36),
    new THREE.MeshBasicMaterial({
      color: slot.accentColor,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.position.y = 0.045;
  group.add(hoverRing);

  // 5-star toy swivel base
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.075, 0.44, 16),
    clayMat('#495064', { roughness: 0.45, metalness: 0.25 })
  );
  stem.position.y = 0.3;
  stem.castShadow = true;
  group.add(stem);

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.06, 0.08, 2, 0.03),
      clayMat('#3c4254', { roughness: 0.5 })
    );
    arm.position.set(Math.cos(angle) * 0.2, 0.1, Math.sin(angle) * 0.2);
    arm.rotation.y = -angle;
    arm.castShadow = true;
    group.add(arm);

    const wheel = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      clayMat('#272a36', { roughness: 0.65 })
    );
    wheel.position.set(Math.cos(angle) * 0.38, 0.055, Math.sin(angle) * 0.38);
    group.add(wheel);
  }

  // Plump rounded seat cushion
  const cushion = new THREE.Mesh(
    new RoundedBoxGeometry(0.84, 0.17, 0.8, 5, 0.08),
    clayMat('#eef2f8', { roughness: 0.78 })
  );
  cushion.position.y = 0.57;
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  cushion.userData = { role: 'chair', chairId: slot.id };
  group.add(cushion);

  // Colored seat rim shell (makes each founder seat immediately readable!)
  const shell = new THREE.Mesh(
    new RoundedBoxGeometry(0.88, 0.09, 0.84, 4, 0.045),
    clayMat(slot.accentColor, { roughness: 0.62 })
  );
  shell.position.y = 0.49;
  shell.castShadow = true;
  group.add(shell);

  // Rounded curved backrest
  const backrest = new THREE.Mesh(
    new RoundedBoxGeometry(0.84, 0.64, 0.16, 5, 0.075),
    clayMat(slot.accentColor, { roughness: 0.65 })
  );
  backrest.position.set(0, 0.94, -0.34);
  backrest.rotation.x = -0.1;
  backrest.castShadow = true;
  backrest.receiveShadow = true;
  backrest.userData = { role: 'chair', chairId: slot.id };
  group.add(backrest);

  // Soft back pad accent
  const pad = new THREE.Mesh(
    new RoundedBoxGeometry(0.68, 0.46, 0.07, 4, 0.035),
    clayMat('#f8fafc', { roughness: 0.8 })
  );
  pad.position.set(0, 0.95, -0.26);
  pad.rotation.x = -0.1;
  group.add(pad);

  // Cute stubby armrests
  [-0.43, 0.43].forEach((ax) => {
    const rest = new THREE.Mesh(
      new RoundedBoxGeometry(0.11, 0.07, 0.48, 3, 0.035),
      clayMat('#464d63', { roughness: 0.55 })
    );
    rest.position.set(ax, 0.78, -0.05);
    rest.castShadow = true;
    group.add(rest);

    const post = new THREE.Mesh(
      new RoundedBoxGeometry(0.07, 0.24, 0.07, 2, 0.02),
      clayMat('#464d63', { roughness: 0.55 })
    );
    post.position.set(ax, 0.64, -0.08);
    group.add(post);
  });

  return {
    id: slot.id,
    group,
    hoverRing,
    hitTarget,
    seatTopY: 0.64,
  };
}

function buildToyPodium(): THREE.Group {
  const g = new THREE.Group();
  g.userData = { role: 'podium' };

  const base = new THREE.Mesh(
    new RoundedBoxGeometry(0.84, 0.1, 0.6, 4, 0.04),
    clayMat('#464e66', { roughness: 0.62 })
  );
  base.position.y = 0.05;
  base.castShadow = true;
  base.userData = { role: 'podium' };
  g.add(base);

  // Shorter lectern body so the speaker stands clearly visible behind it
  const body = new THREE.Mesh(
    new RoundedBoxGeometry(0.62, 0.62, 0.42, 4, 0.07),
    clayMat('#d9a97c', { roughness: 0.7 })
  );
  body.position.y = 0.4;
  body.castShadow = true;
  body.userData = { role: 'podium' };
  g.add(body);

  // Cute front Aerolette badge strip
  const badge = new THREE.Mesh(
    new RoundedBoxGeometry(0.32, 0.14, 0.04, 3, 0.02),
    clayMat('#65b5ff', { emissive: '#65b5ff', emissiveIntensity: 0.35, roughness: 0.3 })
  );
  badge.position.set(0, 0.5, 0.22);
  g.add(badge);

  // Angled lectern top
  const top = new THREE.Mesh(
    new RoundedBoxGeometry(0.82, 0.075, 0.54, 4, 0.035),
    clayMat('#f2eae0', { roughness: 0.6 })
  );
  top.position.set(0, 0.74, 0.02);
  top.rotation.x = 0.22;
  top.castShadow = true;
  top.userData = { role: 'podium' };
  g.add(top);

  // Tiny curved microphone stem + foam head
  const micStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.018, 0.22, 12),
    clayMat('#374151', { roughness: 0.4, metalness: 0.5 })
  );
  micStem.position.set(0.18, 0.87, 0.05);
  micStem.rotation.x = -0.35;
  g.add(micStem);

  const micHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 14, 14),
    clayMat('#272b36', { roughness: 0.85 })
  );
  micHead.position.set(0.18, 0.98, -0.01);
  g.add(micHead);

  return g;
}

function buildToyLaptop(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new RoundedBoxGeometry(0.76, 0.05, 0.54, 4, 0.022),
    clayMat('#8fc2ff', { roughness: 0.42 })
  );
  base.position.y = 0.025;
  base.castShadow = true;
  g.add(base);

  const keys = new THREE.Mesh(
    new RoundedBoxGeometry(0.62, 0.015, 0.28, 2, 0.006),
    clayMat('#dfe8f6', { roughness: 0.55 })
  );
  keys.position.set(0, 0.054, -0.06);
  g.add(keys);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.04, -0.25);
  lidPivot.rotation.x = -0.34;
  g.add(lidPivot);

  const lid = new THREE.Mesh(
    new RoundedBoxGeometry(0.76, 0.5, 0.045, 4, 0.022),
    clayMat('#62a8ff', { roughness: 0.4 })
  );
  lid.position.set(0, 0.25, 0);
  lid.castShadow = true;
  lidPivot.add(lid);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.66, 0.4),
    new THREE.MeshBasicMaterial({ map: createLaptopScreenTexture() })
  );
  screen.position.set(0, 0.255, 0.026);
  lidPivot.add(screen);

  return g;
}

function buildToyNotebook(coverColor: string, pageColor: string): THREE.Group {
  const g = new THREE.Group();
  const cover = new THREE.Mesh(
    new RoundedBoxGeometry(0.46, 0.09, 0.58, 4, 0.03),
    clayMat(coverColor, { roughness: 0.65 })
  );
  cover.position.y = 0.045;
  cover.castShadow = true;
  g.add(cover);

  const pages = new THREE.Mesh(
    new RoundedBoxGeometry(0.42, 0.06, 0.52, 2, 0.01),
    clayMat(pageColor, { roughness: 0.85 })
  );
  pages.position.set(0.025, 0.045, 0);
  g.add(pages);

  const bookmark = new THREE.Mesh(
    new RoundedBoxGeometry(0.05, 0.02, 0.14, 2, 0.008),
    clayMat('#ffc84a', { roughness: 0.5 })
  );
  bookmark.position.set(0.08, 0.095, 0.29);
  g.add(bookmark);
  return g;
}

function buildToyDeskLamp(): { group: THREE.Group; light: THREE.PointLight } {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.26, 0.07, 24),
    clayMat('#ffc038', { roughness: 0.48 })
  );
  base.position.y = 0.035;
  base.castShadow = true;
  g.add(base);

  const arm1 = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.03, 0.42, 6, 12),
    clayMat('#cbd5e1', { roughness: 0.4, metalness: 0.35 })
  );
  arm1.position.set(0, 0.28, -0.05);
  arm1.rotation.x = -0.35;
  g.add(arm1);

  const arm2 = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.028, 0.36, 6, 12),
    clayMat('#cbd5e1', { roughness: 0.4, metalness: 0.35 })
  );
  arm2.position.set(0, 0.58, 0.08);
  arm2.rotation.x = 0.72;
  g.add(arm2);

  const shade = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    clayMat('#ffc038', { roughness: 0.42 })
  );
  shade.position.set(0, 0.63, 0.28);
  shade.rotation.x = 0.65;
  shade.castShadow = true;
  g.add(shade);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 16, 16),
    clayMat('#fff5cc', { emissive: '#ffd56b', emissiveIntensity: 1.8, roughness: 0.1 })
  );
  bulb.position.set(0, 0.56, 0.32);
  g.add(bulb);

  const light = new THREE.PointLight('#ffd27d', 1.35, 3.8, 1.8);
  light.position.set(0, 0.48, 0.42);
  g.add(light);

  return { group: g, light };
}

function buildToyHighlighter(color: string): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new RoundedBoxGeometry(0.075, 0.28, 0.055, 3, 0.022),
    clayMat(color, { roughness: 0.42 })
  );
  g.add(body);
  const cap = new THREE.Mesh(
    new RoundedBoxGeometry(0.08, 0.1, 0.06, 3, 0.022),
    clayMat('#e2e8f0', { roughness: 0.5 })
  );
  cap.position.y = 0.14;
  g.add(cap);
  return g;
}

function buildWaterPitcher(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 24, 20),
    glossyToyMat('#68c8ff', {
      roughness: 0.14,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.85,
      emissive: '#3ca3e8',
      emissiveIntensity: 0.12,
    })
  );
  body.scale.set(1, 1.18, 1);
  body.position.y = 0.19;
  body.castShadow = true;
  g.add(body);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.1, 0.14, 20),
    glossyToyMat('#9de0ff', { transparent: true, opacity: 0.85, roughness: 0.12 })
  );
  neck.position.y = 0.4;
  g.add(neck);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.024, 10, 20, Math.PI * 1.25),
    glossyToyMat('#bceaff', { transparent: true, opacity: 0.82 })
  );
  handle.position.set(0.16, 0.27, 0);
  handle.rotation.z = -0.6;
  g.add(handle);

  return g;
}

function buildToyMug(color: string): THREE.Group {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.088, 0.19, 20),
    glossyToyMat(color, { roughness: 0.28, clearcoat: 0.55 })
  );
  cup.position.y = 0.095;
  cup.castShadow = true;
  g.add(cup);

  const coffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.082, 0.02, 18),
    clayMat('#4e342e', { roughness: 0.45 })
  );
  coffee.position.y = 0.175;
  g.add(coffee);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.052, 0.016, 8, 16, Math.PI * 1.4),
    glossyToyMat(color, { roughness: 0.28 })
  );
  handle.position.set(0.095, 0.1, 0);
  handle.rotation.z = -Math.PI * 0.7;
  g.add(handle);

  return g;
}

function buildToyCalculator(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new RoundedBoxGeometry(0.32, 0.06, 0.44, 3, 0.025),
    clayMat('#667085', { roughness: 0.55 })
  );
  body.position.y = 0.03;
  body.castShadow = true;
  g.add(body);

  const screen = new THREE.Mesh(
    new RoundedBoxGeometry(0.24, 0.02, 0.09, 2, 0.01),
    clayMat('#bfe6c9', { roughness: 0.3 })
  );
  screen.position.set(0, 0.058, -0.12);
  g.add(screen);

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const btn = new THREE.Mesh(
        new RoundedBoxGeometry(0.06, 0.025, 0.055, 2, 0.01),
        clayMat(r === 2 && c === 2 ? '#57d1a5' : '#e2e8f0', { roughness: 0.5 })
      );
      btn.position.set(-0.085 + c * 0.085, 0.06, -0.01 + r * 0.08);
      g.add(btn);
    }
  }
  return g;
}

function buildPencilCup(): THREE.Group {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.095, 0.24, 20),
    clayMat('#5baeff', { roughness: 0.52 })
  );
  cup.position.y = 0.12;
  cup.castShadow = true;
  g.add(cup);

  const cols = ['#ffc84a', '#ff768a', '#57d1a5'];
  cols.forEach((c, i) => {
    const p = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.32, 10),
      clayMat(c, { roughness: 0.5 })
    );
    p.position.set((i - 1) * 0.04, 0.22, (i % 2) * 0.02 - 0.01);
    p.rotation.z = (i - 1) * 0.22;
    g.add(p);
  });
  return g;
}

/**
 * Red-and-blue miniature rocket echoing the reference image's iconic toy rocket!
 */
function buildAeroletteRocket(): THREE.Group {
  const g = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 24, 24),
    glossyToyMat('#2e7de9', { roughness: 0.32, clearcoat: 0.6 })
  );
  body.scale.set(1, 1.55, 1);
  body.position.y = 0.42;
  body.castShadow = true;
  g.add(body);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.26, 24),
    glossyToyMat('#e94e4e', { roughness: 0.3, clearcoat: 0.6 })
  );
  nose.position.y = 0.78;
  nose.castShadow = true;
  g.add(nose);

  const windowRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.022, 12, 24),
    clayMat('#cbd5e1', { roughness: 0.35 })
  );
  windowRim.position.set(0, 0.48, 0.21);
  g.add(windowRim);

  const windowGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.09, 24),
    glossyToyMat('#7ed9ff', {
      roughness: 0.1,
      emissive: '#65cfff',
      emissiveIntensity: 0.35,
    })
  );
  windowGlass.position.set(0, 0.48, 0.215);
  g.add(windowGlass);

  // 3 plump red fins
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const fin = new THREE.Mesh(
      new RoundedBoxGeometry(0.08, 0.28, 0.22, 3, 0.035),
      glossyToyMat('#e94e4e', { roughness: 0.32, clearcoat: 0.5 })
    );
    fin.position.set(Math.sin(a) * 0.23, 0.22, Math.cos(a) * 0.23);
    fin.rotation.y = a;
    fin.rotation.x = 0.25;
    fin.castShadow = true;
    g.add(fin);
  }

  return g;
}

function buildToyGlobe(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 0.06, 20),
    clayMat('#7d879c', { roughness: 0.55 })
  );
  base.position.y = 0.03;
  g.add(base);

  const arc = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.025, 10, 28, Math.PI * 1.1),
    clayMat('#9aa3b5', { roughness: 0.45 })
  );
  arc.position.y = 0.36;
  arc.rotation.z = Math.PI * 0.48;
  g.add(arc);

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 24, 24),
    glossyToyMat('#5dbbf2', { roughness: 0.32, clearcoat: 0.45 })
  );
  sphere.position.y = 0.36;
  sphere.castShadow = true;
  g.add(sphere);

  // Cute mint continent blobs
  const blobs: [number, number, number, number][] = [
    [0.08, 0.06, 0.19, 0.09],
    [-0.1, 0.09, 0.16, 0.075],
    [0.14, -0.06, 0.13, 0.07],
    [-0.08, -0.04, -0.19, 0.09],
  ];
  blobs.forEach(([x, y, z, r]) => {
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(r, 12, 12),
      clayMat('#67cc8e', { roughness: 0.6 })
    );
    b.scale.set(1.2, 0.9, 0.45);
    b.position.set(x, 0.36 + y, z);
    b.lookAt(0, 0.36, 0);
    g.add(b);
  });

  return g;
}

function buildToyDuck(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 18, 16),
    glossyToyMat('#ffc02e', { roughness: 0.28, clearcoat: 0.55 })
  );
  body.scale.set(1, 0.85, 1.25);
  body.position.y = 0.12;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 18, 16),
    glossyToyMat('#ffc02e', { roughness: 0.28, clearcoat: 0.55 })
  );
  head.position.set(0, 0.26, 0.08);
  head.castShadow = true;
  g.add(head);

  const beak = new THREE.Mesh(
    new RoundedBoxGeometry(0.08, 0.036, 0.08, 2, 0.015),
    clayMat('#ff7a29', { roughness: 0.4 })
  );
  beak.position.set(0, 0.25, 0.19);
  g.add(beak);

  [-0.04, 0.04].forEach((ex) => {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 8, 8),
      clayMat('#1e293b', { roughness: 0.2 })
    );
    eye.position.set(ex, 0.29, 0.17);
    g.add(eye);
  });
  return g;
}

function buildPottedPlant(
  scale: number,
  potColor: string,
  leafColor: string
): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.31, 0.62, 24),
    clayMat(potColor, { roughness: 0.72 })
  );
  pot.position.y = 0.31;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.065, 14, 28),
    clayMat(potColor, { roughness: 0.68 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.61;
  g.add(rim);

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 0.06, 20),
    clayMat('#5d4037', { roughness: 0.9 })
  );
  soil.position.y = 0.59;
  g.add(soil);

  // Plump rounded clay bush/monstera leaves
  const leafSpecs: [number, number, number, number][] = [
    [0, 1.05, 0, 0.36],
    [-0.28, 0.88, 0.16, 0.26],
    [0.29, 0.92, -0.14, 0.28],
    [0.14, 1.18, 0.22, 0.22],
    [-0.18, 1.16, -0.2, 0.24],
    [0, 0.82, 0.3, 0.21],
  ];
  leafSpecs.forEach(([x, y, z, r], i) => {
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 16),
      clayMat(i % 2 === 0 ? leafColor : '#67cf9c', { roughness: 0.6 })
    );
    leaf.position.set(x, y, z);
    leaf.scale.set(1, 1.15, 0.95);
    leaf.castShadow = true;
    g.add(leaf);
  });

  return g;
}

function buildToyBalloon(color: string): THREE.Group {
  const g = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 26, 24),
    glossyToyMat(color, { roughness: 0.24, clearcoat: 0.65 })
  );
  sphere.scale.set(1, 1.14, 1);
  sphere.castShadow = true;
  g.add(sphere);

  const knot = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.08, 12),
    glossyToyMat(color, { roughness: 0.3 })
  );
  knot.position.y = -0.5;
  g.add(knot);

  const stringMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1.9, 8),
    clayMat('#d4dae8', { roughness: 0.65 })
  );
  stringMesh.position.y = -1.46;
  g.add(stringMesh);

  return g;
}

function buildToyClock(): {
  group: THREE.Group;
  hourHand: THREE.Object3D;
  minuteHand: THREE.Object3D;
} {
  const group = new THREE.Group();
  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.14, 36),
    clayMat('#ffc84a', { roughness: 0.55 })
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.castShadow = true;
  group.add(bezel);

  const face = new THREE.Mesh(
    new THREE.CylinderGeometry(0.51, 0.51, 0.15, 36),
    clayMat('#f8fafd', { roughness: 0.6 })
  );
  face.rotation.x = Math.PI / 2;
  face.position.z = 0.01;
  group.add(face);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tick = new THREE.Mesh(
      new RoundedBoxGeometry(0.06, 0.12, 0.03, 2, 0.01),
      clayMat('#334155', { roughness: 0.5 })
    );
    tick.position.set(Math.sin(a) * 0.38, Math.cos(a) * 0.38, 0.09);
    tick.rotation.z = -a;
    group.add(tick);
  }

  const hourHand = new THREE.Group();
  hourHand.position.z = 0.1;
  const hh = new THREE.Mesh(
    new RoundedBoxGeometry(0.055, 0.25, 0.025, 2, 0.01),
    clayMat('#1e293b', { roughness: 0.4 })
  );
  hh.position.y = 0.1;
  hourHand.add(hh);
  group.add(hourHand);

  const minuteHand = new THREE.Group();
  minuteHand.position.z = 0.11;
  const mh = new THREE.Mesh(
    new RoundedBoxGeometry(0.04, 0.34, 0.025, 2, 0.01),
    clayMat('#ff6e6e', { roughness: 0.4 })
  );
  mh.position.y = 0.14;
  minuteHand.add(mh);
  group.add(minuteHand);

  return { group, hourHand, minuteHand };
}

function buildFramedArt(accent: string, bg: string): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(
    new RoundedBoxGeometry(1.55, 1.95, 0.14, 3, 0.06),
    clayMat('#49516a', { roughness: 0.65 })
  );
  frame.castShadow = true;
  g.add(frame);

  const canvas = new THREE.Mesh(
    new RoundedBoxGeometry(1.32, 1.72, 0.05, 2, 0.02),
    clayMat(bg, { roughness: 0.78 })
  );
  canvas.position.z = 0.06;
  g.add(canvas);

  const shape1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 20, 20),
    clayMat(accent, { roughness: 0.55 })
  );
  shape1.scale.set(1, 1, 0.18);
  shape1.position.set(-0.1, 0.22, 0.1);
  g.add(shape1);

  const shape2 = new THREE.Mesh(
    new RoundedBoxGeometry(0.76, 0.26, 0.08, 3, 0.04),
    clayMat('#334155', { roughness: 0.65 })
  );
  shape2.position.set(0.05, -0.42, 0.1);
  g.add(shape2);

  return g;
}
