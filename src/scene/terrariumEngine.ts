import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AtmosphereSettings,
  BackdropMood,
  CameraPreset,
  GrowLightTint,
  GrowthSettings,
  LightingSettings,
  SpecimenData,
  ToolMode,
  VesselShape,
} from '../types/terrarium';
import {
  buildSpecimenGroup,
  createSpecimenMaterials,
  type SpecimenMaterials,
  updateSpecimenGrowth,
} from './models';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import { createTerrariumVessel, type VesselBuildResult } from './vessel';
import { VineSystem } from './vines';
import { WeatherSystem } from './weather';

// Module-scope scratch objects to keep render loop allocation-free
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _mistTint = new THREE.Color();
const _rainTint = new THREE.Color();

interface EngineCallbacks {
  onSelectSpecimen: (id: string | null) => void;
  onPlaceSpecimen: (x: number, z: number) => void;
  onMoveSpecimen: (id: string, x: number, z: number) => void;
  onContextLost: (lost: boolean) => void;
}

const BACKDROP_PALETTES: Record<BackdropMood, { bg: number; floor: number; hemiGround: number }> = {
  'forest-charcoal': { bg: 0x0d120f, floor: 0x111713, hemiGround: 0x1b261e },
  'warm-slate': { bg: 0x1a1c1a, floor: 0x222421, hemiGround: 0x2c2822 },
  'parchment-studio': { bg: 0xd9d4c7, floor: 0xcbc4b4, hemiGround: 0x6f6759 },
  midnight: { bg: 0x07090e, floor: 0x0b0e16, hemiGround: 0x121928 },
};

const GROW_TINTS: Record<GrowLightTint, number> = {
  'warm-amber': 0xffc478,
  'botanical-white': 0xf5faef,
  'twilight-teal': 0x72e0d1,
  moonlight: 0x9ec0ff,
};

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class TerrariumEngine {
  public readonly isSoftwareGl: boolean;
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envRenderTarget: THREE.WebGLRenderTarget;

  private textures: ProceduralTextures;
  private specimenMats: SpecimenMaterials;
  private vessel: VesselBuildResult;
  private weather: WeatherSystem;
  private vineSystem: VineSystem;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private growLight: THREE.PointLight;
  private studioFloor: THREE.Mesh;
  private floorMat: THREE.MeshStandardMaterial;

  private specimensGroup = new THREE.Group();
  private specimenObjects = new Map<
    string,
    { data: SpecimenData; group: THREE.Group; popProgress: number }
  >();

  // Interactive indicators
  private reticleMesh: THREE.Mesh;
  private selectionRing: THREE.Mesh;

  // Raycasting & drag state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private toolMode: ToolMode = 'select';
  private selectedId: string | null = null;
  private draggingId: string | null = null;
  private pointerDownPos = new THREE.Vector2();
  private lastHoverCheck = 0;

  // Camera preset transition state
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;

  // Current settings
  private atmosphere: AtmosphereSettings = {
    timeOfDay: 9.4,
    mist: 0.42,
    rain: 0.25,
    sunIntensity: 1.15,
    fireflies: 0.45,
    firefliesEnabled: true,
    timeMode: 'live',
  };
  private lighting: LightingSettings = {
    growLightIntensity: 0.85,
    growLightTint: 'warm-amber',
    backdropMood: 'forest-charcoal',
    exposure: 1.08,
    autoRotate: false,
  };
  private growth: GrowthSettings = {
    enabled: false,
    week: 0,
    speed: 1,
    playing: true,
  };
  private lastAppliedGrowth = -1;

  private callbacks: EngineCallbacks;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialVessel: VesselShape,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. Renderer configured to Three.js studio standards
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.lighting.exposure;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Camera, Studio Environment Map (RoomEnvironment + PMREM)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BACKDROP_PALETTES['forest-charcoal'].bg);
    this.scene.fog = new THREE.FogExp2(BACKDROP_PALETTES['forest-charcoal'].bg, 0.045);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    this.camera.position.set(2.55, 1.95, 3.65);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.055;
    this.controls.target.set(0, 0.78, 0);
    this.controls.minDistance = 1.65;
    this.controls.maxDistance = 7.5;
    this.controls.minPolarAngle = 0.15;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.enablePan = false;
    this.controls.addEventListener('start', () => {
      // Cancel scripted camera transition when user interacts
      this.camGoalPos = null;
      this.camGoalTarget = null;
    });

    // 3. Textures & Materials
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.specimenMats = createSpecimenMaterials(this.textures);

    // 4. Studio Plinth / Tabletop Floor
    const floorGeo = new THREE.CircleGeometry(18, 64);
    floorGeo.rotateX(-Math.PI / 2);
    this.floorMat = new THREE.MeshStandardMaterial({
      color: BACKDROP_PALETTES['forest-charcoal'].floor,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.studioFloor = new THREE.Mesh(floorGeo, this.floorMat);
    this.studioFloor.receiveShadow = true;
    this.scene.add(this.studioFloor);

    // 5. Three-Point + Hemisphere + Grow-Lamp Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x9fc2d9, 0x1b261e, 0.55);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.8);
    this.sunLight.position.set(3.8, 5.2, 3.4);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 16;
    const d = 2.4;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.radius = 3;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x8bb8d6, 0.65);
    this.rimLight.position.set(-3.5, 2.8, -3.2);
    this.scene.add(this.rimLight);

    this.growLight = new THREE.PointLight(0xffc478, 1.4, 4.5, 1.8);
    this.growLight.position.set(0, 1.72, 0);
    this.scene.add(this.growLight);

    // 6. Terrarium Vessel & Specimens Group
    this.vessel = createTerrariumVessel(initialVessel, this.textures, this.isSoftwareGl);
    this.scene.add(this.vessel.root);
    this.scene.add(this.specimensGroup);

    // 7. Weather & Procedural Growth Vine Systems
    this.weather = new WeatherSystem(
      this.textures,
      this.vessel.soilRadius,
      this.vessel.groundHeightAt,
      this.vessel.maxSpecimenHeight,
      this.renderer.getPixelRatio(),
    );
    this.scene.add(this.weather.group);

    this.vineSystem = new VineSystem(this.textures);
    this.scene.add(this.vineSystem.group);

    // 8. Interactive Reticle & Selection Ring
    const reticleGeo = new THREE.RingGeometry(0.11, 0.135, 32);
    reticleGeo.rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0x8cc29b,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.reticleMesh = new THREE.Mesh(reticleGeo, reticleMat);
    this.reticleMesh.visible = false;
    this.reticleMesh.renderOrder = 8;
    this.scene.add(this.reticleMesh);

    const selGeo = new THREE.RingGeometry(0.19, 0.215, 36);
    selGeo.rotateX(-Math.PI / 2);
    const selMat = new THREE.MeshBasicMaterial({
      color: 0xd9b978,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.selectionRing = new THREE.Mesh(selGeo, selMat);
    this.selectionRing.visible = false;
    this.selectionRing.renderOrder = 8;
    this.scene.add(this.selectionRing);

    // Apply initial atmosphere/lighting
    this.applyAtmosphereAndLighting();

    // Pre-compile shaders on real GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextLost(false);
    this.startLoop();
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private clampToSoil(x: number, z: number): { x: number; z: number } {
    const maxR = this.vessel.soilRadius;
    const r = Math.hypot(x, z);
    if (r > maxR && r > 0.0001) {
      const k = maxR / r;
      return { x: x * k, z: z * k };
    }
    return { x, z };
  }

  private raycastSoil(): THREE.Vector3 | null {
    this.raycaster.layers.set(2);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.vessel.soilMesh, false);
    if (hits.length > 0) {
      return hits[0].point;
    }
    return null;
  }

  private raycastSpecimens(): string | null {
    this.raycaster.layers.set(1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.specimensGroup.children, true);
    if (hits.length > 0) {
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj) {
        if (typeof obj.userData.specimenId === 'string') {
          return obj.userData.specimenId;
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.updatePointer(e);
    this.pointerDownPos.set(e.clientX, e.clientY);

    if (this.toolMode === 'select') {
      const hitId = this.raycastSpecimens();
      if (hitId) {
        this.draggingId = hitId;
        this.controls.enabled = false;
        this.setSelectedSpecimen(hitId);
        this.callbacks.onSelectSpecimen(hitId);
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointer(e);

    if (this.draggingId) {
      const pt = this.raycastSoil();
      if (pt) {
        const clamped = this.clampToSoil(pt.x, pt.z);
        const y = this.vessel.groundHeightAt(clamped.x, clamped.z);
        const entry = this.specimenObjects.get(this.draggingId);
        if (entry) {
          entry.group.position.set(clamped.x, y, clamped.z);
          entry.data.x = clamped.x;
          entry.data.z = clamped.z;
          this.selectionRing.position.set(clamped.x, y + 0.014, clamped.z);
        }
      }
      return;
    }

    // Throttle hover raycasts (~25fps)
    const now = performance.now();
    if (now - this.lastHoverCheck < 40) return;
    this.lastHoverCheck = now;

    if (this.toolMode !== 'select') {
      const pt = this.raycastSoil();
      if (pt) {
        const clamped = this.clampToSoil(pt.x, pt.z);
        const y = this.vessel.groundHeightAt(clamped.x, clamped.z);
        this.reticleMesh.position.set(clamped.x, y + 0.015, clamped.z);
        this.reticleMesh.visible = true;
        this.renderer.domElement.style.cursor = 'crosshair';
      } else {
        this.reticleMesh.visible = false;
        this.renderer.domElement.style.cursor = 'grab';
      }
    } else {
      this.reticleMesh.visible = false;
      const hitId = this.raycastSpecimens();
      this.renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.draggingId) {
      const entry = this.specimenObjects.get(this.draggingId);
      if (entry) {
        this.callbacks.onMoveSpecimen(this.draggingId, entry.data.x, entry.data.z);
      }
      this.draggingId = null;
      this.controls.enabled = true;
      return;
    }

    // Only treat short clicks (not camera orbit drags) as placement/selection clicks
    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (moved > 6 || e.target !== this.renderer.domElement) return;

    this.updatePointer(e);

    if (this.toolMode !== 'select') {
      const pt = this.raycastSoil();
      if (pt) {
        const clamped = this.clampToSoil(pt.x, pt.z);
        this.callbacks.onPlaceSpecimen(clamped.x, clamped.z);
      }
    } else {
      const hitId = this.raycastSpecimens();
      if (hitId !== this.selectedId) {
        this.setSelectedSpecimen(hitId);
        this.callbacks.onSelectSpecimen(hitId);
      }
    }
  };

  public setToolMode(mode: ToolMode): void {
    this.toolMode = mode;
    if (mode === 'select') {
      this.reticleMesh.visible = false;
    }
  }

  public setSelectedSpecimen(id: string | null): void {
    this.selectedId = id;
    if (id && this.specimenObjects.has(id)) {
      const entry = this.specimenObjects.get(id)!;
      const y = this.vessel.groundHeightAt(entry.data.x, entry.data.z);
      this.selectionRing.position.set(entry.data.x, y + 0.014, entry.data.z);
      this.selectionRing.scale.setScalar(entry.data.scale);
      this.selectionRing.visible = true;
    } else {
      this.selectionRing.visible = false;
    }
  }

  public syncSpecimens(specimens: SpecimenData[]): void {
    const incomingIds = new Set(specimens.map((s) => s.id));

    // Remove deleted specimens
    for (const [id, entry] of this.specimenObjects.entries()) {
      if (!incomingIds.has(id)) {
        this.specimensGroup.remove(entry.group);
        this.disposeObjectTree(entry.group);
        this.specimenObjects.delete(id);
      }
    }

    // Add or update existing specimens
    for (const data of specimens) {
      const clamped = this.clampToSoil(data.x, data.z);
      const y = this.vessel.groundHeightAt(clamped.x, clamped.z);
      const existing = this.specimenObjects.get(data.id);

      if (existing) {
        if (
          existing.data.type !== data.type ||
          existing.data.variant !== data.variant ||
          existing.data.seed !== data.seed
        ) {
          this.specimensGroup.remove(existing.group);
          this.disposeObjectTree(existing.group);
          const group = buildSpecimenGroup(data, this.specimenMats);
          group.position.set(clamped.x, y, clamped.z);
          group.rotation.y = data.rotationY;
          group.scale.setScalar(data.scale);
          this.specimensGroup.add(group);
          this.specimenObjects.set(data.id, {
            data: { ...data, x: clamped.x, z: clamped.z },
            group,
            popProgress: 1,
          });
        } else {
          existing.data = { ...data, x: clamped.x, z: clamped.z };
          existing.group.position.set(clamped.x, y, clamped.z);
          existing.group.rotation.y = data.rotationY;
          if (existing.popProgress >= 1) {
            existing.group.scale.setScalar(data.scale);
          }
        }
      } else {
        const group = buildSpecimenGroup(data, this.specimenMats);
        group.position.set(clamped.x, y, clamped.z);
        group.rotation.y = data.rotationY;
        group.scale.setScalar(0.01);
        updateSpecimenGrowth(group, this.getEffectiveGrowth());
        this.specimensGroup.add(group);
        this.specimenObjects.set(data.id, {
          data: { ...data, x: clamped.x, z: clamped.z },
          group,
          popProgress: 0,
        });
      }
    }

    this.vineSystem.rebuildForLayout(
      specimens,
      this.vessel.soilRadius,
      this.vessel.maxSpecimenHeight,
      this.vessel.groundHeightAt,
    );
    this.applyGrowthToScene(true);

    if (this.selectedId) {
      this.setSelectedSpecimen(this.selectedId);
    }
  }

  public setVesselShape(shape: VesselShape): void {
    this.scene.remove(this.vessel.root);
    this.vessel.dispose();
    this.vessel = createTerrariumVessel(shape, this.textures, this.isSoftwareGl);
    this.scene.add(this.vessel.root);
    this.weather.setVesselBounds(
      this.vessel.soilRadius,
      this.vessel.groundHeightAt,
      this.vessel.maxSpecimenHeight,
    );

    const currentSpecs: SpecimenData[] = [];
    // Re-seat specimens onto new terrain heightmap
    for (const [, entry] of this.specimenObjects.entries()) {
      const clamped = this.clampToSoil(entry.data.x, entry.data.z);
      entry.data.x = clamped.x;
      entry.data.z = clamped.z;
      const y = this.vessel.groundHeightAt(clamped.x, clamped.z);
      entry.group.position.set(clamped.x, y, clamped.z);
      currentSpecs.push(entry.data);
    }
    this.vineSystem.rebuildForLayout(
      currentSpecs,
      this.vessel.soilRadius,
      this.vessel.maxSpecimenHeight,
      this.vessel.groundHeightAt,
    );
    this.applyAtmosphereAndLighting();
    this.applyGrowthToScene(true);
    this.setSelectedSpecimen(this.selectedId);
  }

  public setAtmosphere(next: AtmosphereSettings): void {
    this.atmosphere = { ...next };
    this.applyAtmosphereAndLighting();
  }

  public setGrowth(next: GrowthSettings): void {
    this.growth = { ...next };
    this.vineSystem.setVisible(this.growth.enabled);
    this.applyGrowthToScene(true);
  }

  private getEffectiveGrowth(): number {
    return this.growth.enabled
      ? THREE.MathUtils.clamp(this.growth.week / 12, 0, 1)
      : 1.0;
  }

  private applyGrowthToScene(force = false): void {
    const g = this.getEffectiveGrowth();
    if (!force && Math.abs(g - this.lastAppliedGrowth) < 0.0004) return;
    this.lastAppliedGrowth = g;

    for (const [, entry] of this.specimenObjects.entries()) {
      updateSpecimenGrowth(entry.group, g);
    }
    this.vineSystem.update(g, 0, this.elapsed);
  }

  public setLighting(next: LightingSettings): void {
    this.lighting = { ...next };
    this.applyAtmosphereAndLighting();
  }

  public setCameraPreset(preset: CameraPreset): void {
    if (!this.camGoalPos) this.camGoalPos = new THREE.Vector3();
    if (!this.camGoalTarget) this.camGoalTarget = new THREE.Vector3();

    switch (preset) {
      case 'hero':
        this.camGoalPos.set(2.55, 1.95, 3.65);
        this.camGoalTarget.set(0, 0.78, 0);
        break;
      case 'close-up':
        this.camGoalPos.set(1.25, 1.05, 1.85);
        this.camGoalTarget.set(0, 0.48, 0);
        break;
      case 'top-down':
        this.camGoalPos.set(0.05, 3.65, 1.15);
        this.camGoalTarget.set(0, 0.35, 0);
        break;
      case 'low-angle':
        this.camGoalPos.set(-2.35, 0.72, 2.75);
        this.camGoalTarget.set(0, 0.65, 0);
        break;
    }
  }

  private applyAtmosphereAndLighting(): void {
    const { timeOfDay, mist, rain, sunIntensity, fireflies, firefliesEnabled } = this.atmosphere;
    const { growLightIntensity, growLightTint, backdropMood, exposure, autoRotate } = this.lighting;

    this.controls.autoRotate = autoRotate && !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.65;

    // 1. Solar arc & color temperature across 24-hour cycle
    // 6:00 = sunrise, 12:00 = zenith, 18:00 = sunset, 0:00 = midnight moon
    const solarPhase = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const elevationSin = Math.sin(solarPhase);
    const isDay = elevationSin > -0.05;
    const nightFactor = THREE.MathUtils.clamp((-elevationSin + 0.15) / 0.8, 0, 1);

    // Smooth evening & night emergence window (16:45 -> 18:45 ramp up, overnight 1.0, 05:15 -> 07:00 fade out)
    const normalizedHour = ((timeOfDay % 24) + 24) % 24;
    let eveningNightFactor = 0;
    if (normalizedHour >= 18.75 || normalizedHour < 5.25) {
      eveningNightFactor = 1;
    } else if (normalizedHour >= 16.75 && normalizedHour < 18.75) {
      eveningNightFactor = THREE.MathUtils.smoothstep(normalizedHour, 16.75, 18.75);
    } else if (normalizedHour >= 5.25 && normalizedHour < 7) {
      eveningNightFactor = 1 - THREE.MathUtils.smoothstep(normalizedHour, 5.25, 7);
    }

    const az = ((timeOfDay / 24) * Math.PI * 2) - Math.PI * 0.5;
    const elevAngle = isDay
      ? THREE.MathUtils.clamp(elevationSin, 0.08, 0.98) * (Math.PI * 0.46)
      : Math.PI * 0.28;
    const dist = 6.2;
    this.sunLight.position.set(
      Math.cos(az) * Math.cos(elevAngle) * dist,
      Math.max(1.2, Math.sin(elevAngle) * dist),
      Math.sin(az) * Math.cos(elevAngle) * dist,
    );

    // Smooth color blending across Dawn / Noon / Golden Hour / Dusk / Night
    if (timeOfDay >= 5 && timeOfDay < 8.5) {
      const t = (timeOfDay - 5) / 3.5;
      _colorA.setHex(0xff9466).lerp(_colorB.setHex(0xfff0d4), t);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.65, 1.75, t) * sunIntensity;
      this.hemiLight.color.setHex(0x889ec4).lerp(_colorB.setHex(0xb4d6eb), t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.42, 0.72, t);
    } else if (timeOfDay >= 8.5 && timeOfDay < 16) {
      const t = Math.sin(((timeOfDay - 8.5) / 7.5) * Math.PI);
      _colorA.setHex(0xfff3de).lerp(_colorB.setHex(0xffffff), t * 0.5);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.75, 2.25, t) * sunIntensity;
      this.hemiLight.color.setHex(0xb9dcf0);
      this.hemiLight.intensity = 0.78;
    } else if (timeOfDay >= 16 && timeOfDay < 20) {
      const t = (timeOfDay - 16) / 4;
      _colorA.setHex(0xffd296).lerp(_colorB.set(0xd96b52), Math.min(1, t * 1.15));
      if (t > 0.75) _colorA.lerp(_colorB.setHex(0x6d84b8), (t - 0.75) * 4);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.75, 0.55, t) * sunIntensity;
      this.hemiLight.color.setHex(0xa8b0d4).lerp(_colorB.setHex(0x4f6491), t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.66, 0.36, t);
    } else {
      // Night moonlight
      _colorA.setHex(0x9cb9e8);
      this.sunLight.intensity = 0.58 * sunIntensity;
      this.hemiLight.color.setHex(0x4b638f);
      this.hemiLight.intensity = 0.34;
    }

    // Rain slightly softens/cools direct sun
    _colorA.lerp(_colorB.setHex(0xc8dbe6), rain * 0.25);
    this.sunLight.color.copy(_colorA);
    this.sunLight.intensity *= 1 - rain * 0.28;

    // 2. Studio Backdrop & Fog matching horizon
    const palette = BACKDROP_PALETTES[backdropMood];
    const nightDim = isDay ? 1 : 0.72;
    _colorB.setHex(palette.bg);
    if (backdropMood === 'parchment-studio' && !isDay) {
      _colorB.lerp(_colorA.setHex(0x1f242c), 0.75);
    } else {
      _colorB.multiplyScalar(nightDim);
    }

    (this.scene.background as THREE.Color).copy(_colorB);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_colorB);
      this.scene.fog.density = 0.042 + mist * 0.025;
    }

    _colorB.setHex(palette.floor).multiplyScalar(nightDim);
    if (backdropMood === 'parchment-studio' && !isDay) {
      _colorB.setHex(0x282d36);
    }
    this.floorMat.color.copy(_colorB);
    this.hemiLight.groundColor.setHex(palette.hemiGround);

    // 3. Interior Grow-Lamp & Hardware Halo
    const tintHex = GROW_TINTS[growLightTint];
    this.growLight.color.setHex(tintHex);
    this.growLight.intensity = growLightIntensity * 1.65;
    this.vessel.lampHaloMat.emissive.setHex(tintHex);
    this.vessel.lampHaloMat.emissiveIntensity = growLightIntensity * 2.2;

    // 4. Weather, Glass Condensation, Bioluminescence & Wetness
    this.weather.setIntensity(
      mist,
      rain,
      fireflies,
      eveningNightFactor,
      firefliesEnabled,
    );
    _mistTint.setHex(isDay ? 0xe5f1ee : 0x7e97ab);
    _rainTint.setHex(isDay ? 0xd9eef5 : 0x8eaac4);
    this.weather.setTintColor(_mistTint, _rainTint);

    const wetness = Math.min(1, rain * 0.85 + mist * 0.32);
    this.specimenMats.setWetness(wetness);
    this.specimenMats.setNightGlow(Math.max(nightFactor, eveningNightFactor * 0.6));
    this.vineSystem.setWetness(wetness);
    this.vessel.setSoilWetness(wetness);
    this.vessel.setGlassCondensation(Math.min(1, mist * 0.7 + rain * 0.45));

    this.renderer.toneMappingExposure = exposure;
  }

  private startLoop(): void {
    this.clock.getDelta();
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsed += dt;

      // 1. Exponential camera preset damping
      if (this.camGoalPos && this.camGoalTarget) {
        const k = 5.5;
        const alpha = 1 - Math.exp(-k * dt);
        this.camera.position.lerp(this.camGoalPos, alpha);
        this.controls.target.lerp(this.camGoalTarget, alpha);
        if (
          this.camera.position.distanceTo(this.camGoalPos) < 0.012 &&
          this.controls.target.distanceTo(this.camGoalTarget) < 0.012
        ) {
          this.camera.position.copy(this.camGoalPos);
          this.controls.target.copy(this.camGoalTarget);
          this.camGoalPos = null;
          this.camGoalTarget = null;
        }
      }

      this.controls.update();

      // 2. Specimen pop-in spring & gentle mist/breeze frond sway
      const swayAmp = 0.018 + this.atmosphere.mist * 0.015 + this.atmosphere.rain * 0.025;
      for (const [, entry] of this.specimenObjects.entries()) {
        if (entry.popProgress < 1) {
          entry.popProgress = Math.min(1, entry.popProgress + dt * 4.2);
          const p = entry.popProgress;
          // Smooth overshoot spring curve
          const ease = 1 - Math.pow(1 - p, 3) * Math.cos(p * Math.PI * 1.4);
          entry.group.scale.setScalar(entry.data.scale * Math.max(0.01, ease));
        }

        const targets = entry.group.userData.swayTargets as
          | Array<{ obj: THREE.Object3D; phase: number; baseRotX: number; baseRotZ: number }>
          | undefined;
        if (targets) {
          for (let i = 0; i < targets.length; i++) {
            const st = targets[i];
            st.obj.rotation.x =
              st.baseRotX + Math.sin(this.elapsed * 1.35 + st.phase) * swayAmp;
            st.obj.rotation.z =
              st.baseRotZ + Math.cos(this.elapsed * 1.05 + st.phase * 1.3) * (swayAmp * 0.7);
          }
        }
      }

      // 3. Weather & Botanical Vine Breeze / Growth Simulation
      this.weather.update(dt, this.elapsed);
      this.vineSystem.update(this.getEffectiveGrowth(), dt, this.elapsed);

      // 4. Render frame
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = requestAnimationFrame(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public captureWallpaper(width: number, height: number, stampLabel?: string): string {
    const prevWidth = this.container.clientWidth || window.innerWidth;
    const prevHeight = this.container.clientHeight || window.innerHeight;
    const prevPixelRatio = this.renderer.getPixelRatio();
    const prevAspect = this.camera.aspect;

    // Temporarily hide interactive selection/placement indicators
    const prevReticle = this.reticleMesh.visible;
    const prevSelection = this.selectionRing.visible;
    this.reticleMesh.visible = false;
    this.selectionRing.visible = false;

    // Resize canvas cleanly to exact target wallpaper resolution
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.weather.setPixelRatio(Math.max(1, height / Math.max(1, prevHeight)));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // Render synchronously right before extracting PNG
    this.renderer.render(this.scene, this.camera);

    let dataUrl: string;
    if (stampLabel) {
      const composite = document.createElement('canvas');
      composite.width = width;
      composite.height = height;
      const ctx = composite.getContext('2d');
      if (ctx) {
        ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
        const pad = Math.round(Math.min(width, height) * 0.032);
        const fontSize = Math.max(18, Math.round(Math.min(width, height) * 0.022));
        ctx.font = `500 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = 'rgba(239, 238, 232, 0.72)';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 8;
        ctx.fillText(stampLabel, width - pad, height - pad);
        dataUrl = composite.toDataURL('image/png');
      } else {
        dataUrl = this.renderer.domElement.toDataURL('image/png');
      }
    } else {
      dataUrl = this.renderer.domElement.toDataURL('image/png');
    }

    // Restore viewport size & interactive overlays
    this.renderer.setPixelRatio(prevPixelRatio);
    this.renderer.setSize(prevWidth, prevHeight, false);
    this.weather.setPixelRatio(prevPixelRatio);
    this.camera.aspect = prevAspect;
    this.camera.updateProjectionMatrix();
    this.reticleMesh.visible = prevReticle;
    this.selectionRing.visible = prevSelection;
    this.renderer.render(this.scene, this.camera);

    return dataUrl;
  }

  private disposeObjectTree(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        if (child.material instanceof THREE.MeshBasicMaterial) {
          child.material.dispose();
        }
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();

    for (const [, entry] of this.specimenObjects.entries()) {
      this.disposeObjectTree(entry.group);
    }
    this.specimenObjects.clear();

    this.weather.dispose();
    this.vineSystem.dispose();
    this.vessel.dispose();
    this.specimenMats.dispose();
    this.textures.dispose();
    this.studioFloor.geometry.dispose();
    this.floorMat.dispose();
    this.reticleMesh.geometry.dispose();
    (this.reticleMesh.material as THREE.Material).dispose();
    this.selectionRing.geometry.dispose();
    (this.selectionRing.material as THREE.Material).dispose();
    this.envRenderTarget.dispose();
    this.controls.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
