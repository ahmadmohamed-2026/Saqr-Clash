import { ThrowableKind, WEAPONS, WeaponId } from '../shared/gameTypes';

const MUSIC_ENABLED_KEY = 'alsaha_music_enabled_v1';
const MUSIC_VOL_KEY = 'alsaha_music_vol_v1';

// D minor heroic war progression (frequencies in Hz)
const BASS_ROOTS = [73.42, 73.42, 58.27, 65.41, 73.42, 73.42, 58.27, 55.0]; // D2, D2, Bb1, C2, D2, D2, Bb1, A1
const BRASS_MELODY = [
  293.66, 0, 349.23, 0, 329.63, 293.66, 261.63, 220.0,
  233.08, 0, 293.66, 0, 261.63, 220.0, 261.63, 329.63,
];
const WAR_HORN_BARS = [146.83, 116.54, 130.81, 110.0]; // D3, Bb2, C3, A2

class TacticalAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public muted = false;
  public musicEnabled = true;
  public musicVolume = 0.52;
  private musicMode: 'lobby' | 'combat' = 'lobby';
  private musicTimer = 0;
  private nextNoteTime = 0;
  private stepIndex = 0;

  constructor() {
    try {
      const savedEn = localStorage.getItem(MUSIC_ENABLED_KEY);
      if (savedEn !== null) {
        this.musicEnabled = savedEn === 'true';
      }
      const savedVol = localStorage.getItem(MUSIC_VOL_KEY);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (Number.isFinite(parsed)) {
          this.musicVolume = Math.max(0, Math.min(1, parsed));
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private ensureContext(forMusic = false): AudioContext | null {
    if (this.muted && !forMusic) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.2;
      this.compressor.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0 : 0.95;
      this.sfxGain.connect(this.compressor);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.getEffectiveMusicGain();
      this.musicGain.connect(this.compressor);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 1.4);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private getEffectiveMusicGain(): number {
    if (this.muted || !this.musicEnabled) return 0;
    const modeScale = this.musicMode === 'combat' ? 0.28 : 0.34;
    return Math.max(0, Math.min(1, this.musicVolume)) * modeScale;
  }

  private applyGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : 0.95, now, 0.03);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.getEffectiveMusicGain(), now, 0.06);
    }
  }

  public unlock() {
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    this.applyGains();
    this.startMusicLoop();
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.applyGains();
    if (!muted) {
      this.unlock();
    }
  }

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    try {
      localStorage.setItem(MUSIC_ENABLED_KEY, String(enabled));
    } catch {
      // Ignore
    }
    if (enabled && !this.muted) {
      this.unlock();
    } else {
      this.applyGains();
    }
  }

  public setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem(MUSIC_VOL_KEY, String(this.musicVolume));
    } catch {
      // Ignore
    }
    this.applyGains();
  }

  public setMusicMode(mode: 'lobby' | 'combat') {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    this.applyGains();
  }

  private startMusicLoop() {
    if (this.musicTimer) return;
    if (!this.ctx) return;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.musicTimer = window.setInterval(() => {
      this.scheduleMusicAhead();
    }, 85);
  }

  private scheduleMusicAhead() {
    if (!this.ctx || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;
    if (this.muted || !this.musicEnabled || this.musicVolume <= 0.005) {
      this.nextNoteTime = Math.max(this.nextNoteTime, this.ctx.currentTime + 0.05);
      return;
    }

    const bpm = this.musicMode === 'combat' ? 142 : 128;
    const stepSec = 60 / bpm / 4; // 16th note
    const horizon = this.ctx.currentTime + 0.24;

    if (this.nextNoteTime < this.ctx.currentTime - 0.3) {
      this.nextNoteTime = this.ctx.currentTime + 0.03;
    }

    while (this.nextNoteTime < horizon) {
      this.scheduleWarStep(this.stepIndex, this.nextNoteTime, stepSec);
      this.nextNoteTime += stepSec;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  private scheduleWarStep(step: number, time: number, stepSec: number) {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus) return;

    const barIdx = Math.floor(step / 16); // 0..3
    const sub = step % 16; // 0..15

    // 1. Heavy War Taiko / Kick Drum pattern
    const kickHit =
      sub === 0 ||
      sub === 3 ||
      sub === 6 ||
      sub === 8 ||
      sub === 10 ||
      sub === 12 ||
      (this.musicMode === 'combat' && (sub === 14 || (barIdx === 3 && sub === 15)));
    if (kickHit) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const strong = sub === 0 || sub === 8;
      osc.frequency.setValueAtTime(strong ? 118 : 98, time);
      osc.frequency.exponentialRampToValueAtTime(34, time + 0.16);
      gain.gain.setValueAtTime(strong ? 0.88 : 0.56, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(time);
      osc.stop(time + 0.23);
    }

    // 2. Military Snare & March Hat
    const snareHit = sub === 4 || sub === 12 || (barIdx === 3 && (sub === 14 || sub === 15));
    if (snareHit && this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950, time);
      bp.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(sub === 4 || sub === 12 ? 0.36 : 0.22, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
      noise.connect(bp);
      bp.connect(g);
      g.connect(bus);
      noise.start(time);
      noise.stop(time + 0.15);

      const snap = ctx.createOscillator();
      const sg = ctx.createGain();
      snap.type = 'triangle';
      snap.frequency.setValueAtTime(195, time);
      snap.frequency.exponentialRampToValueAtTime(92, time + 0.07);
      sg.gain.setValueAtTime(0.24, time);
      sg.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
      snap.connect(sg);
      sg.connect(bus);
      snap.start(time);
      snap.stop(time + 0.09);
    } else if (sub % 2 === 1 && this.noiseBuffer) {
      // Tactical hi-hat shaker
      const hat = ctx.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(6200, time);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.085, time);
      hg.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
      hat.connect(hp);
      hp.connect(hg);
      hg.connect(bus);
      hat.start(time);
      hat.stop(time + 0.05);
    }

    // 3. Driving Battle Strings / Synth Bass Ostinato (every 8th note)
    if (sub % 2 === 0) {
      const bassFreq = BASS_ROOTS[(barIdx * 2 + (sub >= 8 ? 1 : 0)) % BASS_ROOTS.length];
      const bassOsc = ctx.createOscillator();
      const bassFilter = ctx.createBiquadFilter();
      const bassGain = ctx.createGain();
      bassOsc.type = 'sawtooth';
      bassOsc.frequency.setValueAtTime(bassFreq, time);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(sub % 4 === 0 ? 640 : 420, time);
      bassFilter.frequency.exponentialRampToValueAtTime(170, time + stepSec * 1.8);
      bassGain.gain.setValueAtTime(0.28, time);
      bassGain.gain.exponentialRampToValueAtTime(0.001, time + stepSec * 1.9);
      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(bus);
      bassOsc.start(time);
      bassOsc.stop(time + stepSec * 1.95);
    }

    // 4. Heroic War Brass Riff
    const melNote = BRASS_MELODY[step % BRASS_MELODY.length];
    if (melNote > 0 && sub % 2 === 0) {
      const brass = ctx.createOscillator();
      const brassSub = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const bg = ctx.createGain();
      brass.type = 'sawtooth';
      brass.frequency.setValueAtTime(melNote, time);
      brassSub.type = 'triangle';
      brassSub.frequency.setValueAtTime(melNote * 1.5, time); // Heroic fifth layer
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, time);
      lp.frequency.exponentialRampToValueAtTime(620, time + stepSec * 3.1);
      bg.gain.setValueAtTime(0.001, time);
      bg.gain.linearRampToValueAtTime(this.musicMode === 'combat' ? 0.16 : 0.13, time + 0.025);
      bg.gain.exponentialRampToValueAtTime(0.001, time + stepSec * 3.3);
      brass.connect(lp);
      brassSub.connect(lp);
      lp.connect(bg);
      bg.connect(bus);
      brass.start(time);
      brassSub.start(time);
      brass.stop(time + stepSec * 3.4);
      brassSub.stop(time + stepSec * 3.4);
    }

    // 5. Cinematic War Horn Swell at each bar start
    if (sub === 0) {
      const hornFreq = WAR_HORN_BARS[barIdx % WAR_HORN_BARS.length];
      const horn1 = ctx.createOscillator();
      const horn2 = ctx.createOscillator();
      const hornLp = ctx.createBiquadFilter();
      const hg = ctx.createGain();
      horn1.type = 'sawtooth';
      horn2.type = 'sawtooth';
      horn1.frequency.setValueAtTime(hornFreq, time);
      horn2.frequency.setValueAtTime(hornFreq * 1.005, time); // Rich chorus detune
      hornLp.type = 'lowpass';
      hornLp.frequency.setValueAtTime(480, time);
      hornLp.frequency.linearRampToValueAtTime(980, time + stepSec * 6);
      hornLp.frequency.exponentialRampToValueAtTime(340, time + stepSec * 15);
      hg.gain.setValueAtTime(0.001, time);
      hg.gain.linearRampToValueAtTime(0.18, time + stepSec * 2.5);
      hg.gain.exponentialRampToValueAtTime(0.001, time + stepSec * 15.5);
      horn1.connect(hornLp);
      horn2.connect(hornLp);
      hornLp.connect(hg);
      hg.connect(bus);
      horn1.start(time);
      horn2.start(time);
      horn1.stop(time + stepSec * 16);
      horn2.stop(time + stepSec * 16);
    }
  }

  public playGunshot(weaponId: WeaponId, distance = 0) {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;

    const spec = WEAPONS[weaponId] || WEAPONS.m416;
    const atten = Math.max(0.06, 1 / (1 + distance * 0.032));
    const now = ctx.currentTime;

    // Layer 1: Supersonic muzzle crack / blast noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const freq =
      spec.shape === 'sniper'
        ? 820
        : spec.shape === 'shotgun'
        ? 580
        : spec.shape === 'dmr'
        ? 1060
        : spec.shape === 'lmg'
        ? 1120
        : spec.shape === 'smg'
        ? 1920
        : weaponId === 'akm' || weaponId === 'beryl'
        ? 1150
        : 1480;
    filter.frequency.setValueAtTime(freq, now);
    filter.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.18);
    filter.Q.value = spec.shape === 'sniper' ? 0.55 : 0.85;

    const gain = ctx.createGain();
    const duration =
      spec.shape === 'sniper'
        ? 0.52
        : spec.shape === 'shotgun'
        ? 0.36
        : spec.shape === 'lmg'
        ? 0.21
        : spec.shape === 'smg'
        ? 0.13
        : 0.2;
    const peak =
      (spec.shape === 'sniper' ? 0.72 : spec.shape === 'shotgun' ? 0.65 : spec.shape === 'smg' ? 0.36 : 0.46) *
      atten;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + duration + 0.02);

    // Layer 2: Chamber punch & sub-bass kick
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = spec.shape === 'sniper' || spec.shape === 'shotgun' ? 'sawtooth' : 'triangle';
    const startFreq =
      spec.shape === 'sniper'
        ? 210
        : spec.shape === 'shotgun'
        ? 155
        : weaponId === 'akm' || weaponId === 'beryl'
        ? 220
        : 245;
    const punchDur = spec.shape === 'sniper' ? 0.28 : 0.11;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + punchDur);

    oscGain.gain.setValueAtTime(peak * 0.92, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + punchDur + 0.02);

    osc.connect(oscGain);
    oscGain.connect(out);
    osc.start(now);
    osc.stop(now + punchDur + 0.04);

    // Layer 3: Sharp mechanical bolt snap (for crisp local firing feel)
    if (distance < 6) {
      const snap = ctx.createOscillator();
      const snapGain = ctx.createGain();
      snap.type = 'square';
      snap.frequency.setValueAtTime(spec.shape === 'smg' ? 2600 : 1850, now);
      snap.frequency.exponentialRampToValueAtTime(620, now + 0.028);
      snapGain.gain.setValueAtTime(0.14 * atten, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      snap.connect(snapGain);
      snapGain.connect(out);
      snap.start(now);
      snap.stop(now + 0.04);
    }
  }

  public playHitmarker(headshot: boolean) {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = headshot ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1750 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2500 : 540, now + 0.065);

    gain.gain.setValueAtTime(headshot ? 0.3 : 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playReload() {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    [0, 0.28].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 520 : 780, now + offset);
      gain.gain.setValueAtTime(0.11, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.065);
    });
  }

  public playPickup() {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playDamageTaken() {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.15);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playVictory() {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.2, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.45);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.5);
    });
  }

  public playThrow(kind: ThrowableKind = 'grenade') {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Pin / arming click
    const click = ctx.createOscillator();
    const cg = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(kind === 'molotov' ? 1850 : 1400, now);
    cg.gain.setValueAtTime(0.14, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    click.connect(cg);
    cg.connect(out);
    click.start(now);
    click.stop(now + 0.05);

    // Air throw whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now + 0.02);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now + 0.02);
    noise.stop(now + 0.25);
  }

  public playExplosion(distance = 0) {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const atten = Math.max(0.1, 1 / (1 + distance * 0.025));
    const now = ctx.currentTime;

    // 1. Massive concussion roar
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + 1.05);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.88 * atten, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 1.18);

    // 2. Sub-bass shockwave thump
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(135, now);
    boom.frequency.exponentialRampToValueAtTime(24, now + 0.65);
    boomGain.gain.setValueAtTime(0.82 * atten, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    boom.connect(boomGain);
    boomGain.connect(out);
    boom.start(now);
    boom.stop(now + 0.75);

    // 3. Shrapnel crackle burst
    const shrapnel = ctx.createBufferSource();
    shrapnel.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2100, now + 0.03);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.32 * atten, now + 0.03);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    shrapnel.connect(hp);
    hp.connect(sg);
    sg.connect(out);
    shrapnel.start(now + 0.03);
    shrapnel.stop(now + 0.45);
  }

  public playMolotovBurst(distance = 0) {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const atten = Math.max(0.08, 1 / (1 + distance * 0.03));
    const now = ctx.currentTime;

    // 1. Glass bottle shatter (crystalline shards)
    [2950, 3820, 4650].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.018);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.68, now + i * 0.018 + 0.09);
      g.gain.setValueAtTime(0.24 * atten, now + i * 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.018 + 0.11);
      osc.connect(g);
      g.connect(out);
      osc.start(now + i * 0.018);
      osc.stop(now + i * 0.018 + 0.12);
    });

    // 2. Fire ignition WHOOSH!
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.noiseBuffer;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.setValueAtTime(280, now + 0.02);
    wf.frequency.exponentialRampToValueAtTime(1450, now + 0.16);
    wf.frequency.exponentialRampToValueAtTime(420, now + 0.85);
    wf.Q.value = 0.75;
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.05 * atten, now + 0.02);
    wg.gain.linearRampToValueAtTime(0.68 * atten, now + 0.12);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
    whoosh.connect(wf);
    wf.connect(wg);
    wg.connect(out);
    whoosh.start(now + 0.02);
    whoosh.stop(now + 0.95);

    // 3. Immediate roaring crackle
    this.playFireCrackle(distance);
  }

  public playSmokeHiss(distance = 0) {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const atten = Math.max(0.06, 1 / (1 + distance * 0.035));
    const now = ctx.currentTime;

    const pop = ctx.createOscillator();
    const pg = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(340, now);
    pop.frequency.exponentialRampToValueAtTime(95, now + 0.08);
    pg.gain.setValueAtTime(0.28 * atten, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    pop.connect(pg);
    pg.connect(out);
    pop.start(now);
    pop.stop(now + 0.1);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1750, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28 * atten, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 1.1);
  }

  public playFireCrackle(distance = 0) {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const atten = Math.max(0.06, 1 / (1 + distance * 0.035));
    const now = ctx.currentTime;

    // Warm flame roar
    const flame = ctx.createBufferSource();
    flame.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(560, now);
    lp.Q.value = 0.7;
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(0.26 * atten, now);
    fg.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    flame.connect(lp);
    lp.connect(fg);
    fg.connect(out);
    flame.start(now);
    flame.stop(now + 0.54);

    // Random ember crackles
    for (let i = 0; i < 3; i++) {
      const offset = 0.04 + i * 0.13 + Math.random() * 0.05;
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2400 + Math.random() * 1400, now + offset);
      hp.Q.value = 2.2;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.22 * atten, now + offset);
      cg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      crack.connect(hp);
      hp.connect(cg);
      cg.connect(out);
      crack.start(now + offset);
      crack.stop(now + offset + 0.06);
    }
  }

  public playArmorEquip() {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [320, 510].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.18, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.14);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.15);
    });
  }

  public playSlide() {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.42);
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 0.48);
  }

  public playQuickChatPing(category: 'alert' | 'supply' | 'tactic' | 'social' = 'tactic') {
    const ctx = this.ensureContext();
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const freqs =
      category === 'alert'
        ? [1040, 1420]
        : category === 'supply'
        ? [780, 1060]
        : [880, 1220];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.065);
      gain.gain.setValueAtTime(0.14, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.09);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.095);
    });
  }
}

export const tacticalAudio = new TacticalAudio();
