// Бормотание во сне: цепь Маркова по словам из реплик Mimi.
// Получается сонная бессмыслица из знакомых слов — во сне так и положено.

import { corpus } from './phrases';

const clean = (w: string) => w.toLowerCase().replace(/[.,!?…:;—"«»()]/g, '');

function chain(): Map<string, string[]> {
  const next = new Map<string, string[]>();
  for (const line of corpus()) {
    const words = line
      .split(/\s+/)
      .filter((w) => w && !w.includes('#') && !w.includes('{'))
      .map(clean)
      .filter(Boolean);
    for (let i = 0; i < words.length; i++) {
      const from = i === 0 ? '^' : words[i - 1];
      const list = next.get(from) ?? [];
      list.push(words[i]);
      next.set(from, list);
    }
  }
  return next;
}

/** 2–5 сонных слов: «шестерёнку... тут уютно... мррр» */
export function sleepTalk(): string {
  const next = chain();
  const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
  const words: string[] = [];
  let cur = '^';
  const len = 2 + Math.floor(Math.random() * 4);
  for (let i = 0; i < len; i++) {
    const options = next.get(cur) ?? next.get('^')!;
    cur = pick(options);
    words.push(cur);
    // иногда «перескакивает» на другую мысль, как во сне
    if (Math.random() < 0.3) cur = '^';
  }
  return `${words.join(Math.random() < 0.5 ? '... ' : ' ')}... z-z-z`;
}
