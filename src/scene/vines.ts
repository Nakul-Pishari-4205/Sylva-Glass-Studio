import * as THREE from 'three';
import type { SpecimenData } from '../types/terrarium';
import type { ProceduralTextures } from './textures';

const _up = new THREE.Vector3(0, 1, 0);
const _tangent = new THREE.Vector3();

function makeRng(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface VineLeafNode {
  pivot: THREE.Group;
  appearT: number;
  targetScale: number;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
}

interface VineRunner {
  stemGeo: THREE.BufferGeometry;
  stemMesh: THREE.Mesh;
  tipBud: THREE.Mesh;
  sampledPoints: THREE.Vector3[];
  sampledTangents: THREE.Vector3[];
  tubularSegments: number;
  indicesPerRing: number;
  startWeek: number; // 0..1
  duration: number; // 0..1
  leaves: VineLeafNode[];
  disposables: Array<{ dispose: () => void }>;
}

function createHeartLeafGeometry(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.024, 0.008, 0.03, 0.036, 0.004, 0.056);
  s.bezierCurveTo(0.001, 0.06, -0.001, 0.06, -0.004, 0.056);
  s.bezierCurveTo(-0.03, 0.036, -0.024, 0.008, 0, 0);
  const geo = new THREE.ShapeGeometry(s, 6);
  geo.rotateX(Math.PI * 0.36);
  return geo;
}

function buildTaperedVineTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments: number,
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.78));
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      const px = center.x + r * (cos * N.x + sin * B.x);
      const py = center.y + r * (cos * N.y + sin * B.y);
      const pz = center.z + r * (cos * N.z + sin * B.z);
      pos.setXYZ(idx, px, py, pz);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export class VineSystem {
  public readonly group = new THREE.Group();

  private vineStemMat: THREE.MeshStandardMaterial;
  private vineLeafMatA: THREE.MeshPhysicalMaterial;
  private vineLeafMatB: THREE.MeshPhysicalMaterial;
  private budMat: THREE.MeshStandardMaterial;
  private sharedLeafGeo: THREE.ShapeGeometry;
  private sharedBudGeo: THREE.ConeGeometry;
  private sharedTendrilGeo: THREE.TubeGeometry;

  private runners: VineRunner[] = [];
  private currentLayoutSig = '';
  private currentGrowth = 0;
  private isVisible = false;

  constructor(textures: ProceduralTextures) {
    this.vineStemMat = new THREE.MeshStandardMaterial({
      color: 0x3b632c,
      roughness: 0.64,
      metalness: 0.02,
    });

    this.vineLeafMatA = new THREE.MeshPhysicalMaterial({
      color: 0x528f3d,
      map: textures.fernAlbedo,
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.14,
      clearcoatRoughness: 0.28,
      side: THREE.DoubleSide,
    });

    this.vineLeafMatB = new THREE.MeshPhysicalMaterial({
      color: 0x70ab49,
      map: textures.fernAlbedo,
      roughness: 0.38,
      metalness: 0.0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.25,
      side: THREE.DoubleSide,
    });

    this.budMat = new THREE.MeshStandardMaterial({
      color: 0x92c956,
      roughness: 0.4,
      metalness: 0.0,
    });

    this.sharedLeafGeo = createHeartLeafGeometry();
    this.sharedBudGeo = new THREE.ConeGeometry(0.0085, 0.032, 6);
    this.sharedBudGeo.translate(0, 0.016, 0);

    const tendrilCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.012, 0.01, 0.014),
      new THREE.Vector3(-0.008, 0.022, 0.024),
      new THREE.Vector3(0.01, 0.03, 0.012),
    ]);
    this.sharedTendrilGeo = new THREE.TubeGeometry(tendrilCurve, 10, 0.0018, 4, false);

    this.group.visible = false;
  }

  public setVisible(visible: boolean): void {
    this.isVisible = visible;
    this.group.visible = visible;
  }

  public setWetness(wetness: number): void {
    const w = THREE.MathUtils.clamp(wetness, 0, 1);
    this.vineLeafMatA.clearcoat = 0.14 + w * 0.72;
    this.vineLeafMatA.clearcoatRoughness = 0.28 - w * 0.18;
    this.vineLeafMatB.clearcoat = 0.18 + w * 0.72;
    this.vineLeafMatB.clearcoatRoughness = 0.25 - w * 0.18;
    this.vineStemMat.roughness = 0.64 - w * 0.25;
  }

  public rebuildForLayout(
    specimens: SpecimenData[],
    soilRadius: number,
    maxCanopyHeight: number,
    groundHeightAt: (x: number, z: number) => number,
  ): void {
    // Stable layout signature so scale/rotation changes don't needlessly regenerate vine paths
    const sigParts = specimens.map(
      (s) => `${s.id}:${s.type}:${s.x.toFixed(2)}:${s.z.toFixed(2)}:${s.seed}`,
    );
    const sig = `${soilRadius.toFixed(2)}|${maxCanopyHeight.toFixed(2)}|${sigParts.join(';')}`;
    if (sig === this.currentLayoutSig) {
      return;
    }
    this.currentLayoutSig = sig;
    this.clearRunners();

    const layoutSeed =
      specimens.reduce((acc, s, i) => acc + s.seed * (i + 1) + Math.round((s.x + 2) * 31), 1731) ||
      1731;
    const rng = makeRng(layoutSeed);

    const anchors = specimens.filter((s) => s.type === 'driftwood' || s.type === 'stone');
    const woodAnchors = specimens.filter((s) => s.type === 'driftwood');
    const maxR = soilRadius * 0.86;
    const clampXZ = (x: number, z: number): [number, number] => {
      const r = Math.hypot(x, z);
      if (r > maxR && r > 0.0001) {
        const k = maxR / r;
        return [x * k, z * k];
      }
      return [x, z];
    };

    const vineCurves: Array<{
      curve: THREE.CatmullRomCurve3;
      startWeek: number;
      duration: number;
      leafScale: number;
      thickness: number;
    }> = [];

    // 1. Climbing / Twining Vines anchored near driftwood or stone features
    const climberCount = Math.min(3, Math.max(1, anchors.length));
    for (let c = 0; c < climberCount; c++) {
      const target =
        woodAnchors[c] ??
        anchors[c % Math.max(1, anchors.length)] ??
        null;

      if (target) {
        const isWood = target.type === 'driftwood';
        const baseAng = rng() * Math.PI * 2;
        const startDist = 0.24 + rng() * 0.14;
        const [sx, sz] = clampXZ(
          target.x + Math.cos(baseAng) * startDist,
          target.z + Math.sin(baseAng) * startDist,
        );
        const [mx, mz] = clampXZ(
          target.x + Math.cos(baseAng + 0.8) * 0.12,
          target.z + Math.sin(baseAng + 0.8) * 0.12,
        );
        const climbPeak = isWood
          ? Math.min(maxCanopyHeight * 0.42, 0.44 + target.scale * 0.18)
          : Math.min(maxCanopyHeight * 0.24, 0.22 + target.scale * 0.08);
        const [tx1, tz1] = clampXZ(
          target.x + Math.cos(baseAng + 2.4) * 0.09,
          target.z + Math.sin(baseAng + 2.4) * 0.09,
        );
        const [tx2, tz2] = clampXZ(
          target.x + Math.cos(baseAng + 3.9) * (isWood ? 0.11 : 0.16),
          target.z + Math.sin(baseAng + 3.9) * (isWood ? 0.11 : 0.16),
        );

        const pts = [
          new THREE.Vector3(sx, groundHeightAt(sx, sz) + 0.012, sz),
          new THREE.Vector3(mx, groundHeightAt(mx, mz) + 0.025, mz),
          new THREE.Vector3(tx1, groundHeightAt(tx1, tz1) + climbPeak * 0.62, tz1),
          new THREE.Vector3(tx2, groundHeightAt(tx2, tz2) + climbPeak, tz2),
          new THREE.Vector3(
            tx2 + Math.cos(baseAng + 4.8) * 0.11,
            groundHeightAt(tx2, tz2) + climbPeak * (isWood ? 0.82 : 0.45),
            tz2 + Math.sin(baseAng + 4.8) * 0.11,
          ),
        ];

        vineCurves.push({
          curve: new THREE.CatmullRomCurve3(pts),
          startWeek: 0.14 + c * 0.09,
          duration: 0.64,
          leafScale: 0.92 + rng() * 0.22,
          thickness: 0.0082,
        });
      }
    }

    // 2. Ground-Creeping Botanical Runner Vines weaving around soil & moss beds
    const runnerCount = 4;
    for (let rIdx = 0; rIdx < runnerCount; rIdx++) {
      const startAng = (rIdx / runnerCount) * Math.PI * 2 + rng() * 0.55;
      const startRad = (0.16 + rng() * 0.26) * soilRadius;
      const sweepDir = rIdx % 2 === 0 ? 1 : -1;
      const pts: THREE.Vector3[] = [];
      const steps = 6;

      for (let s = 0; s < steps; s++) {
        const frac = s / (steps - 1);
        const ang = startAng + sweepDir * frac * (1.25 + rng() * 0.55);
        const rad = THREE.MathUtils.clamp(
          startRad + frac * (0.44 * soilRadius) + Math.sin(frac * Math.PI * 2) * 0.09,
          0.08,
          maxR,
        );
        const px = Math.cos(ang) * rad;
        const pz = Math.sin(ang) * rad;
        const archOver = Math.sin(frac * Math.PI) * 0.045;
        pts.push(new THREE.Vector3(px, groundHeightAt(px, pz) + 0.015 + archOver, pz));
      }

      vineCurves.push({
        curve: new THREE.CatmullRomCurve3(pts),
        startWeek: 0.08 + rIdx * 0.08,
        duration: 0.62 + rng() * 0.14,
        leafScale: 0.78 + rng() * 0.28,
        thickness: 0.0068,
      });
    }

    // Build Three.js meshes for each procedural vine
    const tubularSegments = 40;
    const radialSegments = 6;
    const indicesPerRing = radialSegments * 6;

    for (let v = 0; v < vineCurves.length; v++) {
      const cfg = vineCurves[v];
      const stemGeo = buildTaperedVineTube(
        cfg.curve,
        tubularSegments,
        cfg.thickness,
        0.0022,
        radialSegments,
      );
      stemGeo.setDrawRange(0, 0);

      const stemMesh = new THREE.Mesh(stemGeo, this.vineStemMat);
      stemMesh.castShadow = true;
      stemMesh.receiveShadow = true;
      this.group.add(stemMesh);

      const tipBud = new THREE.Mesh(this.sharedBudGeo, this.budMat);
      tipBud.visible = false;
      this.group.add(tipBud);

      const sampledPoints: THREE.Vector3[] = [];
      const sampledTangents: THREE.Vector3[] = [];
      for (let i = 0; i <= tubularSegments; i++) {
        const t = i / tubularSegments;
        sampledPoints.push(cfg.curve.getPointAt(t));
        sampledTangents.push(cfg.curve.getTangentAt(t));
      }

      const leaves: VineLeafNode[] = [];
      const leafNodesCount = 13;
      for (let l = 0; l < leafNodesCount; l++) {
        const appearT = 0.07 + (l / (leafNodesCount - 1)) * 0.87;
        const pt = cfg.curve.getPointAt(appearT);
        const tan = cfg.curve.getTangentAt(appearT);
        const side = l % 2 === 0 ? 1 : -1;

        const pivot = new THREE.Group();
        pivot.position.copy(pt);

        const yaw = Math.atan2(tan.x, tan.z) + side * (Math.PI * 0.42 + (rng() - 0.5) * 0.25);
        pivot.rotation.y = yaw;
        const baseRotX = 0.18 + rng() * 0.28;
        const baseRotZ = side * (0.14 + rng() * 0.18);
        pivot.rotation.x = baseRotX;
        pivot.rotation.z = baseRotZ;
        pivot.scale.setScalar(0.001);
        pivot.visible = false;

        const leafMat = l % 2 === 0 ? this.vineLeafMatA : this.vineLeafMatB;
        const leafMesh = new THREE.Mesh(this.sharedLeafGeo, leafMat);
        leafMesh.castShadow = true;
        leafMesh.receiveShadow = true;
        pivot.add(leafMesh);

        // Add coiled tendril on every 3rd node
        if (l % 3 === 1) {
          const tendril = new THREE.Mesh(this.sharedTendrilGeo, this.budMat);
          tendril.rotation.set(0.25, side * 0.4, 0);
          tendril.scale.setScalar(0.85);
          pivot.add(tendril);
        }

        this.group.add(pivot);
        leaves.push({
          pivot,
          appearT,
          targetScale: cfg.leafScale * (0.68 + (1 - appearT * 0.35) * 0.42),
          baseRotX,
          baseRotZ,
          phase: rng() * Math.PI * 2,
        });
      }

      this.runners.push({
        stemGeo,
        stemMesh,
        tipBud,
        sampledPoints,
        sampledTangents,
        tubularSegments,
        indicesPerRing,
        startWeek: cfg.startWeek,
        duration: cfg.duration,
        leaves,
        disposables: [stemGeo],
      });
    }

    this.applyGrowth(this.currentGrowth, 0);
  }

  public update(growth01: number, _dt: number, elapsed: number): void {
    this.currentGrowth = growth01;
    if (!this.isVisible) return;
    this.applyGrowth(growth01, elapsed);
  }

  private applyGrowth(growth01: number, elapsed: number): void {
    const g = THREE.MathUtils.clamp(growth01, 0, 1);

    for (let i = 0; i < this.runners.length; i++) {
      const r = this.runners[i];
      const localP = THREE.MathUtils.clamp((g - r.startWeek) / r.duration, 0, 1);
      const visibleRings = Math.floor(localP * r.tubularSegments);

      r.stemGeo.setDrawRange(0, visibleRings * r.indicesPerRing);
      r.stemMesh.visible = visibleRings > 0;

      if (localP > 0.01 && localP < 0.995) {
        const ptIdx = Math.min(r.tubularSegments, visibleRings);
        r.tipBud.visible = true;
        r.tipBud.position.copy(r.sampledPoints[ptIdx]);
        _tangent.copy(r.sampledTangents[ptIdx]);
        r.tipBud.quaternion.setFromUnitVectors(_up, _tangent);
        const budScale = THREE.MathUtils.smoothstep(localP, 0.0, 0.08) * 1.05;
        r.tipBud.scale.setScalar(budScale);
      } else {
        r.tipBud.visible = false;
      }

      for (let j = 0; j < r.leaves.length; j++) {
        const lf = r.leaves[j];
        const leafP = THREE.MathUtils.clamp((localP - lf.appearT) / 0.14, 0, 1);
        if (leafP <= 0.005) {
          lf.pivot.visible = false;
          continue;
        }
        lf.pivot.visible = true;
        // Smooth ease-out leaf unfurl
        const eased = 1 - Math.pow(1 - leafP, 2.2);
        lf.pivot.scale.setScalar(Math.max(0.001, lf.targetScale * eased));
        lf.pivot.rotation.x = lf.baseRotX + Math.sin(elapsed * 1.45 + lf.phase) * 0.025;
        lf.pivot.rotation.z = lf.baseRotZ + Math.cos(elapsed * 1.15 + lf.phase) * 0.02;
      }
    }
  }

  private clearRunners(): void {
    for (const r of this.runners) {
      this.group.remove(r.stemMesh);
      this.group.remove(r.tipBud);
      for (const lf of r.leaves) {
        this.group.remove(lf.pivot);
      }
      for (const d of r.disposables) {
        d.dispose();
      }
    }
    this.runners = [];
  }

  public dispose(): void {
    this.clearRunners();
    this.sharedLeafGeo.dispose();
    this.sharedBudGeo.dispose();
    this.sharedTendrilGeo.dispose();
    this.vineStemMat.dispose();
    this.vineLeafMatA.dispose();
    this.vineLeafMatB.dispose();
    this.budMat.dispose();
  }
}
