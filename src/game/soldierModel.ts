import * as THREE from 'three';
import {
  ARMOR_VESTS,
  ArmorVestId,
  ArmorVestSpec,
  HELMETS,
  HeadgearStyle,
  HelmetId,
  HelmetSpec,
  OUTFITS,
  OutfitId,
  OutfitSpec,
  SKINS,
  SkinId,
  TEAM_COLORS,
  WEAPONS,
  WeaponId,
  getArmorVestById,
  getHelmetById,
  getOutfitById,
  getSkinById,
} from '../shared/gameTypes';
import { createOutfitTexture } from './textures';

export type VictoryPose = 'none' | 'hip_ready' | 'shoulder_rest' | 'slung_back' | 'salute_raise';

export interface SoldierRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  headGroup: THREE.Group;
  headgearSlot: THREE.Group;
  garmentSlot: THREE.Group;
  armorSlot: THREE.Group;
  auraSlot: THREE.Group;
  armsPivot: THREE.Group;
  weaponSlot: THREE.Group;
  muzzlePoint: THREE.Object3D;
  teammateMarker: THREE.Mesh;
  knockedRing: THREE.Mesh;
  materials: {
    fabric: THREE.MeshStandardMaterial;
    pants: THREE.MeshStandardMaterial;
    armor: THREE.MeshStandardMaterial;
    accent: THREE.MeshStandardMaterial;
    helmet: THREE.MeshStandardMaterial;
    visor: THREE.MeshStandardMaterial;
    skin: THREE.MeshStandardMaterial;
    boot: THREE.MeshStandardMaterial;
  };
  currentOutfitId: OutfitId;
  currentHelmetId: HelmetId;
  currentArmorId: ArmorVestId;
  currentWeaponId: WeaponId;
  currentWeaponSkinId: SkinId;
  walkPhase: number;
  hitFlashTimer: number;
  victoryPose: VictoryPose;
}

const MAX_CACHED_OUTFIT_TEX = 110;
const outfitTexCache = new Map<OutfitId, THREE.CanvasTexture>();

function getOutfitTex(outfit: OutfitSpec, anisotropy: number): THREE.CanvasTexture {
  let tex = outfitTexCache.get(outfit.id);
  if (!tex) {
    if (outfitTexCache.size >= MAX_CACHED_OUTFIT_TEX) {
      const oldestKey = outfitTexCache.keys().next().value;
      if (oldestKey) {
        outfitTexCache.get(oldestKey)?.dispose();
        outfitTexCache.delete(oldestKey);
      }
    }
    tex = createOutfitTexture(outfit, anisotropy);
    outfitTexCache.set(outfit.id, tex);
  }
  return tex;
}

function clearGroupWithDispose(group: THREE.Group, sharedMats?: Set<THREE.Material>) {
  while (group.children.length > 0) {
    const ch = group.children[0];
    group.remove(ch);
    ch.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) {
            if (!sharedMats?.has(m)) m.dispose();
          }
        } else if (obj.material && !sharedMats?.has(obj.material)) {
          obj.material.dispose();
        }
      }
    });
  }
}

export function buildWeaponMesh(weaponId: WeaponId, weaponSkinId?: SkinId): THREE.Group {
  const spec = WEAPONS[weaponId] || WEAPONS.m416;
  const skin = weaponSkinId ? getSkinById(weaponSkinId) : SKINS[0];
  const hasCustomSkin = Boolean(weaponSkinId && weaponSkinId !== 'skin_weapon_default' && skin.target === 'weapon');

  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: hasCustomSkin ? skin.bodyColor : spec.bodyColor,
    metalness: hasCustomSkin ? 0.65 : 0.72,
    roughness: hasCustomSkin ? 0.28 : 0.32,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: hasCustomSkin ? skin.accentColor : spec.accentColor,
    metalness: hasCustomSkin ? 0.7 : spec.shape === 'sniper' || spec.id === 'akm' ? 0.25 : 0.48,
    roughness: hasCustomSkin ? 0.26 : spec.id === 'akm' ? 0.72 : 0.42,
    emissive: hasCustomSkin && skin.glow ? skin.effectColor : '#000000',
    emissiveIntensity: hasCustomSkin && skin.glow ? 0.42 : 0,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: hasCustomSkin ? skin.effectColor : '#38bdf8',
    metalness: 0.9,
    roughness: 0.1,
    emissive: hasCustomSkin ? skin.effectColor : '#0284c7',
    emissiveIntensity: 0.4,
  });

  const isSniper = spec.shape === 'sniper' || spec.shape === 'dmr';
  const isSmg = spec.shape === 'smg';
  const isLmg = spec.shape === 'lmg';
  const isShotgun = spec.shape === 'shotgun';

  const recLen = isSniper ? 0.44 : isLmg ? 0.42 : isSmg ? 0.27 : 0.34;
  const recH = isLmg ? 0.12 : 0.095;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, recH, recLen), bodyMat);
  receiver.position.set(0, 0, recLen * 0.25);
  group.add(receiver);

  const barrelLen = isSniper ? 0.64 : isLmg ? 0.48 : isShotgun ? 0.42 : isSmg ? 0.2 : 0.36;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(isShotgun ? 0.019 : 0.014, isShotgun ? 0.021 : 0.016, barrelLen, 8),
    bodyMat,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, recLen * 0.5 + barrelLen * 0.5);
  group.add(barrel);

  const guardLen = isSmg ? 0.14 : isLmg ? 0.32 : 0.24;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.068, guardLen), accentMat);
  guard.position.set(0, 0.01, recLen * 0.5 + guardLen * 0.42);
  group.add(guard);

  const stockLen = isSmg ? 0.16 : 0.26;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.092, stockLen), accentMat);
  stock.position.set(0, -0.015, -stockLen * 0.45);
  group.add(stock);

  if (spec.id === 'dp28') {
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.032, 14), bodyMat);
    pan.position.set(0, 0.075, recLen * 0.38);
    group.add(pan);
  } else if (isLmg) {
    const drum = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.11), accentMat);
    drum.position.set(0, -0.09, recLen * 0.35);
    group.add(drum);
  } else {
    const magH = isSmg ? 0.22 : isSniper ? 0.1 : 0.18;
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, magH, 0.064), accentMat);
    mag.position.set(0, -0.09, recLen * 0.32);
    if (spec.id === 'akm' || spec.id === 'beryl') mag.rotation.x = 0.24;
    group.add(mag);
  }

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.11, 0.05), bodyMat);
  grip.position.set(0, -0.075, 0.02);
  grip.rotation.x = -0.25;
  group.add(grip);

  if (spec.isSniper) {
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.28, 10), bodyMat);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.088, 0.15);
    group.add(scopeTube);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), glassMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.088, 0.295);
    group.add(lens);
  } else {
    const holo = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.045, 0.075), bodyMat);
    holo.position.set(0, 0.07, 0.08);
    group.add(holo);
  }

  return group;
}

function populateGarment(slot: THREE.Group, outfit: OutfitSpec, mats: SoldierRig['materials'], castShadow: boolean) {
  const shared = new Set<THREE.Material>(Object.values(mats));
  clearGroupWithDispose(slot, shared);

  if (outfit.garment === 'tactical_jacket') {
    const jacketLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.3), mats.fabric);
    jacketLeft.position.set(-0.14, 1.07, 0.01);
    jacketLeft.castShadow = castShadow;
    const jacketRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.3), mats.fabric);
    jacketRight.position.set(0.14, 1.07, 0.01);
    jacketRight.castShadow = castShadow;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.1, 10, 1, true), mats.fabric);
    collar.position.set(0, 1.38, 0);
    const zipLine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.54, 0.32), mats.accent);
    zipLine.position.set(0, 1.08, 0.01);
    slot.add(jacketLeft, jacketRight, collar, zipLine);
  } else if (outfit.garment === 'hooded_parka') {
    const parkaBody = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.66, 0.31), mats.fabric);
    parkaBody.position.set(0, 1.04, 0);
    parkaBody.castShadow = castShadow;
    const backHood = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.16, 12), mats.fabric);
    backHood.position.set(0, 1.38, -0.14);
    backHood.rotation.x = 0.45;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.33), mats.armor);
    pocket.position.set(0, 0.9, 0.01);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.32), mats.accent);
    stripe.position.set(0, 1.24, 0);
    slot.add(parkaBody, backHood, pocket, stripe);
  } else if (outfit.garment === 'trench_coat') {
    const upperCoat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.29), mats.fabric);
    upperCoat.position.set(0, 1.1, 0);
    upperCoat.castShadow = castShadow;
    const coatSkirtBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.07), mats.fabric);
    coatSkirtBack.position.set(0, 0.66, -0.14);
    coatSkirtBack.rotation.x = 0.12;
    const coatSkirtL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.27), mats.fabric);
    coatSkirtL.position.set(-0.23, 0.66, 0);
    const coatSkirtR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.27), mats.fabric);
    coatSkirtR.position.set(0.23, 0.66, 0);
    const beltSash = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.31), mats.accent);
    beltSash.position.set(0, 0.87, 0);
    slot.add(upperCoat, coatSkirtBack, coatSkirtL, coatSkirtR, beltSash);
  } else if (outfit.garment === 'ghillie_cloak') {
    const cloak = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.38, 0.72, 10), mats.fabric);
    cloak.position.set(0, 1.06, -0.02);
    cloak.castShadow = castShadow;
    for (let i = 0; i < 6; i++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 5), i % 2 === 0 ? mats.armor : mats.fabric);
      const ang = (i / 6) * Math.PI * 2;
      tuft.position.set(Math.sin(ang) * 0.26, 1.26 - (i % 2) * 0.14, Math.cos(ang) * 0.18);
      tuft.rotation.z = Math.sin(ang) * 0.4;
      slot.add(tuft);
    }
    slot.add(cloak);
  } else if (outfit.garment === 'sport_jacket') {
    const bomber = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.56, 0.29), mats.fabric);
    bomber.position.set(0, 1.1, 0);
    bomber.castShadow = castShadow;
    const waistBand = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.08, 0.28), mats.armor);
    waistBand.position.set(0, 0.82, 0);
    const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.3), mats.accent);
    chestStripe.position.set(0, 1.18, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.07, 12), mats.armor);
    collar.position.set(0, 1.39, 0);
    slot.add(bomber, waistBand, chestStripe, collar);
  } else {
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.28), mats.fabric);
    vest.position.set(0, 1.1, 0);
    vest.castShadow = castShadow;
    slot.add(vest);
  }
}

function populateArmorVest(slot: THREE.Group, vestSpec: ArmorVestSpec, castShadow: boolean) {
  clearGroupWithDispose(slot);

  const plateMat = new THREE.MeshStandardMaterial({
    color: vestSpec.color,
    roughness: vestSpec.shape === 'cyber_exo' || vestSpec.shape === 'royal_cuirass' ? 0.26 : 0.48,
    metalness: vestSpec.shape === 'light_rig' ? 0.22 : 0.68,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: vestSpec.accentColor,
    roughness: 0.25,
    metalness: 0.75,
    emissive: vestSpec.shape === 'cyber_exo' || vestSpec.shape === 'wave_carapace' ? vestSpec.accentColor : '#000000',
    emissiveIntensity: vestSpec.shape === 'cyber_exo' || vestSpec.shape === 'wave_carapace' ? 0.35 : 0,
  });

  if (vestSpec.shape === 'light_rig') {
    const rig = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.33), plateMat);
    rig.position.set(0, 1.12, 0.01);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.34), trimMat);
    strap.position.set(0, 1.04, 0.01);
    slot.add(rig, strap);
  } else if (vestSpec.shape === 'kevlar_plate') {
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.44, 0.34), plateMat);
    vest.position.set(0, 1.13, 0.01);
    vest.castShadow = castShadow;
    for (const sx of [-0.13, 0.13]) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.08), trimMat);
      pouch.position.set(sx, 0.96, 0.18);
      slot.add(pouch);
    }
    slot.add(vest);
  } else if (vestSpec.shape === 'wave_carapace') {
    const carapace = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.46, 0.35), plateMat);
    carapace.position.set(0, 1.13, 0.01);
    carapace.castShadow = castShadow;
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.48 - i * 0.06, 0.055, 0.37), trimMat);
      rib.position.set(0, 1.02 + i * 0.11, 0.01);
      slot.add(rib);
    }
    slot.add(carapace);
  } else if (vestSpec.shape === 'heavy_juggernaut') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.5, 0.37), plateMat);
    hull.position.set(0, 1.14, 0.01);
    hull.castShadow = castShadow;
    const gorget = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.12, 10), trimMat);
    gorget.position.set(0, 1.4, 0.01);
    for (const sx of [-0.31, 0.31]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.26), plateMat);
      pauldron.position.set(sx, 1.32, 0.02);
      slot.add(pauldron);
    }
    slot.add(hull, gorget);
  } else if (vestSpec.shape === 'cyber_exo') {
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.46, 0.35), plateMat);
    core.position.set(0, 1.14, 0.01);
    core.castShadow = castShadow;
    const reactor = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.38, 12), trimMat);
    reactor.rotation.x = Math.PI / 2;
    reactor.position.set(0, 1.18, 0.02);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.08), trimMat);
    spine.position.set(0, 1.14, -0.18);
    slot.add(core, reactor, spine);
  } else {
    // royal_cuirass
    const cuirass = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.48, 0.35), plateMat);
    cuirass.position.set(0, 1.14, 0.01);
    cuirass.castShadow = castShadow;
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), trimMat);
    emblem.position.set(0, 1.2, 0.19);
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.36), trimMat);
    sash.position.set(0, 0.94, 0.01);
    slot.add(cuirass, emblem, sash);
  }
}

function populateAuraAttachments(slot: THREE.Group, outfit: OutfitSpec) {
  clearGroupWithDispose(slot);
  if (outfit.auraTheme === 'none') return;

  const accentMat = new THREE.MeshStandardMaterial({
    color: outfit.accentColor,
    emissive: outfit.accentColor,
    emissiveIntensity: 0.48,
    roughness: 0.25,
    metalness: 0.72,
  });

  if (outfit.auraTheme === 'holster_guns') {
    // Twin sidearm holsters + pistols on left & right hips/thighs
    const steelMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.8, roughness: 0.25 });
    for (const side of [-1, 1]) {
      const holster = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.14), steelMat);
      holster.position.set(side * 0.27, 0.76, 0.02);
      holster.rotation.z = side * 0.14;
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.22), accentMat);
      slide.position.set(side * 0.28, 0.84, 0.05);
      slide.rotation.x = 0.35;
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.06), steelMat);
      grip.position.set(side * 0.28, 0.89, -0.02);
      grip.rotation.x = -0.35;
      slot.add(holster, slide, grip);
    }
  } else if (outfit.auraTheme === 'ocean_wave') {
    // Sculpted wave crests on shoulders + translucent aqua tide ring
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), accentMat);
      fin.position.set(side * 0.3, 1.38, -0.03);
      fin.rotation.z = side * -0.55;
      fin.rotation.x = -0.3;
      slot.add(fin);
    }
    const tideRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.026, 8, 28),
      new THREE.MeshBasicMaterial({ color: outfit.accentColor, transparent: true, opacity: 0.65 }),
    );
    tideRing.rotation.x = Math.PI / 2;
    tideRing.position.set(0, 0.86, 0);
    tideRing.name = 'auraRing';
    slot.add(tideRing);
  } else if (outfit.auraTheme === 'flame_ember') {
    for (const side of [-1, 1]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 4), accentMat);
      spike.position.set(side * 0.29, 1.4, -0.02);
      spike.rotation.z = side * -0.4;
      slot.add(spike);
    }
  } else if (outfit.auraTheme === 'cyber_bolt') {
    for (const side of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.14), accentMat);
      blade.position.set(side * 0.29, 1.35, -0.06);
      blade.rotation.z = side * -0.3;
      blade.rotation.x = -0.35;
      slot.add(blade);
    }
  } else if (outfit.auraTheme === 'royal_crown') {
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.26), accentMat);
      pauldron.position.set(side * 0.3, 1.36, 0);
      pauldron.rotation.z = side * -0.18;
      slot.add(pauldron);
    }
  }
}

function populateHeadgearWithSpec(
  slot: THREE.Group,
  style: HeadgearStyle,
  helmetMat: THREE.MeshStandardMaterial,
  visorMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  armorMat: THREE.MeshStandardMaterial,
  fabricMat: THREE.MeshStandardMaterial,
) {
  const shared = new Set<THREE.Material>([helmetMat, visorMat, accentMat, armorMat, fabricMat]);
  clearGroupWithDispose(slot, shared);

  if (style === 'baseball_cap') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.188, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      helmetMat,
    );
    cap.position.y = 0.04;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.16), accentMat);
    brim.position.set(0, 0.055, 0.18);
    brim.rotation.x = 0.12;
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.06), visorMat);
    shades.position.set(0, 0.02, 0.17);
    slot.add(cap, brim, shades);
    return;
  }

  if (style === 'knit_beanie') {
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.192, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      helmetMat,
    );
    beanie.position.y = 0.05;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.07, 14), accentMat);
    cuff.position.y = 0.055;
    slot.add(beanie, cuff);
    return;
  }

  if (style !== 'crimson_beret') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat,
    );
    dome.position.y = 0.04;
    dome.castShadow = true;
    slot.add(dome);
  }

  if (style === 'helmet_goggles') {
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.12), visorMat);
    goggles.position.set(0, 0.07, 0.16);
    slot.add(goggles);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.208, 0.208, 0.045, 16, 1, true), armorMat);
    strap.position.y = 0.06;
    slot.add(strap);
  } else if (style === 'nvg_tactical') {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.08), armorMat);
    mount.position.set(0, 0.11, 0.19);
    slot.add(mount);
    for (const sx of [-0.055, 0.055]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.12, 10), visorMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(sx, 0.075, 0.24);
      slot.add(tube);
    }
  } else if (style === 'pharaoh_mask') {
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 4), accentMat);
    crown.position.set(0, 0.24, 0.04);
    crown.rotation.y = Math.PI / 4;
    slot.add(crown);
    const facePlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), armorMat);
    facePlate.position.set(0, -0.01, 0.165);
    slot.add(facePlate);
    const eyeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.03), visorMat);
    eyeGlow.position.set(0, 0.03, 0.205);
    slot.add(eyeGlow);
  } else if (style === 'arctic_hood') {
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 8, 16), fabricMat);
    hood.rotation.x = Math.PI / 2.2;
    hood.position.set(0, 0.03, 0.02);
    slot.add(hood);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.08), visorMat);
    visor.position.set(0, 0.03, 0.165);
    slot.add(visor);
  } else if (style === 'spetsnaz_lvl3') {
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.215, 0.22, 14, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
      armorMat,
    );
    shield.position.set(0, 0.01, 0.02);
    slot.add(shield);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.04), visorMat);
    slit.position.set(0, 0.035, 0.215);
    slot.add(slit);
  } else if (style === 'crimson_beret') {
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.1, 14), helmetMat);
    beret.position.set(0.03, 0.13, 0);
    beret.rotation.z = -0.18;
    slot.add(beret);
    const headset = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.08), armorMat);
    headset.position.set(0, 0.01, 0);
    slot.add(headset);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.06), visorMat);
    shades.position.set(0, 0.03, 0.17);
    slot.add(shades);
  } else if (style === 'falcon_crest') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.11), visorMat);
    visor.position.set(0, 0.04, 0.17);
    slot.add(visor);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.2), accentMat);
      wing.position.set(side * 0.21, 0.11, -0.02);
      wing.rotation.z = side * -0.25;
      wing.rotation.x = -0.25;
      slot.add(wing);
    }
  } else if (style === 'ghillie_hood') {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 8), fabricMat);
    hood.position.set(0, 0.13, -0.03);
    hood.rotation.x = -0.22;
    slot.add(hood);
    const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 10), visorMat);
    optic.rotation.x = Math.PI / 2;
    optic.position.set(-0.07, 0.04, 0.19);
    slot.add(optic);
  }
}

export function createSoldierRig(
  outfitId: OutfitId,
  weaponId: WeaponId,
  anisotropy: number,
  castShadow = true,
  helmetId: HelmetId = HELMETS[0].id,
  armorVestId: ArmorVestId = ARMOR_VESTS[0].id,
  weaponSkinId: SkinId = 'skin_weapon_default',
): SoldierRig {
  const outfit = getOutfitById(outfitId);
  const helmetSpec: HelmetSpec = getHelmetById(helmetId);
  const vestSpec: ArmorVestSpec = getArmorVestById(armorVestId);
  const root = new THREE.Group();

  const fabric = new THREE.MeshStandardMaterial({
    map: getOutfitTex(outfit, anisotropy),
    roughness: outfit.roughness,
    metalness: outfit.metalness * 0.35,
  });
  const pants = new THREE.MeshStandardMaterial({
    color: outfit.pantsColor,
    roughness: 0.82,
    metalness: 0.08,
  });
  const armor = new THREE.MeshStandardMaterial({
    color: vestSpec.color || outfit.armorColor,
    roughness: outfit.metalness > 0.7 ? 0.25 : 0.45,
    metalness: outfit.metalness > 0.7 ? 0.85 : 0.4,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: helmetSpec.accentColor || outfit.accentColor,
    roughness: 0.3,
    metalness: 0.7,
  });
  const helmet = new THREE.MeshStandardMaterial({
    color: helmetSpec.color || outfit.helmetColor,
    roughness: 0.38,
    metalness: 0.52,
  });
  const visor = new THREE.MeshStandardMaterial({
    color: helmetSpec.visorColor || outfit.visorColor,
    roughness: 0.15,
    metalness: 0.7,
    emissive: helmetSpec.visorColor || outfit.visorColor,
    emissiveIntensity: 0.38,
  });
  const skin = new THREE.MeshStandardMaterial({
    color: '#c99778',
    roughness: 0.78,
    metalness: 0.02,
  });
  const boot = new THREE.MeshStandardMaterial({
    color: '#1b1e23',
    roughness: 0.75,
    metalness: 0.15,
  });

  const materials = { fabric, pants, armor, accent, helmet, visor, skin, boot };

  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#000000',
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.46, 14), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const makeLeg = (sideX: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(sideX, 0.8, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.42, 8), pants);
    thigh.position.y = -0.21;
    thigh.castShadow = castShadow;
    legGroup.add(thigh);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.2), armor);
    kneePad.position.set(0, -0.4, 0.02);
    legGroup.add(kneePad);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.068, 0.28, 8), pants);
    shin.position.y = -0.55;
    shin.castShadow = castShadow;
    legGroup.add(shin);

    const combatBoot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.24), boot);
    combatBoot.position.set(0, -0.73, 0.03);
    combatBoot.castShadow = castShadow;
    legGroup.add(combatBoot);

    return legGroup;
  };

  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  bodyPivot.add(leftLeg, rightLeg);

  const innerShirt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.58, 10), armor);
  innerShirt.scale.set(1.08, 1, 0.65);
  innerShirt.position.y = 1.07;
  innerShirt.castShadow = castShadow;
  bodyPivot.add(innerShirt);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.27), boot);
  belt.position.y = 0.82;
  bodyPivot.add(belt);

  const garmentSlot = new THREE.Group();
  bodyPivot.add(garmentSlot);
  populateGarment(garmentSlot, outfit, materials, castShadow);

  const armorSlot = new THREE.Group();
  bodyPivot.add(armorSlot);
  populateArmorVest(armorSlot, vestSpec, castShadow);

  const auraSlot = new THREE.Group();
  bodyPivot.add(auraSlot);
  populateAuraAttachments(auraSlot, outfit);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.17), armor);
  backpack.position.set(0, 1.12, -0.22);
  backpack.castShadow = castShadow;
  bodyPivot.add(backpack);

  const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.18), accent);
  packStripe.position.set(0, 1.22, -0.225);
  bodyPivot.add(packStripe);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  bodyPivot.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 8), skin);
  neck.position.y = -0.11;
  headGroup.add(neck);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), skin);
  headMesh.castShadow = castShadow;
  headGroup.add(headMesh);

  const headgearSlot = new THREE.Group();
  headGroup.add(headgearSlot);
  populateHeadgearWithSpec(
    headgearSlot,
    helmetSpec.style || outfit.headgear,
    helmet,
    visor,
    accent,
    armor,
    fabric,
  );

  const armsPivot = new THREE.Group();
  armsPivot.position.set(0, 1.29, 0.04);
  bodyPivot.add(armsPivot);

  const rShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), fabric);
  rShoulder.position.set(-0.27, 0, 0);
  armsPivot.add(rShoulder);

  const lShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), fabric);
  lShoulder.position.set(0.27, 0, 0);
  armsPivot.add(lShoulder);

  const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.052, 0.44, 8), fabric);
  rArm.rotation.x = Math.PI / 2;
  rArm.position.set(-0.24, -0.05, 0.21);
  rArm.rotation.y = 0.22;
  rArm.castShadow = castShadow;
  armsPivot.add(rArm);

  const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.052, 0.46, 8), fabric);
  lArm.rotation.x = Math.PI / 2;
  lArm.position.set(0.21, -0.06, 0.25);
  lArm.rotation.y = -0.35;
  lArm.castShadow = castShadow;
  armsPivot.add(lArm);

  const weaponSlot = new THREE.Group();
  weaponSlot.position.set(-0.16, -0.04, 0.36);
  armsPivot.add(weaponSlot);
  weaponSlot.add(buildWeaponMesh(weaponId, weaponSkinId));

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.02, 0.88);
  weaponSlot.add(muzzlePoint);

  const markerMat = new THREE.MeshBasicMaterial({
    color: TEAM_COLORS[1].hex,
    side: THREE.DoubleSide,
  });
  const teammateMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), markerMat);
  teammateMarker.position.set(0, 2.15, 0);
  teammateMarker.visible = false;
  root.add(teammateMarker);

  const knockedRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.62, 20),
    new THREE.MeshBasicMaterial({
      color: '#f97316',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  knockedRing.rotation.x = -Math.PI / 2;
  knockedRing.position.y = 0.06;
  knockedRing.visible = false;
  root.add(knockedRing);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    headGroup,
    headgearSlot,
    garmentSlot,
    armorSlot,
    auraSlot,
    armsPivot,
    weaponSlot,
    muzzlePoint,
    teammateMarker,
    knockedRing,
    materials,
    currentOutfitId: outfit.id,
    currentHelmetId: helmetSpec.id,
    currentArmorId: vestSpec.id,
    currentWeaponId: weaponId,
    currentWeaponSkinId: weaponSkinId,
    walkPhase: 0,
    hitFlashTimer: 0,
    victoryPose: 'none',
  };
}

export function setTeammateMarkerColor(rig: SoldierRig, teamId: number) {
  const hex = TEAM_COLORS[teamId]?.hex || '#22d3ee';
  (rig.teammateMarker.material as THREE.MeshBasicMaterial).color.set(hex);
}

export function applySoldierLoadout(
  rig: SoldierRig,
  outfitId: OutfitId,
  helmetId: HelmetId,
  armorId: ArmorVestId,
  anisotropy: number,
) {
  const outfit = getOutfitById(outfitId);
  const helmetSpec = getHelmetById(helmetId);
  const vestSpec = getArmorVestById(armorId);

  const outfitChanged = rig.currentOutfitId !== outfit.id;
  const helmetChanged = rig.currentHelmetId !== helmetSpec.id;
  const armorChanged = rig.currentArmorId !== vestSpec.id;

  if (!outfitChanged && !helmetChanged && !armorChanged) return;

  if (outfitChanged) {
    const prevOutfit = getOutfitById(rig.currentOutfitId);
    rig.currentOutfitId = outfit.id;
    rig.materials.fabric.map = getOutfitTex(outfit, anisotropy);
    rig.materials.fabric.roughness = outfit.roughness;
    rig.materials.fabric.metalness = outfit.metalness * 0.35;
    rig.materials.fabric.needsUpdate = true;
    rig.materials.pants.color.set(outfit.pantsColor);
    if (prevOutfit.garment !== outfit.garment || rig.garmentSlot.children.length === 0) {
      populateGarment(rig.garmentSlot, outfit, rig.materials, false);
    }
    if (
      prevOutfit.auraTheme !== outfit.auraTheme ||
      prevOutfit.accentColor !== outfit.accentColor
    ) {
      populateAuraAttachments(rig.auraSlot, outfit);
    }
  }

  if (armorChanged) {
    rig.currentArmorId = vestSpec.id;
    rig.materials.armor.color.set(vestSpec.color);
    populateArmorVest(rig.armorSlot, vestSpec, false);
  }

  if (helmetChanged || outfitChanged) {
    const prevHelmet = getHelmetById(rig.currentHelmetId);
    rig.currentHelmetId = helmetSpec.id;
    rig.materials.helmet.color.set(helmetSpec.color);
    rig.materials.visor.color.set(helmetSpec.visorColor);
    rig.materials.visor.emissive.set(helmetSpec.visorColor);
    rig.materials.accent.color.set(helmetSpec.accentColor || outfit.accentColor);
    if (prevHelmet.style !== helmetSpec.style || rig.headgearSlot.children.length === 0) {
      populateHeadgearWithSpec(
        rig.headgearSlot,
        helmetSpec.style,
        rig.materials.helmet,
        rig.materials.visor,
        rig.materials.accent,
        rig.materials.armor,
        rig.materials.fabric,
      );
    }
  }
}

export function applySoldierOutfit(rig: SoldierRig, outfitId: OutfitId, anisotropy: number) {
  applySoldierLoadout(rig, outfitId, rig.currentHelmetId, rig.currentArmorId, anisotropy);
}

export function applySoldierWeapon(rig: SoldierRig, weaponId: WeaponId, weaponSkinId?: SkinId) {
  const nextSkin = weaponSkinId ?? rig.currentWeaponSkinId;
  if (rig.currentWeaponId === weaponId && rig.currentWeaponSkinId === nextSkin) return;
  rig.currentWeaponId = weaponId;
  rig.currentWeaponSkinId = nextSkin;
  while (rig.weaponSlot.children.length > 0) {
    const ch = rig.weaponSlot.children[0];
    rig.weaponSlot.remove(ch);
    if (ch !== rig.muzzlePoint) {
      ch.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    }
  }
  rig.weaponSlot.add(buildWeaponMesh(weaponId, nextSkin));
  rig.weaponSlot.add(rig.muzzlePoint);
}

export function animateSoldierRig(
  rig: SoldierRig,
  dt: number,
  speed: number,
  crouching: boolean,
  pitch: number,
  elapsed = 0,
  knocked = false,
) {
  if (rig.victoryPose !== 'none') {
    rig.knockedRing.visible = false;
    if (speed > 0.2) {
      rig.walkPhase += dt * speed * 1.9;
      const swing = Math.sin(rig.walkPhase) * 0.42;
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, swing, 16, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -swing, 16, dt);
      const bounce = Math.abs(Math.cos(rig.walkPhase)) * 0.045;
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, bounce, 14, dt);
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0.06, 10, dt);
    } else {
      const idleBreath = Math.sin(elapsed * 2.4) * 0.015;
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, idleBreath, 10, dt);
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 10, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.08, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.08, 10, dt);
    }
    rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, -0.05, 10, dt);

    if (rig.victoryPose === 'salute_raise') {
      rig.armsPivot.rotation.x = THREE.MathUtils.damp(rig.armsPivot.rotation.x, -0.78 + Math.sin(elapsed * 3) * 0.04, 10, dt);
      rig.armsPivot.rotation.z = THREE.MathUtils.damp(rig.armsPivot.rotation.z, -0.18, 10, dt);
      rig.weaponSlot.rotation.y = THREE.MathUtils.damp(rig.weaponSlot.rotation.y, 0.35, 10, dt);
    } else if (rig.victoryPose === 'shoulder_rest') {
      rig.armsPivot.rotation.x = THREE.MathUtils.damp(rig.armsPivot.rotation.x, -0.45, 10, dt);
      rig.armsPivot.rotation.z = THREE.MathUtils.damp(rig.armsPivot.rotation.z, 0.28, 10, dt);
      rig.weaponSlot.rotation.y = THREE.MathUtils.damp(rig.weaponSlot.rotation.y, -0.5, 10, dt);
    } else if (rig.victoryPose === 'slung_back') {
      rig.armsPivot.rotation.x = THREE.MathUtils.damp(rig.armsPivot.rotation.x, 0.42, 10, dt);
      rig.armsPivot.rotation.z = THREE.MathUtils.damp(rig.armsPivot.rotation.z, 0, 10, dt);
      rig.weaponSlot.rotation.y = THREE.MathUtils.damp(rig.weaponSlot.rotation.y, 0.65, 10, dt);
    } else {
      // hip_ready
      rig.armsPivot.rotation.x = THREE.MathUtils.damp(rig.armsPivot.rotation.x, -0.15, 10, dt);
      rig.armsPivot.rotation.z = THREE.MathUtils.damp(rig.armsPivot.rotation.z, 0, 10, dt);
      rig.weaponSlot.rotation.y = THREE.MathUtils.damp(rig.weaponSlot.rotation.y, 0.18, 10, dt);
    }
    return;
  }

  rig.knockedRing.visible = knocked;
  if (knocked) {
    rig.knockedRing.rotation.z = elapsed * 2.2;
    rig.walkPhase += dt * (speed > 0.15 ? speed * 2.1 : 1.2);
    const crawlSwing = speed > 0.15 ? Math.sin(rig.walkPhase) * 0.28 : 0.06;
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, -0.68, 12, dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0.88, 10, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.35 + crawlSwing, 12, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.35 - crawlSwing, 12, dt);
    rig.armsPivot.rotation.x = THREE.MathUtils.damp(rig.armsPivot.rotation.x, -0.95 + crawlSwing * 0.5, 12, dt);
    rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, -0.65, 12, dt);
    return;
  }

  rig.armsPivot.rotation.z = THREE.MathUtils.damp(rig.armsPivot.rotation.z, 0, 12, dt);
  rig.weaponSlot.rotation.y = THREE.MathUtils.damp(rig.weaponSlot.rotation.y, 0, 12, dt);

  const isSliding = crouching && speed > 8.6;
  const crouchOffset = isSliding ? -0.54 : crouching ? -0.34 : 0;
  if (isSliding) {
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.95, 18, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.55, 18, dt);
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, crouchOffset, 18, dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, -0.52, 16, dt);
  } else if (speed > 0.35) {
    rig.walkPhase += dt * speed * 1.75;
    const strideAmp = Math.min(0.68, 0.32 + speed * 0.036);
    const swing = Math.sin(rig.walkPhase) * strideAmp;
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, swing, 18, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -swing, 18, dt);
    const bounce = Math.abs(Math.cos(rig.walkPhase)) * Math.min(0.06, speed * 0.0055);
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, crouchOffset + bounce, 18, dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, Math.min(0.14, speed * 0.012), 12, dt);
  } else {
    const idleBreath = Math.sin(elapsed * 2.1) * 0.012;
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, crouching ? -0.45 : 0, 12, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, crouching ? 0.35 : 0, 12, dt);
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, crouchOffset + idleBreath, 12, dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 12, dt);
  }

  rig.armsPivot.rotation.x = THREE.MathUtils.damp(rig.armsPivot.rotation.x, -pitch * 0.75, 16, dt);
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, -pitch * 0.45, 16, dt);

  const auraRing = rig.auraSlot.getObjectByName('auraRing');
  if (auraRing) {
    auraRing.rotation.z += dt * 1.8;
  }

  if (rig.hitFlashTimer > 0) {
    rig.hitFlashTimer = Math.max(0, rig.hitFlashTimer - dt);
    const glow = rig.hitFlashTimer > 0 ? 0.65 : 0;
    rig.materials.fabric.emissive.setHex(0xff3333);
    rig.materials.fabric.emissiveIntensity = glow;
    rig.materials.armor.emissive.setHex(0xff3333);
    rig.materials.armor.emissiveIntensity = glow;
  }

  if (rig.teammateMarker.visible) {
    rig.teammateMarker.rotation.y += dt * 2.4;
  }
}
