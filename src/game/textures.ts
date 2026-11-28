import * as THREE from 'three';
import { OutfitSpec } from '../shared/gameTypes';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createSkyDomeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#18304d');
  grad.addColorStop(0.28, '#365f8a');
  grad.addColorStop(0.54, '#79a4c7');
  grad.addColorStop(0.72, '#c8d6dc');
  grad.addColorStop(0.84, '#e3c49d');
  grad.addColorStop(0.95, '#d1a47b');
  grad.addColorStop(1.0, '#8ba4b5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Volumetric layered clouds across sky band
  for (let i = 0; i < 64; i++) {
    const x = (i * 73 + 19) % 512;
    const y = 55 + ((i * 31) % 98);
    const w = 36 + (i % 68);
    const h = 7 + (i % 12);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 246, 234, 0.19)' : 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createTerrainTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#5e6844';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 620; i++) {
    const x = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 512;
    const y = ((Math.sin(i * 78.233) * 19341.123) % 1 + 1) % 1 * 512;
    const r = 6 + (i % 28);
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(155, 134, 92, 0.28)'
        : i % 4 === 1
        ? 'rgba(65, 86, 48, 0.32)'
        : i % 4 === 2
        ? 'rgba(182, 158, 110, 0.18)'
        : 'rgba(84, 99, 58, 0.25)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139 + (i % 7) * 19) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.1)';
    ctx.fillRect(x, y, 2, 2);
  }

  return finalizeTexture(canvas, anisotropy, 36, 36);
}

export function createRoadTexture(anisotropy: number, repeatY = 24): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#32373f';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = (i * 67) % 256;
    const y = (i * 131 + (i % 5) * 11) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = '#686d75';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);

  ctx.fillStyle = 'rgba(235, 240, 245, 0.72)';
  ctx.fillRect(22, 0, 5, 256);
  ctx.fillRect(229, 0, 5, 256);

  ctx.fillStyle = 'rgba(234, 179, 8, 0.85)';
  ctx.fillRect(125, 16, 6, 92);
  ctx.fillRect(125, 144, 6, 92);

  return finalizeTexture(canvas, anisotropy, 1, repeatY);
}

export function createConcreteTexture(anisotropy: number, baseHex = '#6c7075'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1100; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 3, 3);
  }

  ctx.strokeStyle = 'rgba(0,0,0,0.24)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 252, 124);
  ctx.strokeRect(2, 130, 252, 124);

  return finalizeTexture(canvas, anisotropy, 2, 2);
}

export function createBuildingFacadeTexture(anisotropy: number, wallColor: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle plaster/stucco variation + masonry courses
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y + 30, 256, 2);
  }
  for (let i = 0; i < 900; i++) {
    const x = (i * 47) % 256;
    const y = (i * 89) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, y, 3, 2);
  }

  // Painted windows with frames
  for (const wx of [34, 158]) {
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(wx, 68, 64, 72);
    ctx.strokeStyle = '#d6d3d1';
    ctx.lineWidth = 5;
    ctx.strokeRect(wx, 68, 64, 72);
    ctx.fillStyle = 'rgba(147, 197, 253, 0.24)';
    ctx.fillRect(wx + 6, 74, 24, 58);
    ctx.fillStyle = '#292524';
    ctx.fillRect(wx + 30, 68, 4, 72);
    ctx.fillRect(wx, 102, 64, 4);
  }

  // Weathering base trim
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.fillRect(0, 224, 256, 32);

  return finalizeTexture(canvas, anisotropy, 2, 1);
}

export function createBarkTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#4e3622';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? '#3a2717' : '#5e432b';
    ctx.fillRect(x, 0, 4, 128);
  }
  for (let i = 0; i < 240; i++) {
    const x = (i * 29) % 128;
    const y = (i * 53) % 128;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, y, 2, 10);
  }
  return finalizeTexture(canvas, anisotropy, 2, 3);
}

export function createContainerTexture(anisotropy: number, colorHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(x + 5, 0, 3, 256);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(16, 180, 96, 14);
  ctx.fillRect(16, 202, 54, 8);

  return finalizeTexture(canvas, anisotropy, 1, 1);
}

export function createWoodCrateTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b6843';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = 'rgba(40,25,10,0.35)';
    ctx.fillRect(0, y + 30, 256, 2);
  }

  ctx.strokeStyle = '#5c4125';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 238);
  ctx.beginPath();
  ctx.moveTo(16, 16);
  ctx.lineTo(240, 240);
  ctx.stroke();

  return finalizeTexture(canvas, anisotropy, 1, 1);
}

export function createOutfitTexture(outfit: OutfitSpec, anisotropy: number): THREE.CanvasTexture {
  const S = 128;
  const [canvas, ctx] = makeCanvas(S, S);
  ctx.fillStyle = outfit.primaryColor;
  ctx.fillRect(0, 0, S, S);

  if (
    outfit.pattern === 'desert_camo' ||
    outfit.pattern === 'woodland_camo' ||
    outfit.pattern === 'arctic_camo'
  ) {
    for (let i = 0; i < 18; i++) {
      const x = (i * 37 + 9) % S;
      const y = (i * 59 + 15) % S;
      const w = 10 + (i % 14);
      const h = 7 + (i % 10);
      ctx.fillStyle =
        i % 3 === 0 ? outfit.secondaryColor : i % 3 === 1 ? outfit.armorColor : outfit.accentColor + '66';
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, (i % 5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (outfit.pattern === 'carbon_weave') {
    ctx.fillStyle = outfit.secondaryColor;
    for (let y = 0; y < S; y += 16) {
      for (let x = (y % 32 === 0 ? 0 : 8); x < S; x += 16) {
        ctx.fillRect(x, y, 7, 7);
      }
    }
    ctx.fillStyle = outfit.accentColor;
    ctx.fillRect(0, 60, S, 4);
  } else if (outfit.pattern === 'pharaoh_gold') {
    ctx.strokeStyle = outfit.armorColor;
    ctx.lineWidth = 3;
    for (let y = 14; y < S; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S * 0.5, y + 11);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    ctx.fillStyle = outfit.accentColor;
    ctx.fillRect(0, 62, S, 4);
  } else if (outfit.pattern === 'crimson_tech') {
    ctx.fillStyle = outfit.secondaryColor;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = outfit.primaryColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(S, 32);
    ctx.lineTo(S, 85);
    ctx.lineTo(0, 55);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = outfit.accentColor;
    ctx.fillRect(0, 57, S, 3);
  } else if (outfit.pattern === 'falcon_titanium') {
    ctx.fillStyle = outfit.secondaryColor;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = outfit.armorColor;
    ctx.lineWidth = 2;
    for (let y = 0; y < S; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S * 0.5, y + 9);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    ctx.fillStyle = outfit.accentColor;
    ctx.fillRect(0, 61, S, 4);
  } else if (outfit.pattern === 'ghillie_leaf') {
    ctx.fillStyle = outfit.secondaryColor;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) {
      const x = (i * 31 + 7) % S;
      const y = (i * 49 + 11) % S;
      ctx.fillStyle = i % 3 === 0 ? outfit.primaryColor : i % 3 === 1 ? outfit.armorColor : outfit.accentColor + '88';
      ctx.beginPath();
      ctx.ellipse(x, y, 7 + (i % 6), 3 + (i % 3), (i * 0.7) % Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (outfit.pattern === 'hex_grid') {
    ctx.fillStyle = outfit.secondaryColor;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = outfit.accentColor + '88';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < S; y += 20) {
      for (let x = 0; x < S; x += 24) {
        const ox = (y / 20) % 2 === 0 ? 0 : 12;
        ctx.strokeRect(x + ox, y, 16, 12);
      }
    }
    ctx.fillStyle = outfit.primaryColor + 'bb';
    ctx.fillRect(0, 48, S, 20);
  } else if (outfit.pattern === 'tiger_stripe') {
    ctx.fillStyle = outfit.secondaryColor;
    for (let y = -8; y < S; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S * 0.5, y + 7);
      ctx.lineTo(S, y - 3);
      ctx.lineTo(S, y + 5);
      ctx.lineTo(S * 0.5, y + 14);
      ctx.lineTo(0, y + 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = outfit.accentColor;
    ctx.fillRect(0, 62, S, 3);
  } else if (outfit.pattern === 'digital_urban') {
    for (let i = 0; i < 32; i++) {
      const x = ((i * 5) % 8) * 16;
      const y = ((i * 3) % 8) * 16;
      ctx.fillStyle =
        i % 3 === 0 ? outfit.secondaryColor : i % 3 === 1 ? outfit.armorColor : outfit.accentColor + '66';
      ctx.fillRect(x, y, 16, 16);
    }
  } else if (outfit.pattern === 'ember_circuit') {
    ctx.fillStyle = outfit.secondaryColor;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = outfit.accentColor;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = i * 16 + 6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(42 + (i % 4) * 16, y);
      ctx.lineTo(56 + (i % 4) * 16, y + 5);
      ctx.lineTo(S, y + 5);
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, anisotropy, 1, 1);
}
