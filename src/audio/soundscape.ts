import type { AudioSettings } from '../types/terrarium';

export class NatureSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private creekGain: GainNode | null = null;
  private birdsGain: GainNode | null = null;

  private dropletTimer: number | null = null;
  private birdTimer: number | null = null;

  private settings: AudioSettings = {
    enabled: false,
    masterVolume: 0.65,
    rainVolume: 0.55,
    windVolume: 0.45,
    creekVolume: 0.3,
    birdsVolume: 0.4,
    syncWithWeather: true,
  };
  private weatherRain = 0.25;
  private weatherMist = 0.42;
  private timeOfDay = 9.4;

  private ensureContext(): void {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Generate 6-second seamless pink noise buffer
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 6;
    const noiseBuffer = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = noiseBuffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }
    }

    // 1. Gentle Rain Bed
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = noiseBuffer;
    rainSource.loop = true;

    const rainHP = ctx.createBiquadFilter();
    rainHP.type = 'highpass';
    rainHP.frequency.value = 380;

    const rainLP = ctx.createBiquadFilter();
    rainLP.type = 'lowpass';
    rainLP.frequency.value = 3600;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSource.connect(rainHP);
    rainHP.connect(rainLP);
    rainLP.connect(rainGain);
    rainGain.connect(master);
    rainSource.start();
    this.rainGain = rainGain;

    // 2. Forest Breeze (LFO-modulated bandpass)
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.3;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.11;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 180;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windFilter.frequency);
    windLfo.start();

    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSource.start();
    this.windGain = windGain;

    // 3. Soft Moss Creek Trickle
    const creekSource = ctx.createBufferSource();
    creekSource.buffer = noiseBuffer;
    creekSource.loop = true;

    const creekFilter = ctx.createBiquadFilter();
    creekFilter.type = 'bandpass';
    creekFilter.frequency.value = 980;
    creekFilter.Q.value = 2.8;

    const creekLfo = ctx.createOscillator();
    creekLfo.frequency.value = 0.42;
    const creekLfoGain = ctx.createGain();
    creekLfoGain.gain.value = 280;
    creekLfo.connect(creekLfoGain);
    creekLfoGain.connect(creekFilter.frequency);
    creekLfo.start();

    const creekGain = ctx.createGain();
    creekGain.gain.value = 0;
    creekSource.connect(creekFilter);
    creekFilter.connect(creekGain);
    creekGain.connect(master);
    creekSource.start();
    this.creekGain = creekGain;

    // 4. Birds & Soft Chimes Bus (with gentle stereo delay echo)
    const birdsGain = ctx.createGain();
    birdsGain.gain.value = 0;
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.28;
    const fb = ctx.createGain();
    fb.gain.value = 0.25;
    delay.connect(fb);
    fb.connect(delay);
    birdsGain.connect(master);
    birdsGain.connect(delay);
    delay.connect(master);
    this.birdsGain = birdsGain;

    this.scheduleDroplet();
    this.scheduleBirdOrChime();
  }

  private scheduleDroplet = (): void => {
    if (this.dropletTimer !== null) {
      window.clearTimeout(this.dropletTimer);
    }
    const effectiveRain = this.settings.syncWithWeather
      ? this.weatherRain * 0.8 + this.settings.rainVolume * 0.4
      : this.settings.rainVolume;

    if (this.ctx && this.rainGain && this.settings.enabled && effectiveRain > 0.06) {
      this.triggerWaterDrop(effectiveRain);
    }

    const interval = Math.max(140, 880 - effectiveRain * 680) + Math.random() * 280;
    this.dropletTimer = window.setTimeout(this.scheduleDroplet, interval);
  };

  private triggerWaterDrop(strength: number): void {
    if (!this.ctx || !this.rainGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    const baseFreq = 680 + Math.random() * 1150;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.065);

    const amp = (0.012 + Math.random() * 0.025) * strength;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(g);
    g.connect(this.rainGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  private scheduleBirdOrChime = (): void => {
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
    }
    if (
      this.ctx &&
      this.birdsGain &&
      this.settings.enabled &&
      this.settings.birdsVolume > 0.05 &&
      this.ctx.state === 'running'
    ) {
      const isNight = this.timeOfDay < 5.5 || this.timeOfDay > 20;
      if (isNight) {
        this.triggerNightChime();
      } else {
        this.triggerWoodlandBird();
      }
    }
    const nextDelay = 2400 + Math.random() * 4800;
    this.birdTimer = window.setTimeout(this.scheduleBirdOrChime, nextDelay);
  };

  private triggerWoodlandBird(): void {
    if (!this.ctx || !this.birdsGain) return;
    const now = this.ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 2);
    const scale = [1760, 1975, 2217, 2637, 2960];

    for (let i = 0; i < notes; i++) {
      const t0 = now + i * (0.14 + Math.random() * 0.08);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f = scale[Math.floor(Math.random() * scale.length)];

      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * (1.08 + Math.random() * 0.14), t0 + 0.07);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, t0 + 0.13);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.022, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);

      osc.connect(g);
      g.connect(this.birdsGain);
      osc.start(t0);
      osc.stop(t0 + 0.17);
    }
  }

  private triggerNightChime(): void {
    if (!this.ctx || !this.birdsGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77];
    const f = notes[Math.floor(Math.random() * notes.length)];
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.018, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    osc.connect(g);
    g.connect(this.birdsGain);
    osc.start(now);
    osc.stop(now + 1.5);
  }

  public updateSettings(
    settings: AudioSettings,
    weatherRain: number,
    weatherMist: number,
    timeOfDay: number,
  ): void {
    this.settings = { ...settings };
    this.weatherRain = weatherRain;
    this.weatherMist = weatherMist;
    this.timeOfDay = timeOfDay;

    if (settings.enabled) {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }

    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const targetMaster = settings.enabled ? settings.masterVolume * 0.75 : 0;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.15);

    const rainTarget = settings.syncWithWeather
      ? Math.max(settings.rainVolume * 0.35, weatherRain) * 0.65
      : settings.rainVolume * 0.65;

    const windTarget = settings.syncWithWeather
      ? (settings.windVolume * 0.6 + weatherMist * 0.35) * 0.5
      : settings.windVolume * 0.5;

    this.rainGain?.gain.setTargetAtTime(rainTarget, now, 0.2);
    this.windGain?.gain.setTargetAtTime(windTarget, now, 0.2);
    this.creekGain?.gain.setTargetAtTime(settings.creekVolume * 0.35, now, 0.2);
    this.birdsGain?.gain.setTargetAtTime(settings.birdsVolume * 0.55, now, 0.2);
  }

  public dispose(): void {
    if (this.dropletTimer !== null) window.clearTimeout(this.dropletTimer);
    if (this.birdTimer !== null) window.clearTimeout(this.birdTimer);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
