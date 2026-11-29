import { invoke } from '@tauri-apps/api/core';
import { VOICES, babble } from './babble';
import type { EmotionName, ReactionName } from './emotions';
import type { SceneSound } from './scenes';

/** шумовой всплеск через фильтр (взрыв, чих, хруст) */
interface Noise {
  at: number;
  dur: number;
  filter: BiquadFilterType;
  f0: number;
  f1: number;
  gain?: number;
}

interface Tone {
  at: number;
  f0: number;
  f1: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  vibrato?: { rate: number; depth: number };
}

// Короткие «роботские» звуки синтезируются на лету. Если в папке звуков лежит запись
// с таким же именем (happy.ogg, greeting.wav, bang-2.mp3…), вместо синтеза играет она.
const SOUNDS: Partial<Record<EmotionName, Tone[]>> = {
  happy: [
    { at: 0, f0: 1200, f1: 1800, dur: 0.07, type: 'triangle' },
    { at: 0.09, f0: 1500, f1: 2400, dur: 0.1, type: 'triangle' },
  ],
  love: [
    { at: 0, f0: 700, f1: 1100, dur: 0.18, vibrato: { rate: 18, depth: 30 } },
    { at: 0.2, f0: 900, f1: 1500, dur: 0.24, vibrato: { rate: 18, depth: 40 } },
  ],
  scared: [
    { at: 0, f0: 1800, f1: 2700, dur: 0.06, type: 'square', gain: 0.35 },
    { at: 0.07, f0: 2600, f1: 1300, dur: 0.2, type: 'triangle' },
  ],
  dizzy: [{ at: 0, f0: 650, f1: 280, dur: 0.65, vibrato: { rate: 11, depth: 90 } }],
  sad: [
    { at: 0, f0: 700, f1: 420, dur: 0.32, type: 'triangle' },
    { at: 0.3, f0: 520, f1: 330, dur: 0.42, type: 'triangle' },
  ],
  annoyed: [
    { at: 0, f0: 230, f1: 190, dur: 0.11, type: 'square', gain: 0.3 },
    { at: 0.15, f0: 230, f1: 170, dur: 0.14, type: 'square', gain: 0.3 },
  ],
  surprised: [{ at: 0, f0: 600, f1: 1600, dur: 0.13 }],
  curious: [
    { at: 0, f0: 800, f1: 1050, dur: 0.07, type: 'triangle' },
    { at: 0.1, f0: 1000, f1: 1450, dur: 0.1, type: 'triangle' },
  ],
  sleepy: [{ at: 0, f0: 520, f1: 240, dur: 0.75, vibrato: { rate: 5, depth: 15 } }],
  angry: [
    { at: 0, f0: 160, f1: 130, dur: 0.18, type: 'sawtooth', gain: 0.3, vibrato: { rate: 30, depth: 12 } },
    { at: 0.2, f0: 150, f1: 110, dur: 0.25, type: 'sawtooth', gain: 0.3, vibrato: { rate: 30, depth: 12 } },
  ],
  confused: [
    { at: 0, f0: 700, f1: 900, dur: 0.1, type: 'triangle' },
    { at: 0.12, f0: 900, f1: 620, dur: 0.14, type: 'triangle' },
    { at: 0.28, f0: 620, f1: 1000, dur: 0.16, type: 'triangle' },
  ],
  thinking: [{ at: 0, f0: 330, f1: 360, dur: 0.5, vibrato: { rate: 4, depth: 10 }, gain: 0.6 }],
  proud: [
    { at: 0, f0: 660, f1: 660, dur: 0.08, type: 'triangle' },
    { at: 0.09, f0: 830, f1: 830, dur: 0.08, type: 'triangle' },
    { at: 0.18, f0: 990, f1: 1320, dur: 0.16, type: 'triangle' },
  ],
  shy: [{ at: 0, f0: 900, f1: 600, dur: 0.22, gain: 0.5, vibrato: { rate: 14, depth: 25 } }],
};

const SCENE_SOUNDS: Record<SceneSound, { tones?: Tone[]; noise?: Noise[] }> = {
  bang: {
    noise: [{ at: 0, dur: 0.7, filter: 'lowpass', f0: 2200, f1: 150, gain: 1.2 }],
    tones: [{ at: 0, f0: 140, f1: 38, dur: 0.55, gain: 1 }],
  },
  boot: {
    tones: [
      { at: 0, f0: 440, f1: 440, dur: 0.08, type: 'triangle' },
      { at: 0.1, f0: 660, f1: 660, dur: 0.08, type: 'triangle' },
      { at: 0.2, f0: 880, f1: 880, dur: 0.08, type: 'triangle' },
      { at: 0.32, f0: 1180, f1: 1580, dur: 0.22, type: 'triangle' },
    ],
  },
  glitch: {
    tones: [
      { at: 0, f0: 2200, f1: 300, dur: 0.05, type: 'square', gain: 0.25 },
      { at: 0.07, f0: 800, f1: 3000, dur: 0.04, type: 'square', gain: 0.25 },
      { at: 0.13, f0: 1500, f1: 1500, dur: 0.03, type: 'square', gain: 0.25 },
      { at: 0.2, f0: 300, f1: 2500, dur: 0.05, type: 'square', gain: 0.25 },
    ],
    noise: [{ at: 0.02, dur: 0.18, filter: 'highpass', f0: 4000, f1: 2000, gain: 0.3 }],
  },
  twinkle: {
    tones: [
      { at: 0, f0: 2000, f1: 2400, dur: 0.08, gain: 0.4 },
      { at: 0.1, f0: 2600, f1: 3000, dur: 0.1, gain: 0.4 },
      { at: 0.2, f0: 3100, f1: 3500, dur: 0.12, gain: 0.35 },
    ],
  },
  buzz: { tones: [{ at: 0, f0: 190, f1: 230, dur: 0.9, type: 'sawtooth', gain: 0.12, vibrato: { rate: 26, depth: 25 } }] },
  swat: {
    noise: [{ at: 0, dur: 0.12, filter: 'bandpass', f0: 1400, f1: 700, gain: 1 }],
    tones: [{ at: 0, f0: 300, f1: 120, dur: 0.1, gain: 0.5 }],
  },
  pip: { tones: [{ at: 0, f0: 880, f1: 880, dur: 0.045, type: 'square', gain: 0.3 }] },
  sneezeIn: { tones: [{ at: 0, f0: 400, f1: 760, dur: 0.75, gain: 0.35, vibrato: { rate: 7, depth: 12 } }] },
  sneezeOut: {
    noise: [{ at: 0, dur: 0.28, filter: 'highpass', f0: 3500, f1: 1500, gain: 0.9 }],
    tones: [{ at: 0, f0: 700, f1: 300, dur: 0.1, type: 'square', gain: 0.3 }],
  },
  ding: {
    tones: [
      { at: 0, f0: 1320, f1: 1320, dur: 0.6, gain: 0.6 },
      { at: 0, f0: 1980, f1: 1980, dur: 0.4, gain: 0.3 },
    ],
  },
  rainbow: {
    tones: [
      { at: 0, f0: 660, f1: 660, dur: 0.1, type: 'triangle' },
      { at: 0.1, f0: 830, f1: 830, dur: 0.1, type: 'triangle' },
      { at: 0.2, f0: 990, f1: 990, dur: 0.1, type: 'triangle' },
      { at: 0.3, f0: 1320, f1: 1320, dur: 0.3, type: 'triangle' },
    ],
  },
  pop: {
    noise: [{ at: 0, dur: 0.12, filter: 'bandpass', f0: 1000, f1: 400, gain: 1 }],
    tones: [
      { at: 0.08, f0: 1000, f1: 1600, dur: 0.12, type: 'triangle', gain: 0.5 },
      { at: 0.2, f0: 1300, f1: 2000, dur: 0.14, type: 'triangle', gain: 0.5 },
    ],
  },
  chomp: { noise: [{ at: 0, dur: 0.08, filter: 'lowpass', f0: 900, f1: 300, gain: 0.9 }] },
  gulp: { tones: [{ at: 0, f0: 520, f1: 170, dur: 0.2, gain: 0.7 }] },
  hic: { tones: [{ at: 0, f0: 600, f1: 1300, dur: 0.07, gain: 0.6 }] },
  steam: {
    noise: [{ at: 0, dur: 1.2, filter: 'bandpass', f0: 3200, f1: 2200, gain: 0.6 }],
    tones: [{ at: 0, f0: 1900, f1: 2300, dur: 0.9, gain: 0.25, vibrato: { rate: 9, depth: 60 } }],
  },
  blow: { noise: [{ at: 0, dur: 0.6, filter: 'lowpass', f0: 900, f1: 400, gain: 0.5 }] },
  crash: {
    tones: [
      { at: 0, f0: 400, f1: 120, dur: 0.25, type: 'square', gain: 0.3 },
      { at: 0.28, f0: 300, f1: 90, dur: 0.35, type: 'square', gain: 0.3 },
    ],
  },
  yawn: { tones: [{ at: 0, f0: 380, f1: 620, dur: 0.6, gain: 0.5 }, { at: 0.6, f0: 620, f1: 250, dur: 0.9, gain: 0.5, vibrato: { rate: 5, depth: 15 } }] },
  tick: {
    tones: [
      { at: 0, f0: 2400, f1: 2400, dur: 0.02, type: 'square', gain: 0.25 },
      { at: 0.25, f0: 2000, f1: 2000, dur: 0.02, type: 'square', gain: 0.25 },
      { at: 0.5, f0: 2400, f1: 2400, dur: 0.02, type: 'square', gain: 0.25 },
      { at: 0.75, f0: 2000, f1: 2000, dur: 0.02, type: 'square', gain: 0.25 },
    ],
  },
  heartbeat: { tones: [{ at: 0, f0: 90, f1: 55, dur: 0.12, gain: 1.2 }] },
  sob: {
    tones: [
      { at: 0, f0: 600, f1: 450, dur: 0.18, type: 'triangle', vibrato: { rate: 12, depth: 30 } },
      { at: 0.22, f0: 560, f1: 400, dur: 0.18, type: 'triangle', vibrato: { rate: 12, depth: 30 } },
      { at: 0.44, f0: 520, f1: 320, dur: 0.35, type: 'triangle', vibrato: { rate: 12, depth: 30 } },
    ],
  },
  cool: {
    tones: [
      { at: 0, f0: 1600, f1: 500, dur: 0.35, gain: 0.5 },
      { at: 0.4, f0: 523, f1: 523, dur: 0.25, type: 'triangle' },
      { at: 0.4, f0: 659, f1: 659, dur: 0.25, type: 'triangle' },
      { at: 0.4, f0: 784, f1: 784, dur: 0.25, type: 'triangle' },
    ],
  },
  drip: { tones: [{ at: 0, f0: 1400, f1: 500, dur: 0.12, gain: 0.5 }] },
  scan: {
    tones: [
      { at: 0, f0: 1000, f1: 1000, dur: 0.05, type: 'triangle', gain: 0.4 },
      { at: 0.3, f0: 1200, f1: 1200, dur: 0.05, type: 'triangle', gain: 0.4 },
      { at: 0.6, f0: 1000, f1: 1000, dur: 0.05, type: 'triangle', gain: 0.4 },
      { at: 0.9, f0: 1200, f1: 1200, dur: 0.05, type: 'triangle', gain: 0.4 },
    ],
  },
  fan: { tones: [{ at: 0, f0: 140, f1: 220, dur: 2.5, type: 'sawtooth', gain: 0.12, vibrato: { rate: 18, depth: 10 } }] },
  lowbat: {
    tones: [
      { at: 0, f0: 880, f1: 880, dur: 0.12, type: 'square', gain: 0.25 },
      { at: 0.2, f0: 660, f1: 660, dur: 0.12, type: 'square', gain: 0.25 },
    ],
  },
  chime: { tones: [{ at: 0, f0: 1046, f1: 1046, dur: 0.7, gain: 0.5 }, { at: 0, f0: 2093, f1: 2093, dur: 0.4, gain: 0.2 }] },
  firework: {
    tones: [{ at: 0, f0: 400, f1: 1800, dur: 0.35, gain: 0.25 }],
    noise: [{ at: 0.35, dur: 0.5, filter: 'lowpass', f0: 3000, f1: 300, gain: 0.9 }],
  },
};

const REACTION_SOUNDS: Partial<Record<ReactionName, Tone[]>> = {
  greeting: [
    { at: 0, f0: 780, f1: 1040, dur: 0.09, type: 'triangle' },
    { at: 0.1, f0: 1040, f1: 1300, dur: 0.09, type: 'triangle' },
    { at: 0.2, f0: 1300, f1: 1750, dur: 0.14, type: 'triangle' },
  ],
  goodbye: [
    { at: 0, f0: 1300, f1: 1100, dur: 0.12, type: 'triangle' },
    { at: 0.14, f0: 1040, f1: 880, dur: 0.12, type: 'triangle' },
    { at: 0.28, f0: 780, f1: 600, dur: 0.22, type: 'triangle' },
  ],
  confused_blink: [
    { at: 0, f0: 500, f1: 700, dur: 0.08 },
    { at: 0.24, f0: 700, f1: 500, dur: 0.08 },
  ],
  giggle: [
    { at: 0, f0: 1400, f1: 1700, dur: 0.05, type: 'triangle' },
    { at: 0.08, f0: 1500, f1: 1800, dur: 0.05, type: 'triangle' },
    { at: 0.16, f0: 1450, f1: 1750, dur: 0.05, type: 'triangle' },
    { at: 0.24, f0: 1600, f1: 1900, dur: 0.06, type: 'triangle' },
  ],
  startled: [{ at: 0, f0: 900, f1: 2600, dur: 0.09, type: 'square', gain: 0.35 }],
  relaxed: [{ at: 0, f0: 600, f1: 380, dur: 0.6, gain: 0.5 }],
  attention: [
    { at: 0, f0: 1200, f1: 1250, dur: 0.05, type: 'triangle' },
    { at: 0.09, f0: 1500, f1: 1550, dur: 0.05, type: 'triangle' },
  ],
  wink: [
    { at: 0.12, f0: 1500, f1: 2100, dur: 0.07, type: 'triangle' },
    { at: 0.22, f0: 1800, f1: 1800, dur: 0.04, type: 'triangle', gain: 0.4 },
  ],
  // посвистывание: мелодия из трёх нот с вибрато
  whistle: [
    { at: 0.15, f0: 1760, f1: 1760, dur: 0.3, gain: 0.35, vibrato: { rate: 6, depth: 25 } },
    { at: 0.5, f0: 1975, f1: 1975, dur: 0.22, gain: 0.35, vibrato: { rate: 6, depth: 25 } },
    { at: 0.8, f0: 1568, f1: 1568, dur: 0.45, gain: 0.35, vibrato: { rate: 6, depth: 25 } },
    { at: 1.45, f0: 1760, f1: 2093, dur: 0.35, gain: 0.3, vibrato: { rate: 6, depth: 25 } },
  ],
};

/** Эмоции, переход в которые из этих состояний не озвучивается (чтобы не пищать постоянно). */
const QUIET_FROM: Partial<Record<EmotionName, EmotionName[]>> = {
  curious: ['idle', 'dance', 'happy', 'love'],
};

/** все имена звуков: эмоции, реакции, сценки и щелчок метронома */
export function soundNames(): string[] {
  return [...Object.keys(SOUNDS), ...Object.keys(REACTION_SOUNDS), ...Object.keys(SCENE_SOUNDS), 'tick'];
}

/** «bang-2.ogg» → «bang» */
const sampleKey = (file: string) => file.replace(/\.[^.]+$/, '').replace(/-\d+$/, '').toLowerCase();

export type VoiceStyle = 'live' | 'classic';

export class SoundFx {
  volume = 0.6;
  /** live — каждый раз новая фраза из писков, classic — прежние одинаковые звуки */
  voice: VoiceStyle = 'live';
  /** отдельно: эмоции и реакции, сценки «экрана-театра» */
  reactionVolume = 1;
  sceneVolume = 1;
  muted = false;
  private ctx: AudioContext | null = null;
  private lastPlay = 0;
  /** до какого момента идёт реплика в облачке: обычные писки её не перебивают */
  private speakingUntil = 0;
  /** записи по имени звука; вариантов может быть несколько — играет случайный */
  private samples = new Map<string, AudioBuffer[]>();

  /** перечитать папку звуков (при запуске и по кнопке в настройках) */
  async loadSamples() {
    const ctx = this.ensure();
    if (!ctx) return;
    const next = new Map<string, AudioBuffer[]>();
    const known = new Set(soundNames().map((n) => n.toLowerCase()));
    let files: string[] = [];
    try {
      files = await invoke<string[]>('list_sounds');
    } catch {
      files = [];
    }
    for (const file of files) {
      const key = sampleKey(file);
      if (!known.has(key)) continue;
      try {
        const bytes = await invoke<ArrayBuffer>('read_sound', { name: file });
        const buf = await ctx.decodeAudioData(bytes);
        next.set(key, [...(next.get(key) ?? []), buf]);
      } catch {
        // не аудио или битый файл — оставляем синтез
      }
    }
    this.samples = next;
  }

  /** сыграть запись, если она есть; true — сыграна */
  private playSample(name: string, gain: number) {
    const list = this.samples.get(name.toLowerCase());
    if (!list?.length) return false;
    if (this.muted || this.volume <= 0 || gain <= 0) return true;
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return true;
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    const g = ctx.createGain();
    g.gain.value = 0.8 * this.volume * gain;
    src.connect(g).connect(ctx.destination);
    src.start();
    src.onended = () => g.disconnect();
    return true;
  }

  /** AudioContext можно запустить только после жеста пользователя */
  unlock() {
    this.ensure();
  }

  private ensure(): AudioContext | null {
    try {
      if (!this.ctx) this.ctx = new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** щелчок метронома; accent = первая доля такта */
  tick(accent: boolean) {
    if (this.muted) return;
    if (this.playSample('tick', accent ? 1 : 0.7)) return;
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = accent ? 1800 : 1200;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12 * Math.max(0.2, this.volume), t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  playReaction(r: ReactionName, intensity = 1) {
    const tones = REACTION_SOUNDS[r];
    if (tones || this.samples.has(r)) this.playTones(r, tones ?? [], intensity);
  }

  play(emotion: EmotionName, from?: EmotionName, intensity = 1) {
    const tones = SOUNDS[emotion];
    if (!tones && !this.samples.has(emotion)) return;
    if (from && QUIET_FROM[emotion]?.includes(from)) return;
    this.playTones(emotion, tones ?? [], intensity);
  }

  /** «произнести» реплику облачка: слогов столько, сколько успевает напечататься текст */
  speakText(seconds: number, voiceName: string) {
    const now = performance.now();
    this.lastPlay = now;
    this.speakingUntil = now + seconds * 1000;
    const base = VOICES[voiceName] ?? VOICES.happy;
    if (this.voice === 'classic') {
      const tones = (SOUNDS as Record<string, Tone[]>)[voiceName] ?? SOUNDS.happy ?? [];
      this.render(tones, [], this.reactionVolume);
      return;
    }
    const n = Math.max(1, Math.min(10, Math.round(seconds * 6)));
    this.speak({ ...base, syllables: [n, n], tempo: n / Math.max(0.3, seconds) }, 1, this.reactionVolume);
  }

  /** реплика без смены эмоции (в играх: «ура!», «хи-хи, не угадал») */
  say(name: 'yay' | 'tease', intensity = 1) {
    this.playTones(name, [], intensity);
  }

  /** звуки сценок идут по таймингу анимации, поэтому без ограничения частоты */
  playScene(name: SceneSound) {
    if (this.playSample(name, this.sceneVolume)) return;
    const s = SCENE_SOUNDS[name];
    this.render(s.tones ?? [], s.noise ?? [], this.sceneVolume);
  }

  private playTones(name: string, tones: Tone[], intensity = 1) {
    const now = performance.now();
    if (now - this.lastPlay < 250 || now < this.speakingUntil) return;
    this.lastPlay = now;
    // запись из папки звуков важнее всего, потом живой голос, потом прежний синтез
    if (this.playSample(name, this.reactionVolume)) return;
    const voice = VOICES[name];
    if (voice && this.voice === 'live') return this.speak(voice, intensity, this.reactionVolume);
    this.render(tones, [], this.reactionVolume);
  }

  private speak(voice: (typeof VOICES)[string], intensity: number, gain: number) {
    if (this.muted || this.volume <= 0 || gain <= 0) return;
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const master = ctx.createGain();
    master.gain.value = 0.22 * this.volume * gain;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5000;
    master.connect(lp).connect(ctx.destination);
    const dur = babble(ctx, master, voice, intensity);
    setTimeout(() => master.disconnect(), (dur + 0.3) * 1000);
  }

  private render(tones: Tone[], noises: Noise[], gain: number) {
    if (this.muted || this.volume <= 0 || gain <= 0) return;

    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const master = ctx.createGain();
    master.gain.value = 0.22 * this.volume * gain;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5000;
    master.connect(lp).connect(ctx.destination);

    const t0 = ctx.currentTime + 0.01;
    let end = t0;
    for (const t of tones) {
      const start = t0 + t.at;
      const stop = start + t.dur;
      end = Math.max(end, stop);
      const osc = ctx.createOscillator();
      osc.type = t.type ?? 'sine';
      osc.frequency.setValueAtTime(t.f0, start);
      osc.frequency.exponentialRampToValueAtTime(t.f1, stop);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(t.gain ?? 1, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, stop);
      osc.connect(g).connect(master);
      if (t.vibrato) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = t.vibrato.rate;
        depth.gain.value = t.vibrato.depth;
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(start);
        lfo.stop(stop);
      }
      osc.start(start);
      osc.stop(stop + 0.02);
    }
    for (const n of noises) {
      const start = t0 + n.at;
      const stop = start + n.dur;
      end = Math.max(end, stop);
      const len = Math.max(1, Math.ceil(ctx.sampleRate * n.dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = n.filter;
      f.frequency.setValueAtTime(n.f0, start);
      f.frequency.exponentialRampToValueAtTime(n.f1, stop);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(n.gain ?? 1, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, stop);
      src.connect(f).connect(g).connect(master);
      src.start(start);
      src.stop(stop + 0.02);
    }
    setTimeout(() => master.disconnect(), (end - ctx.currentTime + 0.2) * 1000);
  }
}
