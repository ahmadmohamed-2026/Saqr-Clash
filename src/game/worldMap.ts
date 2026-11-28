import * as THREE from 'three';
import {
  ActiveFieldEffect,
  BuildingDef,
  ExplosionEvent,
  LootItemState,
  MAP_BUILDINGS,
  MAP_OBSTACLES,
  MAP_RADIUS_BR100,
  MAP_ROCKS,
  MAP_TREES,
  MapObstacle,
  MatchMode,
  RecallTowerState,
  ThrownProjectileState,
  VEHICLE_SPECS,
  VehicleState,
  WEAPONS,
  WeaponId,
  getBuildingStairFlights,
  getBuildingWallAABBs,
  getSkinById,
  groundHeightAt,
} from '../shared/gameTypes';
import {
  createBarkTexture,
  createBuildingFacadeTexture,
  createConcreteTexture,
  createContainerTexture,
  createRoadTexture,
  createSkyDomeTexture,
  createTerrainTexture,
  createWoodCrateTexture,
} from './textures';

export interface VehicleVisualRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  kind: VehicleState['kind'];
  bodyMats: THREE.MeshStandardMaterial[];
  baseColors: string[];
  lightSmoke: THREE.Group;
  heavySmoke: THREE.Group;
  fireGroup: THREE.Group;
}

interface ExplosionFlash {
  group: THREE.Group;
  ring: THREE.Mesh;
  core: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

export interface WorldVisuals {
  root: THREE.Group;
  zoneMesh: THREE.Mesh;
  lootGroup: THREE.Group;
  lootMeshes: Map<string, THREE.Group>;
  vehicleGroup: THREE.Group;
  vehicleRigs: Map<string, VehicleVisualRig>;
  setModeVisibility: (mode: MatchMode) => void;
  setLobbyLightweight: (isLobby: boolean) => void;
  updateLootVisuals: (loot: LootItemState[], elapsed: number) => void;
  updateVehicleVisuals: (vehicles: VehicleState[], dt: number, elapsed?: number) => void;
  updateRecallTowers: (towers: RecallTowerState[], elapsed: number) => void;
  updateProjectileVisuals: (projectiles: ThrownProjectileState[], dt: number) => void;
  updateFieldEffects: (effects: ActiveFieldEffect[], elapsed: number) => void;
  spawnExplosionVisual: (ev: ExplosionEvent) => void;
  updateWorldFX: (dt: number) => void;
  updateZoneVisual: (x: number, z: number, radius: number, elapsed: number) => void;
  updateAtmosphere: (elapsed: number) => void;
}

function buildObstacleGroup(
  ob: MapObstacle,
  concreteMat: THREE.MeshStandardMaterial,
  darkSteelMat: THREE.MeshStandardMaterial,
  woodMat: THREE.MeshStandardMaterial,
  containerMats: Record<string, THREE.MeshStandardMaterial>,
  castShadow: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const baseY = groundHeightAt(ob.x, ob.z);
  g.position.set(ob.x, baseY, ob.z);

  const w = ob.halfW * 2;
  const d = ob.halfD * 2;
  const h = ob.height;

  if (ob.kind === 'hangar') {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.25, d + 1.4), concreteMat);
    pad.position.y = 0.08;
    pad.receiveShadow = true;
    g.add(pad);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, d), containerMats.olive);
    body.position.y = h * 0.36;
    body.castShadow = castShadow;
    body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, h * 0.28, d + 0.6), darkSteelMat);
    roof.position.y = h * 0.86;
    roof.castShadow = castShadow;
    g.add(roof);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.7, 0.22, 0.5),
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.5 }),
    );
    stripe.position.set(0, h * 0.72, d * 0.5 + 0.05);
    g.add(stripe);
  } else if (ob.kind === 'watchtower') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), concreteMat);
    base.position.y = 0.6;
    base.castShadow = castShadow;
    base.receiveShadow = true;
    g.add(base);

    for (const sx of [-ob.halfW * 0.78, ob.halfW * 0.78]) {
      for (const sz of [-ob.halfD * 0.78, ob.halfD * 0.78]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, h * 0.7, 0.32), darkSteelMat);
        leg.position.set(sx, h * 0.35 + 0.6, sz);
        leg.castShadow = castShadow;
        g.add(leg);
      }
    }

    const deck = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.35, d + 0.9), woodMat);
    deck.position.y = h * 0.68;
    deck.castShadow = castShadow;
    g.add(deck);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 1.3, d * 0.95), containerMats.olive);
    cabin.position.y = h * 0.68 + 0.7;
    g.add(cabin);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.85, 1.4, 4), darkSteelMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = h + 0.2;
    roof.castShadow = castShadow;
    g.add(roof);
  } else if (ob.kind === 'bunker') {
    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.78, d), concreteMat);
    walls.position.y = h * 0.39;
    walls.castShadow = castShadow;
    walls.receiveShadow = true;
    g.add(walls);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, h * 0.24, d + 0.7), darkSteelMat);
    cap.position.y = h * 0.88;
    cap.castShadow = castShadow;
    g.add(cap);

    const slit = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.65, 0.32, d + 0.12),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 }),
    );
    slit.position.y = h * 0.62;
    g.add(slit);
  } else if (ob.kind.startsWith('container_')) {
    const colorKey = ob.kind.replace('container_', '');
    const mat = containerMats[colorKey] || containerMats.red;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    body.position.y = h * 0.5;
    body.castShadow = castShadow;
    body.receiveShadow = true;
    g.add(body);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.18, d + 0.1), darkSteelMat);
    frame.position.y = h - 0.08;
    g.add(frame);
  } else if (ob.kind === 'crate_stack') {
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.65, d), woodMat);
    c1.position.y = h * 0.325;
    c1.castShadow = castShadow;
    c1.receiveShadow = true;
    g.add(c1);

    const c2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, h * 0.48, d * 0.62), woodMat);
    c2.position.set(0.2, h * 0.86, -0.15);
    c2.rotation.y = 0.3;
    c2.castShadow = castShadow;
    g.add(c2);
  } else {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.35, d * 1.4), concreteMat);
    base.position.y = h * 0.175;
    base.castShadow = castShadow;
    base.receiveShadow = true;
    g.add(base);

    const top = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.65, d * 0.85), concreteMat);
    top.position.y = h * 0.675;
    top.castShadow = castShadow;
    top.receiveShadow = true;
    g.add(top);
  }

  return g;
}

function buildClimbableBuildingGroup(
  b: BuildingDef,
  anisotropy: number,
  concreteMat: THREE.MeshStandardMaterial,
  darkSteelMat: THREE.MeshStandardMaterial,
  castShadow: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const baseY = groundHeightAt(b.x, b.z);

  const wallMat = new THREE.MeshStandardMaterial({
    map: createBuildingFacadeTexture(anisotropy, b.wallColor),
    roughness: 0.85,
    metalness: 0.05,
  });
  const railSteelMat = new THREE.MeshStandardMaterial({
    color: '#374151',
    roughness: 0.45,
    metalness: 0.72,
  });

  // Interior ground floor pad
  const floorPad = new THREE.Mesh(
    new THREE.BoxGeometry(b.halfW * 2 + 0.6, 0.28, b.halfD * 2 + 0.6),
    concreteMat,
  );
  floorPad.position.set(b.x, baseY + 0.02, b.z);
  floorPad.receiveShadow = true;
  g.add(floorPad);

  // Build exact AABBs (multi-floor slabs, doorway-opened walls, stair guardrails "حارم السلالم", rooftop parapets)
  const boxes = getBuildingWallAABBs(b);
  for (const box of boxes) {
    const bw = box.maxX - box.minX;
    const bh = box.maxY - box.minY;
    const bd = box.maxZ - box.minZ;
    const cx = (box.minX + box.maxX) * 0.5;
    const cy = (box.minY + box.maxY) * 0.5;
    const cz = (box.minZ + box.maxZ) * 0.5;

    const mat =
      box.kind === 'slab'
        ? concreteMat
        : box.kind === 'rail'
        ? railSteelMat
        : box.kind === 'parapet'
        ? darkSteelMat
        : wallMat;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    g.add(mesh);
  }

  // Rooftop AC unit / antenna detail
  const roofY = baseY + b.floors * b.floorHeight;
  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 1.1), darkSteelMat);
  acUnit.position.set(b.x - b.halfW * 0.45, roofY + 0.42, b.z - b.halfD * 0.35);
  g.add(acUnit);

  // Multi-flight switchback exterior staircase up all 1..3 floors!
  const flights = getBuildingStairFlights(b);
  for (const st of flights) {
    const rampW = st.maxX - st.minX;
    const rampRun = st.endZ - st.startZ;
    const rampRise = st.topY - st.baseY;
    const rampLen = Math.hypot(rampRun, rampRise);
    const angle = -Math.atan2(rampRise, rampRun);

    const rampSlope = new THREE.Mesh(new THREE.BoxGeometry(rampW, 0.26, rampLen), concreteMat);
    rampSlope.position.set(
      (st.minX + st.maxX) * 0.5,
      (st.baseY + st.topY) * 0.5 - 0.12,
      (st.startZ + st.endZ) * 0.5,
    );
    rampSlope.rotation.x = angle;
    rampSlope.castShadow = castShadow;
    rampSlope.receiveShadow = true;
    g.add(rampSlope);

    // Individual stair steps along the flight
    const stepCount = 10;
    for (let s = 0; s < stepCount; s++) {
      const t = (s + 0.5) / stepCount;
      const sz = st.startZ + t * rampRun;
      const sy = st.baseY + t * rampRise;
      const step = new THREE.Mesh(new THREE.BoxGeometry(rampW * 0.94, 0.14, 0.38), darkSteelMat);
      step.position.set((st.minX + st.maxX) * 0.5, sy + 0.02, sz);
      g.add(step);
    }

    // Visual stair handrail post & sloped bar ("حارم السلالم")
    const railX = b.rampSide === 'east' ? st.maxX - 0.08 : st.minX + 0.08;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, rampLen), darkSteelMat);
    topRail.position.set(railX, (st.baseY + st.topY) * 0.5 + 0.85, (st.startZ + st.endZ) * 0.5);
    topRail.rotation.x = angle;
    g.add(topRail);
  }

  return g;
}

function createVehicleRig(v: VehicleState, castShadow: boolean): VehicleVisualRig {
  const spec = VEHICLE_SPECS[v.kind];
  const root = new THREE.Group();
  root.position.set(v.x, v.y, v.z);
  root.rotation.y = v.yaw;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: spec.bodyColor,
    roughness: 0.42,
    metalness: 0.58,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: 0.36,
    metalness: 0.68,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#171b21',
    roughness: 0.72,
    metalness: 0.35,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    roughness: 0.1,
    metalness: 0.9,
    transparent: true,
    opacity: 0.68,
  });
  const lightMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#facc15',
    emissiveIntensity: 0.75,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: '#fca5a5',
    emissive: '#ef4444',
    emissiveIntensity: 0.75,
  });

  const isBuggy = v.kind === 'buggy';
  const isPickup = v.kind === 'pickup';
  const chassisW = isBuggy ? 1.88 : 2.18;
  const chassisL = isBuggy ? 3.58 : 4.32;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(chassisW, 0.62, chassisL), bodyMat);
  chassis.position.y = 0.74;
  chassis.castShadow = castShadow;
  chassis.receiveShadow = true;
  root.add(chassis);

  // Fender flares & grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.62, 0.34, 0.08), darkMat);
  grille.position.set(0, 0.82, chassisL * 0.5 + 0.03);
  root.add(grille);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.94, 0.24, 1.24), bodyMat);
  hood.position.set(0, 1.05, chassisL * 0.31);
  hood.castShadow = castShadow;
  root.add(hood);

  if (isBuggy) {
    for (const sx of [-0.68, 0.68]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.65, 6), trimMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(sx, 1.52, -0.2);
      root.add(bar);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), trimMat);
      pillar.position.set(sx, 1.25, 0.55);
      pillar.rotation.x = -0.35;
      root.add(pillar);
    }
    const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.14), trimMat);
    roofBar.position.set(0, 1.56, 0.35);
    root.add(roofBar);
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), darkMat);
    spare.rotation.z = Math.PI / 2;
    spare.position.set(0, 1.12, -1.55);
    root.add(spare);
  } else {
    const cabL = isPickup ? 1.58 : 2.38;
    const cabZ = isPickup ? 0.15 : -0.35;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.88, 0.74, cabL), bodyMat);
    cabin.position.set(0, 1.38, cabZ);
    cabin.castShadow = castShadow;
    root.add(cabin);

    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.78, 0.1, cabL * 0.82), trimMat);
    roofRack.position.set(0, 1.78, cabZ);
    root.add(roofRack);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.8, 0.52, 0.08), glassMat);
    windshield.position.set(0, 1.38, cabZ + cabL * 0.5 + 0.02);
    windshield.rotation.x = -0.25;
    root.add(windshield);

    const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.76, 0.44, 0.08), glassMat);
    rearWindow.position.set(0, 1.38, cabZ - cabL * 0.5 - 0.02);
    root.add(rearWindow);

    // Side mirrors
    for (const sx of [-chassisW * 0.49, chassisW * 0.49]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.12), darkMat);
      mirror.position.set(sx, 1.24, cabZ + cabL * 0.36);
      root.add(mirror);
    }

    if (isPickup) {
      const bedWalls = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.94, 0.38, 1.35), trimMat);
      bedWalls.position.set(0, 1.15, -1.35);
      root.add(bedWalls);
    }
  }

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(chassisW + 0.14, 0.24, 0.22), darkMat);
  frontBumper.position.set(0, 0.56, chassisL * 0.5 + 0.05);
  root.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(chassisW + 0.12, 0.22, 0.2), darkMat);
  rearBumper.position.set(0, 0.56, -chassisL * 0.5 - 0.04);
  root.add(rearBumper);

  for (const sx of [-chassisW * 0.33, chassisW * 0.33]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), lightMat);
    hl.position.set(sx, 0.85, chassisL * 0.5 + 0.02);
    root.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), tailLightMat);
    tl.position.set(sx, 0.84, -chassisL * 0.5 - 0.02);
    root.add(tl);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 10);
  rimGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Mesh[] = [];
  const wheelZ = chassisL * 0.34;
  const wheelX = chassisW * 0.52;
  for (const [wx, wz] of [
    [-wheelX, wheelZ],
    [wheelX, wheelZ],
    [-wheelX, -wheelZ],
    [wheelX, -wheelZ],
  ]) {
    const wheel = new THREE.Mesh(wheelGeo, darkMat);
    wheel.position.set(wx, 0.42, wz);
    wheel.castShadow = castShadow;
    const rim = new THREE.Mesh(rimGeo, trimMat);
    wheel.add(rim);
    root.add(wheel);
    wheels.push(wheel);
  }

  // Progressive Damage Visuals: Light Smoke -> Heavy Black Smoke -> Active Fire
  const lightSmoke = new THREE.Group();
  lightSmoke.position.set(0, 1.35, chassisL * 0.28);
  const lightMatSm = new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.48, depthWrite: false });
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32 + i * 0.12, 8, 6), lightMatSm);
    puff.position.set((i - 1) * 0.16, i * 0.42, -i * 0.15);
    lightSmoke.add(puff);
  }
  lightSmoke.visible = false;
  root.add(lightSmoke);

  const heavySmoke = new THREE.Group();
  heavySmoke.position.set(0, 1.45, chassisL * 0.26);
  const darkMatSm = new THREE.MeshBasicMaterial({ color: '#1e293b', transparent: true, opacity: 0.72, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.42 + i * 0.16, 8, 6), darkMatSm);
    puff.position.set((i % 2 === 0 ? 1 : -1) * 0.18, i * 0.48, -i * 0.2);
    heavySmoke.add(puff);
  }
  heavySmoke.visible = false;
  root.add(heavySmoke);

  const fireGroup = new THREE.Group();
  fireGroup.position.set(0, 1.28, chassisL * 0.28);
  const flameMat = new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.9 });
  const coreMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 });
  for (let i = 0; i < 5; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 6), i % 2 === 0 ? flameMat : coreMat);
    cone.position.set((i - 2) * 0.18, 0.35 + (i % 2) * 0.12, (i % 3 - 1) * 0.14);
    fireGroup.add(cone);
  }
  fireGroup.visible = false;
  root.add(fireGroup);

  return {
    root,
    wheels,
    kind: v.kind,
    bodyMats: [bodyMat, trimMat],
    baseColors: [spec.bodyColor, spec.accentColor],
    lightSmoke,
    heavySmoke,
    fireGroup,
  };
}

function createLootMesh(item: LootItemState): THREE.Group {
  const g = new THREE.Group();
  g.position.set(item.x, item.y, item.z);

  const isAirdrop = item.kind === 'airdrop';
  let color = '#eab308';
  if (isAirdrop) {
    color = '#ef4444';
  } else if (item.kind.startsWith('weapon_')) {
    const wid = item.kind.replace('weapon_', '') as WeaponId;
    const w = WEAPONS[wid];
    if (w) {
      color =
        w.shape === 'sniper' || w.shape === 'dmr'
          ? '#f59e0b'
          : w.shape === 'lmg'
          ? '#f43f5e'
          : w.shape === 'shotgun'
          ? '#a855f7'
          : w.shape === 'smg'
          ? '#10b981'
          : '#38bdf8';
    }
  } else if (item.kind === 'medkit') {
    color = '#10b981';
  } else if (item.kind === 'armor') {
    color = '#6366f1';
  } else if (item.kind === 'grenade') {
    color = '#f59e0b';
  } else if (item.kind === 'smoke') {
    color = '#94a3b8';
  } else if (item.kind === 'molotov') {
    color = '#f97316';
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(isAirdrop ? 1.15 : 0.48, isAirdrop ? 1.45 : 0.64, 18),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bob';

  if (isAirdrop) {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.25, 1.5),
      new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.45, metalness: 0.35 }),
    );
    crate.position.y = 0.65;
    crate.castShadow = true;
    bodyGroup.add(crate);

    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.22, 1.6),
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.4, metalness: 0.5 }),
    );
    lid.position.y = 1.3;
    bodyGroup.add(lid);

    const flare = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.45, 24, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
    );
    flare.position.y = 12.2;
    g.add(flare);
  } else if (item.kind === 'medkit') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.32, 0.42),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }),
    );
    box.position.y = 0.35;
    const cross = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.35, 0.12),
      new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 0.3 }),
    );
    cross.position.y = 0.35;
    bodyGroup.add(box, cross);
  } else if (item.kind === 'armor') {
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.56, 0.26),
      new THREE.MeshStandardMaterial({ color: '#312e81', metalness: 0.5, roughness: 0.35 }),
    );
    vest.position.y = 0.42;
    bodyGroup.add(vest);
  } else if (item.kind === 'ammo') {
    const ammo = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.34, 0.34),
      new THREE.MeshStandardMaterial({ color: '#ca8a04', metalness: 0.55, roughness: 0.4 }),
    );
    ammo.position.y = 0.34;
    bodyGroup.add(ammo);
  } else if (item.kind === 'grenade') {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#4d6b3c', roughness: 0.35, metalness: 0.45, emissive: '#f59e0b', emissiveIntensity: 0.25 }),
    );
    orb.position.y = 0.44;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.55, metalness: 0.7 }),
    );
    collar.position.y = 0.7;
    bodyGroup.add(orb, collar);
  } else if (item.kind === 'smoke') {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.58, 12),
      new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.5, roughness: 0.35, emissive: '#38bdf8', emissiveIntensity: 0.2 }),
    );
    can.position.y = 0.48;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.185, 0.18, 12),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', emissive: '#38bdf8', emissiveIntensity: 0.5 }),
    );
    band.position.y = 0.5;
    bodyGroup.add(can, band);
  } else if (item.kind === 'molotov') {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.19, 0.62, 12),
      new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.2, metalness: 0.25, emissive: '#f97316', emissiveIntensity: 0.35 }),
    );
    bottle.position.y = 0.48;
    const flameTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.28, 8),
      new THREE.MeshBasicMaterial({ color: '#fb923c' }),
    );
    flameTip.position.y = 0.88;
    bodyGroup.add(bottle, flameTip);
  } else {
    const barrel = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.16, 0.95),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.8, roughness: 0.25 }),
    );
    barrel.position.y = 0.42;
    const accent = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.1, 0.35),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45 }),
    );
    accent.position.y = 0.48;
    bodyGroup.add(barrel, accent);
  }

  g.add(bodyGroup);
  return g;
}

function createProjectileMesh(p: ThrownProjectileState): THREE.Group {
  const g = new THREE.Group();
  const skin = getSkinById(p.skinId);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: skin.bodyColor,
    roughness: 0.35,
    metalness: 0.55,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.accentColor,
    emissive: skin.glow ? skin.effectColor : '#000000',
    emissiveIntensity: skin.glow ? 0.55 : 0.15,
  });

  if (p.kind === 'smoke') {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.38, 8), bodyMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 8), accentMat);
    g.add(cyl, band);
  } else if (p.kind === 'molotov') {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.13, 0.42, 8), bodyMat);
    const wick = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 6, 6),
      new THREE.MeshBasicMaterial({ color: skin.effectColor }),
    );
    wick.position.y = 0.26;
    g.add(bottle, wick);
  } else {
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), bodyMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 6, 12), accentMat);
    const warnBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.55 }),
    );
    warnBeacon.name = 'warn';
    g.add(sphere, ring, warnBeacon);
  }

  g.position.set(p.x, p.y, p.z);
  return g;
}

function createFieldEffectMesh(ef: ActiveFieldEffect): THREE.Group {
  const g = new THREE.Group();
  g.position.set(ef.x, ef.y, ef.z);

  if (ef.kind === 'smoke') {
    const smokeMat = new THREE.MeshStandardMaterial({
      color: ef.color || '#cbd5e1',
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const puffOffsets = [
      [0, 1.6, 0, 3.6],
      [-3.4, 1.4, 2.0, 2.9],
      [3.4, 1.5, -1.9, 3.0],
      [-2.1, 1.6, -3.5, 2.8],
      [2.4, 1.5, 3.2, 2.9],
      [0, 3.4, 0, 2.8],
    ];
    for (const [px, py, pz, pr] of puffOffsets) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 10, 8), smokeMat);
      puff.position.set(px, py, pz);
      puff.name = 'puff';
      g.add(puff);
    }

    // Incendiary burning embers across the full 15x15 radius (7.5m)
    const groundGlow = new THREE.Mesh(
      new THREE.CircleGeometry(ef.radius, 24),
      new THREE.MeshBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    groundGlow.rotation.x = -Math.PI / 2;
    groundGlow.position.y = 0.06;
    g.add(groundGlow);

    const emberFlameMat = new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.84,
    });
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const dist = i % 3 === 0 ? 1.4 : ef.radius * 0.72;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.1, 6), emberFlameMat);
      flame.position.set(Math.cos(ang) * dist, 0.95, Math.sin(ang) * dist);
      flame.name = 'flame';
      g.add(flame);
    }
  } else {
    // 15m x 15m (radius 7.5m) burning Molotov inferno pool
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(ef.radius, 28),
      new THREE.MeshBasicMaterial({
        color: ef.color || '#f97316',
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.08;
    g.add(pool);

    const flameMat = new THREE.MeshBasicMaterial({
      color: ef.color || '#fb923c',
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const dist = i % 3 === 0 ? 1.2 : i % 2 === 0 ? ef.radius * 0.48 : ef.radius * 0.82;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.7, 6), flameMat);
      flame.position.set(Math.cos(ang) * dist, 1.2, Math.sin(ang) * dist);
      flame.name = 'flame';
      g.add(flame);
    }
  }

  return g;
}

export function buildBattlegroundWorld(
  scene: THREE.Scene,
  anisotropy: number,
  isSoftwareGl: boolean,
): WorldVisuals {
  const root = new THREE.Group();
  scene.add(root);

  const br100Group = new THREE.Group();
  root.add(br100Group);

  const combatPropsGroup = new THREE.Group();
  root.add(combatPropsGroup);

  // 0. Atmospheric Gradient Sky Dome + Sun Halo Disc (covers full 5.6km island!)
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(5800, 32, 18),
    new THREE.MeshBasicMaterial({
      map: createSkyDomeTexture(),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  root.add(skyDome);

  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(145, 24),
    new THREE.MeshBasicMaterial({ color: '#fde68a', fog: false, transparent: true, opacity: 0.88 }),
  );
  sunDisc.position.set(2400, 1400, 1800);
  sunDisc.lookAt(0, 0, 0);
  root.add(sunDisc);

  // 1. Sculpted Expanded Island Terrain (6.44km covers full 2800m radius BR100 cleanly!)
  const terrainSize = MAP_RADIUS_BR100 * 2.3;
  const segs = isSoftwareGl ? 96 : 160;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrainTex = createTerrainTexture(anisotropy);
  terrainTex.repeat.set(140, 140);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: 0.9,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // 2. Surrounding Ocean Water Plane (cleanly below flat island ground)
  const oceanGeo = new THREE.PlaneGeometry(16000, 16000);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: '#1b4a66',
    roughness: 0.2,
    metalness: 0.68,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = -3.6;
  root.add(ocean);

  // Distant Horizon Mountain Silhouettes around the island
  const ridgeCount = 48;
  const ridgeGeo = new THREE.ConeGeometry(165, 210, 6);
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: '#526373',
    roughness: 0.95,
    metalness: 0.02,
  });
  const ridges = new THREE.InstancedMesh(ridgeGeo, ridgeMat, ridgeCount);
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  for (let i = 0; i < ridgeCount; i++) {
    const angle = (i / ridgeCount) * Math.PI * 2;
    const dist = MAP_RADIUS_BR100 + 240 + (i % 3) * 120;
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    const scaleH = 0.8 + ((i * 7) % 10) * 0.14;
    const scaleW = 1.0 + ((i * 5) % 8) * 0.16;
    dummy.position.set(rx, 45 * scaleH - 10, rz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(scaleW, scaleH, scaleW);
    dummy.updateMatrix();
    ridges.setMatrixAt(i, dummy.matrix);
  }
  ridges.instanceMatrix.needsUpdate = true;
  ridges.computeBoundingSphere();
  combatPropsGroup.add(ridges);

  // 3. Paved Tactical Highway Network across N-S & E-W on perfectly level terrain
  const roadTexNS = createRoadTexture(anisotropy, 260);
  const roadMatNS = new THREE.MeshStandardMaterial({
    map: roadTexNS,
    roughness: 0.78,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const buildRoadAxis = (angleY: number, yOffset: number) => {
    const length = MAP_RADIUS_BR100 * 1.9;
    const roadGeo = new THREE.PlaneGeometry(10.5, length, 2, 16);
    roadGeo.rotateX(-Math.PI / 2);
    if (angleY !== 0) roadGeo.rotateY(angleY);
    const p = roadGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const rx = p.getX(i);
      const rz = p.getZ(i);
      p.setY(i, groundHeightAt(rx, rz) + yOffset);
    }
    roadGeo.computeVertexNormals();
    const mesh = new THREE.Mesh(roadGeo, roadMatNS);
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  buildRoadAxis(0, 0.04);
  buildRoadAxis(Math.PI / 2, 0.055);

  // Roadside streetlights & highway guardrails at key highway intervals
  const lampPostGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.2, 6);
  const lampHeadGeo = new THREE.BoxGeometry(0.9, 0.18, 0.4);
  const lampPostMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.35 });
  const lampGlowMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 0.6 });
  const guardrailGeo = new THREE.BoxGeometry(0.18, 0.65, 16);
  const guardrailMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.45 });

  const lampSpots: number[] = [-1800, -1350, -900, -480, -110, 110, 480, 900, 1350, 1800];
  for (const d of lampSpots) {
    for (const side of [-6.4, 6.4]) {
      // N-S highway
      const ny = groundHeightAt(side, d);
      const postNS = new THREE.Mesh(lampPostGeo, lampPostMat);
      postNS.position.set(side, ny + 2.6, d);
      const headNS = new THREE.Mesh(lampHeadGeo, lampGlowMat);
      headNS.position.set(side + (side > 0 ? -0.45 : 0.45), ny + 5.1, d);
      const railNS = new THREE.Mesh(guardrailGeo, guardrailMat);
      railNS.position.set(side + (side > 0 ? -0.6 : 0.6), ny + 0.42, d);
      const tgtNS = Math.abs(d) > 200 ? br100Group : combatPropsGroup;
      tgtNS.add(postNS, headNS, railNS);

      // E-W highway
      const ey = groundHeightAt(d, side);
      const postEW = new THREE.Mesh(lampPostGeo, lampPostMat);
      postEW.position.set(d, ey + 2.6, side);
      const headEW = new THREE.Mesh(lampHeadGeo, lampGlowMat);
      headEW.rotation.y = Math.PI / 2;
      headEW.position.set(d, ey + 5.1, side + (side > 0 ? -0.45 : 0.45));
      const tgtEW = Math.abs(d) > 200 ? br100Group : combatPropsGroup;
      tgtEW.add(postEW, headEW);
    }
  }

  // Concrete Helipad & Staging Plaza Apron
  const concreteTex = createConcreteTexture(anisotropy, '#666b73');
  const concreteMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.84,
    metalness: 0.08,
  });

  const apron = new THREE.Mesh(new THREE.CylinderGeometry(17.5, 18.2, 0.14, 32), concreteMat);
  apron.position.set(0, 0.03, 0);
  apron.receiveShadow = true;
  root.add(apron);

  const helipad = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 8.1, 0.18, 28), concreteMat);
  helipad.position.set(0, 0.08, 0);
  helipad.receiveShadow = true;
  root.add(helipad);

  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(5.8, 6.3, 36),
    new THREE.MeshBasicMaterial({ color: '#eab308', side: THREE.DoubleSide }),
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.set(0, 0.18, 0);
  root.add(padRing);

  const outerPadRing = new THREE.Mesh(
    new THREE.RingGeometry(15.2, 15.6, 48),
    new THREE.MeshBasicMaterial({ color: '#94a3b8', side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
  );
  outerPadRing.rotation.x = -Math.PI / 2;
  outerPadRing.position.set(0, 0.11, 0);
  root.add(outerPadRing);

  // 4. Shared building materials, Obstacles & Climbable Multi-Story Houses
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#252a32',
    roughness: 0.42,
    metalness: 0.72,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: createWoodCrateTexture(anisotropy),
    roughness: 0.82,
    metalness: 0.05,
  });
  const containerMats: Record<string, THREE.MeshStandardMaterial> = {
    red: new THREE.MeshStandardMaterial({
      map: createContainerTexture(anisotropy, '#8f2d2d'),
      roughness: 0.55,
      metalness: 0.45,
    }),
    blue: new THREE.MeshStandardMaterial({
      map: createContainerTexture(anisotropy, '#294c78'),
      roughness: 0.55,
      metalness: 0.45,
    }),
    olive: new THREE.MeshStandardMaterial({
      map: createContainerTexture(anisotropy, '#435237'),
      roughness: 0.62,
      metalness: 0.35,
    }),
  };

  for (const ob of MAP_OBSTACLES) {
    const targetParent = ob.br100Only ? br100Group : combatPropsGroup;
    targetParent.add(buildObstacleGroup(ob, concreteMat, darkSteelMat, woodMat, containerMats, !isSoftwareGl));
  }

  for (const b of MAP_BUILDINGS) {
    const targetParent = b.br100Only ? br100Group : combatPropsGroup;
    targetParent.add(buildClimbableBuildingGroup(b, anisotropy, concreteMat, darkSteelMat, !isSoftwareGl));
  }

  // 5. Realistic Multi-Tiered Pine & Oak Trees + Solid Boulders matching exact server/client collision data
  const pineTrees = MAP_TREES.filter((t) => t.kind === 'pine');
  const oakTrees = MAP_TREES.filter((t) => t.kind === 'oak');

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 3.0, 8);
  trunkGeo.translate(0, 1.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: createBarkTexture(anisotropy),
    roughness: 0.92,
  });
  const pineCount = pineTrees.length;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, pineCount));
  trunks.castShadow = !isSoftwareGl;

  const tier1Geo = new THREE.ConeGeometry(2.15, 2.6, 8);
  tier1Geo.translate(0, 3.1, 0);
  const tier2Geo = new THREE.ConeGeometry(1.65, 2.35, 8);
  tier2Geo.translate(0, 4.45, 0);
  const tier3Geo = new THREE.ConeGeometry(1.05, 1.9, 8);
  tier3Geo.translate(0, 5.7, 0);

  const foliageMat = new THREE.MeshStandardMaterial({ color: '#395a33', roughness: 0.86 });
  const crowns1 = new THREE.InstancedMesh(tier1Geo, foliageMat, Math.max(1, pineCount));
  const crowns2 = new THREE.InstancedMesh(tier2Geo, foliageMat, Math.max(1, pineCount));
  const crowns3 = new THREE.InstancedMesh(tier3Geo, foliageMat, Math.max(1, pineCount));
  crowns1.castShadow = !isSoftwareGl;
  crowns2.castShadow = !isSoftwareGl;

  for (let i = 0; i < pineCount; i++) {
    const t = pineTrees[i];
    const ty = groundHeightAt(t.x, t.z);
    dummy.position.set(t.x, ty - 0.05, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(t.scale, t.scale, t.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns1.setMatrixAt(i, dummy.matrix);
    crowns2.setMatrixAt(i, dummy.matrix);
    crowns3.setMatrixAt(i, dummy.matrix);

    tintColor.setHSL(0.28 + ((i % 7) - 3) * 0.012, 0.34, 0.24 + (i % 5) * 0.025);
    crowns1.setColorAt(i, tintColor);
    crowns2.setColorAt(i, tintColor);
    crowns3.setColorAt(i, tintColor);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns1.instanceMatrix.needsUpdate = true;
  crowns2.instanceMatrix.needsUpdate = true;
  crowns3.instanceMatrix.needsUpdate = true;
  if (crowns1.instanceColor) crowns1.instanceColor.needsUpdate = true;
  if (crowns2.instanceColor) crowns2.instanceColor.needsUpdate = true;
  if (crowns3.instanceColor) crowns3.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns1.computeBoundingSphere();
  crowns2.computeBoundingSphere();
  crowns3.computeBoundingSphere();
  combatPropsGroup.add(trunks, crowns1, crowns2, crowns3);

  const oakCount = oakTrees.length;
  const oakTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, oakCount));
  const oakCanopyGeo = new THREE.DodecahedronGeometry(1.85, 1);
  oakCanopyGeo.translate(0, 3.65, 0);
  const oakCanopyMat = new THREE.MeshStandardMaterial({ color: '#4d6b38', roughness: 0.88 });
  const oakCanopies = new THREE.InstancedMesh(oakCanopyGeo, oakCanopyMat, Math.max(1, oakCount));
  oakCanopies.castShadow = !isSoftwareGl;

  for (let i = 0; i < oakCount; i++) {
    const t = oakTrees[i];
    const oy = groundHeightAt(t.x, t.z);
    dummy.position.set(t.x, oy - 0.05, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(t.scale * 1.15, t.scale, t.scale * 1.1);
    dummy.updateMatrix();
    oakTrunk.setMatrixAt(i, dummy.matrix);
    oakCanopies.setMatrixAt(i, dummy.matrix);
    tintColor.setHSL(0.24 + ((i % 5) - 2) * 0.015, 0.36, 0.26 + (i % 4) * 0.03);
    oakCanopies.setColorAt(i, tintColor);
  }
  oakTrunk.instanceMatrix.needsUpdate = true;
  oakCanopies.instanceMatrix.needsUpdate = true;
  if (oakCanopies.instanceColor) oakCanopies.instanceColor.needsUpdate = true;
  oakTrunk.computeBoundingSphere();
  oakCanopies.computeBoundingSphere();
  combatPropsGroup.add(oakTrunk, oakCanopies);

  // Decorative low ground tufts + solid tactical boulders (from MAP_ROCKS)
  const tuftCount = 260;
  const tuftGeo = new THREE.DodecahedronGeometry(0.62, 0);
  tuftGeo.translate(0, 0.3, 0);
  const tuftMat = new THREE.MeshStandardMaterial({ color: '#4d6639', roughness: 0.92 });
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  for (let i = 0; i < tuftCount; i++) {
    const angle = (i / tuftCount) * Math.PI * 2 + (i % 9) * 0.2;
    const dist = i < 95 ? 24 + ((i * 23.3) % 130) : 176 + ((i * 77.7) % (MAP_RADIUS_BR100 - 200));
    let gx = Math.cos(angle) * dist;
    let gz = Math.sin(angle) * dist;
    if (Math.abs(gx) < 9) gx += gx >= 0 ? 11 : -11;
    if (Math.abs(gz) < 9) gz += gz >= 0 ? 11 : -11;
    const gy = groundHeightAt(gx, gz);
    const s = 0.75 + ((i * 11) % 30) * 0.015;
    dummy.position.set(gx, gy - 0.05, gz);
    dummy.rotation.set(0, i * 0.8, 0);
    dummy.scale.set(s * 1.2, s * 0.75, s);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
    tintColor.setHSL(0.24 + (i % 5) * 0.015, 0.3, 0.25 + (i % 4) * 0.03);
    tufts.setColorAt(i, tintColor);
  }
  tufts.instanceMatrix.needsUpdate = true;
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  tufts.computeBoundingSphere();
  combatPropsGroup.add(tufts);

  const rockCount = MAP_ROCKS.length;
  const rockGeo = new THREE.DodecahedronGeometry(1.45, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#6b6e68', roughness: 0.9, metalness: 0.08 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, rockCount));
  rocks.castShadow = !isSoftwareGl;
  rocks.receiveShadow = true;

  for (let i = 0; i < rockCount; i++) {
    const r = MAP_ROCKS[i];
    const ry = groundHeightAt(r.x, r.z);
    dummy.position.set(r.x, ry + r.sy * 0.42, r.z);
    dummy.rotation.set(r.rotX, r.rotY, 0);
    dummy.scale.set(r.sx, r.sy, r.sx);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);

    tintColor.setHSL(0.1, 0.05, 0.36 + (i % 4) * 0.04);
    rocks.setColorAt(i, tintColor);
  }
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();
  combatPropsGroup.add(rocks);

  // 6. Shrinking Blue Zone Barrier
  const zoneGeo = new THREE.CylinderGeometry(1, 1, 140, 64, 1, true);
  const zoneMat = new THREE.MeshBasicMaterial({
    color: '#2563eb',
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const zoneMesh = new THREE.Mesh(zoneGeo, zoneMat);
  zoneMesh.position.y = 54;
  zoneMesh.scale.set(170, 1, 170);
  root.add(zoneMesh);

  // 7. Loot, Vehicles, Projectiles, Smoke/Fire Field Effects & Explosions
  const lootGroup = new THREE.Group();
  root.add(lootGroup);
  const lootMeshes = new Map<string, THREE.Group>();

  const vehicleGroup = new THREE.Group();
  root.add(vehicleGroup);
  const vehicleRigs = new Map<string, VehicleVisualRig>();

  const recallGroup = new THREE.Group();
  root.add(recallGroup);
  const recallMeshes = new Map<string, THREE.Group>();

  const projectileGroup = new THREE.Group();
  root.add(projectileGroup);
  const projectileMeshes = new Map<string, THREE.Group>();

  const effectsGroup = new THREE.Group();
  root.add(effectsGroup);
  const effectMeshes = new Map<string, THREE.Group>();

  const explosionsGroup = new THREE.Group();
  root.add(explosionsGroup);
  const activeExplosions: ExplosionFlash[] = [];

  let currentMode: MatchMode = 'tdm';
  let lobbyLightweight = false;

  const applyVisibility = () => {
    combatPropsGroup.visible = !lobbyLightweight;
    br100Group.visible = !lobbyLightweight && currentMode === 'br_100';
    zoneMesh.visible = !lobbyLightweight;
    lootGroup.visible = !lobbyLightweight;
    vehicleGroup.visible = !lobbyLightweight;
    recallGroup.visible = !lobbyLightweight;
    projectileGroup.visible = !lobbyLightweight;
    effectsGroup.visible = !lobbyLightweight;
    explosionsGroup.visible = !lobbyLightweight;
  };

  const setModeVisibility = (mode: MatchMode) => {
    currentMode = mode;
    applyVisibility();
  };

  const setLobbyLightweight = (isLobby: boolean) => {
    if (lobbyLightweight === isLobby) return;
    lobbyLightweight = isLobby;
    applyVisibility();
  };

  const updateLootVisuals = (loot: LootItemState[], elapsed: number) => {
    const activeIds = new Set(loot.map((l) => l.id));
    for (const [id, mesh] of lootMeshes.entries()) {
      if (!activeIds.has(id)) {
        lootGroup.remove(mesh);
        lootMeshes.delete(id);
      }
    }
    for (const item of loot) {
      let mesh = lootMeshes.get(item.id);
      if (!mesh) {
        mesh = createLootMesh(item);
        lootGroup.add(mesh);
        lootMeshes.set(item.id, mesh);
      }
      const bob = mesh.getObjectByName('bob');
      if (bob && item.kind !== 'airdrop') {
        bob.position.y = Math.sin(elapsed * 2.8 + item.x) * 0.1;
        bob.rotation.y = elapsed * 1.4;
      }
    }
  };

  const updateVehicleVisuals = (vehicles: VehicleState[], dt: number, elapsed = 0) => {
    const activeIds = new Set(vehicles.map((v) => v.id));
    for (const [id, rig] of vehicleRigs.entries()) {
      if (!activeIds.has(id)) {
        vehicleGroup.remove(rig.root);
        vehicleRigs.delete(id);
      }
    }
    for (const v of vehicles) {
      let rig = vehicleRigs.get(v.id);
      if (!rig) {
        rig = createVehicleRig(v, !isSoftwareGl);
        vehicleGroup.add(rig.root);
        vehicleRigs.set(v.id, rig);
      }
      rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, v.x, 18, dt);
      rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, v.y, 18, dt);
      rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, v.z, 18, dt);

      const angleDiff = Math.atan2(Math.sin(v.yaw - rig.root.rotation.y), Math.cos(v.yaw - rig.root.rotation.y));
      rig.root.rotation.y += angleDiff * Math.min(1, dt * 16);

      // Flat tire visual squash & wheel spin
      for (const w of rig.wheels) {
        if (v.tiresFlat) {
          w.scale.set(1, 0.72, 0.72);
          w.position.y = 0.31;
        } else {
          w.scale.set(1, 1, 1);
          w.position.y = 0.42;
        }
        if (Math.abs(v.speed) > 0.4) {
          w.rotation.x += v.speed * dt * 2.1;
        }
      }

      // Progressive Damage Visuals: Light Smoke -> Heavy Smoke -> Fire -> Charred Wreck
      const hpRatio = v.hp / Math.max(1, v.maxHp);
      const isCharred = Boolean(v.exploded) || v.hp <= 0;
      const isBurning = !isCharred && Boolean(v.burningAt);
      const isHeavySmoke = !isCharred && (isBurning || hpRatio < 0.4);
      const isLightSmoke = !isCharred && !isHeavySmoke && (hpRatio < 0.72 || v.tiresFlat);

      rig.lightSmoke.visible = isLightSmoke;
      rig.heavySmoke.visible = isHeavySmoke || isCharred;
      rig.fireGroup.visible = isBurning;

      if (isLightSmoke) {
        rig.lightSmoke.position.y = 1.32 + Math.sin(elapsed * 4) * 0.08;
      }
      if (isHeavySmoke || isCharred) {
        rig.heavySmoke.position.y = 1.42 + Math.sin(elapsed * 5.2) * 0.1;
      }
      if (isBurning) {
        rig.fireGroup.children.forEach((ch, idx) => {
          ch.scale.set(1, 0.8 + Math.abs(Math.sin(elapsed * 16 + idx)) * 0.65, 1);
        });
      }

      rig.bodyMats.forEach((mat, idx) => {
        if (isCharred) {
          mat.color.set('#1f242b');
          mat.roughness = 0.95;
          mat.metalness = 0.15;
        } else {
          mat.color.set(rig!.baseColors[idx]);
          mat.roughness = 0.4;
          mat.metalness = 0.58;
        }
      });
    }
  };

  const updateRecallTowers = (towers: RecallTowerState[], elapsed: number) => {
    const activeIds = new Set(towers.map((t) => t.id));
    for (const [id, mesh] of recallMeshes.entries()) {
      if (!activeIds.has(id)) {
        recallGroup.remove(mesh);
        recallMeshes.delete(id);
      }
    }
    for (const t of towers) {
      let mesh = recallMeshes.get(t.id);
      if (!mesh) {
        mesh = new THREE.Group();
        mesh.position.set(t.x, t.y, t.z);

        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(2.6, 3.1, 0.6, 8),
          new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.65 }),
        );
        base.position.y = 0.3;

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(2.8, 3.4, 24),
          new THREE.MeshBasicMaterial({ color: '#22d3ee', side: THREE.DoubleSide, transparent: true, opacity: 0.78 }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;

        const pylon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.72, 14, 6),
          new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.78, roughness: 0.35 }),
        );
        pylon.position.y = 7.2;

        const dish = new THREE.Mesh(
          new THREE.ConeGeometry(1.4, 1.1, 8, 1, true),
          new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.6, side: THREE.DoubleSide }),
        );
        dish.name = 'dish';
        dish.position.y = 14.5;
        dish.rotation.x = Math.PI * 0.35;

        const skyBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.72, 115, 10, 1, true),
          new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
        );
        skyBeam.position.y = 58;

        mesh.add(base, ring, pylon, dish, skyBeam);
        recallGroup.add(mesh);
        recallMeshes.set(t.id, mesh);
      }
      const dish = mesh.getObjectByName('dish');
      if (dish) dish.rotation.z = elapsed * 1.4;
    }
  };

  const updateProjectileVisuals = (projectiles: ThrownProjectileState[], dt: number) => {
    const activeIds = new Set(projectiles.map((p) => p.id));
    for (const [id, mesh] of projectileMeshes.entries()) {
      if (!activeIds.has(id)) {
        projectileGroup.remove(mesh);
        projectileMeshes.delete(id);
      }
    }
    for (const p of projectiles) {
      let mesh = projectileMeshes.get(p.id);
      if (!mesh) {
        mesh = createProjectileMesh(p);
        projectileGroup.add(mesh);
        projectileMeshes.set(p.id, mesh);
      }
      mesh.position.x = THREE.MathUtils.damp(mesh.position.x, p.x, 22, dt);
      mesh.position.y = THREE.MathUtils.damp(mesh.position.y, p.y, 22, dt);
      mesh.position.z = THREE.MathUtils.damp(mesh.position.z, p.z, 22, dt);
      mesh.rotation.x += dt * 9;
      mesh.rotation.z += dt * 6;
      const warn = mesh.getObjectByName('warn');
      if (warn) {
        const pulse = 1 + Math.abs(Math.sin(performance.now() * 0.014)) * 0.55;
        warn.scale.setScalar(pulse);
      }
    }
  };

  const updateFieldEffects = (effects: ActiveFieldEffect[], elapsed: number) => {
    const activeIds = new Set(effects.map((e) => e.id));
    for (const [id, mesh] of effectMeshes.entries()) {
      if (!activeIds.has(id)) {
        effectsGroup.remove(mesh);
        effectMeshes.delete(id);
      }
    }
    for (const ef of effects) {
      let mesh = effectMeshes.get(ef.id);
      if (!mesh) {
        mesh = createFieldEffectMesh(ef);
        effectsGroup.add(mesh);
        effectMeshes.set(ef.id, mesh);
      }
      mesh.children.forEach((ch, idx) => {
        if (ch.name === 'puff') {
          const s = 1 + Math.sin(elapsed * 1.8 + idx) * 0.08;
          ch.scale.setScalar(s);
        } else if (ch.name === 'flame') {
          ch.scale.set(
            1 + Math.sin(elapsed * 14 + idx) * 0.16,
            0.8 + Math.abs(Math.sin(elapsed * 11 + idx * 1.7)) * 0.72,
            1 + Math.cos(elapsed * 12 + idx) * 0.16,
          );
        }
      });
    }
  };

  const spawnExplosionVisual = (ev: ExplosionEvent) => {
    const group = new THREE.Group();
    group.position.set(ev.x, ev.y + 0.18, ev.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 1.1, 24),
      new THREE.MeshBasicMaterial({
        color: ev.color || '#f97316',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 14, 10),
      new THREE.MeshBasicMaterial({
        color: ev.kind === 'molotov' ? ev.color || '#fb923c' : '#fde047',
        transparent: true,
        opacity: 0.92,
      }),
    );
    core.position.y = 0.7;
    group.add(ring, core);
    explosionsGroup.add(group);

    activeExplosions.push({
      group,
      ring,
      core,
      life: 0.55,
      maxLife: 0.55,
      maxRadius: ev.radius,
    });
  };

  const updateWorldFX = (dt: number) => {
    for (let i = activeExplosions.length - 1; i >= 0; i--) {
      const fx = activeExplosions[i];
      fx.life -= dt;
      const progress = 1 - Math.max(0, fx.life) / fx.maxLife;
      const scale = 1 + progress * fx.maxRadius * 0.85;
      fx.ring.scale.setScalar(scale);
      (fx.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - progress) * 0.85);
      fx.core.scale.setScalar(1 + progress * 2.2);
      (fx.core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - progress) * 0.9);
      if (fx.life <= 0) {
        explosionsGroup.remove(fx.group);
        fx.ring.geometry.dispose();
        (fx.ring.material as THREE.Material).dispose();
        fx.core.geometry.dispose();
        (fx.core.material as THREE.Material).dispose();
        activeExplosions.splice(i, 1);
      }
    }
  };

  const updateZoneVisual = (x: number, z: number, radius: number, elapsed: number) => {
    zoneMesh.position.x = x;
    zoneMesh.position.z = z;
    zoneMesh.scale.set(Math.max(1, radius), 1, Math.max(1, radius));
    zoneMat.opacity = 0.2 + Math.sin(elapsed * 2.5) * 0.04;
  };

  const updateAtmosphere = (elapsed: number) => {
    ocean.position.y = -3.6 + Math.sin(elapsed * 0.9) * 0.12;
  };

  return {
    root,
    zoneMesh,
    lootGroup,
    lootMeshes,
    vehicleGroup,
    vehicleRigs,
    setModeVisibility,
    setLobbyLightweight,
    updateLootVisuals,
    updateVehicleVisuals,
    updateRecallTowers,
    updateProjectileVisuals,
    updateFieldEffects,
    spawnExplosionVisual,
    updateWorldFX,
    updateZoneVisual,
    updateAtmosphere,
  };
}
