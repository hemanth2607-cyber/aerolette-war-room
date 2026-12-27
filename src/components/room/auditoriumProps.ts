import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  AUDITORIUM_ROWS,
  AUDITORIUM_ROW_Z_START,
  AUDITORIUM_ROW_Z_STEP,
  AUDITORIUM_SEATS,
  AUDITORIUM_STAGE,
  AUDITORIUM_TIER_STEP,
} from '../../data/seed';
import { clayMat } from './toyMaterials';

export interface AuditoriumSceneRefs {
  stageFloorHitTarget: THREE.Object3D;
  whiteboardFrame: THREE.Mesh;
  whiteboardScreen: THREE.Mesh;
  whiteboardHoverGlow: THREE.Mesh;
  stageRing: THREE.Mesh;
  stageLight: THREE.PointLight;
}

function createWoodStageTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d3a572';
  ctx.fillRect(0, 0, w, h);

  // Clean horizontal warm oak planks inspired by the pasted auditorium reference photo
  const plankH = 32;
  for (let y = 0; y < h; y += plankH) {
    const shade = (Math.sin(y * 0.37) * 8) | 0;
    ctx.fillStyle = `rgb(${210 + shade}, ${163 + shade}, ${112 + shade})`;
    ctx.fillRect(0, y, w, plankH - 2);
    ctx.fillStyle = 'rgba(102, 66, 36, 0.16)';
    ctx.fillRect(0, y + plankH - 2, w, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

/**
 * Builds a spacious modern Townhall Auditorium (inspired by the reference photo):
 * - Curved warm-oak center raised stage with side & center stairs
 * - Acoustic slate-grey paneled walls + glowing observation booth window + ceiling light baffles
 * - 150 stepped stadium seats rendered via InstancedMesh for locked 60fps
 * - Giant presentation screen behind the stage
 */
export function buildAuditoriumRoom(
  scene: THREE.Scene,
  screenTexture: THREE.CanvasTexture
): AuditoriumSceneRefs {
  // ---- Spacious Acoustic Back & Side Walls ----
  const wallMat = clayMat('#474c56', { roughness: 0.88 });
  const trimMat = clayMat('#b89268', { roughness: 0.72 });

  // Back wall behind giant stage screen (pushed generously back so walls never interrupt camera)
  const stageBackWall = new THREE.Mesh(
    new RoundedBoxGeometry(42.6, 14.5, 0.7, 3, 0.12),
    wallMat
  );
  stageBackWall.position.set(0, 7.0, -11.0);
  stageBackWall.receiveShadow = true;
  scene.add(stageBackWall);

  // Side acoustic paneled walls (widened to ±21.0 with deep rear clearance to z = +33.0)
  [-21.0, 21.0].forEach((wx) => {
    const wall = new THREE.Mesh(
      new RoundedBoxGeometry(0.7, 14.5, 44.0, 3, 0.12),
      wallMat
    );
    wall.position.set(wx, 7.0, 11.0);
    wall.receiveShadow = true;
    scene.add(wall);

    // Subtle oak acoustic cornice rail (echoes reference photo)
    const rail = new THREE.Mesh(
      new RoundedBoxGeometry(0.95, 0.38, 43.2, 2, 0.06),
      trimMat
    );
    rail.position.set(wx > 0 ? wx - 0.18 : wx + 0.18, 7.6, 11.0);
    scene.add(rail);

    // Acoustic panel groove accents
    for (let z = -6; z <= 27; z += 5.2) {
      const panel = new THREE.Mesh(
        new RoundedBoxGeometry(0.18, 5.2, 4.3, 2, 0.05),
        clayMat('#535864', { roughness: 0.9 })
      );
      panel.position.set(wx > 0 ? wx - 0.42 : wx + 0.42, 4.2, z);
      scene.add(panel);
    }
  });

  // Glowing cool-blue control/observation window on left side wall (straight from reference!)
  const boothWindow = new THREE.Mesh(
    new RoundedBoxGeometry(0.24, 1.5, 4.0, 2, 0.06),
    clayMat('#8ec5ff', { emissive: '#65b5ff', emissiveIntensity: 0.45, roughness: 0.15 })
  );
  boothWindow.position.set(-20.58, 6.2, 10.5);
  scene.add(boothWindow);

  // Overhead warm ceiling light baffles raised generously so they never obstruct camera views
  for (let i = 0; i < 5; i++) {
    const bz = -4.5 + i * 7.2;
    const baffle = new THREE.Mesh(
      new RoundedBoxGeometry(36, 0.38, 2.3, 2, 0.08),
      clayMat('#bfa281', { roughness: 0.78 })
    );
    baffle.position.set(0, 14.0, bz);
    scene.add(baffle);

    // Warm glowing downlights per baffle
    [-12, -4, 4, 12].forEach((lx) => {
      const dot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.1, 16),
        clayMat('#fff4d4', { emissive: '#ffdf9e', emissiveIntensity: 1.45, roughness: 0.1 })
      );
      dot.position.set(lx, 13.78, bz);
      scene.add(dot);
    });
  }

  // ---- Spacious Warm-Oak Raised Center Stage ----
  const stageTex = createWoodStageTexture();
  const stageMat = new THREE.MeshStandardMaterial({
    map: stageTex,
    roughness: 0.62,
    metalness: 0.04,
  });

  const stagePlatform = new THREE.Mesh(
    new RoundedBoxGeometry(
      AUDITORIUM_STAGE.width,
      AUDITORIUM_STAGE.elevation,
      AUDITORIUM_STAGE.depth,
      4,
      0.16
    ),
    stageMat
  );
  stagePlatform.position.set(
    AUDITORIUM_STAGE.centerX,
    AUDITORIUM_STAGE.elevation / 2,
    AUDITORIUM_STAGE.centerZ
  );
  stagePlatform.receiveShadow = true;
  stagePlatform.castShadow = true;
  scene.add(stagePlatform);

  // Invisible walkable hit plane on top of stage for Host click-to-walk
  const stageFloorHitTarget = new THREE.Mesh(
    new THREE.PlaneGeometry(AUDITORIUM_STAGE.width - 0.6, AUDITORIUM_STAGE.depth - 0.6),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  stageFloorHitTarget.rotation.x = -Math.PI / 2;
  stageFloorHitTarget.position.set(
    AUDITORIUM_STAGE.centerX,
    AUDITORIUM_STAGE.elevation + 0.015,
    AUDITORIUM_STAGE.centerZ
  );
  scene.add(stageFloorHitTarget);

  // Subtle curved front stage lip trim
  const stageLip = new THREE.Mesh(
    new RoundedBoxGeometry(AUDITORIUM_STAGE.width + 0.2, 0.14, 0.3, 2, 0.06),
    clayMat('#353a46', { roughness: 0.5 })
  );
  stageLip.position.set(
    0,
    AUDITORIUM_STAGE.elevation - 0.04,
    AUDITORIUM_STAGE.centerZ + AUDITORIUM_STAGE.depth / 2
  );
  scene.add(stageLip);

  // Left, Center & Right wide stairs descending from the stage to the auditorium floor!
  [-5.2, 0, 5.2].forEach((sx) => {
    for (let s = 0; s < 3; s++) {
      const h = (AUDITORIUM_STAGE.elevation / 3) * (3 - s);
      const stepMesh = new THREE.Mesh(
        new RoundedBoxGeometry(2.4, h, 0.48, 2, 0.04),
        clayMat(s === 0 ? '#c49664' : s === 1 ? '#b88959' : '#a87d50', { roughness: 0.68 })
      );
      stepMesh.position.set(
        sx,
        h / 2,
        AUDITORIUM_STAGE.centerZ + AUDITORIUM_STAGE.depth / 2 + 0.24 + s * 0.46
      );
      stepMesh.receiveShadow = true;
      stepMesh.castShadow = true;
      scene.add(stepMesh);
    }
  });

  // Minimal sleek lectern at stage front-left
  const lectern = new THREE.Mesh(
    new RoundedBoxGeometry(0.95, 0.86, 0.58, 3, 0.07),
    clayMat('#353a46', { roughness: 0.58 })
  );
  lectern.position.set(-2.9, AUDITORIUM_STAGE.elevation + 0.43, -3.5);
  lectern.castShadow = true;
  scene.add(lectern);

  const lecternTop = new THREE.Mesh(
    new RoundedBoxGeometry(1.12, 0.08, 0.72, 2, 0.03),
    clayMat('#e8dfd1', { roughness: 0.55 })
  );
  lecternTop.position.set(-2.9, AUDITORIUM_STAGE.elevation + 0.88, -3.5);
  lecternTop.rotation.x = 0.2;
  scene.add(lecternTop);

  // Active speaker stage spotlight ring + warm point light
  const stageRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.05, 48),
    new THREE.MeshBasicMaterial({
      color: '#5fe0cd',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  stageRing.rotation.x = -Math.PI / 2;
  stageRing.position.set(0, AUDITORIUM_STAGE.elevation + 0.025, -5.1);
  scene.add(stageRing);

  const stageLight = new THREE.PointLight('#ffe4b0', 2.2, 18, 1.2);
  stageLight.position.set(0, 7.2, -4.4);
  scene.add(stageLight);

  // ---- Giant Front Wall Presentation Screen ----
  const screenGroup = new THREE.Group();
  screenGroup.position.set(0, 5.45, -10.5);
  scene.add(screenGroup);

  const whiteboardFrame = new THREE.Mesh(
    new RoundedBoxGeometry(14.8, 6.7, 0.28, 3, 0.12),
    clayMat('#1e222e', { roughness: 0.48 })
  );
  whiteboardFrame.castShadow = true;
  screenGroup.add(whiteboardFrame);

  const whiteboardScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(14.0, 6.12),
    new THREE.MeshStandardMaterial({
      map: screenTexture,
      roughness: 0.3,
      metalness: 0.02,
      emissive: new THREE.Color('#eef6ff'),
      emissiveMap: screenTexture,
      emissiveIntensity: 0.34,
    })
  );
  whiteboardScreen.position.z = 0.16;
  screenGroup.add(whiteboardScreen);

  const whiteboardHoverGlow = new THREE.Mesh(
    new RoundedBoxGeometry(15.1, 7.0, 0.08, 3, 0.14),
    new THREE.MeshBasicMaterial({
      color: '#5fe0cd',
      transparent: true,
      opacity: 0.0,
    })
  );
  whiteboardHoverGlow.position.z = -0.05;
  screenGroup.add(whiteboardHoverGlow);

  // ---- Tiered Stadium Floor Risers + Stair Aisle Strip Lights ----
  for (let r = 0; r < AUDITORIUM_ROWS; r++) {
    const z = AUDITORIUM_ROW_Z_START + r * AUDITORIUM_ROW_Z_STEP;
    const elev = r * AUDITORIUM_TIER_STEP;
    if (elev > 0.01) {
      const riser = new THREE.Mesh(
        new THREE.BoxGeometry(34.0, elev, AUDITORIUM_ROW_Z_STEP),
        clayMat(r % 2 === 0 ? '#3a3e48' : '#353942', { roughness: 0.92 })
      );
      riser.position.set(0, elev / 2, z);
      riser.receiveShadow = true;
      scene.add(riser);
    }

    // Subtle glowing aisle stair markers on both stair aisles (x = -4.5 and +4.5)
    [-4.5, 4.5].forEach((ax) => {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.04, 0.09),
        clayMat('#ffe09e', { emissive: '#ffcf70', emissiveIntensity: 0.9, roughness: 0.3 })
      );
      strip.position.set(ax, elev + 0.03, z - AUDITORIUM_ROW_Z_STEP / 2 + 0.18);
      scene.add(strip);
    });
  }

  // ---- 150 Auditorium Chairs via InstancedMesh (locked 60fps!) ----
  const count = AUDITORIUM_SEATS.length;
  const seatGeo = new RoundedBoxGeometry(0.92, 0.14, 0.78, 2, 0.05);
  const seatMat = clayMat('#646975', { roughness: 0.82 });
  const seatInst = new THREE.InstancedMesh(seatGeo, seatMat, count);
  seatInst.receiveShadow = true;
  seatInst.castShadow = true;

  const backGeo = new RoundedBoxGeometry(0.92, 0.86, 0.15, 2, 0.05);
  const backMat = clayMat('#525763', { roughness: 0.8 });
  const backInst = new THREE.InstancedMesh(backGeo, backMat, count);
  backInst.receiveShadow = true;
  backInst.castShadow = true;

  const legGeo = new THREE.BoxGeometry(0.84, 0.48, 0.16);
  const legMat = clayMat('#2c303a', { roughness: 0.65 });
  const legInst = new THREE.InstancedMesh(legGeo, legMat, count);

  const dummy = new THREE.Object3D();
  AUDITORIUM_SEATS.forEach((slot, i) => {
    const elev = slot.elevation ?? 0;

    // Seat cushion
    dummy.position.set(slot.position.x, elev + 0.52, slot.position.z);
    dummy.rotation.set(0, slot.rotation, 0);
    dummy.updateMatrix();
    seatInst.setMatrixAt(i, dummy.matrix);

    // Backrest (behind seat relative to stage facing -Z -> +Z side)
    dummy.position.set(slot.position.x, elev + 0.96, slot.position.z + 0.34);
    dummy.rotation.set(0.1, slot.rotation, 0);
    dummy.updateMatrix();
    backInst.setMatrixAt(i, dummy.matrix);

    // Pedestal base
    dummy.position.set(slot.position.x, elev + 0.24, slot.position.z + 0.04);
    dummy.rotation.set(0, slot.rotation, 0);
    dummy.updateMatrix();
    legInst.setMatrixAt(i, dummy.matrix);
  });
  seatInst.instanceMatrix.needsUpdate = true;
  backInst.instanceMatrix.needsUpdate = true;
  legInst.instanceMatrix.needsUpdate = true;
  scene.add(seatInst, backInst, legInst);

  return {
    stageFloorHitTarget,
    whiteboardFrame,
    whiteboardScreen,
    whiteboardHoverGlow,
    stageRing,
    stageLight,
  };
}
