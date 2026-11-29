// Язык интерфейса: русский или английский. Строки пишутся парой прямо в коде: tr('…', '…').

export type Lang = 'ru' | 'en';
/** в настройках: как в системе или конкретный язык */
export type LangChoice = 'auto' | Lang;

/** язык системы: русский только для русской Windows, иначе английский */
export const systemLang = (): Lang => ((navigator.language || '').toLowerCase().startsWith('ru') ? 'ru' : 'en');

export const resolveLang = (choice: LangChoice): Lang => (choice === 'auto' ? systemLang() : choice);

let current: Lang = systemLang();

export function setLang(lang: Lang) {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

/** строка на текущем языке */
export function tr(ru: string, en: string): string {
  return current === 'ru' ? ru : en;
}

/** «1 день / 2 дня / 5 дней» и «1 day / 5 days» */
export function plural(n: number, ru: [string, string, string], en: [string, string]): string {
  if (current === 'en') return n === 1 ? en[0] : en[1];
  const d = n % 10;
  const dd = n % 100;
  if (d === 1 && dd !== 11) return ru[0];
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return ru[1];
  return ru[2];
}
