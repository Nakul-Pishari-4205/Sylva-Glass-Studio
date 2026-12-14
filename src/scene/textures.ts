import * as THREE from 'three';

export interface ProceduralTextures {
  soilAlbedo: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  mossAlbedo: THREE.CanvasTexture;
  mossBump: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  walnutAlbedo: THREE.CanvasTexture;
  walnutBump: THREE.CanvasTexture;
  fernAlbedo: THREE.CanvasTexture;
  condensationBump: THREE.CanvasTexture;
  contactShadowAlpha: THREE.CanvasTexture;
  mistSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function seededNoise(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeat = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Rich Loam Soil (Albedo + Bump)
  const [soilCanvas, soilCtx] = makeCanvas(512);
  const [soilBumpCanvas, soilBumpCtx] = makeCanvas(512);
  const randSoil = seededNoise(42);
  soilCtx.fillStyle = '#241c15';
  soilCtx.fillRect(0, 0, 512, 512);
  soilBumpCtx.fillStyle = '#707070';
  soilBumpCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = randSoil() * 512;
    const y = randSoil() * 512;
    const r = 1 + randSoil() * 4.5;
    const shade = randSoil();
    if (shade < 0.35) {
      soilCtx.fillStyle = 'rgba(22, 16, 11, 0.55)';
      soilBumpCtx.fillStyle = 'rgba(40, 40, 40, 0.55)';
    } else if (shade < 0.8) {
      soilCtx.fillStyle = 'rgba(54, 41, 29, 0.45)';
      soilBumpCtx.fillStyle = 'rgba(155, 155, 155, 0.45)';
    } else {
      // Tiny perlite / bark flecks
      soilCtx.fillStyle = 'rgba(92, 74, 52, 0.5)';
      soilBumpCtx.fillStyle = 'rgba(220, 220, 220, 0.55)';
    }
    soilCtx.beginPath();
    soilCtx.arc(x, y, r, 0, Math.PI * 2);
    soilCtx.fill();

    soilBumpCtx.beginPath();
    soilBumpCtx.arc(x, y, r, 0, Math.PI * 2);
    soilBumpCtx.fill();
  }

  // 2. Velvet Moss (Albedo + Bump)
  const [mossCanvas, mossCtx] = makeCanvas(512);
  const [mossBumpCanvas, mossBumpCtx] = makeCanvas(512);
  const randMoss = seededNoise(108);
  mossCtx.fillStyle = '#2d4f28';
  mossCtx.fillRect(0, 0, 512, 512);
  mossBumpCtx.fillStyle = '#606060';
  mossBumpCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 9500; i++) {
    const x = randMoss() * 512;
    const y = randMoss() * 512;
    const len = 2 + randMoss() * 5;
    const angle = randMoss() * Math.PI * 2;
    const tint = randMoss();
    mossCtx.strokeStyle =
      tint < 0.3
        ? 'rgba(31, 61, 28, 0.65)'
        : tint < 0.72
          ? 'rgba(72, 114, 48, 0.55)'
          : 'rgba(116, 152, 62, 0.5)';
    mossCtx.lineWidth = 1.4;
    mossCtx.beginPath();
    mossCtx.moveTo(x, y);
    mossCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    mossCtx.stroke();

    const bumpVal = Math.floor(90 + tint * 155);
    mossBumpCtx.fillStyle = `rgba(${bumpVal},${bumpVal},${bumpVal},0.5)`;
    mossBumpCtx.fillRect(x, y, 2, 2);
  }

  // 3. Striated River Slate / Granite Stone
  const [stoneCanvas, stoneCtx] = makeCanvas(512);
  const [stoneBumpCanvas, stoneBumpCtx] = makeCanvas(512);
  const randStone = seededNoise(777);
  const stoneGrad = stoneCtx.createLinearGradient(0, 0, 512, 512);
  stoneGrad.addColorStop(0, '#5a5f5d');
  stoneGrad.addColorStop(0.5, '#6a6f6b');
  stoneGrad.addColorStop(1, '#4c514f');
  stoneCtx.fillStyle = stoneGrad;
  stoneCtx.fillRect(0, 0, 512, 512);
  stoneBumpCtx.fillStyle = '#808080';
  stoneBumpCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 3) {
    const alpha = 0.05 + randStone() * 0.1;
    const dark = randStone() > 0.45;
    stoneCtx.fillStyle = dark ? `rgba(28,32,30,${alpha})` : `rgba(175,180,172,${alpha * 0.8})`;
    stoneCtx.fillRect(0, y + (randStone() - 0.5) * 4, 512, 1 + randStone() * 3);
    stoneBumpCtx.fillStyle = dark ? `rgba(40,40,40,${alpha * 2})` : `rgba(210,210,210,${alpha * 2})`;
    stoneBumpCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 2400; i++) {
    const x = randStone() * 512;
    const y = randStone() * 512;
    const r = 0.8 + randStone() * 2.5;
    const v = randStone() > 0.5 ? 210 : 35;
    stoneCtx.fillStyle = `rgba(${v},${v},${v - 4},0.18)`;
    stoneCtx.beginPath();
    stoneCtx.arc(x, y, r, 0, Math.PI * 2);
    stoneCtx.fill();
  }

  // 4. Gnarled Driftwood Grain
  const [woodCanvas, woodCtx] = makeCanvas(512);
  const [woodBumpCanvas, woodBumpCtx] = makeCanvas(512);
  const randWood = seededNoise(313);
  woodCtx.fillStyle = '#6c5642';
  woodCtx.fillRect(0, 0, 512, 512);
  woodBumpCtx.fillStyle = '#808080';
  woodBumpCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 260; i++) {
    const x = randWood() * 512;
    const w = 1 + randWood() * 4;
    const shade = randWood();
    woodCtx.strokeStyle =
      shade < 0.35
        ? 'rgba(42, 31, 22, 0.55)'
        : shade < 0.75
          ? 'rgba(132, 110, 86, 0.38)'
          : 'rgba(165, 148, 126, 0.32)';
    woodCtx.lineWidth = w;
    woodCtx.beginPath();
    woodCtx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 32) {
      woodCtx.lineTo(x + Math.sin(y * 0.03 + i) * 7, y);
    }
    woodCtx.stroke();

    const bv = Math.floor(40 + shade * 180);
    woodBumpCtx.strokeStyle = `rgba(${bv},${bv},${bv},0.55)`;
    woodBumpCtx.lineWidth = w;
    woodBumpCtx.beginPath();
    woodBumpCtx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 32) {
      woodBumpCtx.lineTo(x + Math.sin(y * 0.03 + i) * 7, y);
    }
    woodBumpCtx.stroke();
  }

  // 5. Turned Walnut Pedestal Wood Grain
  const [walnutCanvas, walnutCtx] = makeCanvas(512);
  const [walnutBumpCanvas, walnutBumpCtx] = makeCanvas(512);
  const randWalnut = seededNoise(909);
  walnutCtx.fillStyle = '#332116';
  walnutCtx.fillRect(0, 0, 512, 512);
  walnutBumpCtx.fillStyle = '#808080';
  walnutBumpCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const t = randWalnut();
    walnutCtx.fillStyle = t < 0.5 ? 'rgba(24, 14, 8, 0.35)' : 'rgba(78, 49, 32, 0.25)';
    walnutCtx.fillRect(0, y, 512, 1 + randWalnut() * 2);
    const bv = Math.floor(110 + t * 40);
    walnutBumpCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    walnutBumpCtx.fillRect(0, y, 512, 2);
  }

  // 6. Veined Fern Leaf Texture
  const [fernCanvas, fernCtx] = makeCanvas(256);
  const fernGrad = fernCtx.createLinearGradient(0, 0, 256, 0);
  fernGrad.addColorStop(0, '#2a5625');
  fernGrad.addColorStop(0.5, '#477d33');
  fernGrad.addColorStop(1, '#639b41');
  fernCtx.fillStyle = fernGrad;
  fernCtx.fillRect(0, 0, 256, 256);
  fernCtx.strokeStyle = 'rgba(130, 178, 84, 0.35)';
  fernCtx.lineWidth = 1.5;
  for (let y = 8; y < 256; y += 14) {
    fernCtx.beginPath();
    fernCtx.moveTo(0, y);
    fernCtx.quadraticCurveTo(128, y - 6, 256, y - 16);
    fernCtx.stroke();
  }

  // 7. Condensation / Micro-Droplet Bump Map for Glass
  const [condCanvas, condCtx] = makeCanvas(512);
  const randCond = seededNoise(555);
  condCtx.fillStyle = '#808080';
  condCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 650; i++) {
    const x = randCond() * 512;
    const y = randCond() * 512;
    const r = 1.2 + randCond() * 4.2;
    const g = condCtx.createRadialGradient(x - r * 0.25, y - r * 0.25, 0, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.65, '#a8a8a8');
    g.addColorStop(1, '#808080');
    condCtx.fillStyle = g;
    condCtx.beginPath();
    condCtx.arc(x, y, r, 0, Math.PI * 2);
    condCtx.fill();
  }

  // 8. Soft Radial Contact Shadow Alpha Map
  const [shadowCanvas, shadowCtx] = makeCanvas(256);
  const shadowGrad = shadowCtx.createRadialGradient(128, 128, 10, 128, 128, 128);
  shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  shadowGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0.42)');
  shadowGrad.addColorStop(0.78, 'rgba(0, 0, 0, 0.12)');
  shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  shadowCtx.fillStyle = shadowGrad;
  shadowCtx.fillRect(0, 0, 256, 256);

  // 9. Soft Mist Puff Sprite Texture
  const [mistCanvas, mistCtx] = makeCanvas(256);
  const mistGrad = mistCtx.createRadialGradient(128, 128, 6, 128, 128, 124);
  mistGrad.addColorStop(0, 'rgba(236, 245, 242, 0.55)');
  mistGrad.addColorStop(0.45, 'rgba(220, 236, 232, 0.25)');
  mistGrad.addColorStop(0.8, 'rgba(208, 226, 224, 0.06)');
  mistGrad.addColorStop(1, 'rgba(208, 226, 224, 0.0)');
  mistCtx.fillStyle = mistGrad;
  mistCtx.fillRect(0, 0, 256, 256);

  const soilAlbedo = finalizeTexture(soilCanvas, true, aniso, 2);
  const soilBump = finalizeTexture(soilBumpCanvas, false, aniso, 2);
  const mossAlbedo = finalizeTexture(mossCanvas, true, aniso, 2);
  const mossBump = finalizeTexture(mossBumpCanvas, false, aniso, 2);
  const stoneAlbedo = finalizeTexture(stoneCanvas, true, aniso, 1);
  const stoneBump = finalizeTexture(stoneBumpCanvas, false, aniso, 1);
  const woodAlbedo = finalizeTexture(woodCanvas, true, aniso, 2);
  const woodBump = finalizeTexture(woodBumpCanvas, false, aniso, 2);
  const walnutAlbedo = finalizeTexture(walnutCanvas, true, aniso, 2);
  const walnutBump = finalizeTexture(walnutBumpCanvas, false, aniso, 2);
  const fernAlbedo = finalizeTexture(fernCanvas, true, aniso, 1);
  const condensationBump = finalizeTexture(condCanvas, false, aniso, 3);

  const contactShadowAlpha = new THREE.CanvasTexture(shadowCanvas);
  contactShadowAlpha.colorSpace = THREE.NoColorSpace;
  contactShadowAlpha.needsUpdate = true;

  const mistSprite = new THREE.CanvasTexture(mistCanvas);
  mistSprite.colorSpace = THREE.SRGBColorSpace;
  mistSprite.needsUpdate = true;

  return {
    soilAlbedo,
    soilBump,
    mossAlbedo,
    mossBump,
    stoneAlbedo,
    stoneBump,
    woodAlbedo,
    woodBump,
    walnutAlbedo,
    walnutBump,
    fernAlbedo,
    condensationBump,
    contactShadowAlpha,
    mistSprite,
    dispose: () => {
      soilAlbedo.dispose();
      soilBump.dispose();
      mossAlbedo.dispose();
      mossBump.dispose();
      stoneAlbedo.dispose();
      stoneBump.dispose();
      woodAlbedo.dispose();
      woodBump.dispose();
      walnutAlbedo.dispose();
      walnutBump.dispose();
      fernAlbedo.dispose();
      condensationBump.dispose();
      contactShadowAlpha.dispose();
      mistSprite.dispose();
    },
  };
}
