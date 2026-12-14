import * as THREE from 'three';
import type { ProceduralTextures } from './textures';

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();

interface MistParticle {
  x: number;
  y: number;
  z: number;
  radius: number;
  angle: number;
  speed: number;
  bobPhase: number;
}

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
  len: number;
}

interface SplashRing {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  active: boolean;
}

interface FireflyParticle {
  angle: number;
  radius: number;
  baseY: number;
  orbitSpeed: number;
  radialFreq: number;
  bobFreq: number;
  flutterFreq: number;
  phase: number;
  flutterPhase: number;
}

interface SporeParticle {
  angle: number;
  radius: number;
  life: number;
  speedY: number;
  swirlSpeed: number;
  wobbleFreq: number;
  phase: number;
}

const FIREFLY_VERTEX_SHADER = `
  attribute float aPhase;
  attribute float aBlinkRate;
  attribute float aSize;
  attribute float aActive;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vGlow;
  varying float vActive;

  void main() {
    float wave = sin(uTime * aBlinkRate + aPhase) * 0.5 + 0.5;
    float pulse = pow(wave, 2.1) * 0.88 + 0.12;
    vGlow = pulse;
    vActive = aActive;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPosition.z);
    gl_PointSize = aSize * aActive * (0.68 + pulse * 0.62) * uPixelRatio * (320.0 / dist);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FIREFLY_FRAGMENT_SHADER = `
  uniform float uOpacity;

  varying float vGlow;
  varying float vActive;

  void main() {
    if (vActive < 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float core = exp(-d * d * 15.0);
    float halo = exp(-d * d * 3.6) * 0.68;
    float alpha = (core + halo) * vGlow * uOpacity;

    vec3 haloColor = vec3(0.72, 0.96, 0.34);
    vec3 coreColor = vec3(1.0, 0.96, 0.64);
    vec3 color = mix(haloColor, coreColor, clamp(core * 1.15, 0.0, 1.0));

    gl_FragColor = vec4(color * (0.85 + core * 0.65), alpha);
  }
`;

const SPORE_VERTEX_SHADER = `
  attribute float aPhase;
  attribute float aHue;
  attribute float aSize;
  attribute float aFade;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vTwinkle;
  varying float vHue;
  varying float vFade;

  void main() {
    float twinkle = 0.52 + 0.48 * sin(uTime * 1.85 + aPhase);
    vTwinkle = twinkle;
    vHue = aHue;
    vFade = aFade;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPosition.z);
    gl_PointSize = aSize * aFade * (0.78 + twinkle * 0.42) * uPixelRatio * (260.0 / dist);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SPORE_FRAGMENT_SHADER = `
  uniform float uOpacity;

  varying float vTwinkle;
  varying float vHue;
  varying float vFade;

  void main() {
    if (vFade < 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float core = exp(-d * d * 12.0);
    float aura = exp(-d * d * 3.2) * 0.55;
    float alpha = (core + aura) * vTwinkle * vFade * uOpacity;

    vec3 emerald = vec3(0.45, 0.98, 0.72);
    vec3 aqua = vec3(0.38, 0.88, 0.98);
    vec3 baseColor = mix(emerald, aqua, vHue);
    vec3 color = mix(baseColor, vec3(0.88, 1.0, 0.94), core * 0.6);

    gl_FragColor = vec4(color, alpha);
  }
`;

export class WeatherSystem {
  public readonly group = new THREE.Group();
  private mistPoints: THREE.Points;
  private mistGeo: THREE.BufferGeometry;
  private mistMat: THREE.PointsMaterial;
  private mistData: MistParticle[] = [];

  private rainInst: THREE.InstancedMesh;
  private rainGeo: THREE.CylinderGeometry;
  private rainMat: THREE.MeshBasicMaterial;
  private rainDrops: RainDrop[] = [];
  private readonly maxDrops = 160;

  private splashInst: THREE.InstancedMesh;
  private splashGeo: THREE.RingGeometry;
  private splashMat: THREE.MeshBasicMaterial;
  private splashes: SplashRing[] = [];
  private readonly maxSplashes = 28;
  private nextSplashIdx = 0;

  private fireflyPoints: THREE.Points;
  private fireflyGeo: THREE.BufferGeometry;
  private fireflyMat: THREE.ShaderMaterial;
  private fireflyData: FireflyParticle[] = [];
  private fireflyActiveArr: Float32Array;

  private sporePoints: THREE.Points;
  private sporeGeo: THREE.BufferGeometry;
  private sporeMat: THREE.ShaderMaterial;
  private sporeData: SporeParticle[] = [];
  private sporeFadeArr: Float32Array;

  private mistIntensity = 0.4;
  private rainIntensity = 0.25;
  private fireflyIntensity = 0.45;
  private firefliesEnabled = true;
  private eveningNightFactor = 0.0;
  private soilRadius = 1.1;
  private maxCanopyHeight = 1.72;
  private getGroundY: (x: number, z: number) => number;

  constructor(
    textures: ProceduralTextures,
    soilRadius: number,
    getGroundY: (x: number, z: number) => number,
    maxCanopyHeight = 1.72,
    pixelRatio = 1,
  ) {
    this.soilRadius = soilRadius;
    this.maxCanopyHeight = maxCanopyHeight;
    this.getGroundY = getGroundY;

    // 1. Volumetric Drifting Mist Clouds inside & just above soil bed
    const mistCount = 68;
    const mistPositions = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * (soilRadius * 0.92);
      const y = 0.3 + Math.random() * 0.72;
      this.mistData.push({
        x: Math.cos(ang) * rad,
        y,
        z: Math.sin(ang) * rad,
        radius: rad,
        angle: ang,
        speed: (0.12 + Math.random() * 0.18) * (i % 2 === 0 ? 1 : -1),
        bobPhase: Math.random() * Math.PI * 2,
      });
      mistPositions[i * 3] = this.mistData[i].x;
      mistPositions[i * 3 + 1] = y;
      mistPositions[i * 3 + 2] = this.mistData[i].z;
    }

    this.mistGeo = new THREE.BufferGeometry();
    this.mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));

    this.mistMat = new THREE.PointsMaterial({
      map: textures.mistSprite,
      color: 0xe6f2ef,
      size: 0.72,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.mistPoints = new THREE.Points(this.mistGeo, this.mistMat);
    this.mistPoints.renderOrder = 6;
    this.mistPoints.frustumCulled = false;
    this.group.add(this.mistPoints);

    // 2. Gentle Rain Streaks inside vessel canopy
    this.rainGeo = new THREE.CylinderGeometry(0.0022, 0.0028, 1, 5);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xd6eef7,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.rainInst = new THREE.InstancedMesh(this.rainGeo, this.rainMat, this.maxDrops);
    this.rainInst.renderOrder = 7;
    this.rainInst.frustumCulled = false;

    for (let i = 0; i < this.maxDrops; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * (soilRadius * 0.9);
      this.rainDrops.push({
        x: Math.cos(ang) * rad,
        y: 0.35 + Math.random() * 1.45,
        z: Math.sin(ang) * rad,
        speed: 1.55 + Math.random() * 0.9,
        len: 0.055 + Math.random() * 0.055,
      });
    }
    this.group.add(this.rainInst);

    // 3. Soft Surface Rain Splash Rings
    this.splashGeo = new THREE.RingGeometry(0.015, 0.024, 18);
    this.splashGeo.rotateX(-Math.PI / 2);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: 0xdaf0f5,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.splashInst = new THREE.InstancedMesh(this.splashGeo, this.splashMat, this.maxSplashes);
    this.splashInst.renderOrder = 5;
    this.splashInst.frustumCulled = false;

    for (let i = 0; i < this.maxSplashes; i++) {
      this.splashes.push({ x: 0, y: 0.25, z: 0, age: 1, life: 0.5, active: false });
      _scale.set(0, 0, 0);
      _mat4.compose(_pos.set(0, -10, 0), _quat, _scale);
      this.splashInst.setMatrixAt(i, _mat4);
    }
    this.splashInst.instanceMatrix.needsUpdate = true;
    this.group.add(this.splashInst);

    // 4. Procedural Fluttering Fireflies (ShaderMaterial)
    const fireflyCount = 34;
    const fireflyPos = new Float32Array(fireflyCount * 3);
    const fireflyPhases = new Float32Array(fireflyCount);
    const fireflyBlinkRates = new Float32Array(fireflyCount);
    const fireflySizes = new Float32Array(fireflyCount);
    this.fireflyActiveArr = new Float32Array(fireflyCount);

    for (let i = 0; i < fireflyCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = (0.14 + Math.random() * 0.68) * soilRadius;
      const y = 0.38 + Math.random() * 0.78;
      this.fireflyData.push({
        angle: ang,
        radius: rad,
        baseY: y,
        orbitSpeed: (0.24 + Math.random() * 0.34) * (i % 2 === 0 ? 1 : -1),
        radialFreq: 0.7 + Math.random() * 0.9,
        bobFreq: 1.2 + Math.random() * 1.1,
        flutterFreq: 11.0 + Math.random() * 7.0,
        phase: Math.random() * Math.PI * 2,
        flutterPhase: Math.random() * Math.PI * 2,
      });
      fireflyPos[i * 3] = Math.cos(ang) * rad;
      fireflyPos[i * 3 + 1] = y;
      fireflyPos[i * 3 + 2] = Math.sin(ang) * rad;
      fireflyPhases[i] = Math.random() * Math.PI * 2;
      fireflyBlinkRates[i] = 1.1 + Math.random() * 1.35;
      fireflySizes[i] = 0.38 + Math.random() * 0.24;
      this.fireflyActiveArr[i] = 1.0;
    }

    this.fireflyGeo = new THREE.BufferGeometry();
    this.fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
    this.fireflyGeo.setAttribute('aPhase', new THREE.BufferAttribute(fireflyPhases, 1));
    this.fireflyGeo.setAttribute('aBlinkRate', new THREE.BufferAttribute(fireflyBlinkRates, 1));
    this.fireflyGeo.setAttribute('aSize', new THREE.BufferAttribute(fireflySizes, 1));
    this.fireflyGeo.setAttribute('aActive', new THREE.BufferAttribute(this.fireflyActiveArr, 1));

    this.fireflyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: FIREFLY_VERTEX_SHADER,
      fragmentShader: FIREFLY_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.fireflyPoints = new THREE.Points(this.fireflyGeo, this.fireflyMat);
    this.fireflyPoints.renderOrder = 9;
    this.fireflyPoints.frustumCulled = false;
    this.fireflyPoints.visible = false;
    this.group.add(this.fireflyPoints);

    // 5. Bioluminescent Forest Spores rising & swirling from moss & mushrooms (ShaderMaterial)
    const sporeCount = 64;
    const sporePos = new Float32Array(sporeCount * 3);
    const sporePhases = new Float32Array(sporeCount);
    const sporeHues = new Float32Array(sporeCount);
    const sporeSizes = new Float32Array(sporeCount);
    this.sporeFadeArr = new Float32Array(sporeCount);

    for (let i = 0; i < sporeCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = (0.1 + Math.random() * 0.78) * soilRadius;
      this.sporeData.push({
        angle: ang,
        radius: rad,
        life: Math.random(),
        speedY: 0.085 + Math.random() * 0.095,
        swirlSpeed: (0.16 + Math.random() * 0.25) * (i % 2 === 0 ? 1 : -1),
        wobbleFreq: 2.0 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
      });
      sporePos[i * 3] = Math.cos(ang) * rad;
      sporePos[i * 3 + 1] = 0.35 + Math.random() * 0.8;
      sporePos[i * 3 + 2] = Math.sin(ang) * rad;
      sporePhases[i] = Math.random() * Math.PI * 2;
      sporeHues[i] = Math.random();
      sporeSizes[i] = 0.19 + Math.random() * 0.17;
      this.sporeFadeArr[i] = 1.0;
    }

    this.sporeGeo = new THREE.BufferGeometry();
    this.sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
    this.sporeGeo.setAttribute('aPhase', new THREE.BufferAttribute(sporePhases, 1));
    this.sporeGeo.setAttribute('aHue', new THREE.BufferAttribute(sporeHues, 1));
    this.sporeGeo.setAttribute('aSize', new THREE.BufferAttribute(sporeSizes, 1));
    this.sporeGeo.setAttribute('aFade', new THREE.BufferAttribute(this.sporeFadeArr, 1));

    this.sporeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: SPORE_VERTEX_SHADER,
      fragmentShader: SPORE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.sporePoints = new THREE.Points(this.sporeGeo, this.sporeMat);
    this.sporePoints.renderOrder = 8;
    this.sporePoints.frustumCulled = false;
    this.sporePoints.visible = false;
    this.group.add(this.sporePoints);
  }

  public setVesselBounds(
    soilRadius: number,
    getGroundY: (x: number, z: number) => number,
    maxCanopyHeight = this.maxCanopyHeight,
  ): void {
    this.soilRadius = soilRadius;
    this.getGroundY = getGroundY;
    this.maxCanopyHeight = maxCanopyHeight;
  }

  public setPixelRatio(pixelRatio: number): void {
    this.fireflyMat.uniforms.uPixelRatio.value = pixelRatio;
    this.sporeMat.uniforms.uPixelRatio.value = pixelRatio;
  }

  public setIntensity(
    mist: number,
    rain: number,
    fireflies = this.fireflyIntensity,
    eveningNightFactor = this.eveningNightFactor,
    firefliesEnabled = this.firefliesEnabled,
  ): void {
    this.mistIntensity = THREE.MathUtils.clamp(mist, 0, 1);
    this.rainIntensity = THREE.MathUtils.clamp(rain, 0, 1);
    this.fireflyIntensity = THREE.MathUtils.clamp(fireflies, 0, 1);
    this.eveningNightFactor = THREE.MathUtils.clamp(eveningNightFactor, 0, 1);
    this.firefliesEnabled = firefliesEnabled;

    this.mistPoints.visible = this.mistIntensity > 0.01;
    this.mistMat.opacity = this.mistIntensity * 0.42;
    this.mistMat.size = 0.52 + this.mistIntensity * 0.42;

    const activeDrops = Math.round(this.rainIntensity * this.maxDrops);
    this.rainInst.count = activeDrops;
    this.rainInst.visible = activeDrops > 0;
    this.rainMat.opacity = 0.28 + this.rainIntensity * 0.34;
    this.splashInst.visible = activeDrops > 0;

    // Fireflies & bioluminescent spores flutter inside the terrarium during evening & night when enabled
    const lumStrength = this.firefliesEnabled
      ? this.fireflyIntensity * this.eveningNightFactor
      : 0;
    const showBio = lumStrength > 0.015;

    this.fireflyPoints.visible = showBio;
    this.fireflyMat.uniforms.uOpacity.value = Math.min(1.0, lumStrength * 1.15);

    this.sporePoints.visible = showBio;
    this.sporeMat.uniforms.uOpacity.value = Math.min(0.9, lumStrength * 0.92);
  }

  public setTintColor(mistColor: THREE.Color, rainColor: THREE.Color): void {
    this.mistMat.color.copy(mistColor);
    this.rainMat.color.copy(rainColor);
    this.splashMat.color.copy(rainColor);
  }

  public update(dt: number, elapsed: number): void {
    // Update drifting mist positions
    if (this.mistPoints.visible) {
      const posAttr = this.mistGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.mistData.length; i++) {
        const p = this.mistData[i];
        p.angle += p.speed * dt;
        const r = Math.min(this.soilRadius * 0.9, p.radius);
        const x = Math.cos(p.angle) * r;
        const z = Math.sin(p.angle) * r;
        const y = p.y + Math.sin(elapsed * 0.45 + p.bobPhase) * 0.055;
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
    }

    // Update falling gentle rain drops
    const activeDrops = this.rainInst.count;
    if (activeDrops > 0) {
      const topY = 1.72;
      _quat.identity();
      for (let i = 0; i < activeDrops; i++) {
        const d = this.rainDrops[i];
        d.y -= d.speed * (0.75 + this.rainIntensity * 0.45) * dt;
        const floorY = this.getGroundY(d.x, d.z) + 0.02;

        if (d.y <= floorY) {
          const s = this.splashes[this.nextSplashIdx];
          s.x = d.x;
          s.y = floorY;
          s.z = d.z;
          s.age = 0;
          s.life = 0.42 + Math.random() * 0.2;
          s.active = true;
          this.nextSplashIdx = (this.nextSplashIdx + 1) % this.maxSplashes;

          const ang = Math.random() * Math.PI * 2;
          const rad = Math.sqrt(Math.random()) * (this.soilRadius * 0.88);
          d.x = Math.cos(ang) * rad;
          d.z = Math.sin(ang) * rad;
          d.y = topY - Math.random() * 0.35;
        }

        _pos.set(d.x, d.y, d.z);
        _scale.set(1, d.len, 1);
        _mat4.compose(_pos, _quat, _scale);
        this.rainInst.setMatrixAt(i, _mat4);
      }
      this.rainInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < this.maxSplashes; i++) {
        const s = this.splashes[i];
        if (!s.active) {
          _scale.set(0, 0, 0);
          _mat4.compose(_pos.set(0, -10, 0), _quat, _scale);
          this.splashInst.setMatrixAt(i, _mat4);
          continue;
        }
        s.age += dt;
        if (s.age >= s.life) {
          s.active = false;
          _scale.set(0, 0, 0);
          _mat4.compose(_pos.set(0, -10, 0), _quat, _scale);
          this.splashInst.setMatrixAt(i, _mat4);
        } else {
          const t = s.age / s.life;
          const sc = 0.6 + t * 2.1;
          _pos.set(s.x, s.y, s.z);
          _scale.set(sc, 1, sc);
          _mat4.compose(_pos, _quat, _scale);
          this.splashInst.setMatrixAt(i, _mat4);
        }
      }
      this.splashInst.instanceMatrix.needsUpdate = true;
    }

    const ceilingY = Math.min(1.42, this.maxCanopyHeight - 0.16);

    // Update fluttering fireflies inside glass dome bounds
    if (this.fireflyPoints.visible) {
      this.fireflyMat.uniforms.uTime.value = elapsed;
      const fPos = this.fireflyGeo.attributes.position as THREE.BufferAttribute;
      const fActive = this.fireflyGeo.attributes.aActive as THREE.BufferAttribute;
      const visibleCount = Math.max(
        4,
        Math.round(this.fireflyIntensity * this.fireflyData.length),
      );

      for (let i = 0; i < this.fireflyData.length; i++) {
        if (i >= visibleCount) {
          this.fireflyActiveArr[i] = 0;
          continue;
        }
        this.fireflyActiveArr[i] = 1;
        const f = this.fireflyData[i];
        f.angle += (f.orbitSpeed + Math.sin(elapsed * 0.9 + f.phase) * 0.12) * dt;

        const maxR = this.soilRadius * 0.8;
        const baseR = Math.min(maxR, f.radius);
        const r = THREE.MathUtils.clamp(
          baseR + Math.sin(elapsed * f.radialFreq + f.phase) * 0.11,
          0.08,
          maxR,
        );
        const flutterX = Math.sin(elapsed * f.flutterFreq + f.flutterPhase) * 0.012;
        const flutterZ = Math.cos(elapsed * (f.flutterFreq * 0.93) + f.flutterPhase) * 0.012;
        const x = Math.cos(f.angle) * r + flutterX;
        const z = Math.sin(f.angle) * r + flutterZ;

        const floorY = this.getGroundY(x, z) + 0.14;
        const span = Math.max(0.25, ceilingY - floorY);
        const targetY =
          floorY +
          THREE.MathUtils.clamp((f.baseY - 0.35) / 0.85, 0.08, 0.92) * span +
          Math.sin(elapsed * f.bobFreq + f.phase * 1.7) * 0.095 +
          Math.sin(elapsed * f.flutterFreq + f.flutterPhase) * 0.011;

        fPos.setXYZ(i, x, THREE.MathUtils.clamp(targetY, floorY, ceilingY), z);
      }
      fPos.needsUpdate = true;
      fActive.needsUpdate = true;
    }

    // Update rising bioluminescent spores inside terrarium
    if (this.sporePoints.visible) {
      this.sporeMat.uniforms.uTime.value = elapsed;
      const sPos = this.sporeGeo.attributes.position as THREE.BufferAttribute;
      const sFade = this.sporeGeo.attributes.aFade as THREE.BufferAttribute;
      const visibleSpores = Math.max(
        8,
        Math.round(this.fireflyIntensity * this.sporeData.length),
      );

      for (let i = 0; i < this.sporeData.length; i++) {
        if (i >= visibleSpores) {
          this.sporeFadeArr[i] = 0;
          continue;
        }
        const sp = this.sporeData[i];
        sp.life += sp.speedY * dt;
        if (sp.life >= 1) {
          sp.life -= 1;
          sp.angle = Math.random() * Math.PI * 2;
          sp.radius = (0.1 + Math.random() * 0.78) * this.soilRadius;
        }
        sp.angle += sp.swirlSpeed * dt;

        const maxR = this.soilRadius * 0.82;
        const r = Math.min(
          maxR,
          sp.radius + Math.sin(elapsed * sp.wobbleFreq + sp.phase) * 0.05,
        );
        const x = Math.cos(sp.angle) * r + Math.sin(elapsed * 3.1 + sp.phase) * 0.014;
        const z = Math.sin(sp.angle) * r + Math.cos(elapsed * 2.7 + sp.phase) * 0.014;

        const floorY = this.getGroundY(x, z) + 0.05;
        const y = THREE.MathUtils.lerp(floorY, ceilingY, sp.life);

        // Smooth fade in from moss bed and fade out before reaching dome apex
        const fadeIn = THREE.MathUtils.smoothstep(sp.life, 0.0, 0.18);
        const fadeOut = 1 - THREE.MathUtils.smoothstep(sp.life, 0.72, 1.0);
        this.sporeFadeArr[i] = fadeIn * fadeOut;

        sPos.setXYZ(i, x, y, z);
      }
      sPos.needsUpdate = true;
      sFade.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.mistGeo.dispose();
    this.mistMat.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.splashGeo.dispose();
    this.splashMat.dispose();
    this.fireflyGeo.dispose();
    this.fireflyMat.dispose();
    this.sporeGeo.dispose();
    this.sporeMat.dispose();
  }
}
