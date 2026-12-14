import * as THREE from 'three';
import type { VesselShape } from '../types/terrarium';
import type { ProceduralTextures } from './textures';

export interface VesselBuildResult {
  root: THREE.Group;
  soilMesh: THREE.Mesh;
  glassMeshes: THREE.Mesh[];
  lampHaloMat: THREE.MeshStandardMaterial;
  soilRadius: number;
  maxSpecimenHeight: number;
  groundHeightAt: (x: number, z: number) => number;
  setGlassCondensation: (amount: number) => void;
  setSoilWetness: (amount: number) => void;
  dispose: () => void;
}

export const SOIL_SURFACE_Y = 0.24;

export function createTerrariumVessel(
  shape: VesselShape,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): VesselBuildResult {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const soilRadius = shape === 'bowl' ? 1.48 : shape === 'wardian' ? 1.24 : 1.26;
  const maxSpecimenHeight = shape === 'bowl' ? 1.4 : shape === 'wardian' ? 1.75 : 1.72;

  // Deterministic organic soil heightmap inside vessel
  const groundHeightAt = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    const normR = Math.min(1, r / soilRadius);
    const mound =
      Math.sin(x * 2.1 + 0.6) * Math.cos(z * 1.9 - 0.3) * 0.055 +
      Math.cos((x - z) * 3.1) * 0.025 +
      (1 - normR * normR) * 0.055;
    return SOIL_SURFACE_Y + mound;
  };

  // --- Shared Vessel Materials ---
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x3b271a,
    map: textures.walnutAlbedo,
    bumpMap: textures.walnutBump,
    bumpScale: 0.012,
    roughness: 0.48,
    metalness: 0.06,
  });

  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc5a264,
    roughness: 0.24,
    metalness: 0.92,
    clearcoat: 0.25,
    anisotropy: 0.65,
  });

  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x242623,
    roughness: 0.38,
    metalness: 0.85,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x3a2b1e,
    map: textures.soilAlbedo,
    bumpMap: textures.soilBump,
    bumpScale: 0.035,
    roughness: 0.95,
    metalness: 0.0,
  });

  const charcoalMat = new THREE.MeshStandardMaterial({
    color: 0x191b1a,
    roughness: 0.96,
    metalness: 0.02,
  });

  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0x6f736e,
    map: textures.stoneAlbedo,
    roughness: 0.65,
    metalness: 0.05,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4faf8,
    roughness: 0.05,
    metalness: 0.0,
    transmission: isSoftwareGl ? 0 : 0.93,
    transparent: true,
    opacity: isSoftwareGl ? 0.2 : 1.0,
    ior: 1.52,
    thickness: 0.28,
    attenuationColor: new THREE.Color(0xd8efe6),
    attenuationDistance: 4.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    bumpMap: textures.condensationBump,
    bumpScale: 0.002,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const lampHaloMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: new THREE.Color(0xffc978),
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.1,
  });

  const shadowPlaneMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    alphaMap: textures.contactShadowAlpha,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });

  disposables.push(
    walnutMat,
    brassMat,
    darkBronzeMat,
    soilMat,
    charcoalMat,
    pebbleMat,
    glassMat,
    lampHaloMat,
    shadowPlaneMat,
  );

  // 1. Soft Radial Contact Shadow under Pedestal (flush on y = 0.002)
  const contactShadowGeo = new THREE.PlaneGeometry(soilRadius * 3.1, soilRadius * 3.1);
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(contactShadowGeo, shadowPlaneMat);
  contactShadow.position.y = 0.003;
  contactShadow.renderOrder = 1;
  root.add(contactShadow);
  disposables.push(contactShadowGeo);

  // 2. Turned Walnut / Architectural Pedestal Base (y = 0 .. 0.12)
  const baseRadius = soilRadius + 0.08;
  if (shape === 'wardian') {
    // Octagonal beveled architectural plinth
    const plinthGeo = new THREE.CylinderGeometry(baseRadius * 0.98, baseRadius * 1.05, 0.11, 8);
    plinthGeo.translate(0, 0.055, 0);
    const plinthMesh = new THREE.Mesh(plinthGeo, walnutMat);
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    root.add(plinthMesh);

    const trimGeo = new THREE.CylinderGeometry(baseRadius * 0.99, baseRadius * 0.99, 0.022, 8);
    trimGeo.translate(0, 0.118, 0);
    const trimMesh = new THREE.Mesh(trimGeo, brassMat);
    trimMesh.castShadow = true;
    root.add(trimMesh);
    disposables.push(plinthGeo, trimGeo);
  } else {
    // Turned Lathe profile with stepped cove and brass collar
    const lathePts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(baseRadius * 0.96, 0),
      new THREE.Vector2(baseRadius * 1.03, 0.03),
      new THREE.Vector2(baseRadius * 0.98, 0.075),
      new THREE.Vector2(baseRadius * 1.01, 0.105),
      new THREE.Vector2(soilRadius + 0.02, 0.115),
      new THREE.Vector2(0, 0.115),
    ];
    const baseGeo = new THREE.LatheGeometry(lathePts, 48);
    const baseMesh = new THREE.Mesh(baseGeo, walnutMat);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    root.add(baseMesh);

    const inlayGeo = new THREE.TorusGeometry(baseRadius * 0.995, 0.011, 10, 48);
    inlayGeo.rotateX(Math.PI / 2);
    inlayGeo.translate(0, 0.106, 0);
    const inlayMesh = new THREE.Mesh(inlayGeo, brassMat);
    root.add(inlayMesh);
    disposables.push(baseGeo, inlayGeo);
  }

  // 3. Stratified Substrate Layers inside vessel
  const sides = shape === 'wardian' ? 8 : 44;

  // Lower drainage pebble ring (visible through glass perimeter)
  const pebbleGeo = new THREE.DodecahedronGeometry(0.038, 1);
  pebbleGeo.scale(1.2, 0.72, 1.0);
  const pebbleCount = 72;
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < pebbleCount; i++) {
    const ring = i < 48 ? 0.91 : 0.78;
    const ang = (i / (i < 48 ? 48 : 24)) * Math.PI * 2 + (i % 3) * 0.15;
    const r = (soilRadius - 0.05) * ring;
    dummy.position.set(Math.cos(ang) * r, 0.135 + (i % 2) * 0.015, Math.sin(ang) * r);
    dummy.rotation.set(i * 0.7, ang, i * 0.4);
    dummy.scale.setScalar(0.8 + (i % 5) * 0.11);
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(i, dummy.matrix);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  pebbleInst.computeBoundingSphere();
  pebbleInst.receiveShadow = true;
  root.add(pebbleInst);
  disposables.push(pebbleGeo);

  // Charcoal horizon band
  const charcoalGeo = new THREE.CylinderGeometry(soilRadius - 0.025, soilRadius - 0.025, 0.042, sides);
  charcoalGeo.translate(0, 0.17, 0);
  const charcoalMesh = new THREE.Mesh(charcoalGeo, charcoalMat);
  charcoalMesh.receiveShadow = true;
  root.add(charcoalMesh);
  disposables.push(charcoalGeo);

  // Sculpted organic loam soil bed (with top surface displaced by groundHeightAt)
  const soilGeo = new THREE.CylinderGeometry(soilRadius - 0.02, soilRadius - 0.02, 0.085, sides, 8, false);
  // Shift base to 0.185 so top sits around SOIL_SURFACE_Y
  soilGeo.translate(0, 0.225, 0);
  const soilPos = soilGeo.attributes.position;
  for (let i = 0; i < soilPos.count; i++) {
    const x = soilPos.getX(i);
    const y = soilPos.getY(i);
    const z = soilPos.getZ(i);
    if (y > 0.225) {
      soilPos.setY(i, groundHeightAt(x, z));
    }
  }
  soilGeo.computeVertexNormals();
  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.receiveShadow = true;
  soilMesh.layers.enable(2); // Layer 2 = Soil bed raycast target
  root.add(soilMesh);
  disposables.push(soilGeo);

  // 4. Glass Enclosure & Crown Hardware
  const glassMeshes: THREE.Mesh[] = [];

  if (shape === 'bell-jar') {
    const domePts: THREE.Vector2[] = [];
    const r = soilRadius - 0.005;
    domePts.push(new THREE.Vector2(r, 0.115));
    domePts.push(new THREE.Vector2(r, 1.35));
    // Smooth apothecary shoulder & dome curve
    for (let s = 1; s <= 18; s++) {
      const t = s / 18;
      const ang = t * (Math.PI / 2);
      const px = Math.cos(ang) * r;
      const py = 1.35 + Math.sin(ang) * 0.72;
      domePts.push(new THREE.Vector2(Math.max(0.11, px), py));
    }
    const domeGeo = new THREE.LatheGeometry(domePts, 56);
    const domeMesh = new THREE.Mesh(domeGeo, glassMat);
    domeMesh.renderOrder = 10;
    root.add(domeMesh);
    glassMeshes.push(domeMesh);

    // Top brass collar & knob finial
    const collarGeo = new THREE.CylinderGeometry(0.135, 0.145, 0.045, 32);
    collarGeo.translate(0, 2.085, 0);
    const collarMesh = new THREE.Mesh(collarGeo, brassMat);
    collarMesh.castShadow = true;
    root.add(collarMesh);

    const knobPts = [
      new THREE.Vector2(0, 2.105),
      new THREE.Vector2(0.055, 2.11),
      new THREE.Vector2(0.035, 2.15),
      new THREE.Vector2(0.085, 2.21),
      new THREE.Vector2(0.065, 2.27),
      new THREE.Vector2(0, 2.29),
    ];
    const knobGeo = new THREE.LatheGeometry(knobPts, 28);
    const knobMesh = new THREE.Mesh(knobGeo, brassMat);
    knobMesh.castShadow = true;
    root.add(knobMesh);

    // Internal warm LED halo ring inside brass collar
    const haloGeo = new THREE.TorusGeometry(0.11, 0.015, 8, 32);
    haloGeo.rotateX(Math.PI / 2);
    haloGeo.translate(0, 2.06, 0);
    const haloMesh = new THREE.Mesh(haloGeo, lampHaloMat);
    root.add(haloMesh);

    disposables.push(domeGeo, collarGeo, knobGeo, haloGeo);
  } else if (shape === 'wardian') {
    const r = soilRadius - 0.01;
    const wallH = 1.24;
    const roofH = 0.78;

    // Octagonal glass walls (open cylinder with 8 segments)
    const wallGeo = new THREE.CylinderGeometry(r, r, wallH, 8, 1, true);
    wallGeo.translate(0, 0.115 + wallH / 2, 0);
    const wallMesh = new THREE.Mesh(wallGeo, glassMat);
    wallMesh.renderOrder = 10;
    root.add(wallMesh);
    glassMeshes.push(wallMesh);

    // Pitched octagonal glass roof
    const roofGeo = new THREE.ConeGeometry(r, roofH, 8, 1, true);
    roofGeo.translate(0, 0.115 + wallH + roofH / 2, 0);
    const roofMesh = new THREE.Mesh(roofGeo, glassMat);
    roofMesh.renderOrder = 11;
    root.add(roofMesh);
    glassMeshes.push(roofMesh);

    // Dark-bronze architectural mullions at the 8 vertices
    const mullionGeo = new THREE.CylinderGeometry(0.014, 0.014, wallH, 6);
    const rafterLen = Math.hypot(r, roofH);
    const rafterGeo = new THREE.CylinderGeometry(0.012, 0.012, rafterLen, 6);

    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const vx = Math.sin(ang) * r;
      const vz = Math.cos(ang) * r;

      const post = new THREE.Mesh(mullionGeo, darkBronzeMat);
      post.position.set(vx, 0.115 + wallH / 2, vz);
      post.castShadow = true;
      root.add(post);

      const rafter = new THREE.Mesh(rafterGeo, darkBronzeMat);
      rafter.position.set(vx * 0.5, 0.115 + wallH + roofH * 0.5, vz * 0.5);
      rafter.lookAt(0, 0.115 + wallH + roofH, 0);
      rafter.rotateX(Math.PI / 2);
      rafter.castShadow = true;
      root.add(rafter);
    }

    // Eave cornice ring + apex brass finial & pendant grow-lamp
    const corniceGeo = new THREE.TorusGeometry(r * 0.99, 0.016, 6, 8);
    corniceGeo.rotateX(Math.PI / 2);
    corniceGeo.rotateY(Math.PI / 8);
    corniceGeo.translate(0, 0.115 + wallH, 0);
    const corniceMesh = new THREE.Mesh(corniceGeo, darkBronzeMat);
    root.add(corniceMesh);

    const apexGeo = new THREE.CylinderGeometry(0.035, 0.075, 0.09, 8);
    apexGeo.translate(0, 0.115 + wallH + roofH + 0.02, 0);
    const apexMesh = new THREE.Mesh(apexGeo, brassMat);
    root.add(apexMesh);

    const haloGeo = new THREE.TorusGeometry(0.14, 0.014, 8, 28);
    haloGeo.rotateX(Math.PI / 2);
    haloGeo.translate(0, 0.115 + wallH + roofH - 0.18, 0);
    const haloMesh = new THREE.Mesh(haloGeo, lampHaloMat);
    root.add(haloMesh);

    disposables.push(wallGeo, roofGeo, mullionGeo, rafterGeo, corniceGeo, apexGeo, haloGeo);
  } else {
    // Wide Open Bonsai Bowl + Arched Brass Grow-Lamp Arm
    const r = soilRadius - 0.005;
    const bowlPts = [
      new THREE.Vector2(r * 0.94, 0.115),
      new THREE.Vector2(r * 1.04, 0.34),
      new THREE.Vector2(r * 1.06, 0.62),
      new THREE.Vector2(r * 0.98, 0.86),
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 52);
    const bowlMesh = new THREE.Mesh(bowlGeo, glassMat);
    bowlMesh.renderOrder = 10;
    root.add(bowlMesh);
    glassMeshes.push(bowlMesh);

    // Rolled brass lip rim
    const lipGeo = new THREE.TorusGeometry(r * 0.98, 0.012, 8, 52);
    lipGeo.rotateX(Math.PI / 2);
    lipGeo.translate(0, 0.86, 0);
    const lipMesh = new THREE.Mesh(lipGeo, brassMat);
    root.add(lipMesh);

    // Curved brass cantilever grow-lamp arm rising behind the bowl
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.1, -(r + 0.05)),
      new THREE.Vector3(0, 0.95, -(r + 0.14)),
      new THREE.Vector3(0, 1.56, -(r * 0.62)),
      new THREE.Vector3(0, 1.72, -0.02),
    ]);
    const armGeo = new THREE.TubeGeometry(armCurve, 28, 0.018, 10, false);
    const armMesh = new THREE.Mesh(armGeo, brassMat);
    armMesh.castShadow = true;
    root.add(armMesh);

    // Lamp shade disc + warm glowing diffuser
    const shadeGeo = new THREE.CylinderGeometry(0.12, 0.24, 0.055, 32);
    shadeGeo.translate(0, 1.7, 0);
    const shadeMesh = new THREE.Mesh(shadeGeo, darkBronzeMat);
    shadeMesh.castShadow = true;
    root.add(shadeMesh);

    const haloGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.014, 28);
    haloGeo.translate(0, 1.67, 0);
    const haloMesh = new THREE.Mesh(haloGeo, lampHaloMat);
    root.add(haloMesh);

    disposables.push(bowlGeo, lipGeo, armGeo, shadeGeo, haloGeo);
  }

  const setGlassCondensation = (amount: number) => {
    const c = THREE.MathUtils.clamp(amount, 0, 1);
    glassMat.bumpScale = c * 0.0095;
    glassMat.roughness = 0.05 + c * 0.16;
  };

  const setSoilWetness = (amount: number) => {
    const w = THREE.MathUtils.clamp(amount, 0, 1);
    soilMat.roughness = 0.95 - w * 0.42;
    soilMat.color.setHex(0x3a2b1e).lerp(new THREE.Color(0x1f160f), w * 0.75);
    pebbleMat.roughness = 0.65 - w * 0.38;
  };

  return {
    root,
    soilMesh,
    glassMeshes,
    lampHaloMat,
    soilRadius: soilRadius - 0.14,
    maxSpecimenHeight,
    groundHeightAt,
    setGlassCondensation,
    setSoilWetness,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
