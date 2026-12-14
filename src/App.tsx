import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NatureSoundscape } from './audio/soundscape';
import { HowToUseModal } from './components/HowToUseModal';
import { StudioHUD } from './components/StudioHUD';
import {
  TERRARIUM_PRESETS,
  generateProceduralGarden,
  getCurrentLocalHour,
} from './data/presets';
import { TerrariumEngine } from './scene/terrariumEngine';
import type {
  AtmosphereSettings,
  AudioSettings,
  CameraPreset,
  ExportResolution,
  GrowthSettings,
  LightingSettings,
  SpecimenData,
  ToolMode,
  VesselShape,
} from './types/terrarium';

const STORAGE_KEY = 'sylva-glass-terrarium-state-v3';

const DEFAULT_GROWTH: GrowthSettings = {
  enabled: false,
  week: 0,
  speed: 1,
  playing: true,
};

interface SavedState {
  presetId: string;
  vesselShape: VesselShape;
  atmosphere: AtmosphereSettings;
  lighting: LightingSettings;
  growth?: GrowthSettings;
  specimens: SpecimenData[];
}

function loadInitialState(): SavedState {
  const fallback = TERRARIUM_PRESETS[0];
  const liveNow = getCurrentLocalHour();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedState;
      if (parsed && Array.isArray(parsed.specimens) && parsed.vesselShape) {
        const mode = parsed.atmosphere?.timeMode === 'cycle' ? 'cycle' : 'live';
        return {
          presetId: parsed.presetId || fallback.id,
          vesselShape: parsed.vesselShape,
          atmosphere: {
            ...fallback.atmosphere,
            ...parsed.atmosphere,
            firefliesEnabled: parsed.atmosphere?.firefliesEnabled ?? true,
            timeMode: mode,
            timeOfDay: mode === 'live' ? liveNow : parsed.atmosphere?.timeOfDay ?? liveNow,
          },
          lighting: { ...fallback.lighting, ...parsed.lighting },
          growth: parsed.growth
            ? {
                enabled: Boolean(parsed.growth.enabled),
                week: Math.min(12, Math.max(0, Number(parsed.growth.week) || 0)),
                speed: Number(parsed.growth.speed) || 1,
                playing: parsed.growth.playing ?? true,
              }
            : { ...DEFAULT_GROWTH },
          specimens: parsed.specimens,
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    presetId: fallback.id,
    vesselShape: fallback.vessel,
    atmosphere: { ...fallback.atmosphere, timeOfDay: liveNow, timeMode: 'live' },
    lighting: { ...fallback.lighting },
    growth: { ...DEFAULT_GROWTH },
    specimens: fallback.specimens.map((s) => ({ ...s })),
  };
}

function formatClockSimple(hourFloat: number): string {
  const normalized = ((hourFloat % 24) + 24) % 24;
  const totalSeconds = Math.floor(normalized * 3600) % 86400;
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);

  const [activePresetId, setActivePresetId] = useState<string>(initial.presetId);
  const [vesselShape, setVesselShape] = useState<VesselShape>(initial.vesselShape);
  const [atmosphere, setAtmosphere] = useState<AtmosphereSettings>(initial.atmosphere);
  const [lighting, setLighting] = useState<LightingSettings>(initial.lighting);
  const [growth, setGrowth] = useState<GrowthSettings>(initial.growth ?? DEFAULT_GROWTH);
  const [specimens, setSpecimens] = useState<SpecimenData[]>(initial.specimens);

  // Undo / Redo history for specimen arrangements
  const [past, setPast] = useState<SpecimenData[][]>([]);
  const [future, setFuture] = useState<SpecimenData[][]>([]);

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [activeVariant, setActiveVariant] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const [audio, setAudio] = useState<AudioSettings>({
    enabled: false,
    masterVolume: 0.65,
    rainVolume: 0.55,
    windVolume: 0.45,
    creekVolume: 0.3,
    birdsVolume: 0.4,
    syncWithWeather: true,
  });

  const [lastExportUrl, setLastExportUrl] = useState<string | null>(null);
  const [lastExportName, setLastExportName] = useState<string | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TerrariumEngine | null>(null);
  const soundRef = useRef<NatureSoundscape | null>(null);

  const toolModeRef = useRef(toolMode);
  const activeVariantRef = useRef(activeVariant);
  toolModeRef.current = toolMode;
  activeVariantRef.current = activeVariant;

  const commitSpecimens = useCallback((updater: (prev: SpecimenData[]) => SpecimenData[]) => {
    setSpecimens((prev) => {
      const next = updater(prev);
      setPast((hist) => [...hist.slice(-24), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setPast((hist) => {
      if (hist.length === 0) return hist;
      const previous = hist[hist.length - 1];
      setSpecimens((curr) => {
        setFuture((f) => [curr, ...f]);
        return previous;
      });
      setSelectedId(null);
      setActivePresetId('custom');
      return hist.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setSpecimens((curr) => {
        setPast((hist) => [...hist.slice(-24), curr]);
        return next;
      });
      setSelectedId(null);
      setActivePresetId('custom');
      return f.slice(1);
    });
  }, []);

  const handlePlaceSpecimen = useCallback(
    (x: number, z: number) => {
      const mode = toolModeRef.current;
      if (mode === 'select') return;
      const newItem: SpecimenData = {
        id: `${mode}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: mode,
        variant: activeVariantRef.current,
        x,
        z,
        rotationY: Math.random() * Math.PI * 2,
        scale: 0.88 + Math.random() * 0.24,
        seed: Math.floor(Math.random() * 10000) + 1,
      };
      commitSpecimens((prev) => [...prev, newItem]);
      setSelectedId(newItem.id);
      setActivePresetId('custom');
    },
    [commitSpecimens],
  );

  const handleMoveSpecimen = useCallback(
    (id: string, x: number, z: number) => {
      commitSpecimens((prev) =>
        prev.map((item) => (item.id === id ? { ...item, x, z } : item)),
      );
      setActivePresetId('custom');
    },
    [commitSpecimens],
  );

  // Initialize Three.js TerrariumEngine & Soundscape once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const sound = new NatureSoundscape();
    soundRef.current = sound;

    const engine = new TerrariumEngine(mount, initial.vesselShape, {
      onSelectSpecimen: (id) => setSelectedId(id),
      onPlaceSpecimen: handlePlaceSpecimen,
      onMoveSpecimen: handleMoveSpecimen,
      onContextLost: (lost) => setContextLost(lost),
    });
    engine.syncSpecimens(initial.specimens);
    engine.setAtmosphere(initial.atmosphere);
    engine.setLighting(initial.lighting);
    engine.setGrowth(initial.growth ?? DEFAULT_GROWTH);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      sound.dispose();
      soundRef.current = null;
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Continuous time progression: never stops at one time (either Live real clock or 24h solar cycle)
  useEffect(() => {
    if (atmosphere.timeMode === 'live') {
      const syncNow = () => {
        const currentHour = getCurrentLocalHour();
        setAtmosphere((prev) =>
          prev.timeMode === 'live' ? { ...prev, timeOfDay: currentHour } : prev,
        );
      };
      syncNow();
      const id = window.setInterval(syncNow, 1000);
      return () => window.clearInterval(id);
    }

    const id = window.setInterval(() => {
      setAtmosphere((prev) =>
        prev.timeMode === 'cycle'
          ? { ...prev, timeOfDay: (prev.timeOfDay + 0.015) % 24 }
          : prev,
      );
    }, 100);
    return () => window.clearInterval(id);
  }, [atmosphere.timeMode]);

  // Sync React state -> Three.js engine
  useEffect(() => {
    engineRef.current?.syncSpecimens(specimens);
  }, [specimens]);

  useEffect(() => {
    engineRef.current?.setToolMode(toolMode);
  }, [toolMode]);

  useEffect(() => {
    engineRef.current?.setSelectedSpecimen(selectedId);
  }, [selectedId]);

  useEffect(() => {
    engineRef.current?.setAtmosphere(atmosphere);
  }, [atmosphere]);

  useEffect(() => {
    engineRef.current?.setLighting(lighting);
  }, [lighting]);

  // Simulated multi-week botanical growth progression
  useEffect(() => {
    if (!growth.enabled || !growth.playing) return;
    const id = window.setInterval(() => {
      setGrowth((prev) => {
        if (!prev.enabled || !prev.playing) return prev;
        const nextWeek = prev.week + 0.018 * prev.speed;
        if (nextWeek >= 12) {
          return { ...prev, week: 12, playing: false };
        }
        return { ...prev, week: nextWeek };
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [growth.enabled, growth.playing, growth.speed]);

  useEffect(() => {
    engineRef.current?.setGrowth(growth);
  }, [growth]);

  useEffect(() => {
    soundRef.current?.updateSettings(
      audio,
      atmosphere.rain,
      atmosphere.mist,
      atmosphere.timeOfDay,
    );
  }, [audio, atmosphere.rain, atmosphere.mist, atmosphere.timeOfDay]);

  // Persist user's terrarium arrangement locally
  useEffect(() => {
    try {
      const payload: SavedState = {
        presetId: activePresetId,
        vesselShape,
        atmosphere,
        lighting,
        growth,
        specimens,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [activePresetId, vesselShape, atmosphere, lighting, growth, specimens]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'g' || e.key === 'G' || e.key === '?') {
        setGuideOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (guideOpen) {
          setGuideOpen(false);
        } else {
          setToolMode('select');
          setSelectedId(null);
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        commitSpecimens((prev) => prev.filter((s) => s.id !== selectedId));
        setSelectedId(null);
        setActivePresetId('custom');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, guideOpen, handleUndo, handleRedo, commitSpecimens]);

  const selectedSpecimen = useMemo(
    () => specimens.find((s) => s.id === selectedId) ?? null,
    [specimens, selectedId],
  );

  const handleUpdateSelected = useCallback(
    (patch: Partial<SpecimenData>) => {
      if (!selectedId) return;
      setSpecimens((prev) =>
        prev.map((item) => (item.id === selectedId ? { ...item, ...patch } : item)),
      );
      setActivePresetId('custom');
    },
    [selectedId],
  );

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedSpecimen) return;
    const copy: SpecimenData = {
      ...selectedSpecimen,
      id: `${selectedSpecimen.type}-${Date.now()}`,
      x: selectedSpecimen.x + 0.16,
      z: selectedSpecimen.z + 0.14,
      rotationY: selectedSpecimen.rotationY + 0.65,
      seed: selectedSpecimen.seed + 37,
    };
    commitSpecimens((prev) => [...prev, copy]);
    setSelectedId(copy.id);
    setActivePresetId('custom');
  }, [selectedSpecimen, commitSpecimens]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId) return;
    commitSpecimens((prev) => prev.filter((s) => s.id !== selectedId));
    setSelectedId(null);
    setActivePresetId('custom');
  }, [selectedId, commitSpecimens]);

  const handleScatterGarden = useCallback(() => {
    const generated = generateProceduralGarden(vesselShape === 'bowl' ? 1.05 : 0.88);
    commitSpecimens(() => generated);
    setSelectedId(null);
    setToolMode('select');
    setActivePresetId('custom');
  }, [vesselShape, commitSpecimens]);

  const handleChangeVessel = useCallback((shape: VesselShape) => {
    setVesselShape(shape);
    engineRef.current?.setVesselShape(shape);
    setActivePresetId('custom');
  }, []);

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      const preset = TERRARIUM_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setActivePresetId(preset.id);
      setVesselShape(preset.vessel);
      engineRef.current?.setVesselShape(preset.vessel);
      setAtmosphere({
        ...preset.atmosphere,
        timeOfDay:
          preset.atmosphere.timeMode === 'live'
            ? getCurrentLocalHour()
            : preset.atmosphere.timeOfDay,
      });
      setLighting({ ...preset.lighting });
      commitSpecimens(() => preset.specimens.map((s) => ({ ...s })));
      setSelectedId(null);
      setToolMode('select');
    },
    [commitSpecimens],
  );

  const handleClearAll = useCallback(() => {
    commitSpecimens(() => []);
    setSelectedId(null);
    setActivePresetId('custom');
  }, [commitSpecimens]);

  const handleSelectCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const handleExportWallpaper = useCallback(
    (res: ExportResolution, includeStamp: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      const vesselLabel =
        vesselShape === 'bell-jar'
          ? 'Bell Jar'
          : vesselShape === 'wardian'
            ? 'Wardian House'
            : 'Bonsai Bowl';
      const weekSuffix = growth.enabled ? ` · Week ${growth.week.toFixed(1)}/12` : '';
      const stamp = includeStamp
        ? `Sylva Glass · ${formatClockSimple(atmosphere.timeOfDay)} · ${vesselLabel}${weekSuffix} · Created by Pishari Nakul`
        : undefined;
      const dataUrl = engine.captureWallpaper(res.width, res.height, stamp);
      const fileName = `sylva-terrarium-${res.width}x${res.height}.png`;
      setLastExportUrl(dataUrl);
      setLastExportName(fileName);

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
    [vesselShape, atmosphere.timeOfDay, growth.enabled, growth.week],
  );

  const isDay = Math.sin(((atmosphere.timeOfDay - 6) / 24) * Math.PI * 2) > -0.05;
  const isParchmentBackdrop = lighting.backdropMood === 'parchment-studio' && isDay;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0d120f]">
      {/* Dedicated WebGL Mount Container outside React HUD overlays */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d120f]/95 text-[#efeee8] p-6 text-center">
          <div className="max-w-sm">
            <h2 className="font-display text-2xl font-semibold">3D Studio Paused</h2>
            <p className="mt-2 text-sm text-[#9aa59d]">
              The graphics context was interrupted. Restoring your terrarium studio shortly.
            </p>
            <p className="mt-4 text-xs text-[#859088]">Created by Pishari Nakul</p>
          </div>
        </div>
      )}

      <StudioHUD
        specimens={specimens}
        selectedSpecimen={selectedSpecimen}
        toolMode={toolMode}
        activeVariant={activeVariant}
        vesselShape={vesselShape}
        atmosphere={atmosphere}
        lighting={lighting}
        growth={growth}
        audio={audio}
        activePresetId={activePresetId}
        cameraPreset={cameraPreset}
        dockCollapsed={dockCollapsed}
        isParchmentBackdrop={isParchmentBackdrop}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        lastExportUrl={lastExportUrl}
        lastExportName={lastExportName}
        onToggleDock={() => setDockCollapsed((p) => !p)}
        onOpenGuide={() => setGuideOpen(true)}
        onSelectTool={setToolMode}
        onChangeVariant={setActiveVariant}
        onUpdateSelected={handleUpdateSelected}
        onDuplicateSelected={handleDuplicateSelected}
        onDeleteSelected={handleDeleteSelected}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onScatterGarden={handleScatterGarden}
        onApplyPreset={handleApplyPreset}
        onClearAll={handleClearAll}
        onChangeVessel={handleChangeVessel}
        onChangeAtmosphere={setAtmosphere}
        onChangeLighting={setLighting}
        onChangeGrowth={setGrowth}
        onChangeAudio={setAudio}
        onSelectCameraPreset={handleSelectCameraPreset}
        onExportWallpaper={handleExportWallpaper}
      />

      <HowToUseModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </main>
  );
}
