import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HAIR_COLOR_HEX } from '../../data/seed';
import type { RoomMember } from '../../types';
import { clayMat, glossyToyMat } from './toyMaterials';

export interface AvatarVisual {
  id: string;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  speakingRing: THREE.Mesh;
  selfRing: THREE.Mesh;
  currentColor: string;
  currentCosmeticsKey: string;
  walkPhase: number;
  blinkTimer: number;
  dispose: () => void;
}

export function getCosmeticsKey(member: RoomMember): string {
  const c = member.cosmetics;
  return `${member.avatarColor}|${c.hairStyle}|${c.hairColor}|${c.headwear}|${c.outfit}|${c.badge}|${c.glasses}`;
}

/**
 * Builds an adorable chunky clay-toy avatar matching the pasted 3D object reference,
 * with full customizable cosmetics: outfits (hoodie, dress, blazer, vest), hair styles & colors,
 * headbands/bows/crowns/headphones/caps, chest badges (flower, star, heart, sparkle), and glasses.
 */
export function buildAvatarVisual(member: RoomMember): AvatarVisual {
  const c = member.cosmetics;
  const hairHex = HAIR_COLOR_HEX[c.hairColor] ?? '#2f2938';

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Ground speaking halo ring
  const speakingRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.6, 36),
    new THREE.MeshBasicMaterial({
      color: '#57d1a5',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  speakingRing.rotation.x = -Math.PI / 2;
  speakingRing.position.y = 0.06;
  group.add(speakingRing);

  // Subtle floor ring indicating local user ("You")
  const selfRing = new THREE.Mesh(
    new THREE.RingGeometry(0.41, 0.45, 36),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: member.isSelf ? 0.55 : 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  selfRing.rotation.x = -Math.PI / 2;
  selfRing.position.y = 0.055;
  group.add(selfRing);

  // ---- Outfit / Torso ----
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.27, 0.32, 12, 24),
    clayMat(member.avatarColor, { roughness: 0.62 })
  );
  torso.position.y = 0.5;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  if (c.outfit === 'dress') {
    // Cute flared rounded clay A-line skirt + cream waist ribbon
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.42, 0.34, 24),
      clayMat(member.avatarColor, { roughness: 0.64 })
    );
    skirt.position.y = 0.32;
    skirt.castShadow = true;
    bodyPivot.add(skirt);

    const ribbon = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.036, 10, 24),
      clayMat(member.accentColor, { roughness: 0.62 })
    );
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.y = 0.47;
    bodyPivot.add(ribbon);
  } else if (c.outfit === 'blazer') {
    // Crisp white inner shirt front + dark lapel trim
    const shirt = new THREE.Mesh(
      new RoundedBoxGeometry(0.18, 0.36, 0.14, 3, 0.04),
      clayMat('#f8fafc', { roughness: 0.7 })
    );
    shirt.position.set(0, 0.56, 0.21);
    bodyPivot.add(shirt);
    [-0.1, 0.1].forEach((lx) => {
      const lapel = new THREE.Mesh(
        new RoundedBoxGeometry(0.06, 0.28, 0.06, 2, 0.02),
        clayMat('#272b38', { roughness: 0.55 })
      );
      lapel.position.set(lx, 0.58, 0.25);
      lapel.rotation.z = lx > 0 ? 0.24 : -0.24;
      bodyPivot.add(lapel);
    });
  } else if (c.outfit === 'vest') {
    // Layered cream vest trim across midsection
    const vestBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.285, 0.285, 0.28, 24),
      clayMat('#374151', { roughness: 0.7 })
    );
    vestBand.position.y = 0.47;
    vestBand.castShadow = true;
    bodyPivot.add(vestBand);
  }

  // Soft cream collar scarf ring
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.06, 12, 24),
    clayMat(member.accentColor, { roughness: 0.72 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.77;
  bodyPivot.add(collar);

  // ---- Cute Chest Badge (Flower, Star, Heart, Sparkle) ----
  if (c.badge !== 'none') {
    const badgeGroup = new THREE.Group();
    badgeGroup.position.set(0.14, 0.58, 0.275);
    bodyPivot.add(badgeGroup);

    if (c.badge === 'flower') {
      const petalMat = clayMat('#fff5f7', { roughness: 0.55 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), petalMat);
        p.scale.set(1, 1, 0.55);
        p.position.set(Math.cos(a) * 0.048, Math.sin(a) * 0.048, 0);
        badgeGroup.add(p);
      }
      const center = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 10, 10),
        glossyToyMat('#ffc84a', { roughness: 0.3 })
      );
      center.position.z = 0.015;
      badgeGroup.add(center);
    } else if (c.badge === 'star') {
      const s1 = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.065, 0),
        glossyToyMat('#ffd24a', { roughness: 0.25, emissive: '#ffc84a', emissiveIntensity: 0.2 })
      );
      s1.scale.set(1, 1, 0.45);
      badgeGroup.add(s1);
    } else if (c.badge === 'heart') {
      [-0.028, 0.028].forEach((hx) => {
        const lobe = new THREE.Mesh(
          new THREE.SphereGeometry(0.034, 10, 10),
          glossyToyMat('#ff5c8a', { roughness: 0.28 })
        );
        lobe.position.set(hx, 0.018, 0);
        badgeGroup.add(lobe);
      });
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.056, 0.075, 12),
        glossyToyMat('#ff5c8a', { roughness: 0.28 })
      );
      tip.rotation.z = Math.PI;
      tip.position.set(0, -0.02, 0);
      tip.scale.set(1, 1, 0.6);
      badgeGroup.add(tip);
    } else if (c.badge === 'sparkle') {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.058, 0),
        glossyToyMat('#5ef2c8', { roughness: 0.15, emissive: '#57d1a5', emissiveIntensity: 0.35 })
      );
      gem.scale.set(0.8, 1.2, 0.45);
      badgeGroup.add(gem);
    }
  }

  // Tiny stubby feet
  [-0.12, 0.12].forEach((fx) => {
    const foot = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 16, 14),
      clayMat('#374151', { roughness: 0.65 })
    );
    foot.scale.set(0.95, 0.75, 1.3);
    foot.position.set(fx, 0.1, 0.04);
    foot.castShadow = true;
    bodyPivot.add(foot);
  });

  // Left & Right rounded arms
  const sleeveColor = c.outfit === 'vest' ? '#f1f5f9' : member.avatarColor;
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.31, 0.66, 0);
  const laMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.085, 0.2, 8, 16),
    clayMat(sleeveColor, { roughness: 0.62 })
  );
  laMesh.position.y = -0.14;
  laMesh.castShadow = true;
  leftArm.add(laMesh);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.31, 0.66, 0);
  const raMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.085, 0.2, 8, 16),
    clayMat(sleeveColor, { roughness: 0.62 })
  );
  raMesh.position.y = -0.14;
  raMesh.castShadow = true;
  rightArm.add(raMesh);
  bodyPivot.add(rightArm);

  // ---- Head group ----
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.07;
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.31, 28, 26),
    clayMat('#ffe0cc', { roughness: 0.58 })
  );
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Cute shiny dark bead eyes
  const eyeMat = glossyToyMat('#1e2433', { roughness: 0.12, clearcoat: 0.9 });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 14), eyeMat);
  leftEye.position.set(-0.1, 0.02, 0.275);
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 14), eyeMat);
  rightEye.position.set(0.1, 0.02, 0.275);
  headGroup.add(rightEye);

  // Tiny rosy cheeks
  const cheekMat = clayMat('#ff9fa8', { roughness: 0.78, transparent: true, opacity: 0.58 });
  [-0.17, 0.17].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), cheekMat);
    cheek.scale.set(1.2, 0.7, 0.5);
    cheek.position.set(cx, -0.045, 0.255);
    headGroup.add(cheek);
  });

  // Gentle smile arc
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.011, 8, 16, Math.PI),
    clayMat('#6b483d', { roughness: 0.5 })
  );
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.045, 0.292);
  headGroup.add(smile);

  // ---- Hair Styles ----
  if (c.hairStyle !== 'none') {
    const hairMat = clayMat(hairHex, { roughness: 0.74 });
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hairMat
    );
    hairCap.position.y = 0.035;
    hairCap.rotation.x = -0.18;
    hairCap.castShadow = true;
    headGroup.add(hairCap);

    if (c.hairStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 16), hairMat);
      bun.position.set(0, 0.33, -0.14);
      bun.castShadow = true;
      headGroup.add(bun);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.028, 10, 20),
        clayMat(member.accentColor, { roughness: 0.6 })
      );
      band.position.set(0, 0.28, -0.1);
      band.rotation.x = 0.65;
      headGroup.add(band);
    } else if (c.hairStyle === 'bob') {
      [-0.27, 0.27].forEach((sx) => {
        const sideLock = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.1, 0.24, 8, 16),
          hairMat
        );
        sideLock.position.set(sx, -0.06, -0.04);
        sideLock.castShadow = true;
        headGroup.add(sideLock);
      });
    } else if (c.hairStyle === 'spiky') {
      const spikes: [number, number, number, number][] = [
        [0, 0.36, 0.02, 0],
        [-0.14, 0.32, 0.05, 0.38],
        [0.14, 0.32, 0.05, -0.38],
      ];
      spikes.forEach(([x, y, z, rz]) => {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 12), hairMat);
        sp.position.set(x, y, z);
        sp.rotation.z = rz;
        sp.castShadow = true;
        headGroup.add(sp);
      });
    } else if (c.hairStyle === 'curly') {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), hairMat);
        puff.position.set(Math.cos(a) * 0.24, 0.22 + (i % 2) * 0.05, Math.sin(a) * 0.2);
        puff.castShadow = true;
        headGroup.add(puff);
      }
    }
  }

  // ---- Headwear / Hairbands ----
  if (c.headwear === 'headband') {
    const hb = new THREE.Mesh(
      new THREE.TorusGeometry(0.325, 0.036, 12, 28, Math.PI * 1.05),
      clayMat(member.accentColor, { roughness: 0.45 })
    );
    hb.position.set(0, 0.04, 0.05);
    hb.rotation.x = 0.2;
    headGroup.add(hb);
  } else if (c.headwear === 'bow') {
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0.16, 0.29, 0.14);
    bowGroup.rotation.z = -0.32;
    headGroup.add(bowGroup);
    const bowMat = clayMat('#ff85b3', { roughness: 0.42 });
    [-0.085, 0.085].forEach((bx) => {
      const loop = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), bowMat);
      loop.scale.set(1.2, 0.72, 0.55);
      loop.position.x = bx;
      bowGroup.add(loop);
    });
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), bowMat);
    bowGroup.add(knot);
  } else if (c.headwear === 'crown') {
    const crownMat = glossyToyMat('#ffc84a', { roughness: 0.25, emissive: '#ffaa00', emissiveIntensity: 0.15 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.11, 18), crownMat);
    base.position.set(0, 0.34, 0.02);
    headGroup.add(base);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 10), crownMat);
      tip.position.set(Math.cos(a) * 0.14, 0.42, 0.02 + Math.sin(a) * 0.14);
      headGroup.add(tip);
    }
  } else if (c.headwear === 'headphones') {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.036, 12, 28, Math.PI),
      clayMat('#f8fafc', { roughness: 0.4 })
    );
    arc.position.y = 0.03;
    headGroup.add(arc);
    [-0.33, 0.33].forEach((hx) => {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.09, 18),
        clayMat(member.avatarColor, { roughness: 0.38 })
      );
      cup.rotation.z = Math.PI / 2;
      cup.position.set(hx, 0.02, 0);
      headGroup.add(cup);
    });
  } else if (c.headwear === 'cap') {
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.328, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.48),
      clayMat(member.avatarColor, { roughness: 0.55 })
    );
    capDome.position.y = 0.045;
    capDome.castShadow = true;
    headGroup.add(capDome);

    const brim = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.055, 0.28, 4, 0.025),
      clayMat(member.avatarColor, { roughness: 0.55 })
    );
    brim.position.set(0, 0.15, 0.27);
    brim.rotation.x = -0.12;
    brim.castShadow = true;
    headGroup.add(brim);

    const button = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 12, 12),
      clayMat(member.accentColor, { roughness: 0.5 })
    );
    button.position.set(0, 0.36, -0.02);
    headGroup.add(button);
  }

  // ---- Optional Glasses ----
  if (c.glasses) {
    [-0.1, 0.1].forEach((gx) => {
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.072, 0.015, 10, 20),
        clayMat('#252a38', { roughness: 0.35 })
      );
      rim.position.set(gx, 0.02, 0.29);
      headGroup.add(rim);
    });
    const bridge = new THREE.Mesh(
      new RoundedBoxGeometry(0.06, 0.018, 0.018, 2, 0.008),
      clayMat('#252a38', { roughness: 0.35 })
    );
    bridge.position.set(0, 0.025, 0.295);
    headGroup.add(bridge);
  }

  group.position.set(member.position.x, 0, member.position.z);
  group.rotation.y = member.rotation;
  group.scale.setScalar(1.26);

  return {
    id: member.id,
    group,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftEye,
    rightEye,
    speakingRing,
    selfRing,
    currentColor: member.avatarColor,
    currentCosmeticsKey: getCosmeticsKey(member),
    walkPhase: Math.random() * Math.PI * 2,
    blinkTimer: 1.5 + Math.random() * 4,
    dispose: () => {
      group.parent?.remove(group);
      // Dispose per-avatar geometries + non-cached ring materials; shared clay/gloss live in toyMaterials cache
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
      });
      (speakingRing.material as THREE.Material).dispose();
      (selfRing.material as THREE.Material).dispose();
    },
  };
}
