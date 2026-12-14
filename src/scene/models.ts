import * as THREE from 'three';
import type { SpecimenData, SpecimenType } from '../types/terrarium';
import type { ProceduralTextures } from './textures';

interface SwayTarget {
  obj: THREE.Object3D;
  phase: number;
  baseRotX: number;
  baseRotZ: number;
}

interface GrowthHooks {
  type: SpecimenType;
  fernCrown?: THREE.Object3D[];
  fernFronds?: Array<{
    pivot: THREE.Object3D;
    swayTarget: SwayTarget;
    targetScale: number;
    targetRotX: number;
    startWeek: number;
    span: number;
  }>;
  fernFiddleheads?: Array<{
    mesh: THREE.Object3D;
    startWeek: number;
  }>;
  mossLobes?: Array<{
    mesh: THREE.Object3D;
    startWeek: number;
    span: number;
  }>;
  mossSprouts?: Array<{
    pivot: THREE.Object3D;
    targetScale: number;
    startWeek: number;
    span: number;
  }>;
  mossStalks?: Array<{
    pivot: THREE.Object3D;
    startWeek: number;
    span: number;
  }>;
  mushroomBed?: THREE.Object3D;
  mushrooms?: Array<{
    stem: THREE.Object3D;
    cap: THREE.Object3D;
    capTargetScale: number;
    startWeek: number;
    span: number;
  }>;
  colonizerPatches?: Array<{
    mesh: THREE.Object3D;
    targetScale: THREE.Vector3;
    startWeek: number;
    span: number;
  }>;
}

export function updateSpecimenGrowth(group: THREE.Group, growth01: number): void {
  const hooks = group.userData.growthHooks as GrowthHooks | undefined;
  if (!hooks) return;
  const g = THREE.MathUtils.clamp(growth01, 0, 1);

  if (hooks.fernCrown) {
    const crownS = 0.55 + THREE.MathUtils.smoothstep(g, 0, 0.35) * 0.45;
    for (const c of hooks.fernCrown) {
      c.scale.setScalar(crownS);
    }
  }

  if (hooks.fernFronds) {
    for (const f of hooks.fernFronds) {
      const t = THREE.MathUtils.clamp((g - f.startWeek) / f.span, 0, 1);
      const eased = 1 - Math.pow(1 - t, 2.2);
      const s = Math.max(0.001, f.targetScale * eased);
      f.pivot.visible = t > 0.005;
      f.pivot.scale.setScalar(s);
      // Fronds begin tightly upright (-0.42 rad) and arch gracefully outward as they mature
      const unfurlRot = THREE.MathUtils.lerp(-0.42, f.targetRotX, eased);
      f.swayTarget.baseRotX = unfurlRot;
      if (g >= 0.999) {
        f.pivot.rotation.x = f.targetRotX;
      }
    }
  }

  if (hooks.fernFiddleheads) {
    for (const fh of hooks.fernFiddleheads) {
      const emerge = THREE.MathUtils.smoothstep(g, fh.startWeek, fh.startWeek + 0.24);
      // Fiddleheads plump up during Weeks 1-5 and remain tucked gracefully beneath mature fronds
      const bump = Math.sin(THREE.MathUtils.clamp((g - fh.startWeek) / 0.55, 0, 1) * Math.PI) * 0.28;
      const s = Math.max(0.05, emerge * (1.0 + bump));
      fh.mesh.scale.setScalar(s);
    }
  }

  if (hooks.mossLobes) {
    for (const l of hooks.mossLobes) {
      const t = THREE.MathUtils.clamp((g - l.startWeek) / l.span, 0, 1);
      const eased = 1 - Math.pow(1 - t, 2.0);
      const baseMin = l.startWeek === 0 ? 0.38 : 0.001;
      const spreadXZ = THREE.MathUtils.lerp(baseMin, 1.0, eased);
      const heightY = THREE.MathUtils.lerp(baseMin * 0.85, 1.0, Math.pow(eased, 1.15));
      l.mesh.visible = spreadXZ > 0.01;
      l.mesh.scale.set(spreadXZ, heightY, spreadXZ);
    }
  }

  if (hooks.mossSprouts) {
    for (const sp of hooks.mossSprouts) {
      const t = THREE.MathUtils.clamp((g - sp.startWeek) / sp.span, 0, 1);
      const eased = 1 - Math.pow(1 - t, 2.4);
      sp.pivot.visible = t > 0.005;
      sp.pivot.scale.setScalar(Math.max(0.001, sp.targetScale * eased));
    }
  }

  if (hooks.mossStalks) {
    for (const st of hooks.mossStalks) {
      const t = THREE.MathUtils.clamp((g - st.startWeek) / st.span, 0, 1);
      const eased = 1 - Math.pow(1 - t, 2.0);
      st.pivot.visible = t > 0.005;
      st.pivot.scale.set(
        Math.max(0.001, 0.55 + eased * 0.45),
        Math.max(0.001, eased),
        Math.max(0.001, 0.55 + eased * 0.45),
      );
    }
  }

  if (hooks.mushroomBed) {
    const bs = 0.48 + THREE.MathUtils.smoothstep(g, 0, 0.38) * 0.52;
    hooks.mushroomBed.scale.setScalar(bs);
  }

  if (hooks.mushrooms) {
    for (const m of hooks.mushrooms) {
      const t = THREE.MathUtils.clamp((g - m.startWeek) / m.span, 0, 1);
      const stemEased = 1 - Math.pow(1 - t, 2.0);
      const capEased = THREE.MathUtils.smoothstep(t, 0.18, 1.0);
      m.stem.visible = t > 0.005;
      m.cap.visible = t > 0.02;
      m.stem.scale.set(0.5 + stemEased * 0.5, Math.max(0.001, stemEased), 0.5 + stemEased * 0.5);
      m.cap.scale.setScalar(Math.max(0.001, m.capTargetScale * (0.18 + capEased * 0.82)));
    }
  }

  if (hooks.colonizerPatches) {
    for (const cp of hooks.colonizerPatches) {
      const t = THREE.MathUtils.clamp((g - cp.startWeek) / cp.span, 0, 1);
      const eased = 1 - Math.pow(1 - t, 2.1);
      cp.mesh.visible = t > 0.005;
      cp.mesh.scale.set(
        Math.max(0.001, cp.targetScale.x * eased),
        Math.max(0.001, cp.targetScale.y * eased),
        Math.max(0.001, cp.targetScale.z * eased),
      );
    }
  }
}

function makeRng(seed: number): () => number {
  let s = (seed % 2147483647) || 1;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface SpecimenMaterials {
  crownMat: THREE.MeshStandardMaterial;
  stemMat: THREE.MeshStandardMaterial;
  frondMatA: THREE.MeshPhysicalMaterial;
  frondMatB: THREE.MeshPhysicalMaterial;
  fiddleheadMat: THREE.MeshStandardMaterial;
  mossMatA: THREE.MeshStandardMaterial;
  mossMatB: THREE.MeshStandardMaterial;
  sporeStalkMat: THREE.MeshStandardMaterial;
  sporeCapMat: THREE.MeshStandardMaterial;
  stoneMatA: THREE.MeshStandardMaterial;
  stoneMatB: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  woodInnerMat: THREE.MeshStandardMaterial;
  lichenMat: THREE.MeshStandardMaterial;
  mushroomStemMat: THREE.MeshStandardMaterial;
  mushroomCapAmberMat: THREE.MeshStandardMaterial;
  mushroomCapBiolumMat: THREE.MeshStandardMaterial;
  mushroomCapRussetMat: THREE.MeshStandardMaterial;
  setWetness: (wetness: number) => void;
  setNightGlow: (nightFactor: number) => void;
  dispose: () => void;
}

export function createSpecimenMaterials(textures: ProceduralTextures): SpecimenMaterials {
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x35261a,
    roughness: 0.92,
    metalness: 0.0,
    bumpMap: textures.soilBump,
    bumpScale: 0.015,
  });

  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x2f4d24,
    roughness: 0.62,
    metalness: 0.02,
  });

  const frondMatA = new THREE.MeshPhysicalMaterial({
    color: 0x457d35,
    map: textures.fernAlbedo,
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.35,
    side: THREE.DoubleSide,
  });

  const frondMatB = new THREE.MeshPhysicalMaterial({
    color: 0x5c9640,
    map: textures.fernAlbedo,
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.3,
    side: THREE.DoubleSide,
  });

  const fiddleheadMat = new THREE.MeshStandardMaterial({
    color: 0x82b84c,
    roughness: 0.44,
    metalness: 0.0,
  });

  const mossMatA = new THREE.MeshStandardMaterial({
    color: 0x487a38,
    map: textures.mossAlbedo,
    bumpMap: textures.mossBump,
    bumpScale: 0.03,
    roughness: 0.94,
    metalness: 0.0,
  });

  const mossMatB = new THREE.MeshStandardMaterial({
    color: 0x629642,
    map: textures.mossAlbedo,
    bumpMap: textures.mossBump,
    bumpScale: 0.028,
    roughness: 0.9,
    metalness: 0.0,
  });

  const sporeStalkMat = new THREE.MeshStandardMaterial({
    color: 0x7c6a3e,
    roughness: 0.55,
    metalness: 0.05,
  });

  const sporeCapMat = new THREE.MeshStandardMaterial({
    color: 0xc29b44,
    roughness: 0.38,
    metalness: 0.08,
  });

  const stoneMatA = new THREE.MeshStandardMaterial({
    color: 0x6b706e,
    map: textures.stoneAlbedo,
    bumpMap: textures.stoneBump,
    bumpScale: 0.025,
    roughness: 0.82,
    metalness: 0.06,
  });

  const stoneMatB = new THREE.MeshStandardMaterial({
    color: 0x4e5454,
    map: textures.stoneAlbedo,
    bumpMap: textures.stoneBump,
    bumpScale: 0.02,
    roughness: 0.72,
    metalness: 0.08,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7b634d,
    map: textures.woodAlbedo,
    bumpMap: textures.woodBump,
    bumpScale: 0.032,
    roughness: 0.88,
    metalness: 0.02,
  });

  const woodInnerMat = new THREE.MeshStandardMaterial({
    color: 0x564334,
    map: textures.woodAlbedo,
    bumpMap: textures.woodBump,
    bumpScale: 0.02,
    roughness: 0.78,
    metalness: 0.02,
  });

  const lichenMat = new THREE.MeshStandardMaterial({
    color: 0x9fb397,
    roughness: 0.66,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const mushroomStemMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd0,
    roughness: 0.65,
    metalness: 0.0,
  });

  const mushroomCapAmberMat = new THREE.MeshPhysicalMaterial({
    color: 0xd99648,
    roughness: 0.42,
    metalness: 0.0,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
    side: THREE.DoubleSide,
  });

  const mushroomCapBiolumMat = new THREE.MeshPhysicalMaterial({
    color: 0xa4e8dc,
    emissive: new THREE.Color(0x52d6bf),
    emissiveIntensity: 0.35,
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.35,
    side: THREE.DoubleSide,
  });

  const mushroomCapRussetMat = new THREE.MeshPhysicalMaterial({
    color: 0xa84f34,
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.2,
    side: THREE.DoubleSide,
  });

  const setWetness = (wetness: number) => {
    const w = THREE.MathUtils.clamp(wetness, 0, 1);
    frondMatA.clearcoat = 0.08 + w * 0.75;
    frondMatA.clearcoatRoughness = 0.35 - w * 0.25;
    frondMatB.clearcoat = 0.12 + w * 0.75;
    frondMatB.clearcoatRoughness = 0.3 - w * 0.22;
    stoneMatA.roughness = 0.82 - w * 0.45;
    stoneMatB.roughness = 0.72 - w * 0.4;
    woodMat.roughness = 0.88 - w * 0.34;
    mossMatA.roughness = 0.94 - w * 0.22;
    mushroomCapAmberMat.clearcoat = 0.25 + w * 0.65;
    mushroomCapRussetMat.clearcoat = 0.2 + w * 0.65;
  };

  const setNightGlow = (nightFactor: number) => {
    const n = THREE.MathUtils.clamp(nightFactor, 0, 1);
    mushroomCapBiolumMat.emissiveIntensity = 0.2 + n * 1.45;
  };

  return {
    crownMat,
    stemMat,
    frondMatA,
    frondMatB,
    fiddleheadMat,
    mossMatA,
    mossMatB,
    sporeStalkMat,
    sporeCapMat,
    stoneMatA,
    stoneMatB,
    woodMat,
    woodInnerMat,
    lichenMat,
    mushroomStemMat,
    mushroomCapAmberMat,
    mushroomCapBiolumMat,
    mushroomCapRussetMat,
    setWetness,
    setNightGlow,
    dispose: () => {
      crownMat.dispose();
      stemMat.dispose();
      frondMatA.dispose();
      frondMatB.dispose();
      fiddleheadMat.dispose();
      mossMatA.dispose();
      mossMatB.dispose();
      sporeStalkMat.dispose();
      sporeCapMat.dispose();
      stoneMatA.dispose();
      stoneMatB.dispose();
      woodMat.dispose();
      woodInnerMat.dispose();
      lichenMat.dispose();
      mushroomStemMat.dispose();
      mushroomCapAmberMat.dispose();
      mushroomCapBiolumMat.dispose();
      mushroomCapRussetMat.dispose();
    },
  };
}

function createPinnaShape(length: number, width: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(width * 0.65, length * 0.2, width * 0.55, length * 0.72, 0, length);
  s.bezierCurveTo(-width * 0.55, length * 0.72, -width * 0.65, length * 0.2, 0, 0);
  return s;
}

function createCurvedBladeGeometry(length: number, width: number, archDrop: number): THREE.BufferGeometry {
  const segsL = 12;
  const segsW = 4;
  const geo = new THREE.PlaneGeometry(width, length, segsW, segsL);
  geo.translate(0, length / 2, 0);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / length, 0, 1);
    // Taper width near base & tip
    const taper = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const newX = x * (0.18 + taper * 0.95);
    // V-fold midrib crease + graceful arch outward
    const crease = Math.abs(x / (width * 0.5)) * 0.015;
    const archZ = Math.pow(t, 1.5) * length * 0.42;
    const dropY = y - Math.pow(t, 2.2) * archDrop;
    pos.setXYZ(i, newX, dropY, archZ + crease);
  }
  geo.computeVertexNormals();
  return geo;
}

function createFernGroup(
  variant: number,
  seed: number,
  mats: SpecimenMaterials,
): THREE.Group {
  const rng = makeRng(seed);
  const group = new THREE.Group();
  const swayTargets: SwayTarget[] = [];
  const fernFronds: NonNullable<GrowthHooks['fernFronds']> = [];
  const fernFiddleheads: NonNullable<GrowthHooks['fernFiddleheads']> = [];

  // 1. Fibrous Root Crown (primary anchor at bottom-center)
  const crownGeo = new THREE.SphereGeometry(0.065, 12, 8);
  crownGeo.scale(1.1, 0.65, 1.1);
  crownGeo.translate(0, 0.025, 0);
  const crownMesh = new THREE.Mesh(crownGeo, mats.crownMat);
  crownMesh.castShadow = true;
  crownMesh.receiveShadow = true;
  group.add(crownMesh);

  // Small moss tuft collar around rhizome
  const collarGeo = new THREE.SphereGeometry(0.085, 10, 8);
  collarGeo.scale(1, 0.36, 1);
  collarGeo.translate(0, 0.015, 0);
  const collarMesh = new THREE.Mesh(collarGeo, mats.mossMatA);
  collarMesh.receiveShadow = true;
  group.add(collarMesh);

  const frondCount = variant === 1 ? 8 : variant === 2 ? 5 : 7;
  const maxHeight = variant === 1 ? 0.44 : variant === 2 ? 0.36 : 0.54;

  // Shared pinna leaflet geometry for compound fronds
  const pinnaShape = createPinnaShape(0.085, 0.026);
  const pinnaGeo = new THREE.ShapeGeometry(pinnaShape, 5);
  pinnaGeo.rotateX(Math.PI * 0.42);

  const bladeGeo = createCurvedBladeGeometry(maxHeight * 0.85, 0.095, 0.09);

  for (let i = 0; i < frondCount; i++) {
    const frondPivot = new THREE.Group();
    const angle = (i / frondCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const tiltOut = 0.28 + rng() * 0.35;
    const scaleF = 0.78 + rng() * 0.42;

    frondPivot.rotation.y = angle;
    frondPivot.rotation.x = tiltOut;
    frondPivot.scale.setScalar(scaleF);
    frondPivot.position.y = 0.02;

    if (variant === 2) {
      // Hart's-tongue broad ribbon fronds with wavy edges
      const blade = new THREE.Mesh(bladeGeo, i % 2 === 0 ? mats.frondMatA : mats.frondMatB);
      blade.castShadow = true;
      blade.receiveShadow = true;
      frondPivot.add(blade);
    } else {
      // Compound rachis stem + paired pinnae
      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, maxHeight * 0.48, maxHeight * 0.14),
        new THREE.Vector3(0, maxHeight * 0.82, maxHeight * 0.42),
        new THREE.Vector3(0, maxHeight * 0.74, maxHeight * 0.68),
      ]);
      const stemGeo = new THREE.TubeGeometry(stemCurve, 12, 0.0065, 5, false);
      const stemMesh = new THREE.Mesh(stemGeo, mats.stemMat);
      stemMesh.castShadow = true;
      frondPivot.add(stemMesh);

      const pairs = variant === 1 ? 9 : 8;
      for (let p = 1; p <= pairs; p++) {
        const t = p / (pairs + 1);
        const pt = stemCurve.getPoint(t);
        const tangent = stemCurve.getTangent(t);
        const leafletScale = Math.sin(Math.pow(t, 0.65) * Math.PI) * (variant === 1 ? 0.72 : 1.0);
        const mat = p % 2 === 0 ? mats.frondMatA : mats.frondMatB;

        for (const side of [-1, 1]) {
          const leaf = new THREE.Mesh(pinnaGeo, mat);
          leaf.position.copy(pt);
          leaf.rotation.set(
            -Math.atan2(tangent.y, tangent.z) * 0.35 + 0.25,
            side * (Math.PI * 0.44 - t * 0.2),
            side * -0.18,
          );
          leaf.scale.set(leafletScale, leafletScale, leafletScale);
          leaf.castShadow = true;
          leaf.receiveShadow = true;
          frondPivot.add(leaf);
        }
      }

      // Terminal tip leaflet
      const tipPt = stemCurve.getPoint(0.98);
      const tipLeaf = new THREE.Mesh(pinnaGeo, mats.frondMatB);
      tipLeaf.position.copy(tipPt);
      tipLeaf.rotation.x = 0.65;
      tipLeaf.scale.setScalar(0.55);
      frondPivot.add(tipLeaf);
    }

    const swayTarget: SwayTarget = {
      obj: frondPivot,
      phase: rng() * Math.PI * 2,
      baseRotX: tiltOut,
      baseRotZ: frondPivot.rotation.z,
    };
    swayTargets.push(swayTarget);
    fernFronds.push({
      pivot: frondPivot,
      swayTarget,
      targetScale: scaleF,
      targetRotX: tiltOut,
      startWeek: 0.03 + (i / frondCount) * 0.48,
      span: 0.34,
    });
    group.add(frondPivot);
  }

  // 2. Coiled Fiddlehead Shoots at center
  for (let f = 0; f < 3; f++) {
    const spiralPts: THREE.Vector3[] = [];
    const h = 0.13 + f * 0.035;
    for (let s = 0; s <= 18; s++) {
      const t = s / 18;
      if (t < 0.55) {
        spiralPts.push(new THREE.Vector3(0, t * h * 1.4, t * 0.02));
      } else {
        const st = (t - 0.55) / 0.45;
        const a = st * Math.PI * 2.1;
        const r = 0.024 * (1 - st * 0.62);
        spiralPts.push(
          new THREE.Vector3(
            0,
            h * 0.78 + Math.sin(a) * r,
            0.012 + Math.cos(a) * r,
          ),
        );
      }
    }
    const fhCurve = new THREE.CatmullRomCurve3(spiralPts);
    const fhGeo = new THREE.TubeGeometry(fhCurve, 18, 0.006, 5, false);
    const fhMesh = new THREE.Mesh(fhGeo, mats.fiddleheadMat);
    fhMesh.rotation.y = f * 2.1 + rng();
    fhMesh.castShadow = true;
    group.add(fhMesh);
    fernFiddleheads.push({
      mesh: fhMesh,
      startWeek: f * 0.08,
    });
  }

  group.userData.swayTargets = swayTargets;
  group.userData.growthHooks = {
    type: 'fern',
    fernCrown: [crownMesh, collarMesh],
    fernFronds,
    fernFiddleheads,
  } satisfies GrowthHooks;
  return group;
}

function displaceMoundGeometry(geo: THREE.BufferGeometry, seed: number, amp = 0.14): void {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y <= 0.002) {
      pos.setY(i, 0);
      continue;
    }
    const n =
      Math.sin(x * 16 + seed) * Math.cos(z * 14 - seed * 0.7) * amp +
      Math.sin((x + z) * 24 + seed * 1.9) * (amp * 0.45);
    pos.setXYZ(i, x * (1 + n * 0.35), Math.max(0.004, y * (1 + n)), z * (1 + n * 0.35));
  }
  geo.computeVertexNormals();
}

function createMossGroup(
  variant: number,
  seed: number,
  mats: SpecimenMaterials,
): THREE.Group {
  const rng = makeRng(seed);
  const group = new THREE.Group();
  const swayTargets: SwayTarget[] = [];
  const mossLobes: NonNullable<GrowthHooks['mossLobes']> = [];
  const mossSprouts: NonNullable<GrowthHooks['mossSprouts']> = [];
  const mossStalks: NonNullable<GrowthHooks['mossStalks']> = [];

  const lobeCount = variant === 1 ? 5 : 4;
  for (let i = 0; i < lobeCount; i++) {
    const r = i === 0 ? 0.17 : 0.09 + rng() * 0.06;
    const h = i === 0 ? 0.095 : 0.055 + rng() * 0.035;
    const lobeGeo = new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    lobeGeo.scale(1.0 + (rng() - 0.5) * 0.25, h / r, 1.0 + (rng() - 0.5) * 0.25);
    displaceMoundGeometry(lobeGeo, seed + i * 31, 0.16);

    const lobe = new THREE.Mesh(lobeGeo, i % 2 === 0 ? mats.mossMatA : mats.mossMatB);
    if (i > 0) {
      const ang = (i / (lobeCount - 1)) * Math.PI * 2 + rng() * 0.5;
      const dist = 0.09 + rng() * 0.07;
      lobe.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
    }
    lobe.castShadow = true;
    lobe.receiveShadow = true;
    group.add(lobe);
    mossLobes.push({
      mesh: lobe,
      startWeek: i === 0 ? 0 : 0.1 + ((i - 1) / Math.max(1, lobeCount - 1)) * 0.26,
      span: 0.36,
    });
  }

  // Tender fresh green moss sprout shoots emerging around cushion margins
  const sproutBladeGeo = new THREE.ConeGeometry(0.0085, 0.048, 5);
  sproutBladeGeo.translate(0, 0.024, 0);
  const sproutCount = variant === 1 ? 10 : 8;
  for (let sp = 0; sp < sproutCount; sp++) {
    const ang = (sp / sproutCount) * Math.PI * 2 + rng() * 0.45;
    const rad = 0.06 + rng() * 0.12;
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;

    const sproutPivot = new THREE.Group();
    sproutPivot.position.set(sx, 0.035 + (1 - rad / 0.2) * 0.035, sz);

    const bladeCount = 2 + (sp % 2);
    for (let b = 0; b < bladeCount; b++) {
      const blade = new THREE.Mesh(
        sproutBladeGeo,
        b === 0 ? mats.fiddleheadMat : mats.mossMatB,
      );
      blade.rotation.set(
        (rng() - 0.5) * 0.55 + 0.18,
        (b / bladeCount) * Math.PI * 2 + rng(),
        (rng() - 0.5) * 0.45,
      );
      blade.scale.setScalar(0.7 + rng() * 0.5);
      sproutPivot.add(blade);
    }

    const spScale = 0.85 + rng() * 0.35;
    sproutPivot.scale.setScalar(spScale);
    swayTargets.push({
      obj: sproutPivot,
      phase: rng() * Math.PI * 2,
      baseRotX: 0,
      baseRotZ: 0,
    });
    mossSprouts.push({
      pivot: sproutPivot,
      targetScale: spScale,
      startWeek: 0.18 + (sp / sproutCount) * 0.46,
      span: 0.28,
    });
    group.add(sproutPivot);
  }

  // Delicate upright sporophyte stalks & capsule heads
  const stalkCount = variant === 2 ? 7 : 4;
  const capPoints = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.006, 0.004),
    new THREE.Vector2(0.0075, 0.012),
    new THREE.Vector2(0.003, 0.02),
    new THREE.Vector2(0, 0.023),
  ];
  const capGeo = new THREE.LatheGeometry(capPoints, 8);

  for (let s = 0; s < stalkCount; s++) {
    const ang = rng() * Math.PI * 2;
    const rad = rng() * 0.13;
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    const sh = 0.08 + rng() * 0.07;

    const stalkPivot = new THREE.Group();
    stalkPivot.position.set(sx, 0.055, sz);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3((rng() - 0.5) * 0.015, sh * 0.6, (rng() - 0.5) * 0.015),
      new THREE.Vector3(0.012, sh, 0.008),
    ]);
    const stalkGeo = new THREE.TubeGeometry(curve, 6, 0.0022, 4, false);
    const stalk = new THREE.Mesh(stalkGeo, mats.sporeStalkMat);
    stalkPivot.add(stalk);

    const cap = new THREE.Mesh(capGeo, mats.sporeCapMat);
    const tip = curve.getPoint(1);
    cap.position.copy(tip);
    cap.rotation.set(0.55, rng() * Math.PI, 0.3);
    stalkPivot.add(cap);

    swayTargets.push({
      obj: stalkPivot,
      phase: rng() * Math.PI * 2,
      baseRotX: 0,
      baseRotZ: 0,
    });
    mossStalks.push({
      pivot: stalkPivot,
      startWeek: 0.42 + (s / stalkCount) * 0.32,
      span: 0.28,
    });
    group.add(stalkPivot);
  }

  group.userData.swayTargets = swayTargets;
  group.userData.growthHooks = {
    type: 'moss',
    mossLobes,
    mossSprouts,
    mossStalks,
  } satisfies GrowthHooks;
  return group;
}

function buildSculptedStoneGeometry(
  radius: number,
  seed: number,
  flatness: number,
  faceted: boolean,
): THREE.BufferGeometry {
  const detail = faceted ? 1 : 2;
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 7.5 + seed) * Math.cos(y * 6.2 - seed * 0.5) * Math.sin(z * 8.1 + seed * 1.3);
    const n2 = Math.cos((x + z) * 14 - seed) * 0.08;
    const disp = 1 + n1 * 0.24 + n2;
    let ny = y * flatness * disp + radius * flatness * 0.72;
    // Flatten underside firmly so stone rests cleanly on soil
    if (ny < 0) ny *= 0.12;
    pos.setXYZ(i, x * disp, ny, z * disp);
  }
  geo.computeVertexNormals();
  return geo;
}

function createStoneGroup(
  variant: number,
  seed: number,
  mats: SpecimenMaterials,
): THREE.Group {
  const rng = makeRng(seed);
  const group = new THREE.Group();

  // 1. Primary sculpted boulder
  const mainRadius = variant === 0 ? 0.18 : variant === 1 ? 0.15 : 0.16;
  const flatness = variant === 0 ? 0.78 : variant === 1 ? 0.52 : 1.05;
  const mainGeo = buildSculptedStoneGeometry(mainRadius, seed, flatness, variant !== 1);
  const mainMesh = new THREE.Mesh(mainGeo, variant === 2 ? mats.stoneMatB : mats.stoneMatA);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);

  // 2. Companion pebbles / slate chips nested around base
  const chipCount = 3;
  for (let c = 0; c < chipCount; c++) {
    const ang = (c / chipCount) * Math.PI * 2 + rng() * 0.9;
    const dist = mainRadius * (0.72 + rng() * 0.35);
    const cr = mainRadius * (0.32 + rng() * 0.18);
    const chipGeo = buildSculptedStoneGeometry(cr, seed + c * 47, 0.58 + rng() * 0.3, c % 2 === 0);
    const chip = new THREE.Mesh(chipGeo, c % 2 === 0 ? mats.stoneMatB : mats.stoneMatA);
    chip.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
    chip.rotation.y = rng() * Math.PI * 2;
    chip.castShadow = true;
    chip.receiveShadow = true;
    group.add(chip);
  }

  // 3. Clinging moss patch on shoulder
  const mossCapGeo = new THREE.SphereGeometry(mainRadius * 0.52, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45);
  mossCapGeo.scale(1.1, 0.35, 0.9);
  const mossCap = new THREE.Mesh(mossCapGeo, mats.mossMatA);
  mossCap.position.set(mainRadius * 0.18, mainRadius * flatness * 1.18, -mainRadius * 0.12);
  mossCap.rotation.set(0.2, rng(), -0.25);
  mossCap.receiveShadow = true;
  group.add(mossCap);

  group.userData.growthHooks = {
    type: 'stone',
    colonizerPatches: [
      {
        mesh: mossCap,
        targetScale: new THREE.Vector3(1, 1, 1),
        startWeek: 0.22,
        span: 0.52,
      },
    ],
  } satisfies GrowthHooks;
  return group;
}

function createTaperedTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 8,
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      // Slight organic fluting along driftwood grain
      const flute = 1 + Math.sin(v * 3 + t * 5) * 0.1;
      const px = center.x + r * flute * (cos * N.x + sin * B.x);
      const py = center.y + r * flute * (cos * N.y + sin * B.y);
      const pz = center.z + r * flute * (cos * N.z + sin * B.z);
      pos.setXYZ(idx, px, py, pz);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createDriftwoodGroup(
  variant: number,
  seed: number,
  mats: SpecimenMaterials,
): THREE.Group {
  const rng = makeRng(seed);
  const group = new THREE.Group();

  // 1. Primary sweeping trunk anchored at bottom-center
  const mainPts =
    variant === 1
      ? [
          new THREE.Vector3(-0.18, 0.0, 0.05),
          new THREE.Vector3(-0.04, 0.14, 0.02),
          new THREE.Vector3(0.14, 0.22, -0.04),
          new THREE.Vector3(0.32, 0.16, 0.06),
        ]
      : variant === 2
        ? [
            new THREE.Vector3(-0.12, 0.0, -0.06),
            new THREE.Vector3(-0.02, 0.19, 0.04),
            new THREE.Vector3(0.08, 0.42, 0.08),
            new THREE.Vector3(0.2, 0.62, -0.02),
          ]
        : [
            new THREE.Vector3(-0.14, 0.0, 0.08),
            new THREE.Vector3(0.0, 0.18, 0.02),
            new THREE.Vector3(0.12, 0.38, -0.08),
            new THREE.Vector3(0.06, 0.56, -0.14),
          ];

  const mainCurve = new THREE.CatmullRomCurve3(mainPts);
  const mainGeo = createTaperedTube(mainCurve, 22, 0.062, 0.014, 9);
  const mainMesh = new THREE.Mesh(mainGeo, mats.woodMat);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);

  // 2. Anchoring root toes
  for (let r = 0; r < 2; r++) {
    const startPt = mainCurve.getPoint(0.12 + r * 0.08);
    const dir = r === 0 ? -1 : 1;
    const rootCurve = new THREE.CatmullRomCurve3([
      startPt,
      new THREE.Vector3(startPt.x + dir * 0.09, 0.04, startPt.z + (r === 0 ? 0.1 : -0.11)),
      new THREE.Vector3(startPt.x + dir * 0.16, 0.0, startPt.z + (r === 0 ? 0.16 : -0.17)),
    ]);
    const rootGeo = createTaperedTube(rootCurve, 10, 0.032, 0.008, 7);
    const rootMesh = new THREE.Mesh(rootGeo, mats.woodInnerMat);
    rootMesh.castShadow = true;
    rootMesh.receiveShadow = true;
    group.add(rootMesh);
  }

  // 3. Forked secondary branch
  const forkStart = mainCurve.getPoint(0.48);
  const forkCurve = new THREE.CatmullRomCurve3([
    forkStart,
    new THREE.Vector3(forkStart.x - 0.11, forkStart.y + 0.14, forkStart.z + 0.1),
    new THREE.Vector3(forkStart.x - 0.18, forkStart.y + 0.26, forkStart.z + 0.15),
  ]);
  const forkGeo = createTaperedTube(forkCurve, 12, 0.028, 0.007, 7);
  const forkMesh = new THREE.Mesh(forkGeo, mats.woodMat);
  forkMesh.castShadow = true;
  forkMesh.receiveShadow = true;
  group.add(forkMesh);

  // 4. Scalloped shelf-lichen / bracket fungi accents
  const shelfShape = new THREE.Shape();
  shelfShape.absarc(0, 0, 0.032, 0, Math.PI, false);
  const shelfGeo = new THREE.ExtrudeGeometry(shelfShape, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  shelfGeo.rotateX(Math.PI / 2);

  const colonizerPatches: NonNullable<GrowthHooks['colonizerPatches']> = [];
  for (let l = 0; l < 3; l++) {
    const t = 0.28 + l * 0.14;
    const pt = mainCurve.getPoint(t);
    const lichen = new THREE.Mesh(shelfGeo, mats.lichenMat);
    lichen.position.set(pt.x + 0.025, pt.y, pt.z + (l % 2 === 0 ? 0.02 : -0.02));
    lichen.rotation.y = rng() * Math.PI * 2;
    const ls = 0.75 + rng() * 0.45;
    lichen.scale.setScalar(ls);
    lichen.castShadow = true;
    group.add(lichen);
    colonizerPatches.push({
      mesh: lichen,
      targetScale: new THREE.Vector3(ls, ls, ls),
      startWeek: 0.35 + l * 0.12,
      span: 0.35,
    });
  }

  // 5. Base moss tuft tucked beside root
  const baseMossGeo = new THREE.SphereGeometry(0.065, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  baseMossGeo.scale(1.2, 0.45, 0.9);
  const baseMoss = new THREE.Mesh(baseMossGeo, mats.mossMatB);
  baseMoss.position.set(-0.08, 0, 0.04);
  baseMoss.receiveShadow = true;
  group.add(baseMoss);
  colonizerPatches.push({
    mesh: baseMoss,
    targetScale: new THREE.Vector3(1, 1, 1),
    startWeek: 0.12,
    span: 0.45,
  });

  group.userData.growthHooks = {
    type: 'driftwood',
    colonizerPatches,
  } satisfies GrowthHooks;
  return group;
}

function createMushroomGroup(
  variant: number,
  seed: number,
  mats: SpecimenMaterials,
): THREE.Group {
  const rng = makeRng(seed);
  const group = new THREE.Group();

  // 1. Mossy mycelial cushion bed at base
  const bedGeo = new THREE.SphereGeometry(0.085, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.45);
  bedGeo.scale(1.15, 0.38, 1.0);
  const bed = new THREE.Mesh(bedGeo, mats.mossMatA);
  bed.receiveShadow = true;
  group.add(bed);

  const capMat =
    variant === 1
      ? mats.mushroomCapBiolumMat
      : variant === 2
        ? mats.mushroomCapRussetMat
        : mats.mushroomCapAmberMat;

  const count = variant === 2 ? 3 : 5;
  const capProfile =
    variant === 2
      ? [
          new THREE.Vector2(0.008, -0.004),
          new THREE.Vector2(0.048, -0.002),
          new THREE.Vector2(0.056, 0.012),
          new THREE.Vector2(0.036, 0.03),
          new THREE.Vector2(0.0, 0.036),
        ]
      : [
          new THREE.Vector2(0.006, -0.006),
          new THREE.Vector2(0.036, -0.002),
          new THREE.Vector2(0.032, 0.018),
          new THREE.Vector2(0.014, 0.032),
          new THREE.Vector2(0.0, 0.035),
        ];

  const capGeo = new THREE.LatheGeometry(capProfile, 16);

  const mushrooms: NonNullable<GrowthHooks['mushrooms']> = [];
  for (let i = 0; i < count; i++) {
    const isHero = i === 0;
    const h = isHero ? 0.14 + rng() * 0.05 : 0.06 + rng() * 0.07;
    const ang = isHero ? 0 : (i / (count - 1)) * Math.PI * 2 + rng() * 0.45;
    const rad = isHero ? 0 : 0.028 + rng() * 0.032;
    const bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * rad;
    const leanX = Math.cos(ang) * (0.018 + rng() * 0.02);
    const leanZ = Math.sin(ang) * (0.018 + rng() * 0.02);

    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bx, 0.005, bz),
      new THREE.Vector3(bx + leanX * 0.45, h * 0.55, bz + leanZ * 0.45),
      new THREE.Vector3(bx + leanX, h, bz + leanZ),
    ]);
    const stemGeo = createTaperedTube(
      stemCurve,
      10,
      isHero ? 0.012 : 0.0075,
      isHero ? 0.0065 : 0.0045,
      7,
    );
    const stem = new THREE.Mesh(stemGeo, mats.mushroomStemMat);
    stem.castShadow = true;
    stem.receiveShadow = true;
    group.add(stem);

    const cap = new THREE.Mesh(capGeo, capMat);
    const topPt = stemCurve.getPoint(1);
    const capScale = isHero ? 1.15 : 0.55 + rng() * 0.35;
    cap.position.copy(topPt);
    cap.scale.setScalar(capScale);
    cap.rotation.set(leanZ * 2.2, rng() * Math.PI * 2, -leanX * 2.2);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    // Optional cream spots on Forest Toadstool hero cap
    if (variant === 2 && isHero) {
      const spotGeo = new THREE.SphereGeometry(0.006, 6, 4);
      spotGeo.scale(1, 0.4, 1);
      for (let sp = 0; sp < 4; sp++) {
        const sa = (sp / 4) * Math.PI * 2 + 0.4;
        const spot = new THREE.Mesh(spotGeo, mats.mushroomStemMat);
        spot.position.set(Math.cos(sa) * 0.026, 0.026, Math.sin(sa) * 0.026);
        spot.rotation.set(Math.sin(sa) * 0.45, 0, -Math.cos(sa) * 0.45);
        cap.add(spot);
      }
    }

    mushrooms.push({
      stem,
      cap,
      capTargetScale: capScale,
      startWeek: 0.24 + (i / count) * 0.4,
      span: 0.28,
    });
  }

  group.userData.growthHooks = {
    type: 'mushroom',
    mushroomBed: bed,
    mushrooms,
  } satisfies GrowthHooks;
  return group;
}

export function buildSpecimenGroup(
  data: SpecimenData,
  mats: SpecimenMaterials,
): THREE.Group {
  let root: THREE.Group;
  switch (data.type) {
    case 'fern':
      root = createFernGroup(data.variant, data.seed, mats);
      break;
    case 'moss':
      root = createMossGroup(data.variant, data.seed, mats);
      break;
    case 'stone':
      root = createStoneGroup(data.variant, data.seed, mats);
      break;
    case 'driftwood':
      root = createDriftwoodGroup(data.variant, data.seed, mats);
      break;
    case 'mushroom':
      root = createMushroomGroup(data.variant, data.seed, mats);
      break;
  }

  // Invisible simplified proxy collider cylinder for fast, accurate raycasting
  const proxyRadius = data.type === 'driftwood' ? 0.24 : data.type === 'fern' ? 0.26 : 0.2;
  const proxyHeight = data.type === 'driftwood' ? 0.58 : data.type === 'fern' ? 0.48 : 0.24;
  const proxyGeo = new THREE.CylinderGeometry(proxyRadius, proxyRadius, proxyHeight, 10);
  proxyGeo.translate(0, proxyHeight / 2, 0);
  const proxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const proxy = new THREE.Mesh(proxyGeo, proxyMat);
  proxy.layers.set(1);
  proxy.userData.specimenId = data.id;
  root.add(proxy);

  root.userData.specimenId = data.id;
  root.userData.specimenType = data.type;
  return root;
}
