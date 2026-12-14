export type SpecimenType = 'fern' | 'moss' | 'stone' | 'driftwood' | 'mushroom';

export type VesselShape = 'bell-jar' | 'wardian' | 'bowl';

export type BackdropMood = 'forest-charcoal' | 'warm-slate' | 'parchment-studio' | 'midnight';

export type GrowLightTint = 'warm-amber' | 'botanical-white' | 'twilight-teal' | 'moonlight';

export type CameraPreset = 'hero' | 'close-up' | 'top-down' | 'low-angle';

export type ToolMode = 'select' | SpecimenType;

export interface SpecimenData {
  id: string;
  type: SpecimenType;
  variant: number; // 0, 1, 2
  x: number;
  z: number;
  rotationY: number;
  scale: number;
  seed: number;
}

export type TimeMode = 'live' | 'cycle';

export interface AtmosphereSettings {
  timeOfDay: number; // 0..24 hours (e.g. 9.5 = 9:30 AM)
  mist: number; // 0..1
  rain: number; // 0..1
  sunIntensity: number; // 0.3..1.8
  fireflies: number; // 0..1
  firefliesEnabled: boolean;
  timeMode: TimeMode;
}

export interface GrowthSettings {
  enabled: boolean;
  week: number; // 0..12 simulated weeks
  speed: number; // 0.5, 1, 2.5 multiplier
  playing: boolean;
}

export interface LightingSettings {
  growLightIntensity: number; // 0..2
  growLightTint: GrowLightTint;
  backdropMood: BackdropMood;
  exposure: number; // 0.7..1.5
  autoRotate: boolean;
}

export interface AudioSettings {
  enabled: boolean;
  masterVolume: number; // 0..1
  rainVolume: number; // 0..1
  windVolume: number; // 0..1
  creekVolume: number; // 0..1
  birdsVolume: number; // 0..1
  syncWithWeather: boolean;
}

export interface ExportResolution {
  id: string;
  label: string;
  width: number;
  height: number;
  ratioLabel: string;
}

export interface TerrariumPreset {
  id: string;
  name: string;
  vessel: VesselShape;
  atmosphere: AtmosphereSettings;
  lighting: LightingSettings;
  specimens: SpecimenData[];
}
