// «Язык» Mimi: короткие фразы из писков и щелчков, как у R2-D2 или в Animal Crossing.
// Эмоция задаёт только характер (высота, темп, интонация, тембр), а слоги каждый раз
// собираются заново — одинаковых фраз не бывает. Это не речь: слов нет, только интонация.

/** куда идёт интонация по ходу фразы */
type Contour = 'up' | 'down' | 'flat' | 'question' | 'wave' | 'fanfare' | 'giggle';

export interface Voice {
  /** основная высота, Гц */
  base: number;
  /** случайный разброс высоты слогов, полутоны */
  range: number;
  /** сколько слогов: от и до */
  syllables: [number, number];
  /** слогов в секунду */
  tempo: number;
  contour: Contour;
  wave: OscillatorType;
  /** доля шага, которую звучит слог (1 — слитно, 0.4 — отрывисто) */
  legato?: number;
  /** дрожание высоты, полутоны */
  vibrato?: number;
  /** хрипотца 0..1 (быстрая модуляция громкости) */
  rough?: number;
  /** вероятность щелчка между слогами */
  clicks?: number;
  /** мурлыканье под фразой (ласка) */
  purr?: boolean;
  gain?: number;
}

export type VoiceName = string;

/** голоса эмоций, реакций и игровых реплик */
export const VOICES: Record<VoiceName, Voice> = {
  // эмоции
  happy: { base: 900, range: 5, syllables: [3, 5], tempo: 11, contour: 'up', wave: 'triangle', legato: 0.7, clicks: 0.2 },
  love: { base: 620, range: 3, syllables: [2, 4], tempo: 6, contour: 'wave', wave: 'sine', vibrato: 0.6, purr: true },
  scared: { base: 1300, range: 7, syllables: [3, 6], tempo: 16, contour: 'up', wave: 'square', legato: 0.5, gain: 0.45 },
  dizzy: { base: 650, range: 4, syllables: [4, 6], tempo: 7, contour: 'wave', wave: 'sine', vibrato: 1.5 },
  sad: { base: 520, range: 3, syllables: [2, 3], tempo: 4, contour: 'down', wave: 'triangle', vibrato: 0.4, legato: 0.9 },
  annoyed: { base: 260, range: 2, syllables: [2, 3], tempo: 8, contour: 'flat', wave: 'square', rough: 0.5, gain: 0.7 },
  surprised: { base: 760, range: 3, syllables: [1, 2], tempo: 6, contour: 'up', wave: 'sine', legato: 0.9 },
  curious: { base: 820, range: 4, syllables: [2, 4], tempo: 9, contour: 'question', wave: 'triangle', clicks: 0.3 },
  sleepy: { base: 420, range: 2, syllables: [1, 2], tempo: 2.5, contour: 'down', wave: 'sine', legato: 1, gain: 0.7 },
  angry: { base: 180, range: 3, syllables: [3, 5], tempo: 10, contour: 'flat', wave: 'sawtooth', rough: 0.8, gain: 1.1 },
  confused: { base: 700, range: 6, syllables: [3, 4], tempo: 8, contour: 'question', wave: 'triangle', clicks: 0.25 },
  proud: { base: 700, range: 2, syllables: [3, 4], tempo: 7, contour: 'fanfare', wave: 'triangle' },
  shy: { base: 950, range: 2, syllables: [1, 3], tempo: 7, contour: 'down', wave: 'sine', gain: 0.5 },
  thinking: { base: 560, range: 3, syllables: [2, 3], tempo: 5, contour: 'wave', wave: 'sine', clicks: 0.5, gain: 0.6 },
  // реакции
  greeting: { base: 820, range: 3, syllables: [3, 4], tempo: 8, contour: 'wave', wave: 'triangle', legato: 0.8 },
  goodbye: { base: 760, range: 3, syllables: [2, 3], tempo: 6, contour: 'down', wave: 'triangle', legato: 0.9 },
  confused_blink: { base: 720, range: 3, syllables: [2, 3], tempo: 8, contour: 'question', wave: 'triangle' },
  giggle: { base: 1100, range: 2, syllables: [5, 7], tempo: 14, contour: 'giggle', wave: 'triangle', legato: 0.5 },
  startled: { base: 1200, range: 2, syllables: [1, 1], tempo: 8, contour: 'up', wave: 'square', gain: 0.45 },
  relaxed: { base: 520, range: 2, syllables: [1, 2], tempo: 3, contour: 'down', wave: 'sine', legato: 1, purr: true },
  attention: { base: 900, range: 2, syllables: [2, 2], tempo: 12, contour: 'up', wave: 'sine' },
  // реплики в играх
  yay: { base: 850, range: 2, syllables: [3, 4], tempo: 10, contour: 'fanfare', wave: 'triangle', clicks: 0.2 },
  tease: { base: 1000, range: 3, syllables: [4, 6], tempo: 13, contour: 'giggle', wave: 'triangle', legato: 0.55 },
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const semis = (s: number) => Math.pow(2, s / 12);

/** смещение интонации в полутонах для i-го слога из n */
function contourAt(c: Contour, i: number, n: number): number {
  const u = n > 1 ? i / (n - 1) : 1;
  switch (c) {
    case 'up':
      return -3 + 6 * u;
    case 'down':
      return 3 - 6 * u;
    case 'question':
      return u < 0.7 ? -1 + u : (u - 0.7) * 25;
    case 'wave':
      return 3 * Math.sin(u * Math.PI * 2);
    case 'fanfare':
      return [0, 4, 7, 12, 7, 12][i % 6];
    case 'giggle':
      return i % 2 ? 3 : -1;
    default:
      return 0;
  }
}

/**
 * Сыграть одну фразу. out — узел, куда подключать (с общей громкостью).
 * intensity ~0.5 слабо, 1 обычно, 1.5+ сильно: сильнее — длиннее, выше и быстрее.
 * Возвращает, сколько секунд длится фраза.
 */
export function babble(ctx: AudioContext, out: AudioNode, v: Voice, intensity = 1): number {
  const strong = intensity >= 1.3;
  const n = Math.round(rand(v.syllables[0], v.syllables[1] + 0.99)) + (strong ? 1 : 0);
  const tempo = v.tempo * (strong ? 1.15 : 1) * rand(0.9, 1.1);
  const step = 1 / tempo;
  const lift = (intensity - 1) * 2;
  const voiceGain = (v.gain ?? 0.8) * (intensity < 0.8 ? 0.7 : 1);
  // у каждой фразы свой «голос»: чуть другой тембр гласных и общий сдвиг высоты
  const shift = rand(-1.5, 1.5);
  const t0 = ctx.currentTime + 0.01;
  let end = t0;

  for (let i = 0; i < n; i++) {
    // лёгкая неровность ритма, но первый слог — ровно в начале
    const start = t0 + i * step + (i > 0 ? rand(-0.12, 0.12) * step : 0);
    const dur = Math.max(0.03, step * (v.legato ?? 0.65) * rand(0.75, 1.2));
    const stop = start + dur;
    end = Math.max(end, stop);
    const pitch = v.base * semis(contourAt(v.contour, i, n) + rand(-v.range / 2, v.range / 2) + lift + shift);

    const osc = ctx.createOscillator();
    osc.type = v.wave;
    // каждый слог чуть «скользит» — так он звучит как слог, а не как гудок
    osc.frequency.setValueAtTime(pitch * semis(rand(-2, 1)), start);
    osc.frequency.exponentialRampToValueAtTime(pitch * semis(rand(-1, 2)), stop);

    // «гласная»: подчёркнутая полоса частот, у каждого слога своя
    const vowel = ctx.createBiquadFilter();
    vowel.type = 'peaking';
    vowel.frequency.value = rand(900, 2600);
    vowel.Q.value = 3;
    vowel.gain.value = 8;

    const env = ctx.createGain();
    const peak = voiceGain * rand(0.75, 1);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.012, dur / 3));
    env.gain.setValueAtTime(peak * 0.8, Math.max(start + 0.013, stop - 0.03));
    env.gain.exponentialRampToValueAtTime(0.0001, stop);

    osc.connect(vowel).connect(env);
    let tail: AudioNode = env;

    if (v.rough) {
      // хрипотца: быстрая модуляция громкости
      const am = ctx.createGain();
      am.gain.value = 1 - v.rough / 2;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rand(35, 60);
      const depth = ctx.createGain();
      depth.gain.value = v.rough / 2;
      lfo.connect(depth).connect(am.gain);
      env.connect(am);
      tail = am;
      lfo.start(start);
      lfo.stop(stop + 0.02);
    }
    if (v.vibrato) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rand(6, 9);
      const depth = ctx.createGain();
      depth.gain.value = pitch * (semis(v.vibrato) - 1);
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(start);
      lfo.stop(stop + 0.02);
    }
    tail.connect(out);
    osc.start(start);
    osc.stop(stop + 0.02);

    // щелчок перед следующим слогом
    if (v.clicks && i < n - 1 && Math.random() < v.clicks) click(ctx, out, stop + step * 0.1, voiceGain);
  }

  if (v.purr) end = Math.max(end, purr(ctx, out, t0, Math.max(0.7, end - t0 + 0.3), voiceGain));
  return end - t0;
}

/** короткий щелчок: шум через высокочастотный фильтр */
function click(ctx: AudioContext, out: AudioNode, at: number, gain: number) {
  const len = Math.ceil(ctx.sampleRate * 0.006);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = rand(2500, 4500);
  const g = ctx.createGain();
  g.gain.value = 0.5 * gain;
  src.connect(hp).connect(g).connect(out);
  src.start(at);
}

/** мурлыканье: низкий гул с быстрым «тарахтением» */
function purr(ctx: AudioContext, out: AudioNode, at: number, dur: number, gain: number): number {
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = rand(65, 85);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  const am = ctx.createGain();
  am.gain.value = 0.5;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = rand(22, 28);
  const depth = ctx.createGain();
  depth.gain.value = 0.5;
  lfo.connect(depth).connect(am.gain);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(0.5 * gain, at + 0.15);
  env.gain.setValueAtTime(0.5 * gain, at + dur - 0.25);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(lp).connect(am).connect(env).connect(out);
  osc.start(at);
  lfo.start(at);
  osc.stop(at + dur + 0.02);
  lfo.stop(at + dur + 0.02);
  return at + dur;
}
