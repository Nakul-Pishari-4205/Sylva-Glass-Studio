import {
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudFog,
  CloudRain,
  Copy,
  Download,
  HelpCircle,
  Lamp,
  Layers,
  Leaf,
  Moon,
  MousePointer,
  Mountain,
  Pause,
  Play,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Shuffle,
  SlidersHorizontal,
  Sprout,
  Sun,
  Trash2,
  Trees,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useState } from 'react';
import { EXPORT_RESOLUTIONS, TERRARIUM_PRESETS, getCurrentLocalHour } from '../data/presets';
import type {
  AtmosphereSettings,
  AudioSettings,
  BackdropMood,
  CameraPreset,
  ExportResolution,
  GrowLightTint,
  GrowthSettings,
  LightingSettings,
  SpecimenData,
  SpecimenType,
  ToolMode,
  VesselShape,
} from '../types/terrarium';

export type DockTab = 'arrange' | 'growth' | 'atmosphere' | 'lighting' | 'audio' | 'export';

interface StudioHUDProps {
  specimens: SpecimenData[];
  selectedSpecimen: SpecimenData | null;
  toolMode: ToolMode;
  activeVariant: number;
  vesselShape: VesselShape;
  atmosphere: AtmosphereSettings;
  lighting: LightingSettings;
  growth: GrowthSettings;
  audio: AudioSettings;
  activePresetId: string;
  cameraPreset: CameraPreset;
  dockCollapsed: boolean;
  isParchmentBackdrop: boolean;
  canUndo: boolean;
  canRedo: boolean;
  lastExportUrl: string | null;
  lastExportName: string | null;
  onToggleDock: () => void;
  onOpenGuide: () => void;
  onSelectTool: (mode: ToolMode) => void;
  onChangeVariant: (variant: number) => void;
  onUpdateSelected: (patch: Partial<SpecimenData>) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onScatterGarden: () => void;
  onApplyPreset: (presetId: string) => void;
  onClearAll: () => void;
  onChangeVessel: (shape: VesselShape) => void;
  onChangeAtmosphere: (next: AtmosphereSettings) => void;
  onChangeLighting: (next: LightingSettings) => void;
  onChangeGrowth: (next: GrowthSettings) => void;
  onChangeAudio: (next: AudioSettings) => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onExportWallpaper: (res: ExportResolution, includeStamp: boolean) => void;
}

const MushroomIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 13a8 8 0 0 1 16 0Z" />
    <path d="M10 13v6a2 2 0 0 0 4 0v-6" />
  </svg>
);

const FireflyIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="14" r="3.5" />
    <path d="M9.5 11.5C7 9 6 6.5 8 5.5s4 2 4 4" />
    <path d="M14.5 11.5C17 9 18 6.5 16 5.5s-4 2-4 4" />
    <path d="M12 17.5v2" />
  </svg>
);

function formatClock(hourFloat: number): string {
  const normalized = ((hourFloat % 24) + 24) % 24;
  const totalSeconds = Math.floor(normalized * 3600) % 86400;
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function isDaylightHour(hourFloat: number): boolean {
  const solarPhase = ((hourFloat - 6) / 24) * Math.PI * 2;
  return Math.sin(solarPhase) > -0.05;
}

function isEveningOrNightHour(hourFloat: number): boolean {
  const h = ((hourFloat % 24) + 24) % 24;
  return h >= 16.75 || h < 7;
}

function getDayPhaseLabel(hourFloat: number): string {
  const normalized = ((hourFloat % 24) + 24) % 24;
  if (isDaylightHour(normalized)) {
    if (normalized < 8.5) return 'Daylight · Dawn';
    if (normalized < 16) return 'Daylight';
    return 'Daylight · Golden Hour';
  }
  if (normalized >= 18 && normalized < 20.5) return 'Night · Dusk';
  return 'Night';
}

const VESSEL_LABELS: Record<VesselShape, string> = {
  'bell-jar': 'Bell Jar',
  wardian: 'Wardian House',
  bowl: 'Bonsai Bowl',
};

const TINT_SWATCHES: Array<{ id: GrowLightTint; label: string; hex: string }> = [
  { id: 'warm-amber', label: 'Warm Amber', hex: '#e8b36b' },
  { id: 'botanical-white', label: 'Daylight', hex: '#eef5e4' },
  { id: 'twilight-teal', label: 'Teal', hex: '#63cfc2' },
  { id: 'moonlight', label: 'Moonlight', hex: '#88aae8' },
];

const BACKDROP_OPTIONS: Array<{ id: BackdropMood; label: string; swatch: string }> = [
  { id: 'forest-charcoal', label: 'Charcoal', swatch: '#141c17' },
  { id: 'warm-slate', label: 'Warm Slate', swatch: '#272925' },
  { id: 'parchment-studio', label: 'Parchment', swatch: '#d6d0c2' },
  { id: 'midnight', label: 'Midnight', swatch: '#0c1018' },
];

const VARIANT_NAMES: Record<SpecimenType, [string, string, string]> = {
  fern: ['Sword Fern', 'Maidenhair', 'Ribbon Fern'],
  moss: ['Velvet Cushion', 'Spore Carpet', 'Bog Mound'],
  stone: ['Layered Slate', 'River Cobble', 'Granite Cairn'],
  driftwood: ['Root Spire', 'Creek Branch', 'Hollow Log'],
  mushroom: ['Amber Mycena', 'Mooncaps', 'Toadstool'],
};

export const StudioHUD: React.FC<StudioHUDProps> = ({
  specimens,
  selectedSpecimen,
  toolMode,
  activeVariant,
  vesselShape,
  atmosphere,
  lighting,
  growth,
  audio,
  activePresetId,
  cameraPreset,
  dockCollapsed,
  isParchmentBackdrop,
  canUndo,
  canRedo,
  lastExportUrl,
  lastExportName,
  onToggleDock,
  onOpenGuide,
  onSelectTool,
  onChangeVariant,
  onUpdateSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onUndo,
  onRedo,
  onScatterGarden,
  onApplyPreset,
  onClearAll,
  onChangeVessel,
  onChangeAtmosphere,
  onChangeLighting,
  onChangeGrowth,
  onChangeAudio,
  onSelectCameraPreset,
  onExportWallpaper,
}) => {
  const [activeTab, setActiveTab] = useState<DockTab>('arrange');
  const [selectedResolution, setSelectedResolution] = useState<ExportResolution>(EXPORT_RESOLUTIONS[0]);
  const [includeStamp, setIncludeStamp] = useState<boolean>(false);

  const topTextClass = isParchmentBackdrop
    ? 'text-[#1c211d]'
    : 'text-[#efeee8]';
  const topMutedClass = isParchmentBackdrop
    ? 'text-[#4e5850]'
    : 'text-[#9aa59d]';

  const tabs: Array<{ id: DockTab; label: string; icon: React.ReactNode }> = [
    { id: 'arrange', label: 'Arrange', icon: <Sprout className="w-3.5 h-3.5" /> },
    { id: 'growth', label: 'Growth', icon: <Leaf className="w-3.5 h-3.5" /> },
    { id: 'atmosphere', label: 'Atmosphere', icon: <Sun className="w-3.5 h-3.5" /> },
    { id: 'lighting', label: 'Lighting & Glass', icon: <Lamp className="w-3.5 h-3.5" /> },
    { id: 'audio', label: 'Soundscape', icon: <Volume2 className="w-3.5 h-3.5" /> },
    { id: 'export', label: 'Export', icon: <Camera className="w-3.5 h-3.5" /> },
  ];

  const growthStageLabel = !growth.enabled
    ? 'Mature Canopy'
    : growth.week < 2.5
      ? 'Sprouting Rhizomes'
      : growth.week < 6.0
        ? 'Unfurling Fronds & Moss'
        : growth.week < 10.0
          ? 'Vining & Spore Stalks'
          : 'Lush Established Canopy';

  const selectedDeg = selectedSpecimen
    ? Math.round((((selectedSpecimen.rotationY * 180) / Math.PI) % 360 + 360) % 360)
    : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Top Minimal Header Bar */}
      <header className="flex items-start justify-between gap-4 px-5 pt-4 sm:px-7 sm:pt-5">
        <div className="pointer-events-auto select-none">
          <h1 className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-none ${topTextClass}`}>
            Sylva Glass
          </h1>
          <div className={`mt-1.5 flex flex-wrap items-center gap-2 text-xs font-mono-tabular ${topMutedClass}`}>
            <span>{specimens.length} {specimens.length === 1 ? 'specimen' : 'specimens'}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              {isDaylightHour(atmosphere.timeOfDay) ? (
                <Sun className="w-3 h-3 text-[#e6c17a]" />
              ) : (
                <Moon className="w-3 h-3 text-[#8eaee8]" />
              )}
              <span>
                {formatClock(atmosphere.timeOfDay)} · {getDayPhaseLabel(atmosphere.timeOfDay)} ·{' '}
                {atmosphere.timeMode === 'live' ? 'Live' : '24h Cycle'}
              </span>
            </span>
            {growth.enabled && (
              <>
                <span aria-hidden="true">·</span>
                <span>Week {growth.week.toFixed(1)} / 12</span>
              </>
            )}
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">{VESSEL_LABELS[vesselShape]}</span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">Created by Pishari Nakul</span>
          </div>
        </div>

        {/* Top-Right Compact Camera & Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="hidden lg:flex items-center gap-1 rounded-lg bg-[#111512]/90 border border-white/10 p-1">
            {(
              [
                ['hero', 'Hero'],
                ['close-up', 'Macro'],
                ['top-down', 'Top'],
                ['low-angle', 'Low'],
              ] as Array<[CameraPreset, string]>
            ).map(([presetId, label]) => (
              <button
                key={presetId}
                type="button"
                onClick={() => onSelectCameraPreset(presetId)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cameraPreset === presetId
                    ? 'bg-[#28362c] text-[#efeee8]'
                    : 'text-[#a3aea6] hover:text-[#efeee8]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onChangeAtmosphere({
                ...atmosphere,
                firefliesEnabled: !atmosphere.firefliesEnabled,
              })
            }
            aria-pressed={atmosphere.firefliesEnabled}
            title="Toggle glowing fireflies & bioluminescent spores (evening & night)"
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              atmosphere.firefliesEnabled
                ? 'bg-[#283622] border-[#9bc76b]/55 text-[#eef6d9]'
                : 'bg-[#111512]/90 border-white/10 text-[#c4ccc6] hover:text-[#efeee8]'
            }`}
          >
            <FireflyIcon className={`w-3.5 h-3.5 ${atmosphere.firefliesEnabled ? 'text-[#d8f27c]' : ''}`} />
            <span className="hidden sm:inline">
              {atmosphere.firefliesEnabled ? 'Fireflies On' : 'Fireflies Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeAudio({ ...audio, enabled: !audio.enabled })}
            aria-label={audio.enabled ? 'Mute nature soundscape' : 'Play nature soundscape'}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              audio.enabled
                ? 'bg-[#253629] border-[#6fa87f]/50 text-[#e9f5ec]'
                : 'bg-[#111512]/90 border-white/10 text-[#c4ccc6] hover:text-[#efeee8]'
            }`}
          >
            {audio.enabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{audio.enabled ? 'Audio On' : 'Audio Off'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            title="How to Use (G or ?)"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#111512]/90 border border-white/10 text-[#d7dfd9] hover:text-white hover:bg-[#1b221d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#8cc29b]" />
            <span className="hidden sm:inline">How to Use</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (dockCollapsed) onToggleDock();
              setActiveTab('export');
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#111512]/90 border border-white/10 text-[#efeee8] hover:bg-[#1b221d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[#c9a96e]" />
            <span className="hidden sm:inline">Wallpaper</span>
          </button>
        </div>
      </header>

      {/* Bottom Collapsible Studio Control Dock */}
      <div className="pointer-events-none flex flex-col items-center pb-4 px-3">
        {/* Collapse / Expand Handle */}
        <button
          type="button"
          onClick={onToggleDock}
          title="Toggle Controls (H)"
          className="pointer-events-auto mb-1.5 flex items-center gap-1.5 px-3.5 py-1 rounded-t-lg bg-[#111512]/94 border border-b-0 border-white/12 text-[11px] font-medium text-[#b8c2ba] hover:text-[#efeee8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {/* Main Unified Dock */}
        <div
          className={`pointer-events-auto w-full max-w-[940px] rounded-xl bg-[#111512]/94 border border-white/12 shadow-[0_20px_50px_rgba(0,0,0,0.55)] transition-all duration-200 ease-out origin-bottom ${
            dockCollapsed
              ? 'opacity-0 translate-y-6 pointer-events-none h-0 overflow-hidden border-0'
              : 'opacity-100 translate-y-0'
          }`}
        >
          {/* Dock Navigation Tabs */}
          <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-2 border-b border-white/8 overflow-x-auto dock-scroll">
            <div className="flex items-center gap-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[#26342a] text-[#f0efe9]'
                      : 'text-[#9aa59d] hover:text-[#efeee8] hover:bg-white/5'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            <div className="hidden md:flex items-center gap-2 text-[11px] text-[#838e86] whitespace-nowrap shrink-0 pr-1">
              <span>Drag to orbit</span>
              <span aria-hidden="true">·</span>
              <span>Scroll to zoom</span>
              <span aria-hidden="true">·</span>
              <span>H for Zen view</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#a5b0a8]">Created by Pishari Nakul</span>
            </div>
          </div>

          {/* Dock Tab Body */}
          <div className="p-3 sm:px-4 sm:py-3">
            {/* TAB 1: ARRANGE */}
            {activeTab === 'arrange' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Placement / Selection Tools */}
                  <div className="flex items-center gap-1 overflow-x-auto dock-scroll">
                    {(
                      [
                        ['select', 'Select / Move', <MousePointer key="sel" className="w-3.5 h-3.5" />],
                        ['fern', 'Fern', <Sprout key="frn" className="w-3.5 h-3.5" />],
                        ['moss', 'Moss', <Layers key="mos" className="w-3.5 h-3.5" />],
                        ['stone', 'Stone', <Mountain key="stn" className="w-3.5 h-3.5" />],
                        ['driftwood', 'Driftwood', <Trees key="drf" className="w-3.5 h-3.5" />],
                        ['mushroom', 'Mushroom', <MushroomIcon key="msh" />],
                      ] as Array<[ToolMode, string, React.ReactNode]>
                    ).map(([mode, label, icon]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onSelectTool(mode)}
                        className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          toolMode === mode
                            ? 'bg-[#2d4033] border-[#6fa87f]/60 text-[#f3f6f1]'
                            : 'bg-[#181d19] border-white/8 text-[#aeb8b0] hover:text-[#efeee8] hover:border-white/16'
                        }`}
                      >
                        {icon}
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {/* History, Scatter, Presets & Clear */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onUndo}
                      disabled={!canUndo}
                      title="Undo (Ctrl+Z)"
                      aria-label="Undo"
                      className="p-2 rounded-lg bg-[#181d19] border border-white/8 text-[#c4ccc6] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onRedo}
                      disabled={!canRedo}
                      title="Redo (Ctrl+Y)"
                      aria-label="Redo"
                      className="p-2 rounded-lg bg-[#181d19] border border-white/8 text-[#c4ccc6] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Redo2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={onScatterGarden}
                      title="Generate a balanced botanical layout"
                      className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium bg-[#181d19] border border-white/8 text-[#c4d6c8] hover:text-white hover:border-[#6fa87f]/45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-[#8cc29b]" />
                      <span className="hidden sm:inline">Scatter</span>
                    </button>

                    <select
                      aria-label="Terrarium arrangement preset"
                      value={activePresetId}
                      onChange={(e) => onApplyPreset(e.target.value)}
                      className="px-2.5 py-2 rounded-lg text-xs font-medium bg-[#181d19] border border-white/10 text-[#dce2dc] outline-none focus:border-[#6fa87f] cursor-pointer"
                    >
                      {TERRARIUM_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                      <option value="custom">Custom Layout</option>
                    </select>

                    <button
                      type="button"
                      onClick={onClearAll}
                      className="px-2.5 py-2 rounded-lg text-xs font-medium bg-[#181d19] border border-white/8 text-[#b5a39e] hover:text-[#f0c7be] hover:border-[#b56d5c]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {/* Contextual Row: Either Variant Picker for Placement OR Selected Specimen Inspector */}
                {toolMode !== 'select' ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/8">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#9aa59d]">Style:</span>
                      {[0, 1, 2].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => onChangeVariant(v)}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            activeVariant === v
                              ? 'bg-[#c9a96e]/25 text-[#f0d9ae] border border-[#c9a96e]/50'
                              : 'bg-[#181d19] text-[#9aa59d] border border-white/6 hover:text-[#efeee8]'
                          }`}
                        >
                          {VARIANT_NAMES[toolMode][v]}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs text-[#88a890]">
                      Click anywhere on the terrarium soil bed to plant
                    </span>
                  </div>
                ) : selectedSpecimen ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/8">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="text-xs font-medium text-[#e7d6b3] capitalize">
                        {VARIANT_NAMES[selectedSpecimen.type][selectedSpecimen.variant]}
                      </span>
                      <div className="flex items-center gap-2 w-32">
                        <span className="text-[11px] text-[#9aa59d]">Size</span>
                        <input
                          type="range"
                          min={0.55}
                          max={1.65}
                          step={0.05}
                          value={selectedSpecimen.scale}
                          onChange={(e) =>
                            onUpdateSelected({ scale: parseFloat(e.target.value) })
                          }
                          className="studio-slider"
                          aria-label="Specimen scale"
                        />
                      </div>
                      <div className="flex items-center gap-2 w-36">
                        <span className="text-[11px] text-[#9aa59d]">Angle</span>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={5}
                          value={selectedDeg}
                          onChange={(e) =>
                            onUpdateSelected({
                              rotationY: (parseFloat(e.target.value) * Math.PI) / 180,
                            })
                          }
                          className="studio-slider"
                          aria-label="Specimen rotation angle"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSelected({
                            rotationY: selectedSpecimen.rotationY + Math.PI / 4,
                          })
                        }
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#181d19] border border-white/8 text-[#d5dcd6] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCw className="w-3 h-3" />
                        <span>Rotate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSelected({
                            variant: (selectedSpecimen.variant + 1) % 3,
                          })
                        }
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#181d19] border border-white/8 text-[#d5dcd6] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>Style</span>
                      </button>
                      <button
                        type="button"
                        onClick={onDuplicateSelected}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#181d19] border border-white/8 text-[#d5dcd6] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={onDeleteSelected}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#2a1a18] border border-[#b56d5c]/35 text-[#f0c0b5] hover:bg-[#3a221f] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between pt-2 border-t border-white/8 text-xs text-[#8f9a92]">
                    <span>Click any fern, moss, stone, driftwood, or mushroom in the terrarium to select and drag it across the soil.</span>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: PROCEDURAL GROWTH SIMULATION */}
            {activeTab === 'growth' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
                  {/* Growth Mode Activation + Play / Reset */}
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!growth.enabled) {
                          onChangeGrowth({
                            ...growth,
                            enabled: true,
                            week: growth.week >= 11.9 ? 0 : growth.week,
                            playing: true,
                          });
                        } else {
                          onChangeGrowth({ ...growth, enabled: false });
                        }
                      }}
                      aria-pressed={growth.enabled}
                      className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        growth.enabled
                          ? 'bg-[#2d4033] border-[#6fa87f]/60 text-[#f3f6f1]'
                          : 'bg-[#181d19] border-white/10 text-[#b7c1b9] hover:text-white'
                      }`}
                    >
                      <Leaf className="w-3.5 h-3.5 text-[#8cc29b]" />
                      <span>{growth.enabled ? 'Growth Simulation On' : 'Start Growth Simulation'}</span>
                    </button>

                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeGrowth({
                            ...growth,
                            enabled: true,
                            week: growth.week >= 12 && !growth.playing ? 0 : growth.week,
                            playing: !growth.playing,
                          })
                        }
                        className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium bg-[#181d19] border border-white/8 text-[#d5dcd6] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {growth.enabled && growth.playing ? (
                          <>
                            <Pause className="w-3 h-3" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" />
                            <span>Play</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onChangeGrowth({
                            ...growth,
                            enabled: true,
                            week: 0,
                            playing: true,
                          })
                        }
                        className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium bg-[#181d19] border border-white/8 text-[#d5dcd6] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Wk 0</span>
                      </button>
                    </div>
                  </div>

                  {/* Simulated Week Timeline Slider */}
                  <div className="md:col-span-2 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#c8d0ca] font-medium">
                        Simulated Timeline · {growthStageLabel}
                      </span>
                      <span className="font-mono-tabular text-[#e7d6b3]">
                        Week {(growth.enabled ? growth.week : 12).toFixed(1)} / 12
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={0.1}
                      value={growth.enabled ? growth.week : 12}
                      onChange={(e) =>
                        onChangeGrowth({
                          ...growth,
                          enabled: true,
                          week: parseFloat(e.target.value),
                        })
                      }
                      className="studio-slider"
                      aria-label="Simulated growth week"
                    />
                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      {(
                        [
                          ['Wk 0 · Seed', 0],
                          ['Wk 3 · Sprout', 3],
                          ['Wk 7 · Vining', 7],
                          ['Wk 12 · Lush', 12],
                        ] as Array<[string, number]>
                      ).map(([label, wk]) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() =>
                            onChangeGrowth({
                              ...growth,
                              enabled: true,
                              week: wk,
                              playing: wk < 12 ? growth.playing : false,
                            })
                          }
                          className="px-2 py-1 rounded text-[11px] bg-[#181d19] text-[#a5b0a8] hover:text-[#efeee8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Growth Pace Selector */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-[#c8d0ca] font-medium">Growth Pace</span>
                    <div className="grid grid-cols-3 gap-1">
                      {[
                        [0.5, '0.5x'],
                        [1, '1x'],
                        [2.5, '2.5x'],
                      ].map(([spd, label]) => (
                        <button
                          key={String(spd)}
                          type="button"
                          onClick={() =>
                            onChangeGrowth({
                              ...growth,
                              enabled: true,
                              speed: Number(spd),
                            })
                          }
                          className={`px-2 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            growth.speed === spd
                              ? 'bg-[#2a382e] border-[#6fa87f]/60 text-[#f0efe9]'
                              : 'bg-[#181d19] border-white/8 text-[#9aa59d] hover:text-[#efeee8]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[10px] text-[#8f9b92] leading-tight">
                      Unfurls ferns, moss sprouts, and climbing vines
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: ATMOSPHERE */}
            {activeTab === 'atmosphere' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-center">
                <div className="sm:col-span-2 lg:col-span-1 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#c8d0ca] font-medium">
                      {isDaylightHour(atmosphere.timeOfDay) ? 'Daylight' : 'Night'}
                    </span>
                    <span className="font-mono-tabular text-[#e7d6b3]">
                      {formatClock(atmosphere.timeOfDay)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={23.9}
                    step={0.1}
                    value={atmosphere.timeOfDay}
                    onChange={(e) =>
                      onChangeAtmosphere({
                        ...atmosphere,
                        timeOfDay: parseFloat(e.target.value),
                        timeMode: 'cycle',
                      })
                    }
                    className="studio-slider"
                    aria-label="Time of day"
                  />
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    {(
                      [
                        ['Dawn', 6.3],
                        ['Noon', 12.2],
                        ['Golden', 17.3],
                        ['Night', 22.5],
                      ] as Array<[string, number]>
                    ).map(([label, hr]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() =>
                          onChangeAtmosphere({
                            ...atmosphere,
                            timeOfDay: hr,
                            timeMode: 'cycle',
                          })
                        }
                        className="px-1.5 py-1 rounded text-[11px] bg-[#181d19] text-[#a5b0a8] hover:text-[#efeee8] transition-colors cursor-pointer"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-[#c8d0ca] font-medium">
                      <CloudFog className="w-3.5 h-3.5 text-[#9bc2b8]" />
                      Mist
                    </span>
                    <span className="font-mono-tabular text-[#9aa59d]">
                      {Math.round(atmosphere.mist * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={atmosphere.mist}
                    onChange={(e) =>
                      onChangeAtmosphere({
                        ...atmosphere,
                        mist: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider"
                    aria-label="Mist density"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-[#c8d0ca] font-medium">
                      <CloudRain className="w-3.5 h-3.5 text-[#88bed6]" />
                      Gentle Rain
                    </span>
                    <span className="font-mono-tabular text-[#9aa59d]">
                      {Math.round(atmosphere.rain * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={atmosphere.rain}
                    onChange={(e) =>
                      onChangeAtmosphere({
                        ...atmosphere,
                        rain: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider"
                    aria-label="Gentle rain intensity"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-[#c8d0ca] font-medium">
                      <Sun className="w-3.5 h-3.5 text-[#e6c17a]" />
                      Sunlight
                    </span>
                    <span className="font-mono-tabular text-[#9aa59d]">
                      {Math.round(atmosphere.sunIntensity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.8}
                    step={0.05}
                    value={atmosphere.sunIntensity}
                    onChange={(e) =>
                      onChangeAtmosphere({
                        ...atmosphere,
                        sunIntensity: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider"
                    aria-label="Sunlight intensity"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAtmosphere({
                          ...atmosphere,
                          firefliesEnabled: !atmosphere.firefliesEnabled,
                        })
                      }
                      aria-pressed={atmosphere.firefliesEnabled}
                      className={`w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        atmosphere.firefliesEnabled
                          ? 'bg-[#283622] border-[#9bc76b]/55 text-[#eef6d9]'
                          : 'bg-[#181d19] border-white/10 text-[#9aa59d] hover:text-[#efeee8]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <FireflyIcon className="w-3 h-3 shrink-0" />
                        <span className="truncate">Fireflies & Spores</span>
                      </span>
                      <span className="font-mono-tabular text-[#e7d6b3] shrink-0">
                        {atmosphere.firefliesEnabled
                          ? `${Math.round(atmosphere.fireflies * 100)}%`
                          : 'Off'}
                      </span>
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={atmosphere.fireflies}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        onChangeAtmosphere({
                          ...atmosphere,
                          fireflies: val,
                          firefliesEnabled: val > 0 ? true : atmosphere.firefliesEnabled,
                        });
                      }}
                      className={`studio-slider ${!atmosphere.firefliesEnabled ? 'opacity-45' : ''}`}
                      aria-label="Fireflies and bioluminescent spores density"
                    />
                    <span className="text-[10px] text-[#8f9b92] leading-tight truncate">
                      {!atmosphere.firefliesEnabled
                        ? 'Disabled'
                        : isEveningOrNightHour(atmosphere.timeOfDay)
                          ? 'Fluttering now (Evening / Night)'
                          : 'Emerges during evening & night'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAtmosphere({
                          ...atmosphere,
                          timeMode: 'live',
                          timeOfDay: getCurrentLocalHour(),
                        })
                      }
                      className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        atmosphere.timeMode === 'live'
                          ? 'bg-[#2a382e] border-[#6fa87f]/60 text-[#f0efe9]'
                          : 'bg-[#181d19] border-white/8 text-[#9aa59d] hover:text-[#efeee8]'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      <span>Live Clock</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAtmosphere({
                          ...atmosphere,
                          timeMode: 'cycle',
                        })
                      }
                      className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        atmosphere.timeMode === 'cycle'
                          ? 'bg-[#2a382e] border-[#6fa87f]/60 text-[#f0efe9]'
                          : 'bg-[#181d19] border-white/8 text-[#9aa59d] hover:text-[#efeee8]'
                      }`}
                    >
                      <Play className="w-3 h-3" />
                      <span>24h Cycle</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: LIGHTING & GLASS */}
            {activeTab === 'lighting' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
                <div className="flex flex-col gap-2">
                  <span className="text-xs text-[#c8d0ca] font-medium">Glass Vessel</span>
                  <div className="flex items-center gap-1">
                    {(['bell-jar', 'wardian', 'bowl'] as VesselShape[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => onChangeVessel(v)}
                        className={`flex-1 px-2 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          vesselShape === v
                            ? 'bg-[#2a382e] border-[#6fa87f]/60 text-[#f0efe9]'
                            : 'bg-[#181d19] border-white/8 text-[#9aa59d] hover:text-[#efeee8]'
                        }`}
                      >
                        {v === 'bell-jar' ? 'Bell Jar' : v === 'wardian' ? 'Wardian' : 'Bowl'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeLighting({ ...lighting, autoRotate: !lighting.autoRotate })
                    }
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      lighting.autoRotate
                        ? 'bg-[#2a382e] border-[#6fa87f]/60 text-[#f0efe9]'
                        : 'bg-[#181d19] border-white/8 text-[#9aa59d] hover:text-[#efeee8]'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{lighting.autoRotate ? 'Turntable On' : 'Turntable Off'}</span>
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#c8d0ca] font-medium">Interior Grow Lamp</span>
                    <span className="font-mono-tabular text-[#9aa59d]">
                      {Math.round(lighting.growLightIntensity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={lighting.growLightIntensity}
                    onChange={(e) =>
                      onChangeLighting({
                        ...lighting,
                        growLightIntensity: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider"
                    aria-label="Grow lamp intensity"
                  />
                  <div className="flex items-center gap-1.5 pt-0.5">
                    {TINT_SWATCHES.map((sw) => (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => onChangeLighting({ ...lighting, growLightTint: sw.id })}
                        title={sw.label}
                        aria-label={`Lamp tint: ${sw.label}`}
                        className={`w-6 h-5 rounded border transition-transform cursor-pointer ${
                          lighting.growLightTint === sw.id
                            ? 'border-white scale-105'
                            : 'border-white/20 opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-[#c8d0ca] font-medium">Studio Backdrop</span>
                  <div className="grid grid-cols-2 gap-1">
                    {BACKDROP_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeLighting({ ...lighting, backdropMood: opt.id })}
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                          lighting.backdropMood === opt.id
                            ? 'bg-[#2a382e] border-[#6fa87f]/60 text-[#f0efe9]'
                            : 'bg-[#181d19] border-white/8 text-[#9aa59d] hover:text-[#efeee8]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm border border-white/20 shrink-0"
                          style={{ backgroundColor: opt.swatch }}
                        />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#c8d0ca] font-medium">Exposure</span>
                    <span className="font-mono-tabular text-[#9aa59d]">
                      {lighting.exposure.toFixed(2)} EV
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.5}
                    step={0.02}
                    value={lighting.exposure}
                    onChange={(e) =>
                      onChangeLighting({
                        ...lighting,
                        exposure: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider"
                    aria-label="Exposure"
                  />
                </div>
              </div>
            )}

            {/* TAB 4: SOUNDSCAPE */}
            {activeTab === 'audio' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeAudio({ ...audio, enabled: !audio.enabled })}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        audio.enabled
                          ? 'bg-[#2d4033] border-[#6fa87f]/60 text-[#f0efe9]'
                          : 'bg-[#181d19] border-white/10 text-[#b7c1b9] hover:text-white'
                      }`}
                    >
                      {audio.enabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      <span>{audio.enabled ? 'Soundscape Playing' : 'Enable Soundscape'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onChangeAudio({ ...audio, syncWithWeather: !audio.syncWithWeather })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        audio.syncWithWeather
                          ? 'bg-[#1f2c23] border-[#6fa87f]/40 text-[#c9decb]'
                          : 'bg-[#181d19] border-white/8 text-[#9aa59d]'
                      }`}
                    >
                      {audio.syncWithWeather ? 'Synced with Weather' : 'Manual Mix'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 w-40">
                    <span className="text-xs text-[#9aa59d] shrink-0">Master</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={audio.masterVolume}
                      onChange={(e) =>
                        onChangeAudio({ ...audio, masterVolume: parseFloat(e.target.value) })
                      }
                      className="studio-slider"
                      aria-label="Master audio volume"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/8">
                  {(
                    [
                      ['rainVolume', 'Rain & Droplets'],
                      ['windVolume', 'Forest Breeze'],
                      ['creekVolume', 'Moss Creek'],
                      ['birdsVolume', 'Birds & Chimes'],
                    ] as Array<[keyof Pick<AudioSettings, 'rainVolume' | 'windVolume' | 'creekVolume' | 'birdsVolume'>, string]>
                  ).map(([key, label]) => (
                    <div key={key} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#c8d0ca]">{label}</span>
                        <span className="font-mono-tabular text-[#8e9991]">
                          {Math.round(audio[key] * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={audio[key]}
                        onChange={(e) =>
                          onChangeAudio({ ...audio, [key]: parseFloat(e.target.value) })
                        }
                        className="studio-slider"
                        aria-label={label}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 5: EXPORT WALLPAPER */}
            {activeTab === 'export' && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex flex-col gap-2 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[#c8d0ca]">
                      Wallpaper Resolution
                    </span>
                    <label className="flex items-center gap-1.5 text-xs text-[#aeb8b0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeStamp}
                        onChange={(e) => setIncludeStamp(e.target.checked)}
                        className="accent-[#8cc29b] cursor-pointer"
                      />
                      <span>Include Studio Signature</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {EXPORT_RESOLUTIONS.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => setSelectedResolution(res)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selectedResolution.id === res.id
                            ? 'bg-[#2d4033] border-[#6fa87f]/60 text-[#f0efe9]'
                            : 'bg-[#181d19] border-white/8 text-[#9aa59d] hover:text-[#efeee8]'
                        }`}
                      >
                        {res.label} ({res.ratioLabel})
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] font-mono-tabular text-[#838e86]">
                    Output: {selectedResolution.width} × {selectedResolution.height} px · PNG · Created by Pishari Nakul
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {lastExportUrl && lastExportName && (
                    <a
                      href={lastExportUrl}
                      download={lastExportName}
                      className="flex items-center gap-2 p-1 pr-2.5 rounded-lg bg-[#181d19] border border-white/10 hover:border-[#6fa87f]/50 transition-colors"
                    >
                      <img
                        src={lastExportUrl}
                        alt="Latest terrarium wallpaper preview"
                        className="w-12 h-8 object-cover rounded"
                      />
                      <span className="text-[11px] text-[#c8d0ca] whitespace-nowrap">
                        Save again
                      </span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onExportWallpaper(selectedResolution, includeStamp)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#c9a96e] text-[#141714] hover:bg-[#d8b97f] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Capture & Download</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quiet Dock Footer Credit */}
          <div className="flex items-center justify-between px-4 py-1.5 border-t border-white/6 text-[11px] text-[#859088]">
            <span>Sylva Glass Interactive Terrarium</span>
            <span>Created by Pishari Nakul</span>
          </div>
        </div>
      </div>
    </div>
  );
};
