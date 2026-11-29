import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARMOR_VESTS,
  ActiveFieldEffect,
  ArmorVestId,
  CombatantSnapshot,
  ExplosionEvent,
  HELMETS,
  HelmetId,
  LootItemState,
  MAP_BUILDINGS,
  MAP_OBSTACLES,
  MAP_RADIUS,
  MAP_ROCKS,
  MAP_TREES,
  MatchMode,
  OutfitId,
  RecallTowerState,
  RoomPhase,
  ShotEventPayload,
  SkinId,
  ThrowableKind,
  ThrownProjectileState,
  VEHICLE_SPECS,
  VehicleState,
  WEAPONS,
  WEAPON_IDS,
  WeaponId,
  ZoneState,
  getArmorVestById,
  getBuildingWallAABBs,
  getRegionNameAr,
  groundHeightAt,
  resolveMovementCollisions,
  surfaceHeightAt,
} from '../shared/gameTypes';
import { tacticalAudio } from './audio';
import {
  SoldierRig,
  VictoryPose,
  animateSoldierRig,
  applySoldierLoadout,
  applySoldierWeapon,
  createSoldierRig,
  setTeammateMarkerColor,
} from './soldierModel';
import { WorldVisuals, buildBattlegroundWorld } from './worldMap';

export type ActiveEquipmentSlot = 'weapon' | ThrowableKind;

export interface HudSnapshot {
  hp: number;
  armor: number;
  maxArmor: number;
  alive: boolean;
  knocked: boolean;
  bleedHp: number;
  reviveProgress: number;
  revivingTargetId: string | null;
  warmupRemainingSec: number;
  respawnSecLeft: number;
  weaponId: WeaponId;
  reserveWeaponId: WeaponId | null;
  activeSlot: ActiveEquipmentSlot;
  magAmmo: number;
  reserveAmmo: Partial<Record<WeaponId, number>>;
  reloading: boolean;
  medkits: number;
  armorPlates: number;
  grenades: number;
  smokes: number;
  molotovs: number;
  kills: number;
  assists: number;
  deaths: number;
  damageDealt: number;
  aliveCount: number;
  totalCombatants: number;
  matchRemainingSec: number | null;
  teamScores: Record<number, number>;
  isAds: boolean;
  isSniperScope: boolean;
  scopeZoomX: number;
  nearbyLoot: LootItemState | null;
  nearbyVehicle: VehicleState | null;
  nearbyKnockedTeammate: CombatantSnapshot | null;
  nearbyRecallTower: RecallTowerState | null;
  spectatingPlayer: CombatantSnapshot | null;
  drivingVehicle: VehicleState | null;
  regionNameAr: string;
  zone: ZoneState;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  outsideZone: boolean;
  pointerLocked: boolean;
  crouching: boolean;
  sliding: boolean;
  hitmarkerKind: 'none' | 'body' | 'head';
  damageFlash: number;
  pickupToast: string | null;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onSendState: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    crouching: boolean;
    movingSpeed: number;
    weaponId: WeaponId;
    vehicleYaw?: number;
    vehicleSpeed?: number;
  }) => void;
  onFireShot: (shot: {
    originX: number;
    originY: number;
    originZ: number;
    dirX: number;
    dirY: number;
    dirZ: number;
    weaponId: WeaponId;
  }) => void;
  onThrowItem: (payload: {
    kind: ThrowableKind;
    originX: number;
    originY: number;
    originZ: number;
    dirX: number;
    dirY: number;
    dirZ: number;
    skinId: SkinId;
  }) => void;
  onPickupLoot: (lootId: string) => void;
  onUseMedkit: () => void;
  onEquipArmorPlate: () => void;
  onToggleVehicle: (vehicleId?: string) => void;
  onReviveTeammate: (targetId: string | null) => void;
  onActivateRecallTower: (towerId: string) => void;
  onPauseRequest: () => void;
}

interface TracerEffect {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface SparkEffect {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _arcDummy = new THREE.Object3D();
const _arcColor = new THREE.Color();

const MAX_THROW_ARC_STEPS = 72;
const MAX_THROW_ARC_DOTS = 26;

function buildDefaultAmmoMap(mult: number): Record<WeaponId, number> {
  const rec = {} as Record<WeaponId, number>;
  for (const wid of WEAPON_IDS) {
    rec[wid] = WEAPONS[wid].magSize * mult;
  }
  return rec;
}

function zoomXToFov(zoomX: number, baseFov: number): number {
  if (zoomX >= 8) return 11;
  if (zoomX >= 6) return 16;
  if (zoomX >= 4) return 23;
  if (zoomX >= 3) return 31;
  if (zoomX >= 2) return 39;
  return Math.max(44, baseFov - 15);
}

function rayAABBHitDist(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  maxDist: number,
): number | null {
  let tmin = 0;
  let tmax = maxDist;
  const axes: [number, number, number, number][] = [
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
    [oz, dz, minZ, maxZ],
  ];
  for (const [o, d, bmin, bmax] of axes) {
    if (Math.abs(d) < 1e-6) {
      if (o < bmin || o > bmax) return null;
    } else {
      let t1 = (bmin - o) / d;
      let t2 = (bmax - o) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

function raySphereHitDist(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
  maxDist: number,
): number | null {
  const lx = ox - cx;
  const ly = oy - cy;
  const lz = oz - cz;
  const b = lx * dx + ly * dy + lz * dz;
  const c = lx * lx + ly * ly + lz * lz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t1 = -b - s;
  const t2 = -b + s;
  if (t1 >= 0 && t1 <= maxDist) return t1;
  if (t1 < 0 && t2 >= 0) return 0;
  return null;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private muzzleLight: THREE.PointLight;
  private world: WorldVisuals;
  private isSoftwareGl: boolean;
  private anisotropy: number;

  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private lastTime = performance.now();
  private elapsed = 0;

  private phase: RoomPhase = 'lobby';
  private localPlayerId = '';
  private localTeamId = 1;
  private localOutfitId: OutfitId = 'desert_phantom';
  private localHelmetId: HelmetId = HELMETS[0].id;
  private localArmorVestId: ArmorVestId = ARMOR_VESTS[0].id;
  private localWeaponSkinId: SkinId = 'skin_weapon_default';
  private localGrenadeSkinId: SkinId = 'skin_grenade_default';
  private localSmokeSkinId: SkinId = 'skin_smoke_default';
  private localMolotovSkinId: SkinId = 'skin_molotov_default';
  private matchMode: MatchMode = 'tdm';

  private px = 0;
  private py = 0;
  private pz = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = Math.PI;
  private pitch = 0.08;
  private crouching = false;
  private grounded = true;
  private sprintingNow = false;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDirX = 0;
  private slideDirZ = 0;
  private slideRoll = 0;
  private hp = 100;
  private armor = 50;
  private maxArmor = 100;
  private alive = true;
  private knocked = false;
  private bleedHp = 100;
  private reviveProgress = 0;
  private revivingTargetId: string | null = null;
  private warmupRemainingSec = 0;
  private respawnAt = 0;
  private kills = 0;
  private assists = 0;
  private deaths = 0;
  private damageDealt = 0;
  private weaponId: WeaponId = 'm416';
  private reserveWeaponId: WeaponId | null = 'ump45';
  private activeSlot: ActiveEquipmentSlot = 'weapon';
  private magAmmo: Record<WeaponId, number> = buildDefaultAmmoMap(1);
  private reserveAmmo: Record<WeaponId, number> = buildDefaultAmmoMap(4);
  private medkits = 2;
  private armorPlates = 2;
  private grenades = 2;
  private smokes = 2;
  private molotovs = 1;
  private lastThrowAt = 0;
  private scopeZoomOverrideX: number | null = null;

  private reloading = false;
  private reloadEndAt = 0;
  private lastShotAt = 0;
  private recoilPitchOffset = 0;
  private cameraShake = 0;
  private sensitivity = 0.0022;
  private baseFov = 62;

  private localVehicleId: string | null = null;
  private vehicleYaw = 0;
  private vehicleSpeed = 0;
  private lastVehicleToggleAt = 0;
  private vehicleSyncLockUntil = 0;

  private camPosInitialized = false;
  private smoothCamX = 0;
  private smoothCamY = 2.5;
  private smoothCamZ = 4.5;

  private keys: Record<string, boolean> = {};
  private firingHeld = false;
  private adsHeld = false;
  private dragAiming = false;
  private lobbyOrbitYaw = 0.35;
  private lobbyOrbitTargetYaw = 0.35;
  private pointerLocked = false;
  private touchControlsActive = false;
  private inputBlockedForWheel = false;
  private pcAutoSprint = false;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualSprint = false;
  private virtualDriveThrottle = 0;
  private virtualDriveSteer = 0;

  private localRig: SoldierRig;
  private remoteRigs = new Map<
    string,
    {
      rig: SoldierRig;
      targetX: number;
      targetY: number;
      targetZ: number;
      targetYaw: number;
      targetPitch: number;
      speed: number;
      crouching: boolean;
      alive: boolean;
      knocked: boolean;
      teamId: number;
      vehicleId?: string | null;
    }
  >();
  private lobbySquadRigs: SoldierRig[] = [];
  private lastLobbySquadSig = '';
  private victoryRigs: SoldierRig[] = [];
  private victoryWalkProgress = 0;
  private tracers: TracerEffect[] = [];
  private sparks: SparkEffect[] = [];

  private throwArcGroup: THREE.Group;
  private throwArcLine: THREE.Line;
  private throwArcLineMaterial: THREE.LineDashedMaterial;
  private throwArcDots: THREE.InstancedMesh;
  private throwArcDotMaterial: THREE.MeshBasicMaterial;
  private throwArcImpactGroup: THREE.Group;
  private throwArcCenterDot: THREE.Mesh;
  private throwArcInnerRing: THREE.Mesh;
  private throwArcAreaRing: THREE.Mesh;
  private throwArcAreaFill: THREE.Mesh;
  private throwArcImpactMat: THREE.MeshBasicMaterial;
  private throwArcAreaMat: THREE.MeshBasicMaterial;
  private throwArcFillMat: THREE.MeshBasicMaterial;
  private throwArcPoints = new Float32Array(MAX_THROW_ARC_STEPS * 3);
  private throwArcSimBuffer = new Float32Array(MAX_THROW_ARC_STEPS * 3);
  private throwArcLastKind: ThrowableKind | null = null;

  private playersList: CombatantSnapshot[] = [];
  private lootList: LootItemState[] = [];
  private vehiclesList: VehicleState[] = [];
  private recallTowersList: RecallTowerState[] = [];
  private projectilesList: ThrownProjectileState[] = [];
  private activeEffectsList: ActiveFieldEffect[] = [];
  private knownEffectIds = new Set<string>();
  private lastFireAudioAt = 0;
  private spectatedPlayerId: string | null = null;
  private zoneState: ZoneState = {
    currentX: 0,
    currentZ: 0,
    currentRadius: MAP_RADIUS + 8,
    targetX: 0,
    targetZ: 0,
    targetRadius: 96,
    phase: 1,
    phaseTimerSec: 22,
    shrinking: false,
  };
  private aliveCount = 1;
  private totalCombatants = 1;
  private matchRemainingSec: number | null = null;
  private teamScores: Record<number, number> = {};
  private hitmarkerKind: 'none' | 'body' | 'head' = 'none';
  private hitmarkerTimer = 0;
  private damageFlash = 0;
  private pickupToast: string | null = null;
  private pickupToastTimer = 0;
  private lastNetSend = 0;
  private lastHudEmit = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    const skyColor = '#93aec2';
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0022);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(
      this.baseFov,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      9800,
    );

    const hemiLight = new THREE.HemisphereLight('#cde4ff', '#625644', 0.92);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffefd1', 1.9);
    this.sunLight.position.set(55, 82, 44);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 56;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight('#93c5fd', 0.6);
    rimLight.position.set(-48, 32, -52);
    this.scene.add(rimLight);

    this.muzzleLight = new THREE.PointLight('#fbbf24', 0, 12);
    this.scene.add(this.muzzleLight);

    this.world = buildBattlegroundWorld(this.scene, this.anisotropy, this.isSoftwareGl);
    this.world.setLobbyLightweight(true);
    this.localRig = createSoldierRig(
      this.localOutfitId,
      this.weaponId,
      this.anisotropy,
      !this.isSoftwareGl,
      this.localHelmetId,
      this.localArmorVestId,
      this.localWeaponSkinId,
    );
    this.scene.add(this.localRig.root);

    // Pre-allocated 3D throwable trajectory arc + ground impact indicator (zero per-frame allocations)
    this.throwArcGroup = new THREE.Group();
    this.throwArcGroup.visible = false;

    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(this.throwArcPoints, 3));
    arcGeo.setDrawRange(0, 0);
    this.throwArcLineMaterial = new THREE.LineDashedMaterial({
      color: '#f59e0b',
      dashSize: 0.6,
      gapSize: 0.3,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.throwArcLine = new THREE.Line(arcGeo, this.throwArcLineMaterial);
    this.throwArcLine.frustumCulled = false;
    this.throwArcLine.renderOrder = 4;
    this.throwArcGroup.add(this.throwArcLine);

    const dotGeo = new THREE.SphereGeometry(0.085, 8, 6);
    this.throwArcDotMaterial = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.throwArcDots = new THREE.InstancedMesh(dotGeo, this.throwArcDotMaterial, MAX_THROW_ARC_DOTS);
    this.throwArcDots.frustumCulled = false;
    this.throwArcDots.count = 0;
    this.throwArcDots.renderOrder = 5;
    this.throwArcGroup.add(this.throwArcDots);

    this.throwArcImpactGroup = new THREE.Group();
    this.throwArcImpactMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.throwArcAreaMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.throwArcFillMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const centerDotGeo = new THREE.CircleGeometry(0.24, 24);
    centerDotGeo.rotateX(-Math.PI / 2);
    this.throwArcCenterDot = new THREE.Mesh(centerDotGeo, this.throwArcImpactMat);
    this.throwArcCenterDot.renderOrder = 4;

    const innerRingGeo = new THREE.RingGeometry(0.46, 0.64, 32);
    innerRingGeo.rotateX(-Math.PI / 2);
    this.throwArcInnerRing = new THREE.Mesh(innerRingGeo, this.throwArcImpactMat);
    this.throwArcInnerRing.renderOrder = 4;

    const areaRingGeo = new THREE.RingGeometry(0.955, 1.0, 48);
    areaRingGeo.rotateX(-Math.PI / 2);
    this.throwArcAreaRing = new THREE.Mesh(areaRingGeo, this.throwArcAreaMat);
    this.throwArcAreaRing.renderOrder = 3;

    const areaFillGeo = new THREE.CircleGeometry(1.0, 48);
    areaFillGeo.rotateX(-Math.PI / 2);
    this.throwArcAreaFill = new THREE.Mesh(areaFillGeo, this.throwArcFillMat);
    this.throwArcAreaFill.renderOrder = 2;

    this.throwArcImpactGroup.add(
      this.throwArcAreaFill,
      this.throwArcAreaRing,
      this.throwArcInnerRing,
      this.throwArcCenterDot,
    );
    this.throwArcGroup.add(this.throwArcImpactGroup);
    this.scene.add(this.throwArcGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.scheduleNextTick();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.lastTime = performance.now();
    this.scheduleNextTick();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onWindowBlur = () => {
    this.keys = {};
    this.firingHeld = false;
    this.adsHeld = false;
    this.dragAiming = false;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) {
      this.firingHeld = false;
      this.adsHeld = false;
    }
    this.emitHud(true);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onMouseDown = (e: MouseEvent) => {
    tacticalAudio.unlock();
    if (this.phase === 'lobby' || this.phase === 'finished') {
      this.dragAiming = true;
      return;
    }
    if (this.phase !== 'playing' || !this.alive) return;
    if (this.inputBlockedForWheel) return;

    if (!this.touchControlsActive && !this.pointerLocked && this.renderer.domElement.requestPointerLock) {
      try {
        this.renderer.domElement.requestPointerLock();
      } catch {
        // Fallback drag aiming
      }
    }

    if (this.localVehicleId || this.knocked) return;

    // If holding a throwable (Grenade, Smoke, Molotov), Right-Click OR Left-Click throws it!
    if (this.activeSlot !== 'weapon') {
      if (e.button === 0 || e.button === 2) {
        this.tryThrowActive(this.activeSlot);
      }
      return;
    }

    if (e.button === 0) {
      this.firingHeld = true;
      if (!this.pointerLocked) this.dragAiming = true;
      this.tryFire();
    } else if (e.button === 2) {
      this.adsHeld = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.firingHeld = false;
      this.dragAiming = false;
    } else if (e.button === 2) {
      this.adsHeld = false;
    }
    if (this.phase === 'lobby' || this.phase === 'finished') {
      this.dragAiming = false;
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase === 'lobby') {
      if (this.dragAiming) {
        this.lobbyOrbitTargetYaw -= e.movementX * 0.008;
      }
      return;
    }
    if (this.phase !== 'playing') return;
    if (this.inputBlockedForWheel) return;
    if (!this.pointerLocked && !this.dragAiming) return;

    const zoomX = this.getActiveScopeZoomX();
    const sensMult = this.adsHeld && this.alive && !this.knocked ? (zoomX >= 6 ? 0.28 : zoomX >= 4 ? 0.42 : 0.65) : 1.0;
    this.yaw -= e.movementX * this.sensitivity * sensMult;
    this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch + e.movementY * this.sensitivity * sensMult));
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing' || !this.alive || this.localVehicleId) return;
    if (this.adsHeld && this.activeSlot === 'weapon') {
      this.cycleScopeZoom(e.deltaY < 0 ? 1 : -1);
      return;
    }
    if (Math.abs(e.deltaY) > 5 && this.reserveWeaponId) {
      this.activeSlot = 'weapon';
      this.swapWeapon();
    }
  };

  private getAvailableZoomSteps(): number[] {
    const spec = WEAPONS[this.weaponId];
    if (spec.scopeZoomX >= 8) return [4, 6, 8];
    if (spec.scopeZoomX >= 6) return [4, 6];
    if (spec.scopeZoomX >= 4) return [2, 4];
    if (spec.scopeZoomX >= 3) return [2, 3];
    if (spec.scopeZoomX >= 2) return [1, 2];
    return [1];
  }

  private getActiveScopeZoomX(): number {
    const spec = WEAPONS[this.weaponId];
    const steps = this.getAvailableZoomSteps();
    if (this.scopeZoomOverrideX && steps.includes(this.scopeZoomOverrideX)) {
      return this.scopeZoomOverrideX;
    }
    return spec.scopeZoomX;
  }

  private cycleScopeZoom(dir = 1) {
    const steps = this.getAvailableZoomSteps();
    if (steps.length <= 1) return;
    const current = this.getActiveScopeZoomX();
    const idx = steps.indexOf(current);
    const nextIdx = (idx + dir + steps.length) % steps.length;
    this.scopeZoomOverrideX = steps[nextIdx];
    this.pickupToast = `تقريب المنظار: ${this.scopeZoomOverrideX}x`;
    this.pickupToastTimer = 1.4;
    this.emitHud(true);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    tacticalAudio.unlock();
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      return;
    }
    this.keys[e.code] = true;

    if (this.inputBlockedForWheel) return;
    if (e.code === 'Escape' && this.phase === 'playing') {
      if (document.pointerLockElement) document.exitPointerLock();
      this.callbacks.onPauseRequest();
      return;
    }

    if (e.code === 'Tab' && this.phase === 'playing' && !this.alive) {
      e.preventDefault();
      if (!e.repeat) this.cycleSpectateTarget(1);
      return;
    }

    if (e.repeat) return;

    if (this.phase !== 'playing' || !this.alive || this.knocked) return;

    // E, C, or Left Ctrl: Slide while sprinting, otherwise toggle Crouch!
    if ((e.code === 'KeyE' || e.code === 'KeyC' || e.code === 'ControlLeft') && !this.localVehicleId) {
      if (this.tryStartSlide()) {
        return;
      }
      if (this.slideTimer > 0) {
        this.slideTimer = 0;
      }
      this.crouching = !this.crouching;
      this.emitHud(true);
      return;
    }

    // G: Enter or Exit Vehicle!
    if (e.code === 'KeyG') {
      const now = performance.now();
      if (now - this.lastVehicleToggleAt < 450) return;
      this.lastVehicleToggleAt = now;
      this.vehicleSyncLockUntil = now + 600;
      if (this.localVehicleId) {
        this.callbacks.onToggleVehicle();
      } else {
        const v = this.findNearestVehicle();
        if (v) this.callbacks.onToggleVehicle(v.id);
      }
      return;
    }

    // F: Revive knocked teammate, Activate Recall Tower, Pickup Loot, or Vehicle toggle
    if (e.code === 'KeyF') {
      if (!this.localVehicleId) {
        if (this.revivingTargetId) {
          this.revivingTargetId = null;
          this.callbacks.onReviveTeammate(null);
          return;
        }
        const knockedMate = this.findNearestKnockedTeammate();
        if (knockedMate) {
          this.revivingTargetId = knockedMate.id;
          this.callbacks.onReviveTeammate(knockedMate.id);
          this.emitHud(true);
          return;
        }
        const tower = this.findNearestRecallTower();
        if (tower) {
          this.callbacks.onActivateRecallTower(tower.id);
          return;
        }
        const nearbyLoot = this.findNearestLoot();
        if (nearbyLoot) {
          this.callbacks.onPickupLoot(nearbyLoot.id);
          return;
        }
      }
      const now = performance.now();
      if (now - this.lastVehicleToggleAt < 450) return;
      this.lastVehicleToggleAt = now;
      this.vehicleSyncLockUntil = now + 600;
      if (this.localVehicleId) {
        this.callbacks.onToggleVehicle();
      } else {
        const v = this.findNearestVehicle();
        if (v) this.callbacks.onToggleVehicle(v.id);
      }
      return;
    }

    if (this.localVehicleId) return;

    if (e.code === 'Space' && this.grounded) {
      this.vy = 7.6;
      this.grounded = false;
      this.crouching = false;
      this.slideTimer = 0;
    } else if (e.code === 'KeyR') {
      this.activeSlot = 'weapon';
      this.startReload();
    } else if (e.code === 'KeyH') {
      if (this.medkits > 0 && this.hp < 100) {
        this.callbacks.onUseMedkit();
      }
    } else if (e.code === 'KeyT') {
      // T: Equip/Apply Armor Plate (يلبس الدروع)
      if (this.armorPlates > 0 && this.armor < this.maxArmor) {
        tacticalAudio.playArmorEquip();
        this.callbacks.onEquipArmorPlate();
      } else {
        this.pickupToast = this.armor >= this.maxArmor ? 'الدرع مكتمل بالكامل!' : 'لا توجد ألواح درع إضافية';
        this.pickupToastTimer = 1.6;
        this.emitHud(true);
      }
    } else if (e.code === 'KeyZ') {
      this.cycleScopeZoom(1);
    } else if (e.code === 'Digit1') {
      if (this.activeSlot !== 'weapon') {
        this.activeSlot = 'weapon';
        this.emitHud(true);
      } else if (this.reserveWeaponId) {
        this.swapWeapon();
      }
    } else if (e.code === 'Digit2') {
      this.activeSlot = 'weapon';
      if (this.reserveWeaponId) this.swapWeapon();
      else this.emitHud(true);
    } else if (e.code === 'Digit3') {
      this.selectThrowableSlot('grenade');
    } else if (e.code === 'Digit4') {
      this.selectThrowableSlot('smoke');
    } else if (e.code === 'Digit5') {
      this.selectThrowableSlot('molotov');
    } else if (e.code === 'KeyQ') {
      const order: ActiveEquipmentSlot[] = ['weapon', 'grenade', 'smoke', 'molotov'];
      const nextIdx = (order.indexOf(this.activeSlot) + 1) % order.length;
      const next = order[nextIdx];
      if (next === 'weapon') {
        this.activeSlot = 'weapon';
        this.emitHud(true);
      } else {
        this.selectThrowableSlot(next);
      }
    } else if (e.code === 'KeyV') {
      if (this.activeSlot === 'weapon') {
        this.adsHeld = !this.adsHeld;
      }
    }
  };

  private selectThrowableSlot(kind: ThrowableKind) {
    const count = kind === 'grenade' ? this.grenades : kind === 'smoke' ? this.smokes : this.molotovs;
    if (count <= 0) {
      this.pickupToast =
        kind === 'grenade'
          ? 'لا تملك قنابل نيد'
          : kind === 'smoke'
          ? 'لا تملك قنابل سموك'
          : 'لا تملك زجاجات مولوتوف';
      this.pickupToastTimer = 1.5;
      this.emitHud(true);
      return;
    }
    this.activeSlot = kind;
    this.adsHeld = false;
    this.firingHeld = false;
    this.emitHud(true);
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  public setSensitivity(val: number) {
    this.sensitivity = val;
  }

  public setBaseFov(fov: number) {
    this.baseFov = Math.max(55, Math.min(82, fov));
  }

  public setTouchControlsActive(active: boolean) {
    this.touchControlsActive = active;
    if (active) {
      this.releasePointerLock();
    } else {
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
      this.virtualSprint = false;
      this.virtualDriveThrottle = 0;
      this.virtualDriveSteer = 0;
    }
  }

  public setInputBlockedForWheel(blocked: boolean) {
    this.inputBlockedForWheel = blocked;
    if (blocked) {
      this.firingHeld = false;
      this.adsHeld = false;
      this.dragAiming = false;
    }
  }

  public setPcAutoSprint(enabled: boolean) {
    this.pcAutoSprint = enabled;
  }

  public setVirtualMove(x: number, y: number, sprint: boolean) {
    this.virtualMoveX = Math.max(-1, Math.min(1, x));
    this.virtualMoveY = Math.max(-1, Math.min(1, y));
    this.virtualSprint = sprint;
  }

  public setVirtualDrive(throttle: number, steer: number) {
    this.virtualDriveThrottle = Math.max(-1, Math.min(1, throttle));
    this.virtualDriveSteer = Math.max(-1, Math.min(1, steer));
  }

  public addTouchLookDelta(dx: number, dy: number) {
    if (this.phase === 'lobby') {
      this.lobbyOrbitTargetYaw -= dx * 0.008;
      return;
    }
    if (this.phase !== 'playing' || this.inputBlockedForWheel) return;
    const zoomX = this.getActiveScopeZoomX();
    const sensMult = this.adsHeld && this.alive && !this.knocked ? (zoomX >= 6 ? 0.28 : zoomX >= 4 ? 0.42 : 0.65) : 1.0;
    this.yaw -= dx * 0.0042 * sensMult;
    this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch + dy * 0.0036 * sensMult));
  }

  public setVirtualFire(down: boolean) {
    tacticalAudio.unlock();
    if (this.phase !== 'playing' || !this.alive || this.knocked || this.localVehicleId) {
      this.firingHeld = false;
      return;
    }
    if (this.activeSlot !== 'weapon') {
      if (down) {
        this.tryThrowActive(this.activeSlot);
      }
      this.firingHeld = false;
      return;
    }
    this.firingHeld = down;
    if (down) {
      this.tryFire();
    }
  }

  public toggleVirtualAds() {
    if (this.phase !== 'playing' || !this.alive || this.knocked || this.localVehicleId) return;
    if (this.activeSlot !== 'weapon') {
      this.activeSlot = 'weapon';
    }
    this.adsHeld = !this.adsHeld;
    this.emitHud(true);
  }

  public triggerVirtualJump() {
    tacticalAudio.unlock();
    if (this.phase !== 'playing' || !this.alive || this.knocked || this.localVehicleId) return;
    if (this.grounded) {
      this.vy = 7.6;
      this.grounded = false;
      this.crouching = false;
      this.slideTimer = 0;
    }
  }

  public triggerVirtualCrouch() {
    tacticalAudio.unlock();
    if (this.phase !== 'playing' || !this.alive || this.knocked || this.localVehicleId) return;
    if (this.tryStartSlide()) {
      return;
    }
    if (this.slideTimer > 0) {
      this.slideTimer = 0;
    }
    this.crouching = !this.crouching;
    this.emitHud(true);
  }

  private isSprintIntentActive(): boolean {
    const fwd =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) +
      this.virtualMoveY;
    const sprintKey =
      Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.virtualSprint) ||
      (this.pcAutoSprint && fwd > 0.6);
    return sprintKey && fwd > 0.2;
  }

  private tryStartSlide(): boolean {
    if (
      this.phase !== 'playing' ||
      !this.alive ||
      this.knocked ||
      this.localVehicleId ||
      !this.grounded ||
      this.slideTimer > 0 ||
      this.slideCooldown > 0
    ) {
      return false;
    }
    const horizontalSpeed = Math.hypot(this.vx, this.vz);
    const sprinting = this.isSprintIntentActive() || (this.sprintingNow && horizontalSpeed > 5.0);
    if (!sprinting || horizontalSpeed < 4.5) {
      return false;
    }

    if (horizontalSpeed > 0.5) {
      this.slideDirX = this.vx / horizontalSpeed;
      this.slideDirZ = this.vz / horizontalSpeed;
    } else {
      this.slideDirX = -Math.sin(this.yaw);
      this.slideDirZ = -Math.cos(this.yaw);
    }

    this.slideTimer = 0.62;
    this.crouching = true;
    this.adsHeld = false;
    this.vx = this.slideDirX * 17.2;
    this.vz = this.slideDirZ * 17.2;
    tacticalAudio.playSlide();
    this.emitHud(true);
    return true;
  }

  public triggerVirtualReload() {
    tacticalAudio.unlock();
    if (this.phase !== 'playing' || !this.alive || this.knocked || this.localVehicleId) return;
    this.activeSlot = 'weapon';
    this.startReload();
  }

  public triggerVirtualInteract() {
    tacticalAudio.unlock();
    if (this.phase !== 'playing' || !this.alive || this.knocked) return;
    if (!this.localVehicleId) {
      if (this.revivingTargetId) {
        this.revivingTargetId = null;
        this.callbacks.onReviveTeammate(null);
        return;
      }
      const knockedMate = this.findNearestKnockedTeammate();
      if (knockedMate) {
        this.revivingTargetId = knockedMate.id;
        this.callbacks.onReviveTeammate(knockedMate.id);
        this.emitHud(true);
        return;
      }
      const tower = this.findNearestRecallTower();
      if (tower) {
        this.callbacks.onActivateRecallTower(tower.id);
        return;
      }
      const nearbyLoot = this.findNearestLoot();
      if (nearbyLoot) {
        this.callbacks.onPickupLoot(nearbyLoot.id);
        return;
      }
    }
    this.triggerVirtualVehicleToggle();
  }

  public triggerVirtualVehicleToggle() {
    tacticalAudio.unlock();
    if (this.phase !== 'playing' || !this.alive || this.knocked) return;
    const now = performance.now();
    if (now - this.lastVehicleToggleAt < 450) return;
    this.lastVehicleToggleAt = now;
    this.vehicleSyncLockUntil = now + 600;
    if (this.localVehicleId) {
      this.callbacks.onToggleVehicle();
    } else {
      const v = this.findNearestVehicle();
      if (v) this.callbacks.onToggleVehicle(v.id);
    }
  }

  public triggerVirtualMedkit() {
    tacticalAudio.unlock();
    if (this.phase !== 'playing' || !this.alive || this.knocked) return;
    if (this.medkits > 0 && this.hp < 100) {
      this.callbacks.onUseMedkit();
    }
  }

  public triggerVirtualArmor() {
    tacticalAudio.unlock();
    if (this.phase !== 'playing' || !this.alive || this.knocked) return;
    if (this.armorPlates > 0 && this.armor < this.maxArmor) {
      tacticalAudio.playArmorEquip();
      this.callbacks.onEquipArmorPlate();
    } else {
      this.pickupToast = this.armor >= this.maxArmor ? 'الدرع مكتمل بالكامل!' : 'لا توجد ألواح درع إضافية';
      this.pickupToastTimer = 1.6;
      this.emitHud(true);
    }
  }

  public selectVirtualSlot(slot: ActiveEquipmentSlot) {
    if (this.phase !== 'playing' || !this.alive || this.knocked || this.localVehicleId) return;
    if (slot === 'weapon') {
      if (this.activeSlot !== 'weapon') {
        this.activeSlot = 'weapon';
        this.emitHud(true);
      } else if (this.reserveWeaponId) {
        this.swapWeapon();
      }
      return;
    }
    this.selectThrowableSlot(slot);
  }

  public swapVirtualWeapon() {
    if (this.phase !== 'playing' || !this.alive || this.knocked || this.localVehicleId) return;
    this.activeSlot = 'weapon';
    if (this.reserveWeaponId) this.swapWeapon();
    else this.emitHud(true);
  }

  public cycleVirtualScopeZoom() {
    if (this.phase !== 'playing' || !this.alive || this.knocked || this.localVehicleId) return;
    this.cycleScopeZoom(1);
  }

  public requestPointerLock() {
    if (this.touchControlsActive) return;
    if (this.phase === 'playing' && this.renderer.domElement.requestPointerLock) {
      try {
        this.renderer.domElement.requestPointerLock();
      } catch {
        // Safe fallback
      }
    }
  }

  public releasePointerLock() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  public setLocalLoadoutSkins(opts: {
    helmetId: HelmetId;
    armorVestId: ArmorVestId;
    weaponSkinId: SkinId;
    grenadeSkinId: SkinId;
    smokeSkinId: SkinId;
    molotovSkinId: SkinId;
  }) {
    this.localHelmetId = opts.helmetId;
    this.localArmorVestId = opts.armorVestId;
    this.localWeaponSkinId = opts.weaponSkinId;
    this.localGrenadeSkinId = opts.grenadeSkinId;
    this.localSmokeSkinId = opts.smokeSkinId;
    this.localMolotovSkinId = opts.molotovSkinId;
    this.maxArmor = 100 + getArmorVestById(opts.armorVestId).armorBonus;
    applySoldierLoadout(this.localRig, this.localOutfitId, this.localHelmetId, this.localArmorVestId, this.anisotropy);
    applySoldierWeapon(this.localRig, this.weaponId, this.localWeaponSkinId);
  }

  public setLocalIdentity(
    playerId: string,
    outfitId: OutfitId,
    teamId: number,
    mode: MatchMode,
    helmetId?: HelmetId,
    armorVestId?: ArmorVestId,
    weaponSkinId?: SkinId,
  ) {
    this.localPlayerId = playerId;
    this.localOutfitId = outfitId;
    this.localTeamId = teamId;
    this.matchMode = mode;
    if (helmetId) this.localHelmetId = helmetId;
    if (armorVestId) this.localArmorVestId = armorVestId;
    if (weaponSkinId) this.localWeaponSkinId = weaponSkinId;
    this.maxArmor = 100 + getArmorVestById(this.localArmorVestId).armorBonus;

    this.world.setModeVisibility(mode);
    const fog = this.scene.fog as THREE.FogExp2;
    if (fog) {
      fog.density = mode === 'br_100' ? 0.00048 : 0.0022;
    }

    applySoldierLoadout(this.localRig, outfitId, this.localHelmetId, this.localArmorVestId, this.anisotropy);
    applySoldierWeapon(this.localRig, this.weaponId, this.localWeaponSkinId);
  }

  private clearVictoryRigs() {
    for (const r of this.victoryRigs) {
      this.scene.remove(r.root);
    }
    this.victoryRigs = [];
  }

  public setLobbyPreview(
    outfitId: OutfitId,
    squadMembers: Array<{
      id: string;
      outfitId: OutfitId;
      helmetId?: HelmetId;
      armorVestId?: ArmorVestId;
      weaponSkinId?: SkinId;
      teamId: number;
    }>,
    helmetId?: HelmetId,
    armorVestId?: ArmorVestId,
    weaponSkinId?: SkinId,
  ) {
    this.phase = 'lobby';
    this.throwArcGroup.visible = false;
    this.clearVictoryRigs();
    this.localOutfitId = outfitId;
    if (helmetId) this.localHelmetId = helmetId;
    if (armorVestId) this.localArmorVestId = armorVestId;
    if (weaponSkinId) this.localWeaponSkinId = weaponSkinId;

    this.localVehicleId = null;
    this.vehiclesList = [];
    this.recallTowersList = [];
    this.projectilesList = [];
    this.activeEffectsList = [];
    this.knownEffectIds.clear();
    this.world.setModeVisibility(this.matchMode);
    this.world.setLobbyLightweight(true);
    tacticalAudio.setMusicMode('lobby');
    applySoldierLoadout(this.localRig, outfitId, this.localHelmetId, this.localArmorVestId, this.anisotropy);
    applySoldierWeapon(this.localRig, 'm416', this.localWeaponSkinId);
    this.localRig.victoryPose = 'none';
    this.localRig.root.visible = true;
    this.localRig.root.position.set(0, groundHeightAt(0, 0), 0);
    this.localRig.root.rotation.y = 0;

    if (this.remoteRigs.size > 0) {
      for (const r of this.remoteRigs.values()) {
        this.scene.remove(r.rig.root);
      }
      this.remoteRigs.clear();
    }

    const others = squadMembers.filter((m) => m.id !== this.localPlayerId).slice(0, 3);
    const squadSig = others
      .map(
        (m) =>
          `${m.id}:${m.outfitId}:${m.helmetId || ''}:${m.armorVestId || ''}:${m.weaponSkinId || ''}:${m.teamId}`,
      )
      .join('|');

    if (squadSig !== this.lastLobbySquadSig) {
      this.lastLobbySquadSig = squadSig;
      for (const r of this.lobbySquadRigs) {
        this.scene.remove(r.root);
      }
      this.lobbySquadRigs = [];

      const offsets = [
        [-1.7, -1.0],
        [1.7, -1.0],
        [0, -2.1],
      ];
      others.forEach((m, idx) => {
        const rig = createSoldierRig(
          m.outfitId,
          idx % 2 === 0 ? 'akm' : 'ump45',
          this.anisotropy,
          !this.isSoftwareGl,
          m.helmetId,
          m.armorVestId,
          m.weaponSkinId,
        );
        const [ox, oz] = offsets[idx];
        rig.root.position.set(ox, groundHeightAt(ox, oz), oz);
        rig.root.rotation.y = 0.08 * (idx % 2 === 0 ? 1 : -1);
        setTeammateMarkerColor(rig, m.teamId);
        rig.teammateMarker.visible = m.teamId === this.localTeamId;
        this.scene.add(rig.root);
        this.lobbySquadRigs.push(rig);
      });
    } else {
      others.forEach((m, idx) => {
        const rig = this.lobbySquadRigs[idx];
        if (rig) {
          setTeammateMarkerColor(rig, m.teamId);
          rig.teammateMarker.visible = m.teamId === this.localTeamId;
        }
      });
    }
  }

  // PUBG-Style Cinematic End-Game Squad Walk-Up Showcase ("صمنيل") facing the camera on both Win & Loss!
  public setVictoryShowcase(squadMembers: CombatantSnapshot[], _isVictory = true) {
    this.phase = 'finished';
    this.throwArcGroup.visible = false;
    this.adsHeld = false;
    this.firingHeld = false;
    this.releasePointerLock();
    this.world.setLobbyLightweight(true);
    tacticalAudio.setMusicMode('lobby');
    this.clearVictoryRigs();
    this.localRig.root.visible = false;
    for (const r of this.remoteRigs.values()) {
      r.rig.root.visible = false;
    }

    this.victoryWalkProgress = 0;
    const lineup = squadMembers.slice(0, 4);
    const poses: VictoryPose[] = ['salute_raise', 'hip_ready', 'shoulder_rest', 'slung_back'];
    const showcaseWeapons: WeaponId[] = ['awm', 'm416', 'groza', 'akm'];
    const count = Math.max(1, lineup.length);
    const spacing = 1.45;
    const baseY = groundHeightAt(0, 0) + 0.14;

    lineup.forEach((w, idx) => {
      const offsetX = (idx - (count - 1) * 0.5) * spacing;
      const depthBias = Math.abs(idx - (count - 1) * 0.5) * -0.35;
      const rig = createSoldierRig(
        w.outfitId,
        w.weaponId || showcaseWeapons[idx % showcaseWeapons.length],
        this.anisotropy,
        !this.isSoftwareGl,
        w.helmetId,
        w.armorVestId,
        w.weaponSkinId,
      );
      rig.victoryPose = poses[idx % poses.length];
      rig.root.position.set(offsetX, baseY, -3.6 + depthBias);
      rig.root.rotation.y = 0;
      this.scene.add(rig.root);
      this.victoryRigs.push(rig);
    });
  }

  public startMatch(
    mode: MatchMode,
    spawnX: number,
    spawnZ: number,
    players: CombatantSnapshot[],
    loot: LootItemState[],
    vehicles: VehicleState[],
    zone: ZoneState,
    matchRemainingSec?: number,
    teamScores?: Record<number, number>,
    recallTowers?: RecallTowerState[],
    warmupRemainingSec?: number,
  ) {
    this.phase = 'playing';
    this.throwArcGroup.visible = false;
    this.clearVictoryRigs();
    this.lastLobbySquadSig = '';
    this.knownEffectIds.clear();
    this.localRig.victoryPose = 'none';
    this.matchMode = mode;
    this.world.setModeVisibility(mode);
    this.world.setLobbyLightweight(false);
    tacticalAudio.setMusicMode('combat');
    const fog = this.scene.fog as THREE.FogExp2;
    if (fog) {
      fog.density = mode === 'br_100' ? 0.00048 : 0.0022;
    }

    this.px = spawnX;
    this.pz = spawnZ;
    this.py = surfaceHeightAt(spawnX, spawnZ, groundHeightAt(spawnX, spawnZ), mode);
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.grounded = true;
    this.crouching = false;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.slideRoll = 0;
    this.localVehicleId = null;
    this.vehicleSpeed = 0;
    this.camPosInitialized = false;
    this.yaw = Math.atan2(-spawnX, -spawnZ);
    this.pitch = 0.04;
    this.hp = 100;
    this.maxArmor = 100 + getArmorVestById(this.localArmorVestId).armorBonus;
    this.armor = Math.min(this.maxArmor, 50 + getArmorVestById(this.localArmorVestId).armorBonus);
    this.alive = true;
    this.knocked = false;
    this.bleedHp = 100;
    this.reviveProgress = 0;
    this.revivingTargetId = null;
    this.warmupRemainingSec = typeof warmupRemainingSec === 'number' ? warmupRemainingSec : 0;
    this.spectatedPlayerId = null;
    this.respawnAt = 0;
    this.kills = 0;
    this.assists = 0;
    this.deaths = 0;
    this.damageDealt = 0;
    this.reloading = false;
    this.activeSlot = 'weapon';
    this.scopeZoomOverrideX = null;
    this.magAmmo = buildDefaultAmmoMap(1);
    this.reserveAmmo = buildDefaultAmmoMap(4);
    this.medkits = 2;
    this.armorPlates = 2;
    this.grenades = 2;
    this.smokes = 2;
    this.molotovs = 1;
    this.weaponId = 'm416';
    this.reserveWeaponId = 'ump45';
    applySoldierWeapon(this.localRig, this.weaponId, this.localWeaponSkinId);

    for (const r of this.lobbySquadRigs) {
      this.scene.remove(r.root);
    }
    this.lobbySquadRigs = [];

    this.playersList = players;
    this.lootList = loot;
    this.vehiclesList = vehicles;
    this.recallTowersList = recallTowers || [];
    this.projectilesList = [];
    this.activeEffectsList = [];
    this.zoneState = zone;
    this.matchRemainingSec = typeof matchRemainingSec === 'number' ? matchRemainingSec : null;
    this.teamScores = teamScores || {};
    this.syncPlayers(players);
    this.world.updateLootVisuals(loot, this.elapsed);
    this.world.updateVehicleVisuals(vehicles, 0.016, this.elapsed);
    this.world.updateRecallTowers(this.recallTowersList, this.elapsed);
    this.emitHud(true);
  }

  public deployFromWarmup(
    spawnX: number,
    spawnZ: number,
    players: CombatantSnapshot[],
    loot: LootItemState[],
    vehicles: VehicleState[],
    recallTowers: RecallTowerState[],
    zone: ZoneState,
    matchRemainingSec?: number,
    teamScores?: Record<number, number>,
  ) {
    this.px = spawnX;
    this.pz = spawnZ;
    this.py = surfaceHeightAt(spawnX, spawnZ, groundHeightAt(spawnX, spawnZ), this.matchMode);
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.grounded = true;
    this.crouching = false;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.slideRoll = 0;
    this.localVehicleId = null;
    this.vehicleSpeed = 0;
    this.knocked = false;
    this.bleedHp = 100;
    this.reviveProgress = 0;
    this.revivingTargetId = null;
    this.warmupRemainingSec = 0;
    this.camPosInitialized = false;
    this.yaw = Math.atan2(-spawnX, -spawnZ);
    this.pitch = 0.04;

    this.playersList = players;
    this.lootList = loot;
    this.vehiclesList = vehicles;
    this.recallTowersList = recallTowers;
    this.zoneState = zone;
    this.matchRemainingSec = typeof matchRemainingSec === 'number' ? matchRemainingSec : null;
    this.teamScores = teamScores || {};
    this.syncPlayers(players);
    this.world.updateLootVisuals(loot, this.elapsed);
    this.world.updateVehicleVisuals(vehicles, 0.016, this.elapsed);
    this.world.updateRecallTowers(recallTowers, this.elapsed);

    this.pickupToast = 'بدأت المعركة! انطلق للقتال والبحث عن السلاح!';
    this.pickupToastTimer = 2.8;
    tacticalAudio.playPickup();
    this.emitHud(true);
  }

  public applyServerSnapshot(
    phase: RoomPhase,
    mode: MatchMode,
    players: CombatantSnapshot[],
    loot: LootItemState[],
    vehicles: VehicleState[],
    projectiles: ThrownProjectileState[],
    activeEffects: ActiveFieldEffect[],
    zone: ZoneState,
    aliveCount: number,
    totalCombatants: number,
    matchRemainingSec?: number,
    teamScores?: Record<number, number>,
    recallTowers?: RecallTowerState[],
    warmupRemainingSec?: number,
  ) {
    if (this.phase === 'finished' && phase === 'finished') {
      return;
    }
    this.phase = phase;
    this.matchMode = mode;
    this.world.setModeVisibility(mode);
    this.world.setLobbyLightweight(phase !== 'playing');
    const fog = this.scene.fog as THREE.FogExp2;
    if (fog) {
      fog.density = mode === 'br_100' ? 0.00048 : 0.0022;
    }
    this.playersList = players;
    this.lootList = loot;
    this.vehiclesList = vehicles;
    if (recallTowers) this.recallTowersList = recallTowers;
    this.projectilesList = projectiles;
    this.activeEffectsList = activeEffects;
    for (const ef of activeEffects) {
      if (!this.knownEffectIds.has(ef.id)) {
        this.knownEffectIds.add(ef.id);
        if (ef.kind === 'smoke') {
          const dist = Math.hypot(ef.x - this.px, ef.z - this.pz);
          if (dist < 140) tacticalAudio.playSmokeHiss(dist);
        }
      }
    }
    this.zoneState = zone;
    this.aliveCount = aliveCount;
    this.totalCombatants = totalCombatants;
    this.warmupRemainingSec = typeof warmupRemainingSec === 'number' ? warmupRemainingSec : 0;
    this.matchRemainingSec = typeof matchRemainingSec === 'number' ? matchRemainingSec : null;
    this.teamScores = teamScores || {};
    this.syncPlayers(players);
  }

  public onExplosionEvent(ev: ExplosionEvent) {
    this.world.spawnExplosionVisual(ev);
    const dist = Math.hypot(ev.x - this.px, ev.z - this.pz);
    if (ev.kind === 'molotov') {
      tacticalAudio.playMolotovBurst(dist);
      if (dist < 14) {
        this.cameraShake = Math.max(this.cameraShake, 0.14 * (1 - dist / 14));
      }
    } else {
      tacticalAudio.playExplosion(dist);
      if (dist < 22) {
        this.cameraShake = Math.max(this.cameraShake, 0.28 * (1 - dist / 22));
      }
    }
  }

  public syncVehicleState(vehicleId: string | null, x?: number, y?: number, z?: number, yaw?: number) {
    this.vehicleSyncLockUntil = performance.now() + 550;
    this.localVehicleId = vehicleId;
    this.adsHeld = false;
    this.firingHeld = false;
    if (vehicleId) {
      this.crouching = false;
      this.slideTimer = 0;
      this.vehicleSpeed = 0;
      if (typeof x === 'number' && typeof z === 'number') {
        this.px = x;
        this.pz = z;
        this.py = typeof y === 'number' ? y : groundHeightAt(x, z);
      }
      if (typeof yaw === 'number') {
        this.vehicleYaw = yaw;
      }
      tacticalAudio.playPickup();
    } else if (typeof x === 'number' && typeof z === 'number') {
      this.px = x;
      this.pz = z;
      this.py = typeof y === 'number' ? y : groundHeightAt(x, z);
      this.vehicleSpeed = 0;
    }
    this.emitHud(true);
  }

  private syncPlayers(players: CombatantSnapshot[]) {
    const activeIds = new Set<string>();
    const syncNow = performance.now();

    for (const p of players) {
      if (p.id === this.localPlayerId) {
        const wasDead = !this.alive;
        const wasKnocked = this.knocked;
        this.hp = p.hp;
        this.armor = p.armor;
        this.alive = p.alive;
        this.knocked = Boolean(p.knocked);
        this.bleedHp = p.bleedHp ?? 100;
        this.reviveProgress = p.reviveProgress ?? 0;
        this.revivingTargetId = p.revivingTargetId || null;
        this.respawnAt = p.respawnAt || 0;
        this.kills = p.kills;
        this.assists = p.assists || 0;
        this.deaths = p.deaths || 0;
        this.damageDealt = p.damageDealt;
        this.localTeamId = p.teamId;
        if (syncNow >= this.vehicleSyncLockUntil) {
          this.localVehicleId = p.vehicleId || null;
        }

        if (!p.alive || this.knocked) {
          this.localVehicleId = null;
        }
        if (this.knocked) {
          this.firingHeld = false;
          this.adsHeld = false;
          this.reloading = false;
          this.crouching = false;
          this.slideTimer = 0;
        }
        if (wasKnocked && !this.knocked && p.alive) {
          this.pickupToast = 'تم إنعاشك! استعد للقتال!';
          this.pickupToastTimer = 2.4;
          tacticalAudio.playPickup();
        }

        if (wasDead && p.alive && this.phase === 'playing') {
          this.px = p.x;
          this.py = p.y;
          this.pz = p.z;
          this.vx = 0;
          this.vy = 0;
          this.vz = 0;
          this.yaw = p.yaw;
          this.pitch = 0.04;
          this.reloading = false;
          this.spectatedPlayerId = null;
          this.camPosInitialized = false;
          this.magAmmo = buildDefaultAmmoMap(1);
          this.pickupToast = 'عدت للمعركة!';
          this.pickupToastTimer = 2.2;
          tacticalAudio.playPickup();
        }
        continue;
      }

      activeIds.add(p.id);
      let entry = this.remoteRigs.get(p.id);
      if (!entry) {
        const allowShadows = !this.isSoftwareGl && this.remoteRigs.size < 16;
        const rig = createSoldierRig(
          p.outfitId,
          p.weaponId,
          this.anisotropy,
          allowShadows,
          p.helmetId,
          p.armorVestId,
          p.weaponSkinId,
        );
        rig.root.position.set(p.x, p.y, p.z);
        rig.root.rotation.y = p.yaw;
        this.scene.add(rig.root);
        entry = {
          rig,
          targetX: p.x,
          targetY: p.y,
          targetZ: p.z,
          targetYaw: p.yaw,
          targetPitch: p.pitch,
          speed: p.movingSpeed,
          crouching: p.crouching,
          alive: p.alive,
          knocked: Boolean(p.knocked),
          teamId: p.teamId,
          vehicleId: p.vehicleId,
        };
        this.remoteRigs.set(p.id, entry);
      } else {
        entry.targetX = p.x;
        entry.targetY = p.y;
        entry.targetZ = p.z;
        entry.targetYaw = p.yaw;
        entry.targetPitch = p.pitch;
        entry.speed = p.movingSpeed;
        entry.crouching = p.crouching;
        entry.alive = p.alive;
        entry.knocked = Boolean(p.knocked);
        entry.teamId = p.teamId;
        entry.vehicleId = p.vehicleId;
        applySoldierLoadout(entry.rig, p.outfitId, p.helmetId, p.armorVestId, this.anisotropy);
        applySoldierWeapon(entry.rig, p.weaponId, p.weaponSkinId);
      }
      entry.rig.root.visible = p.alive && !p.vehicleId;
      setTeammateMarkerColor(entry.rig, p.teamId);
      entry.rig.teammateMarker.visible = p.teamId === this.localTeamId && p.alive && !p.vehicleId;
    }

    for (const [id, entry] of this.remoteRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.rig.root);
        this.remoteRigs.delete(id);
      }
    }
  }

  public syncInventory(payload: {
    weaponId: WeaponId;
    reserveWeaponId: WeaponId | null;
    medkits: number;
    armorPlates: number;
    grenades: number;
    smokes: number;
    molotovs: number;
    ammoReserve: Partial<Record<WeaponId, number>>;
    hp: number;
    armor: number;
    pickupNameAr?: string;
  }) {
    const prevWeapon = this.weaponId;
    this.weaponId = payload.weaponId;
    this.reserveWeaponId = payload.reserveWeaponId;
    this.medkits = payload.medkits;
    this.armorPlates = payload.armorPlates;
    this.grenades = payload.grenades;
    this.smokes = payload.smokes;
    this.molotovs = payload.molotovs;
    this.reserveAmmo = { ...this.reserveAmmo, ...payload.ammoReserve };
    this.hp = payload.hp;
    this.armor = payload.armor;

    if (prevWeapon !== this.weaponId) {
      this.scopeZoomOverrideX = null;
      this.magAmmo[this.weaponId] = Math.min(
        WEAPONS[this.weaponId].magSize,
        this.magAmmo[this.weaponId] || WEAPONS[this.weaponId].magSize,
      );
      applySoldierWeapon(this.localRig, this.weaponId, this.localWeaponSkinId);
    }

    if (
      (this.activeSlot === 'grenade' && this.grenades <= 0) ||
      (this.activeSlot === 'smoke' && this.smokes <= 0) ||
      (this.activeSlot === 'molotov' && this.molotovs <= 0)
    ) {
      this.activeSlot = 'weapon';
    }

    if (payload.pickupNameAr) {
      tacticalAudio.playPickup();
      this.pickupToast = payload.pickupNameAr;
      this.pickupToastTimer = 2.4;
    }
    this.emitHud(true);
  }

  public onShotEvent(shot: ShotEventPayload) {
    if (shot.shooterId !== this.localPlayerId) {
      const dist = Math.hypot(shot.fromX - this.px, shot.fromZ - this.pz);
      if (dist < 160) {
        tacticalAudio.playGunshot(shot.weaponId, dist);
      }
    }
    this.spawnTracer(shot.fromX, shot.fromY, shot.fromZ, shot.toX, shot.toY, shot.toZ, shot.weaponId);
    this.spawnSparks(shot.toX, shot.toY, shot.toZ, shot.hitPlayerId ? 0xff4444 : 0xfbbf24);

    if (shot.hitPlayerId) {
      const target = this.remoteRigs.get(shot.hitPlayerId);
      if (target) target.rig.hitFlashTimer = 0.14;
    }
  }

  public onHitConfirm(headshot: boolean) {
    tacticalAudio.playHitmarker(headshot);
    this.hitmarkerKind = headshot ? 'head' : 'body';
    this.hitmarkerTimer = 0.18;
    this.emitHud(true);
  }

  public onDamageTaken(hp: number, armor: number) {
    this.hp = hp;
    this.armor = armor;
    this.damageFlash = 0.45;
    this.cameraShake = Math.max(this.cameraShake, 0.14);
    this.localRig.hitFlashTimer = 0.16;
    tacticalAudio.playDamageTaken();
    this.emitHud(true);
  }

  private swapWeapon() {
    if (!this.reserveWeaponId) return;
    const temp = this.weaponId;
    this.weaponId = this.reserveWeaponId;
    this.reserveWeaponId = temp;
    this.reloading = false;
    this.scopeZoomOverrideX = null;
    applySoldierWeapon(this.localRig, this.weaponId, this.localWeaponSkinId);
    tacticalAudio.playReload();
    this.emitHud(true);
  }

  private startReload() {
    if (this.reloading) return;
    const spec = WEAPONS[this.weaponId];
    const current = this.magAmmo[this.weaponId];
    const reserve = this.reserveAmmo[this.weaponId] || 0;
    if (current >= spec.magSize || reserve <= 0) return;

    this.reloading = true;
    this.reloadEndAt = performance.now() + spec.reloadMs;
    tacticalAudio.playReload();
    this.emitHud(true);
  }

  private computeCrosshairAimPoint(maxRange: number): THREE.Vector3 {
    this.camera.getWorldDirection(_vec3B);
    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const camZ = this.camera.position.z;
    const dx = _vec3B.x;
    const dy = _vec3B.y;
    const dz = _vec3B.z;

    let bestT = maxRange;
    const includeBr100 = this.matchMode === 'br_100';

    for (const entry of this.remoteRigs.values()) {
      if (!entry.alive) continue;
      if (entry.teamId === this.localTeamId) continue;
      const ex = entry.rig.root.position.x;
      const ey = entry.rig.root.position.y;
      const ez = entry.rig.root.position.z;

      const tHead = raySphereHitDist(camX, camY, camZ, dx, dy, dz, ex, ey + (entry.crouching ? 1.18 : 1.56), ez, 0.36, bestT);
      if (tHead !== null && tHead > 1.2 && tHead < bestT) bestT = tHead;

      const tTorso = raySphereHitDist(camX, camY, camZ, dx, dy, dz, ex, ey + (entry.crouching ? 0.78 : 1.05), ez, 0.56, bestT);
      if (tTorso !== null && tTorso > 1.2 && tTorso < bestT) bestT = tTorso;
    }

    for (const ob of MAP_OBSTACLES) {
      if (ob.br100Only && !includeBr100) continue;
      const baseY = groundHeightAt(ob.x, ob.z);
      const t = rayAABBHitDist(
        camX, camY, camZ, dx, dy, dz,
        ob.x - ob.halfW, ob.x + ob.halfW,
        baseY - 0.5, baseY + ob.height,
        ob.z - ob.halfD, ob.z + ob.halfD,
        bestT,
      );
      if (t !== null && t > 1.2 && t < bestT) bestT = t;
    }

    for (const b of MAP_BUILDINGS) {
      if (b.br100Only && !includeBr100) continue;
      for (const box of getBuildingWallAABBs(b)) {
        const t = rayAABBHitDist(
          camX, camY, camZ, dx, dy, dz,
          box.minX, box.maxX, box.minY, box.maxY, box.minZ, box.maxZ,
          bestT,
        );
        if (t !== null && t > 1.2 && t < bestT) bestT = t;
      }
    }

    for (const tree of MAP_TREES) {
      if (tree.br100Only && !includeBr100) continue;
      const baseY = groundHeightAt(tree.x, tree.z);
      const tr = Math.max(0.45, tree.trunkRadius);
      const t = rayAABBHitDist(
        camX, camY, camZ, dx, dy, dz,
        tree.x - tr, tree.x + tr,
        baseY - 0.3, baseY + tree.height * 0.72,
        tree.z - tr, tree.z + tr,
        bestT,
      );
      if (t !== null && t > 1.2 && t < bestT) bestT = t;
    }

    for (const rock of MAP_ROCKS) {
      if (rock.br100Only && !includeBr100) continue;
      const baseY = groundHeightAt(rock.x, rock.z);
      const rr = rock.collisionRadius * 0.92;
      const t = rayAABBHitDist(
        camX, camY, camZ, dx, dy, dz,
        rock.x - rr, rock.x + rr,
        baseY - 0.3, baseY + rock.height,
        rock.z - rr, rock.z + rr,
        bestT,
      );
      if (t !== null && t > 1.2 && t < bestT) bestT = t;
    }

    const minForwardT = this.adsHeld ? 1.8 : 4.2;
    const finalT = Math.max(bestT, minForwardT);
    return new THREE.Vector3(camX + dx * finalT, camY + dy * finalT, camZ + dz * finalT);
  }

  private tryThrowActive(kind: ThrowableKind) {
    const now = performance.now();
    if (now - this.lastThrowAt < 550) return;
    const count = kind === 'grenade' ? this.grenades : kind === 'smoke' ? this.smokes : this.molotovs;
    if (count <= 0) {
      this.activeSlot = 'weapon';
      this.emitHud(true);
      return;
    }
    this.lastThrowAt = now;
    if (kind === 'grenade') this.grenades -= 1;
    else if (kind === 'smoke') this.smokes -= 1;
    else this.molotovs -= 1;

    tacticalAudio.playThrow(kind);
    const eyeY = this.py + (this.crouching ? 1.15 : 1.5);
    this.camera.getWorldDirection(_vec3C);
    _vec3C.y += 0.22;
    _vec3C.normalize();

    const skinId =
      kind === 'grenade'
        ? this.localGrenadeSkinId
        : kind === 'smoke'
        ? this.localSmokeSkinId
        : this.localMolotovSkinId;

    this.callbacks.onThrowItem({
      kind,
      originX: this.px,
      originY: eyeY,
      originZ: this.pz,
      dirX: _vec3C.x,
      dirY: _vec3C.y,
      dirZ: _vec3C.z,
      skinId,
    });

    if (
      (kind === 'grenade' && this.grenades <= 0) ||
      (kind === 'smoke' && this.smokes <= 0) ||
      (kind === 'molotov' && this.molotovs <= 0)
    ) {
      this.activeSlot = 'weapon';
    }
    this.emitHud(true);
  }

  private tryFire() {
    if (!this.alive || this.knocked || this.reloading || this.phase !== 'playing' || this.localVehicleId || this.activeSlot !== 'weapon') {
      return;
    }
    const now = performance.now();
    const spec = WEAPONS[this.weaponId];
    if (now - this.lastShotAt < spec.fireRateMs) return;

    if (this.magAmmo[this.weaponId] <= 0) {
      this.startReload();
      return;
    }

    this.lastShotAt = now;
    this.magAmmo[this.weaponId] -= 1;
    this.recoilPitchOffset -= spec.recoilKick;
    this.cameraShake = Math.min(0.22, this.cameraShake + spec.recoilKick * 2.0);
    tacticalAudio.playGunshot(this.weaponId, 0);

    this.localRig.muzzlePoint.getWorldPosition(_vec3A);
    this.muzzleLight.position.copy(_vec3A);
    this.muzzleLight.intensity = 4.5;

    const eyeY = this.py + (this.crouching ? 1.08 : 1.44);
    const aimPoint = this.computeCrosshairAimPoint(spec.range);
    _vec3C.set(aimPoint.x - this.px, aimPoint.y - eyeY, aimPoint.z - this.pz);
    if (_vec3C.lengthSq() < 1e-4) {
      this.camera.getWorldDirection(_vec3C);
    }
    _vec3C.normalize();

    const spread = this.adsHeld ? spec.adsSpreadRad : spec.spreadRad;
    _vec3C.x += (Math.random() - 0.5) * spread;
    _vec3C.y += (Math.random() - 0.5) * spread;
    _vec3C.z += (Math.random() - 0.5) * spread;
    _vec3C.normalize();

    this.callbacks.onFireShot({
      originX: this.px,
      originY: eyeY,
      originZ: this.pz,
      dirX: _vec3C.x,
      dirY: _vec3C.y,
      dirZ: _vec3C.z,
      weaponId: this.weaponId,
    });

    if (this.magAmmo[this.weaponId] === 0 && (this.reserveAmmo[this.weaponId] || 0) > 0) {
      this.startReload();
    }
    this.emitHud(true);
  }

  private spawnTracer(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, weaponId: WeaponId) {
    const pts = [new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x2, y2, z2)];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: WEAPONS[weaponId]?.isSniper ? '#38bdf8' : '#fde047',
      transparent: true,
      opacity: 0.88,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.09, maxLife: 0.09 });
  }

  private spawnSparks(x: number, y: number, z: number, colorHex: number) {
    const count = 4;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.08, 0.08),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vx: (Math.random() - 0.5) * 6,
        vy: Math.random() * 4.5 + 1,
        vz: (Math.random() - 0.5) * 6,
        life: 0.25,
      });
    }
  }

  private findNearestLoot(): LootItemState | null {
    let best: LootItemState | null = null;
    let bestDist = 4.0;
    for (const item of this.lootList) {
      const d = Math.hypot(item.x - this.px, item.z - this.pz) + Math.abs(item.y - this.py) * 0.4;
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  private findNearestVehicle(): VehicleState | null {
    if (this.localVehicleId) return null;
    let best: VehicleState | null = null;
    let bestDist = 5.4;
    for (const v of this.vehiclesList) {
      if (v.driverId || v.hp <= 0) continue;
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  private findNearestKnockedTeammate(): CombatantSnapshot | null {
    if (!this.alive || this.knocked || this.localVehicleId) return null;
    let best: CombatantSnapshot | null = null;
    let bestDist = 3.3;
    for (const p of this.playersList) {
      if (p.id === this.localPlayerId || p.teamId !== this.localTeamId || !p.alive || !p.knocked) continue;
      const d = Math.hypot(p.x - this.px, p.z - this.pz);
      if (d <= bestDist && Math.abs(p.y - this.py) < 2.4) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  private findNearestRecallTower(): RecallTowerState | null {
    if (!this.alive || this.knocked || this.localVehicleId || this.warmupRemainingSec > 0) return null;
    const hasRecallableMate = this.playersList.some(
      (p) => p.id !== this.localPlayerId && p.teamId === this.localTeamId && !p.alive && p.recallsUsed < 1,
    );
    if (!hasRecallableMate) return null;
    let best: RecallTowerState | null = null;
    let bestDist = 5.8;
    for (const t of this.recallTowersList) {
      const d = Math.hypot(t.x - this.px, t.z - this.pz);
      if (d <= bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return best;
  }

  private getSpectatingPlayer(): CombatantSnapshot | null {
    if (this.alive || this.phase !== 'playing') return null;
    const livingMates = this.playersList.filter(
      (p) => p.id !== this.localPlayerId && p.teamId === this.localTeamId && p.alive,
    );
    if (livingMates.length === 0) {
      this.spectatedPlayerId = null;
      return null;
    }
    const found = this.spectatedPlayerId
      ? livingMates.find((m) => m.id === this.spectatedPlayerId)
      : undefined;
    if (found) return found;
    this.spectatedPlayerId = livingMates[0].id;
    return livingMates[0];
  }

  public cycleSpectateTarget(dir = 1) {
    if (this.alive || this.phase !== 'playing') return;
    const livingMates = this.playersList.filter(
      (p) => p.id !== this.localPlayerId && p.teamId === this.localTeamId && p.alive,
    );
    if (livingMates.length === 0) {
      this.spectatedPlayerId = null;
      this.emitHud(true);
      return;
    }
    const currentIdx = livingMates.findIndex((m) => m.id === this.spectatedPlayerId);
    const nextIdx =
      currentIdx < 0
        ? 0
        : (currentIdx + dir + livingMates.length) % livingMates.length;
    this.spectatedPlayerId = livingMates[nextIdx].id;
    this.camPosInitialized = false;
    this.emitHud(true);
  }

  private scheduleNextTick() {
    if (this.disposed || this.contextLost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed && !this.contextLost) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.contextLost) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, this.phase === 'lobby' ? 22 : 34);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick() {
    if (this.disposed || this.contextLost) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    this.muzzleLight.intensity = THREE.MathUtils.damp(this.muzzleLight.intensity, 0, 26, dt);
    this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 12, dt);
    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 16, dt);
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
      if (this.hitmarkerTimer === 0) this.hitmarkerKind = 'none';
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.4);
    if (this.pickupToastTimer > 0) {
      this.pickupToastTimer = Math.max(0, this.pickupToastTimer - dt);
      if (this.pickupToastTimer === 0) this.pickupToast = null;
    }

    if (this.phase === 'lobby') {
      this.updateLobbyScene(dt);
    } else if (this.phase === 'finished') {
      this.updateVictoryScene(dt);
    } else {
      this.updateCombatScene(dt, now);
      this.world.updateLootVisuals(this.lootList, this.elapsed);
      this.world.updateVehicleVisuals(this.vehiclesList, dt, this.elapsed);
      this.world.updateRecallTowers(this.recallTowersList, this.elapsed);
      this.world.updateProjectileVisuals(this.projectilesList, dt);
      this.world.updateFieldEffects(this.activeEffectsList, this.elapsed);
      this.world.updateZoneVisual(
        this.zoneState.currentX,
        this.zoneState.currentZ,
        this.zoneState.currentRadius,
        this.elapsed,
      );
      if (now - this.lastFireAudioAt >= 520 && this.activeEffectsList.length > 0) {
        let nearestFire = Infinity;
        for (const ef of this.activeEffectsList) {
          if (ef.kind !== 'fire') continue;
          const d = Math.hypot(ef.x - this.px, ef.z - this.pz);
          if (d < nearestFire) nearestFire = d;
        }
        if (nearestFire < 42) {
          this.lastFireAudioAt = now;
          tacticalAudio.playFireCrackle(nearestFire);
        }
      }
    }

    this.updateFX(dt);
    this.world.updateWorldFX(dt);
    this.world.updateAtmosphere(this.elapsed);

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private updateLobbyScene(dt: number) {
    if (!this.dragAiming) {
      this.lobbyOrbitTargetYaw += dt * 0.18;
    }
    this.lobbyOrbitYaw = THREE.MathUtils.damp(this.lobbyOrbitYaw, this.lobbyOrbitTargetYaw, 8, dt);

    const dist = 4.35;
    const camX = Math.sin(this.lobbyOrbitYaw) * dist;
    const camZ = Math.cos(this.lobbyOrbitYaw) * dist;
    this.camera.position.set(camX, 1.85, camZ);
    this.camera.lookAt(0, 1.15, 0);
    if (Math.abs(this.camera.fov - 46) > 0.2) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 46, 8, dt);
      this.camera.updateProjectionMatrix();
    }

    animateSoldierRig(this.localRig, dt, 0, false, 0, this.elapsed);
    for (const r of this.lobbySquadRigs) {
      animateSoldierRig(r, dt, 0, false, 0, this.elapsed);
    }

    this.sunLight.position.set(45, 72, 38);
    this.sunLight.target.position.set(0, 0, 0);
  }

  private updateVictoryScene(dt: number) {
    const baseY = groundHeightAt(0, 0);
    const sway = Math.sin(this.elapsed * 0.55) * 0.35;
    this.camera.position.set(sway, baseY + 1.58, 5.4);
    this.camera.lookAt(0, baseY + 1.15, 0);
    if (Math.abs(this.camera.fov - 44) > 0.2) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 44, 8, dt);
      this.camera.updateProjectionMatrix();
    }

    const walking = this.victoryWalkProgress < 0.99;
    if (walking) {
      this.victoryWalkProgress = Math.min(1, this.victoryWalkProgress + dt * 0.36);
    }
    const count = Math.max(1, this.victoryRigs.length);
    this.victoryRigs.forEach((r, idx) => {
      const depthBias = Math.abs(idx - (count - 1) * 0.5) * -0.35;
      const startZ = -3.6 + depthBias;
      const targetZ = 0.25 + depthBias;
      const eased = 1 - Math.pow(1 - this.victoryWalkProgress, 2);
      r.root.position.z = THREE.MathUtils.lerp(startZ, targetZ, eased);
      animateSoldierRig(r, dt, walking ? 1.8 : 0, false, 0, this.elapsed, false);
    });

    this.sunLight.position.set(18, 28, 25);
    this.sunLight.target.position.set(0, baseY + 1, 0);
  }

  private updateCombatScene(dt: number, now: number) {
    if (this.reloading && now >= this.reloadEndAt) {
      this.reloading = false;
      const spec = WEAPONS[this.weaponId];
      const need = spec.magSize - this.magAmmo[this.weaponId];
      const take = Math.min(need, this.reserveAmmo[this.weaponId] || 0);
      this.magAmmo[this.weaponId] += take;
      this.reserveAmmo[this.weaponId] = (this.reserveAmmo[this.weaponId] || 0) - take;
      this.emitHud(true);
    }

    if (this.firingHeld && this.alive && !this.knocked && this.phase === 'playing' && !this.localVehicleId && this.activeSlot === 'weapon') {
      this.tryFire();
    }

    let moveSpeed = 0;
    this.sprintingNow = false;
    const drivingVehicle = this.localVehicleId && !this.knocked
      ? this.vehiclesList.find((v) => v.id === this.localVehicleId) || null
      : null;

    if (this.alive && this.phase === 'playing') {
      if (drivingVehicle) {
        const vSpec = VEHICLE_SPECS[drivingVehicle.kind];
        const maxSpd = drivingVehicle.tiresFlat ? vSpec.maxSpeed * 0.52 : vSpec.maxSpeed;
        const keyThrottle =
          (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
          (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
        const keySteer =
          (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) -
          (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0);
        const throttle = Math.max(-1, Math.min(1, keyThrottle + this.virtualDriveThrottle));
        const steer = Math.max(-1, Math.min(1, keySteer + this.virtualDriveSteer));

        if (throttle > 0.1) {
          this.vehicleSpeed = THREE.MathUtils.damp(this.vehicleSpeed, maxSpd * throttle, 2.4, dt);
        } else if (throttle < -0.1) {
          this.vehicleSpeed = THREE.MathUtils.damp(this.vehicleSpeed, maxSpd * 0.45 * throttle, 3.2, dt);
        } else {
          this.vehicleSpeed = THREE.MathUtils.damp(this.vehicleSpeed, 0, 2.2, dt);
        }

        if (Math.abs(this.vehicleSpeed) > 0.6) {
          if (Math.abs(steer) > 0.05) {
            const dirSign = this.vehicleSpeed >= 0 ? 1 : -1;
            this.vehicleYaw += steer * vSpec.turnSpeed * dirSign * dt;
          }
          if (drivingVehicle.tiresFlat) {
            this.vehicleYaw += Math.sin(this.elapsed * 9) * 0.42 * dt;
          }
        }

        const vdx = Math.sin(this.vehicleYaw) * this.vehicleSpeed * dt;
        const vdz = Math.cos(this.vehicleYaw) * this.vehicleSpeed * dt;
        const intendedX = this.px + vdx;
        const intendedZ = this.pz + vdz;
        const resolved = resolveMovementCollisions(intendedX, intendedZ, this.py, 1.85, this.matchMode);
        // Also prevent driving through other parked vehicles
        for (const otherVeh of this.vehiclesList) {
          if (otherVeh.id === drivingVehicle.id) continue;
          const odx = resolved.x - otherVeh.x;
          const odz = resolved.z - otherVeh.z;
          const od = Math.hypot(odx, odz);
          if (od < 3.45 && od > 0.001) {
            const push = 3.45 - od;
            resolved.x += (odx / od) * push;
            resolved.z += (odz / od) * push;
          }
        }
        const impactShift = Math.hypot(resolved.x - intendedX, resolved.z - intendedZ);
        if (impactShift > 0.025) {
          if (Math.abs(this.vehicleSpeed) > 4.0) {
            this.cameraShake = Math.max(this.cameraShake, 0.28);
          }
          // Car physically halts on impact so the driver must reverse and steer around cover/trees/houses
          this.vehicleSpeed = 0;
        }
        this.px = resolved.x;
        this.pz = resolved.z;
        this.py = groundHeightAt(this.px, this.pz);
        moveSpeed = Math.abs(this.vehicleSpeed);

        drivingVehicle.x = this.px;
        drivingVehicle.y = this.py;
        drivingVehicle.z = this.pz;
        drivingVehicle.yaw = this.vehicleYaw;
        drivingVehicle.speed = this.vehicleSpeed;
      } else {
        if (this.slideCooldown > 0) {
          this.slideCooldown = Math.max(0, this.slideCooldown - dt);
        }

        const keyFwd =
          (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
          (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
        const keyStrafe =
          (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
          (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
        const fwd = Math.max(-1, Math.min(1, keyFwd + this.virtualMoveY));
        const strafe = Math.max(-1, Math.min(1, keyStrafe + this.virtualMoveX));

        let targetVx = 0;
        let targetVz = 0;

        if (this.slideTimer > 0) {
          this.slideTimer = Math.max(0, this.slideTimer - dt);
          this.sprintingNow = false;
          this.crouching = true;

          const slideProgress = 1 - this.slideTimer / 0.62;
          const slideSpeed = THREE.MathUtils.lerp(17.2, 6.4, Math.pow(slideProgress, 1.3));
          const rightX = Math.cos(this.yaw);
          const rightZ = -Math.sin(this.yaw);
          targetVx = this.slideDirX * slideSpeed + rightX * strafe * 2.1;
          targetVz = this.slideDirZ * slideSpeed + rightZ * strafe * 2.1;
          this.vx = THREE.MathUtils.damp(this.vx, targetVx, 22, dt);
          this.vz = THREE.MathUtils.damp(this.vz, targetVz, 22, dt);

          if (this.slideTimer <= 0) {
            this.slideCooldown = 0.42;
            if (this.isSprintIntentActive()) {
              this.crouching = false;
            }
          }
        } else {
          if (Math.abs(fwd) > 0.05 || Math.abs(strafe) > 0.05) {
            const sprinting =
              !this.knocked &&
              (this.keys['ShiftLeft'] ||
                this.keys['ShiftRight'] ||
                this.virtualSprint ||
                (this.pcAutoSprint && fwd > 0.6)) &&
              !this.crouching &&
              !this.adsHeld &&
              fwd > 0.2;
            this.sprintingNow = sprinting;
            const analogScale = Math.min(1, Math.hypot(fwd, strafe));
            const desiredSpeed =
              (this.knocked ? 2.3 : this.crouching ? 4.8 : this.adsHeld ? 5.2 : sprinting ? 12.2 : 8.4) *
              analogScale;

            const len = Math.hypot(fwd, strafe);
            const nf = fwd / len;
            const ns = strafe / len;

            const lookDirX = -Math.sin(this.yaw);
            const lookDirZ = -Math.cos(this.yaw);
            const rightX = Math.cos(this.yaw);
            const rightZ = -Math.sin(this.yaw);

            targetVx = (lookDirX * nf + rightX * ns) * desiredSpeed;
            targetVz = (lookDirZ * nf + rightZ * ns) * desiredSpeed;
          }

          const accelLambda = fwd !== 0 || strafe !== 0 ? 15 : 12;
          this.vx = THREE.MathUtils.damp(this.vx, targetVx, accelLambda, dt);
          this.vz = THREE.MathUtils.damp(this.vz, targetVz, accelLambda, dt);
        }
        moveSpeed = Math.hypot(this.vx, this.vz);

        if (moveSpeed > 0.05) {
          const resolved = resolveMovementCollisions(
            this.px + this.vx * dt,
            this.pz + this.vz * dt,
            this.py,
            0.52,
            this.matchMode,
          );
          this.px = resolved.x;
          this.pz = resolved.z;
        }

        if (this.revivingTargetId) {
          const revTarget = this.playersList.find((p) => p.id === this.revivingTargetId);
          const stillValid =
            !this.knocked &&
            moveSpeed < 1.5 &&
            revTarget &&
            revTarget.alive &&
            revTarget.knocked &&
            Math.hypot(revTarget.x - this.px, revTarget.z - this.pz) <= 3.5;
          if (!stillValid) {
            this.revivingTargetId = null;
            this.callbacks.onReviveTeammate(null);
          }
        }

        const floorY = surfaceHeightAt(this.px, this.pz, this.py, this.matchMode);
        if (!this.grounded || this.py > floorY + 0.35) {
          this.vy -= 21 * dt;
          this.py += this.vy * dt;
          if (this.py <= floorY) {
            this.py = floorY;
            this.vy = 0;
            this.grounded = true;
          }
        } else {
          this.py = THREE.MathUtils.damp(this.py, floorY, 26, dt);
        }

        this.localRig.root.position.set(this.px, this.py, this.pz);
        this.localRig.root.rotation.y = this.yaw + Math.PI;
        animateSoldierRig(this.localRig, dt, moveSpeed, this.crouching, this.pitch, this.elapsed, this.knocked);
      }

      if (now - this.lastNetSend >= 50) {
        this.lastNetSend = now;
        this.callbacks.onSendState({
          x: this.px,
          y: this.py,
          z: this.pz,
          yaw: this.yaw + Math.PI,
          pitch: this.pitch,
          crouching: this.crouching,
          movingSpeed: moveSpeed,
          weaponId: this.weaponId,
          vehicleYaw: drivingVehicle ? this.vehicleYaw : undefined,
          vehicleSpeed: drivingVehicle ? this.vehicleSpeed : undefined,
        });
      }
    } else {
      this.vx = 0;
      this.vz = 0;
    }

    for (const entry of this.remoteRigs.values()) {
      if (!entry.alive || entry.vehicleId) continue;
      entry.rig.root.position.x = THREE.MathUtils.damp(entry.rig.root.position.x, entry.targetX, 15, dt);
      entry.rig.root.position.y = THREE.MathUtils.damp(entry.rig.root.position.y, entry.targetY, 15, dt);
      entry.rig.root.position.z = THREE.MathUtils.damp(entry.rig.root.position.z, entry.targetZ, 15, dt);
      entry.rig.root.rotation.y = entry.targetYaw;
      animateSoldierRig(entry.rig, dt, entry.speed, entry.crouching, entry.targetPitch, this.elapsed, entry.knocked);
    }

    const spectating = !this.alive ? this.getSpectatingPlayer() : null;
    let targetX = this.px;
    let targetY = this.py;
    let targetZ = this.pz;
    if (spectating) {
      const remote = this.remoteRigs.get(spectating.id);
      if (remote) {
        targetX = remote.rig.root.position.x;
        targetY = remote.rig.root.position.y;
        targetZ = remote.rig.root.position.z;
      } else {
        targetX = spectating.x;
        targetY = spectating.y;
        targetZ = spectating.z;
      }
    }

    const spec = WEAPONS[this.weaponId];
    const activeZoomX = this.getActiveScopeZoomX();
    const isScope = this.adsHeld && this.alive && !this.knocked && !drivingVehicle && this.activeSlot === 'weapon';
    const speedFovBonus = drivingVehicle
      ? Math.min(10, Math.abs(this.vehicleSpeed) * 0.38)
      : this.slideTimer > 0
      ? 6.0
      : this.sprintingNow && moveSpeed > 8.2
      ? 5.5
      : 0;
    const targetFov = isScope ? zoomXToFov(activeZoomX, this.baseFov) : this.baseFov + speedFovBonus;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
      this.camera.updateProjectionMatrix();
    }

    this.localRig.root.visible = this.alive && !drivingVehicle && !(isScope && spec.isSniper);

    const shoulderDist = drivingVehicle ? 6.8 : isScope ? (spec.isSniper ? 0.1 : 1.35) : spectating ? 4.2 : 3.35;
    const shoulderSide = drivingVehicle || spectating ? 0 : isScope ? (spec.isSniper ? 0 : 0.48) : 0.72;
    const bobY = !drivingVehicle && this.alive && !this.knocked && this.slideTimer <= 0 && moveSpeed > 2 ? Math.sin(this.elapsed * (this.sprintingNow ? 13 : 9)) * 0.032 : 0;
    const eyeHeight = drivingVehicle
      ? 2.25
      : this.knocked || spectating?.knocked
      ? 1.08
      : (this.slideTimer > 0 ? 0.96 : this.crouching ? 1.25 : 1.68) + (isScope ? 0.05 : 0.18) + bobY;

    const effectivePitch = Math.max(-1.15, Math.min(1.15, this.pitch + this.recoilPitchOffset));
    const lookX = -Math.sin(this.yaw) * Math.cos(effectivePitch);
    const lookY = -Math.sin(effectivePitch);
    const lookZ = -Math.cos(this.yaw) * Math.cos(effectivePitch);

    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.25;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.25;

    const desiredCamX = targetX - lookX * shoulderDist + rightX * shoulderSide + shakeX;
    const desiredCamY = Math.max(
      groundHeightAt(targetX, targetZ) + 0.65,
      targetY + eyeHeight - lookY * shoulderDist + shakeY,
    );
    const desiredCamZ = targetZ - lookZ * shoulderDist + rightZ * shoulderSide;

    if (!this.camPosInitialized || isScope) {
      this.smoothCamX = desiredCamX;
      this.smoothCamY = desiredCamY;
      this.smoothCamZ = desiredCamZ;
      this.camPosInitialized = true;
    } else {
      this.smoothCamX = THREE.MathUtils.damp(this.smoothCamX, desiredCamX, 22, dt);
      this.smoothCamY = THREE.MathUtils.damp(this.smoothCamY, desiredCamY, 20, dt);
      this.smoothCamZ = THREE.MathUtils.damp(this.smoothCamZ, desiredCamZ, 22, dt);
    }

    this.camera.position.set(this.smoothCamX, this.smoothCamY, this.smoothCamZ);
    _vec3C.set(
      targetX + rightX * (drivingVehicle || spectating || (isScope && spec.isSniper) ? 0 : shoulderSide * 0.65) + lookX * 20,
      targetY + eyeHeight + lookY * 20,
      targetZ + rightZ * (drivingVehicle || spectating || (isScope && spec.isSniper) ? 0 : shoulderSide * 0.65) + lookZ * 20,
    );
    this.camera.lookAt(_vec3C);
    const targetSlideRoll = this.slideTimer > 0 && !isScope ? 0.052 : 0;
    this.slideRoll = THREE.MathUtils.damp(this.slideRoll, targetSlideRoll, 14, dt);
    if (Math.abs(this.slideRoll) > 0.0005) {
      this.camera.rotateZ(this.slideRoll);
    }

    this.sunLight.position.set(targetX + 50, 78, targetZ + 40);
    this.sunLight.target.position.set(targetX, targetY, targetZ);

    this.updateThrowArcIndicator();

    if (now - this.lastHudEmit >= 80) {
      this.lastHudEmit = now;
      this.emitHud(false);
    }
  }

  private updateThrowArcIndicator() {
    const activeKind = this.activeSlot !== 'weapon' ? this.activeSlot : null;
    const activeCount =
      activeKind === 'grenade'
        ? this.grenades
        : activeKind === 'smoke'
        ? this.smokes
        : activeKind === 'molotov'
        ? this.molotovs
        : 0;

    if (
      this.phase !== 'playing' ||
      !this.alive ||
      this.knocked ||
      this.localVehicleId ||
      !activeKind ||
      activeCount <= 0
    ) {
      this.throwArcGroup.visible = false;
      return;
    }

    if (this.throwArcLastKind !== activeKind) {
      this.throwArcLastKind = activeKind;
      const colorHex =
        activeKind === 'molotov'
          ? '#f97316'
          : activeKind === 'smoke'
          ? '#38bdf8'
          : '#f59e0b';
      _arcColor.set(colorHex);
      this.throwArcLineMaterial.color.copy(_arcColor);
      this.throwArcDotMaterial.color.copy(_arcColor);
      this.throwArcImpactMat.color.copy(_arcColor);
      this.throwArcAreaMat.color.copy(_arcColor);
      this.throwArcFillMat.color.copy(_arcColor);
    }

    // Match tryThrowActive + server.ts / localMatch.ts exact throw launch physics
    this.camera.updateMatrixWorld();
    const eyeY = this.py + (this.crouching ? 1.15 : 1.5);
    this.camera.getWorldDirection(_vec3C);
    _vec3C.y += 0.22;
    _vec3C.normalize();

    const speed = activeKind === 'molotov' ? 21 : 23;
    let simX = this.px;
    let simY = eyeY;
    let simZ = this.pz;
    let svx = _vec3C.x * speed;
    let svy = _vec3C.y * speed + 4.8;
    let svz = _vec3C.z * speed;

    const stepDt = 0.04;
    let simCount = 0;
    let bounces = 0;
    let landX = simX;
    let landY = surfaceHeightAt(simX, simZ, simY, this.matchMode);
    let landZ = simZ;
    let landed = false;

    this.throwArcSimBuffer[0] = simX;
    this.throwArcSimBuffer[1] = simY - 0.08;
    this.throwArcSimBuffer[2] = simZ;
    simCount = 1;

    for (let step = 1; step < MAX_THROW_ARC_STEPS; step++) {
      svy -= 14.5 * stepDt;
      const nx = simX + svx * stepDt;
      const ny = simY + svy * stepDt;
      const nz = simZ + svz * stepDt;

      const clamped = resolveMovementCollisions(nx, nz, ny, 0.25, this.matchMode);
      if (Math.abs(clamped.x - nx) > 0.01) svx *= -0.45;
      if (Math.abs(clamped.z - nz) > 0.01) svz *= -0.45;
      simX = clamped.x;
      simZ = clamped.z;

      const floorY = surfaceHeightAt(simX, simZ, ny, this.matchMode);
      if (ny <= floorY + 0.14) {
        simY = floorY + 0.14;
        const idx = simCount * 3;
        this.throwArcSimBuffer[idx] = simX;
        this.throwArcSimBuffer[idx + 1] = simY;
        this.throwArcSimBuffer[idx + 2] = simZ;
        simCount++;

        if (activeKind === 'molotov' || activeKind === 'smoke') {
          landX = simX;
          landY = floorY;
          landZ = simZ;
          landed = true;
          break;
        } else {
          bounces += 1;
          svy = Math.abs(svy) * 0.36;
          svx *= 0.65;
          svz *= 0.65;
          if (bounces >= 2 || (Math.hypot(svx, svz) < 1.3 && svy < 0.9)) {
            landX = simX;
            landY = floorY;
            landZ = simZ;
            landed = true;
            break;
          }
        }
      } else {
        simY = ny;
        const idx = simCount * 3;
        this.throwArcSimBuffer[idx] = simX;
        this.throwArcSimBuffer[idx + 1] = simY;
        this.throwArcSimBuffer[idx + 2] = simZ;
        simCount++;
      }
    }

    if (!landed && simCount > 0) {
      landX = simX;
      landY = surfaceHeightAt(simX, simZ, simY, this.matchMode);
      landZ = simZ;
    }

    // Start visible arc slightly ahead of the player's camera so beads never block center view
    const startIdx = simCount > 4 ? 2 : 0;
    const drawCount = Math.max(0, simCount - startIdx);
    for (let i = 0; i < drawCount; i++) {
      const src = (startIdx + i) * 3;
      const dst = i * 3;
      this.throwArcPoints[dst] = this.throwArcSimBuffer[src];
      this.throwArcPoints[dst + 1] = this.throwArcSimBuffer[src + 1];
      this.throwArcPoints[dst + 2] = this.throwArcSimBuffer[src + 2];
    }

    const posAttr = this.throwArcLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    this.throwArcLine.geometry.setDrawRange(0, drawCount);
    if (drawCount >= 2) {
      this.throwArcLine.computeLineDistances();
    }

    // Place instanced glowing beads along the simulated arc
    const dotCount = drawCount >= 2 ? Math.min(MAX_THROW_ARC_DOTS, drawCount) : 0;
    for (let d = 0; d < dotCount; d++) {
      const t = dotCount <= 1 ? 1 : d / (dotCount - 1);
      const floatIdx = t * (drawCount - 1);
      const i0 = Math.floor(floatIdx);
      const i1 = Math.min(drawCount - 1, i0 + 1);
      const alpha = floatIdx - i0;
      const b0 = i0 * 3;
      const b1 = i1 * 3;
      const px = this.throwArcPoints[b0] + (this.throwArcPoints[b1] - this.throwArcPoints[b0]) * alpha;
      const py = this.throwArcPoints[b0 + 1] + (this.throwArcPoints[b1 + 1] - this.throwArcPoints[b0 + 1]) * alpha;
      const pz = this.throwArcPoints[b0 + 2] + (this.throwArcPoints[b1 + 2] - this.throwArcPoints[b0 + 2]) * alpha;
      _arcDummy.position.set(px, py, pz);
      const beadScale = 0.78 + t * 0.42;
      _arcDummy.scale.setScalar(beadScale);
      _arcDummy.updateMatrix();
      this.throwArcDots.setMatrixAt(d, _arcDummy.matrix);
    }
    this.throwArcDots.count = dotCount;
    this.throwArcDots.instanceMatrix.needsUpdate = true;

    // Position landing target & blast/burn/smoke zone rings slightly above surface to avoid Z-fighting
    this.throwArcImpactGroup.position.set(landX, landY + 0.05, landZ);
    const ringPulse = 1 + Math.sin(this.elapsed * 6.5) * 0.1;
    this.throwArcInnerRing.scale.setScalar(ringPulse);
    const areaRadius = activeKind === 'grenade' ? 5.5 : 7.5;
    this.throwArcAreaRing.scale.setScalar(areaRadius);
    this.throwArcAreaFill.scale.setScalar(areaRadius);

    this.throwArcGroup.visible = true;
  }

  private updateFX(dt: number) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      (tr.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, tr.life / tr.maxLife);
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      sp.vy -= 14 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.scale.setScalar(Math.max(0.01, sp.life * 4));
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        sp.mesh.geometry.dispose();
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      }
    }
  }

  private emitHud(force: boolean) {
    if (!force && this.phase === 'lobby') return;
    const distZone = Math.hypot(this.px - this.zoneState.currentX, this.pz - this.zoneState.currentZ);
    const respawnSecLeft =
      !this.alive && this.respawnAt > Date.now()
        ? Math.ceil((this.respawnAt - Date.now()) / 1000)
        : 0;
    const drivingVehicle = this.localVehicleId
      ? this.vehiclesList.find((v) => v.id === this.localVehicleId) || null
      : null;
    const spec = WEAPONS[this.weaponId];
    const activeZoomX = this.getActiveScopeZoomX();
    const spectatingPlayer = !this.alive && this.phase === 'playing' ? this.getSpectatingPlayer() : null;

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      alive: this.alive,
      knocked: this.knocked,
      bleedHp: Math.round(this.bleedHp),
      reviveProgress: this.reviveProgress,
      revivingTargetId: this.revivingTargetId,
      warmupRemainingSec: this.warmupRemainingSec,
      respawnSecLeft,
      weaponId: this.weaponId,
      reserveWeaponId: this.reserveWeaponId,
      activeSlot: this.activeSlot,
      magAmmo: this.magAmmo[this.weaponId],
      reserveAmmo: this.reserveAmmo,
      reloading: this.reloading,
      medkits: this.medkits,
      armorPlates: this.armorPlates,
      grenades: this.grenades,
      smokes: this.smokes,
      molotovs: this.molotovs,
      kills: this.kills,
      assists: this.assists,
      deaths: this.deaths,
      damageDealt: Math.round(this.damageDealt),
      aliveCount: this.aliveCount,
      totalCombatants: this.totalCombatants,
      matchRemainingSec: this.matchRemainingSec,
      teamScores: this.teamScores,
      isAds: this.adsHeld && this.alive && !this.knocked && !drivingVehicle && this.activeSlot === 'weapon',
      isSniperScope:
        this.adsHeld &&
        this.alive &&
        !this.knocked &&
        !drivingVehicle &&
        this.activeSlot === 'weapon' &&
        (spec.isSniper || activeZoomX >= 3),
      scopeZoomX: activeZoomX,
      nearbyLoot: this.alive && !this.knocked && !drivingVehicle ? this.findNearestLoot() : null,
      nearbyVehicle: this.alive && !this.knocked && !drivingVehicle ? this.findNearestVehicle() : null,
      nearbyKnockedTeammate: this.findNearestKnockedTeammate(),
      nearbyRecallTower: this.findNearestRecallTower(),
      spectatingPlayer,
      drivingVehicle,
      regionNameAr: getRegionNameAr(this.px, this.pz),
      zone: this.zoneState,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      outsideZone: this.warmupRemainingSec <= 0 && distZone > this.zoneState.currentRadius,
      pointerLocked: this.pointerLocked,
      crouching: this.crouching,
      sliding: this.slideTimer > 0,
      hitmarkerKind: this.hitmarkerKind,
      damageFlash: this.damageFlash,
      pickupToast: this.pickupToast,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.releasePointerLock();
    this.throwArcLine.geometry.dispose();
    this.throwArcLineMaterial.dispose();
    this.throwArcDots.geometry.dispose();
    this.throwArcDotMaterial.dispose();
    this.throwArcCenterDot.geometry.dispose();
    this.throwArcInnerRing.geometry.dispose();
    this.throwArcAreaRing.geometry.dispose();
    this.throwArcAreaFill.geometry.dispose();
    this.throwArcImpactMat.dispose();
    this.throwArcAreaMat.dispose();
    this.throwArcFillMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
