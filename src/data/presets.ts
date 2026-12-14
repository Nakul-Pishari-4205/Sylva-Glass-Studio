import type { ExportResolution, SpecimenData, TerrariumPreset } from '../types/terrarium';

export const EXPORT_RESOLUTIONS: ExportResolution[] = [
  { id: 'fhd', label: '1080p HD', width: 1920, height: 1080, ratioLabel: '16:9' },
  { id: 'qhd', label: '1440p QHD', width: 2560, height: 1440, ratioLabel: '16:9' },
  { id: 'uhd', label: '4K UHD', width: 3840, height: 2160, ratioLabel: '16:9' },
  { id: 'ultrawide', label: 'Ultrawide', width: 3440, height: 1440, ratioLabel: '21:9' },
  { id: 'mobile', label: 'Portrait', width: 1080, height: 1920, ratioLabel: '9:16' },
];

export function getCurrentLocalHour(): number {
  const now = new Date();
  return (
    now.getHours() +
    now.getMinutes() / 60 +
    now.getSeconds() / 3600 +
    now.getMilliseconds() / 3600000
  );
}

export const TERRARIUM_PRESETS: TerrariumPreset[] = [
  {
    id: 'emerald-hollow',
    name: 'Emerald Hollow',
    vessel: 'bell-jar',
    atmosphere: {
      timeOfDay: getCurrentLocalHour(),
      mist: 0.42,
      rain: 0.25,
      sunIntensity: 1.15,
      fireflies: 0.45,
      firefliesEnabled: true,
      timeMode: 'live',
    },
    lighting: {
      growLightIntensity: 0.85,
      growLightTint: 'warm-amber',
      backdropMood: 'forest-charcoal',
      exposure: 1.08,
      autoRotate: false,
    },
    specimens: [
      { id: 'dw-1', type: 'driftwood', variant: 0, x: -0.25, z: -0.18, rotationY: 0.55, scale: 1.08, seed: 104 },
      { id: 'st-1', type: 'stone', variant: 0, x: 0.52, z: 0.14, rotationY: 1.1, scale: 1.15, seed: 212 },
      { id: 'st-2', type: 'stone', variant: 1, x: -0.62, z: 0.42, rotationY: -0.8, scale: 0.85, seed: 245 },
      { id: 'st-3', type: 'stone', variant: 2, x: 0.18, z: -0.58, rotationY: 2.3, scale: 0.78, seed: 278 },
      { id: 'fn-1', type: 'fern', variant: 0, x: -0.45, z: -0.35, rotationY: 0.4, scale: 1.1, seed: 301 },
      { id: 'fn-2', type: 'fern', variant: 1, x: 0.35, z: -0.28, rotationY: 2.1, scale: 0.95, seed: 334 },
      { id: 'fn-3', type: 'fern', variant: 2, x: -0.08, z: 0.46, rotationY: -1.2, scale: 0.82, seed: 389 },
      { id: 'ms-1', type: 'moss', variant: 0, x: 0.05, z: 0.12, rotationY: 0.2, scale: 1.18, seed: 411 },
      { id: 'ms-2', type: 'moss', variant: 1, x: -0.42, z: 0.18, rotationY: 1.8, scale: 0.96, seed: 452 },
      { id: 'ms-3', type: 'moss', variant: 2, x: 0.48, z: 0.52, rotationY: -0.6, scale: 0.92, seed: 493 },
      { id: 'ms-4', type: 'moss', variant: 0, x: -0.18, z: -0.62, rotationY: 2.6, scale: 0.88, seed: 519 },
      { id: 'mr-1', type: 'mushroom', variant: 0, x: -0.12, z: 0.02, rotationY: 0.7, scale: 1.05, seed: 540 },
    ],
  },
  {
    id: 'zen-slate',
    name: 'Zen Slate Sanctuary',
    vessel: 'bowl',
    atmosphere: {
      timeOfDay: 16.8,
      mist: 0.55,
      rain: 0.0,
      sunIntensity: 1.25,
      fireflies: 0.3,
      firefliesEnabled: true,
      timeMode: 'cycle',
    },
    lighting: {
      growLightIntensity: 0.65,
      growLightTint: 'botanical-white',
      backdropMood: 'warm-slate',
      exposure: 1.05,
      autoRotate: false,
    },
    specimens: [
      { id: 'st-z1', type: 'stone', variant: 0, x: 0.0, z: -0.15, rotationY: 0.35, scale: 1.32, seed: 601 },
      { id: 'st-z2', type: 'stone', variant: 1, x: -0.58, z: 0.08, rotationY: 1.7, scale: 0.95, seed: 632 },
      { id: 'st-z3', type: 'stone', variant: 2, x: 0.56, z: 0.28, rotationY: -0.9, scale: 0.88, seed: 663 },
      { id: 'dw-z1', type: 'driftwood', variant: 1, x: 0.42, z: -0.34, rotationY: 2.4, scale: 0.95, seed: 704 },
      { id: 'ms-z1', type: 'moss', variant: 1, x: -0.25, z: 0.42, rotationY: 0.5, scale: 1.22, seed: 745 },
      { id: 'ms-z2', type: 'moss', variant: 0, x: 0.32, z: 0.48, rotationY: 1.9, scale: 1.02, seed: 786 },
      { id: 'ms-z3', type: 'moss', variant: 2, x: -0.56, z: -0.36, rotationY: -1.4, scale: 0.94, seed: 817 },
      { id: 'fn-z1', type: 'fern', variant: 2, x: -0.35, z: -0.45, rotationY: 0.8, scale: 0.92, seed: 858 },
    ],
  },
  {
    id: 'misty-wardian',
    name: 'Misty Conservatory',
    vessel: 'wardian',
    atmosphere: {
      timeOfDay: 19.8,
      mist: 0.72,
      rain: 0.62,
      sunIntensity: 0.95,
      fireflies: 0.85,
      firefliesEnabled: true,
      timeMode: 'cycle',
    },
    lighting: {
      growLightIntensity: 1.35,
      growLightTint: 'warm-amber',
      backdropMood: 'midnight',
      exposure: 1.12,
      autoRotate: false,
    },
    specimens: [
      { id: 'dw-m1', type: 'driftwood', variant: 2, x: 0.14, z: -0.05, rotationY: -0.75, scale: 1.18, seed: 912 },
      { id: 'fn-m1', type: 'fern', variant: 0, x: -0.52, z: -0.22, rotationY: 0.3, scale: 1.16, seed: 943 },
      { id: 'fn-m2', type: 'fern', variant: 1, x: 0.48, z: -0.32, rotationY: 2.5, scale: 1.08, seed: 974 },
      { id: 'fn-m3', type: 'fern', variant: 0, x: 0.02, z: 0.45, rotationY: -1.6, scale: 0.96, seed: 1005 },
      { id: 'fn-m4', type: 'fern', variant: 2, x: -0.42, z: 0.36, rotationY: 1.1, scale: 0.85, seed: 1036 },
      { id: 'st-m1', type: 'stone', variant: 0, x: -0.22, z: 0.14, rotationY: 0.9, scale: 1.02, seed: 1067 },
      { id: 'st-m2', type: 'stone', variant: 2, x: 0.48, z: 0.34, rotationY: -0.4, scale: 0.86, seed: 1098 },
      { id: 'ms-m1', type: 'moss', variant: 0, x: 0.22, z: 0.25, rotationY: 1.4, scale: 1.15, seed: 1129 },
      { id: 'ms-m2', type: 'moss', variant: 1, x: -0.55, z: 0.08, rotationY: 0.2, scale: 1.0, seed: 1160 },
      { id: 'ms-m3', type: 'moss', variant: 2, x: 0.05, z: -0.55, rotationY: 2.8, scale: 0.95, seed: 1191 },
      { id: 'mr-m1', type: 'mushroom', variant: 1, x: -0.18, z: 0.32, rotationY: 0.4, scale: 1.15, seed: 1210 },
      { id: 'mr-m2', type: 'mushroom', variant: 1, x: 0.35, z: -0.02, rotationY: 2.1, scale: 0.92, seed: 1245 },
    ],
  },
];

export function generateProceduralGarden(maxRadius = 0.88): SpecimenData[] {
  const now = Date.now();
  const items: SpecimenData[] = [];
  let idx = 0;

  const pushAt = (
    type: SpecimenData['type'],
    variant: number,
    ang: number,
    distFrac: number,
    scale: number,
  ) => {
    const r = distFrac * maxRadius;
    items.push({
      id: `auto-${type}-${now}-${idx++}`,
      type,
      variant,
      x: Math.cos(ang) * r,
      z: Math.sin(ang) * r,
      rotationY: Math.random() * Math.PI * 2,
      scale,
      seed: Math.floor(Math.random() * 9000) + 100,
    });
  };

  // Focal driftwood spire slightly off-center
  pushAt('driftwood', Math.floor(Math.random() * 3), -Math.PI * 0.65 + (Math.random() - 0.5) * 0.6, 0.28, 1.05 + Math.random() * 0.18);

  // 2-3 balanced stones
  const stoneBase = Math.random() * Math.PI * 2;
  for (let s = 0; s < 3; s++) {
    pushAt('stone', s % 3, stoneBase + s * 2.1 + (Math.random() - 0.5) * 0.4, 0.45 + Math.random() * 0.32, 0.78 + Math.random() * 0.38);
  }

  // 3-4 layered ferns around mid-canopy
  const fernBase = Math.random() * Math.PI * 2;
  for (let f = 0; f < 4; f++) {
    pushAt('fern', f % 3, fernBase + f * 1.55 + (Math.random() - 0.5) * 0.35, 0.42 + Math.random() * 0.34, 0.82 + Math.random() * 0.3);
  }

  // 4 foreground/midground moss cushions
  for (let m = 0; m < 4; m++) {
    pushAt('moss', m % 3, (m / 4) * Math.PI * 2 + Math.random() * 0.5, 0.32 + Math.random() * 0.45, 0.86 + Math.random() * 0.34);
  }

  // 1-2 mushroom clusters
  const mushCount = 1 + Math.floor(Math.random() * 2);
  for (let k = 0; k < mushCount; k++) {
    pushAt('mushroom', Math.floor(Math.random() * 3), Math.random() * Math.PI * 2, 0.25 + Math.random() * 0.42, 0.9 + Math.random() * 0.28);
  }

  return items;
}
