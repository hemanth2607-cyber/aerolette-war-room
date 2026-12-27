import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  AUDITORIUM_SEATS,
  AUDITORIUM_STAGE,
  CHAIR_SLOTS,
  STAGE_POSITION,
} from '../../data/seed';
import type {
  MeetingMode,
  PlannerStateData,
  RoomMember,
  ScreenContent,
  Vec2,
} from '../../types';
import { resolveRoomCollisions } from '../../utils/collision';
import { buildAuditoriumRoom, type AuditoriumSceneRefs } from './auditoriumProps';
import { buildAvatarVisual, getCosmeticsKey, type AvatarVisual } from './avatarMesh';
import { buildWarRoomProps, type RoomAnimatedRefs } from './roomProps';
import { clearMaterialCache, createStudioFloorTexture } from './toyMaterials';
import { WhiteboardTextureController } from './whiteboardTex';

export interface ProjectedBadge {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface HoverHint {
  kind: 'chair' | 'whiteboard' | 'podium' | null;
  label: string;
  x: number;
  y: number;
}

export interface WarRoomSceneCallbacks {
  onClickChair: (chairId: string) => void;
  onClickWhiteboard: () => void;
  onClickPodium: () => void;
  onClickFloor: (pos: Vec2) => void;
  onProjectedBadges: (
    badges: ProjectedBadge[],
    whiteboardAnchor: { x: number; y: number; visible: boolean }
  ) => void;
  onHoverChange: (hint: HoverHint) => void;
  onPageCountDetected?: (count: number) => void;
}

const CONF_CAM_POS = new THREE.Vector3(0.4, 11.2, 16.4);
const CONF_TARGET = new THREE.Vector3(0.3, 0.9, -0.2);

const AUD_HOST_CAM_POS = new THREE.Vector3(-12.5, 11.8, 18.8);
const AUD_HOST_TARGET = new THREE.Vector3(0.0, 2.6, 1.5);

// Forward-facing vantage for Auditorium audience members (stage + giant screen always in front)
const AUD_AUDIENCE_CAM_POS = new THREE.Vector3(0.0, 8.4, 17.6);
const AUD_AUDIENCE_TARGET = new THREE.Vector3(0.0, 3.1, -6.2);

const SEAT_ELEV_MAP = new Map<string, number>();
AUDITORIUM_SEATS.forEach((s) => SEAT_ELEV_MAP.set(s.id, s.elevation ?? 0));

export class WarRoomScene {
  private container: HTMLElement;
  private callbacks: WarRoomSceneCallbacks;
  private mode: MeetingMode;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private confRefs: RoomAnimatedRefs | null = null;
  private audRefs: AuditoriumSceneRefs | null = null;
  private wbController: WhiteboardTextureController;
  private videoTexture: THREE.VideoTexture | null = null;
  private liveVideoActive = false;
  private avatars = new Map<string, AvatarVisual>();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-10, -10);
  private membersSnapshot: RoomMember[] = [];
  private plannerSnapshot: PlannerStateData | null = null;
  private screenContent: ScreenContent = { kind: 'planner' };
  private activeSpeakerId: string | null = null;
  private hoveredChairId: string | null = null;
  private hoveredWhiteboard = false;
  private hoveredPodium = false;
  private pointerDownPos = { x: 0, y: 0 };
  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private audienceViewLocked = false;
  private tempVec = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    mode: MeetingMode,
    callbacks: WarRoomSceneCallbacks
  ) {
    this.container = container;
    this.mode = mode;
    this.callbacks = callbacks;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(mode === 'auditorium' ? '#242731' : '#2b2f3c');
    this.scene.fog = new THREE.Fog(
      mode === 'auditorium' ? '#242731' : '#2b2f3c',
      mode === 'auditorium' ? 36 : 22,
      mode === 'auditorium' ? 78 : 46
    );

    this.camera = new THREE.PerspectiveCamera(
      mode === 'auditorium' ? 42 : 34,
      width / height,
      0.2,
      130
    );
    this.camera.position.copy(mode === 'auditorium' ? AUD_AUDIENCE_CAM_POS : CONF_CAM_POS);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(mode === 'auditorium' ? AUD_AUDIENCE_TARGET : CONF_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = mode === 'auditorium' ? 9.0 : 7.2;
    this.controls.maxDistance = mode === 'auditorium' ? 36.0 : 27.0;
    this.controls.maxPolarAngle = Math.PI * 0.465;
    this.controls.minPolarAngle = Math.PI * 0.14;
    if (mode === 'conference') {
      this.controls.minAzimuthAngle = -Math.PI * 0.36;
      this.controls.maxAzimuthAngle = Math.PI * 0.36;
    } else {
      // Default to forward-facing angle until host identity is confirmed
      this.controls.minAzimuthAngle = -Math.PI * 0.24;
      this.controls.maxAzimuthAngle = Math.PI * 0.24;
    }
    this.controls.enablePan = mode === 'conference';
    this.controls.panSpeed = 0.65;
    this.controls.update();
    this.audienceViewLocked = mode === 'auditorium';

    this.controls.addEventListener('start', () => {
      this.camGoalPos = null;
      this.camGoalTarget = null;
    });

    // ---- Matte Studio Floor ----
    const floorTex = createStudioFloorTexture();
    const studioFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(mode === 'auditorium' ? 120 : 72, mode === 'auditorium' ? 120 : 64),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = 0;
    studioFloor.receiveShadow = true;
    this.scene.add(studioFloor);

    // ---- Balanced 3-Point Lighting ----
    const hemi = new THREE.HemisphereLight('#d6e2ff', '#313344', mode === 'auditorium' ? 1.1 : 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff2df', mode === 'auditorium' ? 1.65 : 1.85);
    keyLight.position.set(12, 19, 14);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 58;
    const d = mode === 'auditorium' ? 22 : 11.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 4;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#8ab8ff', 0.7);
    rimLight.position.set(-14, 10, -12);
    this.scene.add(rimLight);

    // ---- Dynamic Smart Board Controller & Room Builder ----
    this.wbController = new WhiteboardTextureController((count) => {
      this.callbacks.onPageCountDetected?.(count);
    });
    if (mode === 'auditorium') {
      this.audRefs = buildAuditoriumRoom(this.scene, this.wbController.texture);
    } else {
      this.confRefs = buildWarRoomProps(
        this.scene,
        CHAIR_SLOTS,
        this.wbController.texture
      );
    }

    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  updateMembers(members: RoomMember[], activeSpeakerId: string | null): void {
    this.membersSnapshot = members;
    this.activeSpeakerId = activeSpeakerId;

    const liveIds = new Set(members.map((m) => m.id));
    for (const [id, vis] of this.avatars.entries()) {
      if (!liveIds.has(id)) {
        vis.dispose();
        this.avatars.delete(id);
      }
    }

    for (const member of members) {
      const existing = this.avatars.get(member.id);
      const nextKey = getCosmeticsKey(member);
      if (existing && existing.currentCosmeticsKey !== nextKey) {
        const prevPos = existing.group.position.clone();
        const prevRot = existing.group.rotation.y;
        existing.dispose();
        const rebuilt = buildAvatarVisual(member);
        rebuilt.group.position.copy(prevPos);
        rebuilt.group.rotation.y = prevRot;
        this.scene.add(rebuilt.group);
        this.avatars.set(member.id, rebuilt);
        continue;
      }

      if (!existing) {
        const vis = buildAvatarVisual(member);
        this.scene.add(vis.group);
        this.avatars.set(member.id, vis);
      } else {
        const selfMat = existing.selfRing.material as THREE.MeshBasicMaterial;
        selfMat.opacity = member.isSelf ? 0.55 : 0.0;
      }
    }
  }

  updateScreen(planner: PlannerStateData, content: ScreenContent): void {
    this.plannerSnapshot = planner;
    this.screenContent = content;
    if (content.kind !== 'screenshare' && this.liveVideoActive) {
      this.setLiveVideoElement(null);
    }
    this.wbController.render(planner, this.hoveredWhiteboard, content);
  }

  /** Switches the 3D Smart Board surface smoothly to a live WebRTC VideoTexture (or back). */
  setLiveVideoElement(video: HTMLVideoElement | null): void {
    const screenMesh = this.audRefs?.whiteboardScreen ?? this.confRefs?.whiteboardScreen;
    if (!screenMesh) return;
    const mat = screenMesh.material as THREE.MeshStandardMaterial;

    if (video) {
      if (this.videoTexture) {
        this.videoTexture.dispose();
        this.videoTexture = null;
      }
      const vTex = new THREE.VideoTexture(video);
      vTex.colorSpace = THREE.SRGBColorSpace;
      vTex.minFilter = THREE.LinearFilter;
      vTex.magFilter = THREE.LinearFilter;
      this.videoTexture = vTex;
      this.liveVideoActive = true;
      mat.map = vTex;
      mat.emissiveMap = vTex;
      mat.emissiveIntensity = 0.55;
      mat.needsUpdate = true;
    } else {
      if (this.videoTexture) {
        this.videoTexture.dispose();
        this.videoTexture = null;
      }
      this.liveVideoActive = false;
      mat.map = this.wbController.texture;
      mat.emissiveMap = this.wbController.texture;
      mat.emissiveIntensity = 0.34;
      mat.needsUpdate = true;
    }
  }

  /** Restricts Auditorium audience to a forward-facing arc looking at the stage & screen. */
  setAudienceViewLocked(locked: boolean): void {
    if (this.mode !== 'auditorium') return;
    const changed = this.audienceViewLocked !== locked;
    this.audienceViewLocked = locked;

    if (locked) {
      this.controls.minAzimuthAngle = -Math.PI * 0.24;
      this.controls.maxAzimuthAngle = Math.PI * 0.24;
      this.controls.minPolarAngle = Math.PI * 0.26;
      this.controls.maxPolarAngle = Math.PI * 0.47;
      this.controls.minDistance = 8.0;
      this.controls.maxDistance = 26.0;
      this.controls.enablePan = false;
      if (changed) {
        this.camGoalPos = AUD_AUDIENCE_CAM_POS.clone();
        this.camGoalTarget = AUD_AUDIENCE_TARGET.clone();
      }
    } else {
      this.controls.minAzimuthAngle = -Infinity;
      this.controls.maxAzimuthAngle = Infinity;
      this.controls.minPolarAngle = Math.PI * 0.14;
      this.controls.maxPolarAngle = Math.PI * 0.465;
      this.controls.minDistance = 9.0;
      this.controls.maxDistance = 36.0;
      this.controls.enablePan = true;
      if (changed) {
        this.camGoalPos = AUD_HOST_CAM_POS.clone();
        this.camGoalTarget = AUD_HOST_TARGET.clone();
      }
    }
  }

  resetCamera(): void {
    if (this.mode === 'auditorium') {
      this.camGoalPos = (
        this.audienceViewLocked ? AUD_AUDIENCE_CAM_POS : AUD_HOST_CAM_POS
      ).clone();
      this.camGoalTarget = (
        this.audienceViewLocked ? AUD_AUDIENCE_TARGET : AUD_HOST_TARGET
      ).clone();
    } else {
      this.camGoalPos = CONF_CAM_POS.clone();
      this.camGoalTarget = CONF_TARGET.clone();
    }
  }

  focusStage(): void {
    if (this.mode === 'auditorium') {
      this.camGoalPos = new THREE.Vector3(0, 5.4, 7.2);
      this.camGoalTarget = new THREE.Vector3(0, 2.2, -5.2);
    } else {
      this.camGoalPos = new THREE.Vector3(-1.4, 5.8, 5.4);
      this.camGoalTarget = new THREE.Vector3(STAGE_POSITION.x + 0.4, 1.3, STAGE_POSITION.z + 0.2);
    }
  }

  focusWhiteboard(): void {
    if (this.mode === 'auditorium') {
      this.camGoalPos = new THREE.Vector3(0, 5.6, 8.2);
      this.camGoalTarget = new THREE.Vector3(0, 5.2, -10.3);
    } else {
      this.camGoalPos = new THREE.Vector3(1.05, 3.8, 4.6);
      this.camGoalTarget = new THREE.Vector3(1.05, 2.75, -5.0);
    }
  }

  private getScreenTargets(): THREE.Object3D[] {
    if (this.audRefs) {
      return [this.audRefs.whiteboardScreen, this.audRefs.whiteboardFrame];
    }
    if (this.confRefs) {
      return [this.confRefs.whiteboardScreen, this.confRefs.whiteboardFrame];
    }
    return [];
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const rect = this.renderer.domElement.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    let nextChair: string | null = null;
    let nextWb = false;
    let nextPodium = false;

    const wbHits = this.raycaster.intersectObjects(this.getScreenTargets(), false);
    if (wbHits.length > 0) {
      nextWb = true;
    } else if (this.confRefs) {
      const chairHits = this.raycaster.intersectObjects(
        this.confRefs.chairs.map((c) => c.hitTarget),
        false
      );
      const tableHits = this.raycaster.intersectObject(this.confRefs.tableTopHitTarget, false);
      const podHits = this.raycaster.intersectObjects([this.confRefs.podiumHitTarget], true);

      const chairDist = chairHits[0]?.distance ?? Infinity;
      const tableDist = tableHits[0]?.distance ?? Infinity;
      const podDist = podHits[0]?.distance ?? Infinity;

      if (podDist < chairDist && podDist < tableDist && podHits.length > 0) {
        nextPodium = true;
      } else if (chairDist < tableDist && chairHits.length > 0) {
        nextChair = (chairHits[0].object.userData.chairId as string) || null;
      }
    }

    const wbChanged = nextWb !== this.hoveredWhiteboard;
    this.hoveredChairId = nextChair;
    this.hoveredWhiteboard = nextWb;
    this.hoveredPodium = nextPodium;

    if (wbChanged && this.plannerSnapshot) {
      this.wbController.render(this.plannerSnapshot, nextWb, this.screenContent);
    }

    if (nextWb) {
      this.renderer.domElement.style.cursor = 'pointer';
      this.callbacks.onHoverChange({
        kind: 'whiteboard',
        label: '',
        x: localX,
        y: localY,
      });
    } else if (nextChair) {
      const slot = CHAIR_SLOTS.find((c) => c.id === nextChair);
      const occupant = this.membersSnapshot.find(
        (m) => m.chairId === nextChair && !m.onStage && m.isOnline
      );
      this.renderer.domElement.style.cursor = occupant && !occupant.isSelf ? 'not-allowed' : 'pointer';
      this.callbacks.onHoverChange({
        kind: 'chair',
        label: occupant
          ? occupant.isSelf
            ? 'Your seat'
            : `Occupied by ${occupant.name}`
          : slot
          ? `Sit in ${slot.label}`
          : 'Sit here',
        x: localX,
        y: localY,
      });
    } else if (nextPodium) {
      this.renderer.domElement.style.cursor = 'pointer';
      this.callbacks.onHoverChange({
        kind: 'podium',
        label: 'Take Speaker Stage',
        x: localX,
        y: localY,
      });
    } else {
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHoverChange({ kind: null, label: '', x: 0, y: 0 });
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dist > 6) return;

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const wbHits = this.raycaster.intersectObjects(this.getScreenTargets(), false);
    if (wbHits.length > 0) {
      this.callbacks.onClickWhiteboard();
      return;
    }

    if (this.audRefs) {
      const stageHits = this.raycaster.intersectObject(this.audRefs.stageFloorHitTarget, false);
      if (stageHits.length > 0) {
        const p = stageHits[0].point;
        this.callbacks.onClickFloor({ x: p.x, z: p.z });
      }
      return;
    }

    if (this.confRefs) {
      const chairHits = this.raycaster.intersectObjects(
        this.confRefs.chairs.map((c) => c.hitTarget),
        false
      );
      const tableHits = this.raycaster.intersectObject(this.confRefs.tableTopHitTarget, false);
      const podHits = this.raycaster.intersectObjects([this.confRefs.podiumHitTarget], true);

      const chairDist = chairHits[0]?.distance ?? Infinity;
      const tableDist = tableHits[0]?.distance ?? Infinity;
      const podDist = podHits[0]?.distance ?? Infinity;

      if (podDist < chairDist && podDist < tableDist && podHits.length > 0) {
        this.callbacks.onClickPodium();
        return;
      }

      if (chairDist < tableDist && chairHits.length > 0) {
        const chairId = chairHits[0].object.userData.chairId as string;
        if (chairId) {
          this.callbacks.onClickChair(chairId);
          return;
        }
      }

      if (tableHits.length > 0) return;

      const floorHits = this.raycaster.intersectObject(this.confRefs.floorMesh, false);
      if (floorHits.length > 0) {
        const p = floorHits[0].point;
        this.callbacks.onClickFloor({ x: p.x, z: p.z });
      }
    }
  };

  private handlePointerLeave = (): void => {
    this.hoveredChairId = null;
    if (this.hoveredWhiteboard && this.plannerSnapshot) {
      this.hoveredWhiteboard = false;
      this.wbController.render(this.plannerSnapshot, false, this.screenContent);
    }
    this.hoveredPodium = false;
    this.callbacks.onHoverChange({ kind: null, label: '', x: 0, y: 0 });
  };

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;

    if (this.camGoalPos && this.camGoalTarget) {
      this.camera.position.lerp(this.camGoalPos, 1 - Math.exp(-5.2 * dt));
      this.controls.target.lerp(this.camGoalTarget, 1 - Math.exp(-5.2 * dt));
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.05 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.05
      ) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }
    this.controls.update();

    if (this.confRefs) {
      this.confRefs.floatingBalloon.position.y = 2.65 + Math.sin(t * 1.15) * 0.14;
      this.confRefs.floatingBalloon.rotation.z = Math.sin(t * 0.7) * 0.06;
      this.confRefs.rocketGroup.rotation.y = 0.32 + Math.sin(t * 0.45) * 0.09;

      const now = new Date();
      const minFrac = now.getMinutes() + now.getSeconds() / 60;
      const hrFrac = (now.getHours() % 12) + minFrac / 60;
      this.confRefs.clockMinuteHand.rotation.z = -(minFrac / 60) * Math.PI * 2;
      this.confRefs.clockHourHand.rotation.z = -(hrFrac / 12) * Math.PI * 2;

      const wbGlowMat = this.confRefs.whiteboardHoverGlow.material as THREE.MeshBasicMaterial;
      wbGlowMat.opacity += ((this.hoveredWhiteboard ? 0.55 : 0.0) - wbGlowMat.opacity) * Math.min(1, dt * 10);

      for (const c of this.confRefs.chairs) {
        const mat = c.hoverRing.material as THREE.MeshBasicMaterial;
        const target = this.hoveredChairId === c.id ? 0.85 : 0.0;
        mat.opacity += (target - mat.opacity) * Math.min(1, dt * 10);
        c.hoverRing.scale.setScalar(this.hoveredChairId === c.id ? 1 + Math.sin(t * 5) * 0.04 : 1);
      }

      const stageMember = this.activeSpeakerId
        ? this.membersSnapshot.find((m) => m.id === this.activeSpeakerId)
        : undefined;
      const ringMat = this.confRefs.stageRing.material as THREE.MeshBasicMaterial;
      const outerMat = this.confRefs.stageOuterRing.material as THREE.MeshBasicMaterial;
      const coneMat = this.confRefs.stageCone.material as THREE.MeshBasicMaterial;

      if (stageMember) {
        const pulse = 0.5 + 0.5 * Math.sin(t * (stageMember.isSpeaking ? 9 : 3.2));
        const speakBoost = stageMember.isSpeaking ? 0.25 + stageMember.audioLevel * 0.4 : 0;
        ringMat.opacity = 0.62 + pulse * 0.22;
        ringMat.color.set(stageMember.isSpeaking ? '#57d1a5' : '#ffc84a');
        this.confRefs.stageRing.scale.setScalar(1 + pulse * 0.06 + speakBoost * 0.14);

        const wave = (t * 1.1) % 1;
        outerMat.opacity = (1 - wave) * (stageMember.isSpeaking ? 0.65 : 0.25);
        outerMat.color.set(stageMember.isSpeaking ? '#57d1a5' : '#65b5ff');
        this.confRefs.stageOuterRing.scale.setScalar(0.85 + wave * 0.55);

        coneMat.opacity = 0.11 + pulse * 0.03 + speakBoost * 0.06;
        this.confRefs.stageLight.intensity = 1.6 + speakBoost * 1.2;
      } else {
        ringMat.opacity = this.hoveredPodium ? 0.58 : 0.2;
        ringMat.color.set(this.hoveredPodium ? '#65b5ff' : '#ffc84a');
        this.confRefs.stageRing.scale.setScalar(1);
        outerMat.opacity = 0;
        coneMat.opacity = this.hoveredPodium ? 0.08 : 0.035;
        this.confRefs.stageLight.intensity = this.hoveredPodium ? 0.95 : 0.35;
      }

      this.confRefs.lampGlowLight.intensity = 1.32 + Math.sin(t * 1.8) * 0.06;
    }

    if (this.audRefs) {
      const wbGlowMat = this.audRefs.whiteboardHoverGlow.material as THREE.MeshBasicMaterial;
      wbGlowMat.opacity += ((this.hoveredWhiteboard ? 0.55 : 0.0) - wbGlowMat.opacity) * Math.min(1, dt * 10);

      const speaker = this.membersSnapshot.find((m) => m.onStage);
      if (speaker) {
        const pulse = 0.5 + 0.5 * Math.sin(t * (speaker.isSpeaking ? 9 : 3));
        this.audRefs.stageRing.position.set(
          speaker.position.x,
          AUDITORIUM_STAGE.elevation + 0.03,
          speaker.position.z
        );
        const rMat = this.audRefs.stageRing.material as THREE.MeshBasicMaterial;
        rMat.opacity = speaker.isSpeaking ? 0.68 + pulse * 0.24 : 0.36;
        rMat.color.set(speaker.isSpeaking ? '#57d1a5' : '#5fe0cd');
        this.audRefs.stageRing.scale.setScalar(1 + (speaker.isSpeaking ? pulse * 0.14 : 0));
      }
    }

    // Update avatars & project crisp HTML badges + speech bubble anchors
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const badges: ProjectedBadge[] = [];

    for (const member of this.membersSnapshot) {
      const vis = this.avatars.get(member.id);
      if (!vis) continue;

      const curX = vis.group.position.x;
      const curZ = vis.group.position.z;
      const dx = member.targetPosition.x - curX;
      const dz = member.targetPosition.z - curZ;
      const dist = Math.hypot(dx, dz);

      const speed = 3.8;
      let isMoving = dist > 0.04;
      if (isMoving) {
        const step = Math.min(dist, speed * dt);
        const rawNext: Vec2 = {
          x: curX + (dx / dist) * step,
          z: curZ + (dz / dist) * step,
        };

        const nextPos =
          this.mode === 'auditorium' || member.chairId || member.onStage
            ? rawNext
            : resolveRoomCollisions(rawNext, this.membersSnapshot, member.id, member.chairId);

        const actualMove = Math.hypot(nextPos.x - curX, nextPos.z - curZ);
        if (actualMove < 0.002 && !member.chairId && !member.onStage) {
          isMoving = false;
        } else {
          vis.group.position.x = nextPos.x;
          vis.group.position.z = nextPos.z;
          const walkAngle = Math.atan2(dx, dz);
          vis.group.rotation.y = lerpAngle(
            vis.group.rotation.y,
            walkAngle,
            Math.min(1, dt * 10)
          );
          vis.walkPhase += dt * 12;
        }
      } else {
        vis.group.position.x = member.targetPosition.x;
        vis.group.position.z = member.targetPosition.z;
        vis.group.rotation.y = lerpAngle(
          vis.group.rotation.y,
          member.rotation,
          Math.min(1, dt * 8)
        );
      }

      let baseY = 0;
      let seatedOffset = 0;
      if (this.mode === 'auditorium') {
        if (member.onStage) {
          baseY = AUDITORIUM_STAGE.elevation;
        } else if (member.chairId) {
          baseY = SEAT_ELEV_MAP.get(member.chairId) ?? 0;
          seatedOffset = 0.28;
        }
      } else {
        baseY = member.onStage && dist < 0.7 ? 0.22 : 0.0;
        seatedOffset = member.chairId && !member.onStage && !isMoving ? 0.34 : 0;
      }

      const walkBob = isMoving ? Math.abs(Math.sin(vis.walkPhase)) * 0.14 : 0;
      const idleBreath = Math.sin(t * 2.4 + vis.walkPhase * 0.2) * 0.022;
      const speakBounce = member.isSpeaking ? Math.abs(Math.sin(t * 14)) * 0.045 : 0;

      vis.group.position.y +=
        (baseY + seatedOffset - vis.group.position.y) * Math.min(1, dt * 9);
      vis.bodyPivot.position.y = walkBob + idleBreath + speakBounce;
      vis.bodyPivot.rotation.z = isMoving ? Math.sin(vis.walkPhase) * 0.08 : 0;

      const targetRightArmX = member.handRaisedAt
        ? -2.55
        : isMoving
        ? Math.sin(vis.walkPhase) * 0.45
        : 0;
      const targetLeftArmX = isMoving ? -Math.sin(vis.walkPhase) * 0.45 : 0;
      vis.rightArm.rotation.x += (targetRightArmX - vis.rightArm.rotation.x) * Math.min(1, dt * 10);
      vis.leftArm.rotation.x += (targetLeftArmX - vis.leftArm.rotation.x) * Math.min(1, dt * 10);

      vis.blinkTimer -= dt;
      if (vis.blinkTimer < 0) {
        const blinkScale = vis.blinkTimer > -0.12 ? 0.12 : 1;
        vis.leftEye.scale.y = blinkScale;
        vis.rightEye.scale.y = blinkScale;
        if (vis.blinkTimer < -0.12) {
          vis.blinkTimer = 2.6 + Math.random() * 4.2;
        }
      } else {
        vis.leftEye.scale.y = 1;
        vis.rightEye.scale.y = 1;
      }

      const spMat = vis.speakingRing.material as THREE.MeshBasicMaterial;
      if (member.isSpeaking) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 12);
        spMat.opacity = 0.65 + pulse * 0.25;
        spMat.color.set('#57d1a5');
        vis.speakingRing.scale.setScalar(1.0 + member.audioLevel * 0.35 + pulse * 0.12);
        vis.speakingRing.position.y = seatedOffset > 0 ? -seatedOffset + 0.06 : 0.06;
      } else {
        spMat.opacity += (0 - spMat.opacity) * Math.min(1, dt * 10);
      }

      this.tempVec.set(
        vis.group.position.x,
        vis.group.position.y + 2.18,
        vis.group.position.z
      );
      this.tempVec.project(this.camera);
      const visible = this.tempVec.z < 1 && this.tempVec.z > -1;
      badges.push({
        id: member.id,
        x: (this.tempVec.x * 0.5 + 0.5) * width,
        y: (-this.tempVec.y * 0.5 + 0.5) * height,
        visible,
      });
    }

    if (this.mode === 'auditorium') {
      this.tempVec.set(0, 9.1, -10.3);
    } else {
      this.tempVec.set(1.05, 4.92, -5.25);
    }
    this.tempVec.project(this.camera);
    const wbAnchor = {
      x: (this.tempVec.x * 0.5 + 0.5) * width,
      y: (-this.tempVec.y * 0.5 + 0.5) * height,
      visible: this.tempVec.z < 1 && this.tempVec.z > -1,
    };

    this.callbacks.onProjectedBadges(badges, wbAnchor);
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    this.controls.dispose();
    if (this.videoTexture) {
      this.videoTexture.dispose();
      this.videoTexture = null;
    }
    this.wbController.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose?.();
          std.emissiveMap?.dispose?.();
          m.dispose();
        }
      }
    });
    this.avatars.clear();
    clearMaterialCache();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}
