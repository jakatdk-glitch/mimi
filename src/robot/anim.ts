// Маленькие функции тайминга для анимаций (все аргументы — секунды или доли 0..1).

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** плавный разгон и торможение (slow in / slow out) */
export const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};

/** 0 до момента a, 1 после b, плавно между ними */
export const ramp = (t: number, a: number, b: number) => smooth((t - a) / (b - a));

/** трапеция: нарастает a→b, держится, спадает c→d */
export const hold = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) * (1 - ramp(t, c, d));

/** с перелётом в конце (overshoot), x 0..1 */
export const backOut = (x: number, s = 1.7) => {
  const c = clamp01(x) - 1;
  return 1 + c * c * ((s + 1) * c + s);
};

/** множитель открытости глаза для моргания с центром в момент at */
export const blinkAt = (t: number, at: number, dur = 0.16) => {
  const d = Math.abs(t - at) / (dur / 2);
  return d >= 1 ? 1 : smooth(d);
};

/** медленное моргание: закрыть за close, подержать, открыть за open */
export const slowBlink = (t: number, at: number, close: number, keep: number, open: number) => {
  if (t < at || t > at + close + keep + open) return 1;
  if (t < at + close) return 1 - smooth((t - at) / close);
  if (t < at + close + keep) return 0;
  return smooth((t - at - close - keep) / open);
};

/** короткий подскок высотой h, начинается в момент at, длится dur (отрицательное = вверх) */
export const hop = (t: number, at: number, dur: number, h: number) => {
  const p = (t - at) / dur;
  return p <= 0 || p >= 1 ? 0 : -h * Math.sin(Math.PI * p);
};

/** импульс вокруг момента at шириной w */
export const pulse = (t: number, at: number, w: number) => Math.exp(-(((t - at) / w) ** 2));

/** детерминированный «шум» 0..1 по зерну и индексу: повторяемые, но неодинаковые сценки */
export const noise = (seed: number, i: number) => {
  const s = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
