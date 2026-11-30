import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { disable as disableAutostart, enable as enableAutostart, isEnabled as autostartEnabled } from '@tauri-apps/plugin-autostart';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { plural, resolveLang, setLang, tr, type LangChoice } from '../i18n';
import { IS_TAURI } from '../platform/tauri';
import { DevPanel, type MetronomeState } from '../robot/DevPanel';
import { AUDIO_EVENT, loudnessThreshold, type AudioFrame } from '../robot/input/audio';
import { readBond } from '../robot/life/bond';
import { FINDS, FIND_IDS, loadCollection, type FindId } from '../robot/life/finds';
import { favorites, forgetHabits, type HabitAction } from '../robot/life/habits';
import { composeEntry, formatDate } from '../robot/mind/diary';
import { loadDiary, loadToday } from '../robot/mind/memory';
import { ageDays, describe, readTemperament } from '../robot/mind/temperament';
import { computeBeliefs, describeBeliefs } from '../robot/mind/beliefs';
import { DISCOVERIES, DISCOVERY_ORDER, loadDiscoveries } from '../robot/mind/discoveries';
import { loadProjects, missingParts, PROJECTS, PROJECT_ORDER } from '../robot/mind/projects';
import { skillLevel, type Skill } from '../robot/mind/skills';
import { loadHandshake } from '../robot/life/handshake';
import { loadGuestBook, makeCard, parseCard } from '../guest/card';
import { favoriteTaste, loadTastes, TASTE_ICON, TASTE_NAMES, type Taste } from '../robot/life/taste';
import { loadDrawings, renderDrawing, STAGE_TITLES, type Drawing } from '../robot/mind/drawing';
import { daysToFull, moonLight, moonName, moonPhase, MOON_NAMES, nextShower, showerTonight, type MoonName } from '../robot/mind/sky';
import type { FocusState } from '../robot/life/focus';
import { ACCESSORIES, SHELLS, SHELL_NAMES, type Accessory, type AccessoryChoice, type ShellName } from '../robot/skins';
import { soundNames } from '../robot/sound';
import { DEFAULT_SETTINGS, EYE_COLORS, loadSettings, onSettingsChanged, publishSettings, type Settings } from './settings';

type Setter = <K extends keyof Settings>(key: K, value: Settings[K]) => void;

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="row">
      <span className="row-label">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <span className="row-control">{children}</span>
    </label>
  );
}

function Slider(props: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <>
      <input type="range" min={props.min} max={props.max} step={props.step} value={props.value} onChange={(e) => props.onChange(Number(e.target.value))} />
      <output>{props.format ? props.format(props.value) : props.value}</output>
    </>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const minutes = (v: number) => `${v} ${tr('мин', 'min')}`;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function AudioMeter({ sensitivity }: { sensitivity: number }) {
  const [level, setLevel] = useState(0);
  const peak = useRef(0);
  useEffect(() => {
    if (!IS_TAURI) return;
    const un = listen<AudioFrame>(AUDIO_EVENT, ({ payload }) => {
      peak.current = Math.max(payload.rms, peak.current * 0.9);
      setLevel(peak.current);
    });
    return () => void un.then((f) => f());
  }, []);
  // логарифмическая шкала: 0.001..0.5
  const pos = (v: number) => Math.max(0, Math.min(1, (Math.log10(Math.max(v, 1e-3)) + 3) / 2.7)) * 100;
  const thr = loudnessThreshold(sensitivity);
  return (
    <div className="meter" title={tr('Текущая громкость системного звука и порог танца', 'System sound level and the dance threshold')}>
      <div className={`meter-fill ${level > thr ? 'loud' : ''}`} style={{ width: `${pos(level)}%` }} />
      <div className="meter-thr" style={{ left: `${pos(thr)}%` }} />
    </div>
  );
}

const SHELL_LABELS: Record<ShellName, [string, string]> = {
  white: ['Белый', 'White'],
  mint: ['Мятный', 'Mint'],
  pink: ['Розовый', 'Pink'],
  lavender: ['Лавандовый', 'Lavender'],
  sky: ['Голубой', 'Sky'],
  sun: ['Солнечный', 'Sunny'],
  graphite: ['Графит', 'Graphite'],
};

const ACCESSORY_LABELS: Record<AccessoryChoice, [string, string]> = {
  auto: ['По сезону', 'Seasonal'],
  none: ['Ничего', 'Nothing'],
  santa: ['Новогодняя шапка', 'Santa hat'],
  pumpkin: ['Тыква', 'Pumpkin'],
  bow: ['Бантик', 'Bow'],
  party: ['Праздничный колпак', 'Party hat'],
  flower: ['Цветочек', 'Flower'],
};

function Appearance({ s, set }: { s: Settings; set: Setter }) {
  const choices: AccessoryChoice[] = ['auto', ...ACCESSORIES];
  return (
    <section>
      <h2>{tr('Внешний вид', 'Appearance')}</h2>
      <Row label={tr('Цвет глаз', 'Eye color')}>
        <span className="swatches">
          {EYE_COLORS.map((c) => (
            <button key={c} className={`swatch ${c === s.eyeColor ? 'active' : ''}`} style={{ background: c }} onClick={() => set('eyeColor', c)} aria-label={c} />
          ))}
          <input type="color" value={s.eyeColor} onChange={(e) => set('eyeColor', e.target.value)} />
        </span>
      </Row>
      <Row label={tr('Корпус', 'Body')}>
        <span className="swatches">
          {SHELL_NAMES.map((n) => (
            <button
              key={n}
              className={`swatch ${n === s.shell ? 'active' : ''}`}
              style={{ background: `linear-gradient(${SHELLS[n].top}, ${SHELLS[n].bottom})` }}
              onClick={() => set('shell', n)}
              title={tr(...SHELL_LABELS[n])}
              aria-label={tr(...SHELL_LABELS[n])}
            />
          ))}
        </span>
      </Row>
      <Row label={tr('На голове', 'On the head')} hint={tr('«по сезону» — шапка зимой, тыква на Хэллоуин…', '“seasonal”: a hat in winter, a pumpkin on Halloween…')}>
        <select value={s.accessory} onChange={(e) => set('accessory', e.target.value as Accessory)}>
          {choices.map((a) => (
            <option key={a} value={a}>
              {tr(...ACCESSORY_LABELS[a])}
            </option>
          ))}
        </select>
      </Row>
      <Row label={tr('Размер', 'Size')}>
        <Slider value={s.size} min={0.5} max={1.6} step={0.05} onChange={(v) => set('size', v)} format={pct} />
      </Row>
    </section>
  );
}

interface UpdateInfo {
  version: string;
  notes: string | null;
}

type UpdateStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'latest' }
  | { kind: 'available'; info: UpdateInfo }
  | { kind: 'installing' }
  | { kind: 'error'; message: string };

function Updates() {
  const [version, setVersion] = useState('');
  const [status, setStatus] = useState<UpdateStatus>({ kind: 'idle' });

  useEffect(() => {
    if (!IS_TAURI) return;
    getVersion().then(setVersion, () => {});
    // фоновая проверка в Rust нашла новую версию
    const un = listen<UpdateInfo>('update-available', ({ payload }) => setStatus({ kind: 'available', info: payload }));
    return () => void un.then((f) => f());
  }, []);

  const check = async () => {
    setStatus({ kind: 'checking' });
    try {
      const info = await invoke<UpdateInfo | null>('check_update');
      setStatus(info ? { kind: 'available', info } : { kind: 'latest' });
    } catch (e) {
      setStatus({ kind: 'error', message: String(e) });
    }
  };

  const install = async () => {
    setStatus({ kind: 'installing' });
    try {
      // при успехе приложение закроется, и установщик запустит новую версию
      await invoke('install_update');
    } catch (e) {
      setStatus({ kind: 'error', message: String(e) });
    }
  };

  const hint: Record<UpdateStatus['kind'], string> = {
    idle: tr('проверяются сами раз в несколько часов', 'checked automatically every few hours'),
    checking: tr('проверяю…', 'checking…'),
    latest: tr('у вас последняя версия', 'you have the latest version'),
    available: status.kind === 'available' ? `${tr('вышла версия', 'version')} ${status.info.version}${tr('', ' is out')}` : '',
    installing: tr('скачиваю, потом Mimi перезапустится…', 'downloading, then Mimi will restart…'),
    error: status.kind === 'error' ? `${tr('не получилось', 'failed')}: ${status.message}` : '',
  };

  return (
    <>
      <div className="row">
        <span className="row-label">
          {version ? `Mimi ${version}` : 'Mimi'}
          <small>{hint[status.kind]}</small>
        </span>
        <span className="row-control">
          {status.kind === 'available' ? (
            <button className="btn primary" onClick={() => void install()}>
              {tr('Установить', 'Install')}
            </button>
          ) : (
            <button className="btn" disabled={!IS_TAURI || status.kind === 'checking' || status.kind === 'installing'} onClick={() => void check()}>
              {tr('Проверить', 'Check')}
            </button>
          )}
        </span>
      </div>
      {status.kind === 'available' && status.info.notes && <p className="notes">{status.info.notes}</p>}
    </>
  );
}

function Friendship() {
  const [bond] = useState(readBond);
  return (
    <div className="row">
      <span className="row-label">
        {tr('Дружба', 'Friendship')}
        <small>{tr('растёт, когда вы рядом, гладите и играете', 'grows when you are around, pet and play')}</small>
      </span>
      <span className="row-control">
        <span className="hearts" aria-label={`${bond.hearts} / 5`}>
          {'♥'.repeat(bond.hearts)}
          <span className="hearts-empty">{'♥'.repeat(5 - bond.hearts)}</span>
        </span>
        <output>
          {bond.days} {plural(bond.days, ['день', 'дня', 'дней'], ['day', 'days'])}
        </output>
      </span>
    </div>
  );
}

function Finds() {
  const [col, setCol] = useState(loadCollection);
  useEffect(() => {
    // робот пишет находки в общее хранилище — перечитываем изредка
    const t = window.setInterval(() => setCol(loadCollection()), 5000);
    return () => clearInterval(t);
  }, []);
  const found = FIND_IDS.filter((id) => col.counts[id]);
  return (
    <>
      <div className="row">
        <span className="row-label">
          {tr('Находки', 'Finds')}
          <small>{tr('Mimi иногда что-то находит сам — редкие вещи попадаются редко', 'Mimi sometimes finds things by itself; rare ones turn up rarely')}</small>
        </span>
        <span className="row-control">
          <output>
            {found.length} / {FIND_IDS.length}
          </output>
        </span>
      </div>
      <div className="finds">
        {FIND_IDS.map((id) => {
          const n = col.counts[id];
          const d = FINDS[id];
          return n ? (
            <span key={id} className={`find ${d.rarity}`} title={tr(d.ru, d.en)}>
              <span className="find-icon">{d.emoji}</span>
              {n > 1 && <small>×{n}</small>}
            </span>
          ) : (
            <span key={id} className="find unknown" title={tr('ещё не найдено', 'not found yet')}>
              ?
            </span>
          );
        })}
      </div>
    </>
  );
}

function Character() {
  const [t] = useState(readTemperament);
  if (!t) return null;
  const words = describe(t);
  const age = ageDays(t);
  return (
    <div className="row">
      <span className="row-label">
        {tr('Характер', 'Personality')}
        <small>
          {words.length ? words.join(', ') : tr('уравновешенный', 'even-tempered')} ·{' '}
          {tr('родился', 'born')} {formatDate(t.born)}
          {age > 0 && ` · ${age} ${plural(age, ['день', 'дня', 'дней'], ['day', 'days'])}`}
        </small>
      </span>
    </div>
  );
}

function Workshop() {
  const [st, setSt] = useState(loadProjects);
  useEffect(() => {
    const t = window.setInterval(() => setSt(loadProjects()), 5000);
    return () => clearInterval(t);
  }, []);
  const cur = st.current;
  const def = cur ? PROJECTS[cur] : null;
  const missing = cur ? missingParts(cur) : [];
  const name = (id: keyof typeof PROJECTS) => tr(PROJECTS[id].ru, PROJECTS[id].en);
  return (
    <>
      <div className="row">
        <span className="row-label">
          {tr('Мастерская', 'Workshop')}
          <small>
            {def && cur
              ? `${tr('строит', 'building')}: ${def.emoji} ${name(cur)} · ${tr('сеансов', 'sessions')} ${st.progress}/${def.sessions}`
              : tr('всё построено! ракета улетела за край экрана', 'everything is built! the rocket flew past the edge')}
          </small>
        </span>
        <span className="row-control">
          <output>{PROJECT_ORDER.map((id) => (st.built.some((b) => b.id === id) ? PROJECTS[id].emoji : '·')).join(' ')}</output>
        </span>
      </div>
      {def && (
        <div className="parts">
          {Object.entries(def.parts).map(([part, n]) => {
            const ok = !missing.includes(part as FindId);
            const f = FINDS[part as FindId];
            return (
              <span key={part} className={`part ${ok ? 'ok' : ''}`} title={tr(f.ru, f.en)}>
                {f.emoji}
                {n > 1 && <small>×{n}</small>} {ok ? '✓' : ''}
              </span>
            );
          })}
          <span className="progress">
            <span style={{ width: `${(st.progress / def.sessions) * 100}%` }} />
          </span>
        </div>
      )}
    </>
  );
}

const SKILL_LABELS: Record<Skill, [string, string]> = {
  craft: ['Мастерство', 'Craft'],
  jump: ['Прыжки', 'Jumping'],
  agility: ['Ловкость', 'Agility'],
};

function SkillsRow() {
  const [lv] = useState(() => (['craft', 'jump', 'agility'] as Skill[]).map((s) => [s, skillLevel(s)] as const));
  return (
    <div className="row">
      <span className="row-label">
        {tr('Навыки', 'Skills')}
        <small>{tr('растут с практикой', 'grow with practice')}</small>
      </span>
      <span className="row-control skills">
        {lv.map(([s, v]) => (
          <span key={s} title={`${tr(...SKILL_LABELS[s])}: ${Math.round(v * 100)}%`}>
            <small>{tr(...SKILL_LABELS[s])}</small>
            <span className="meter-mini">
              <span style={{ width: `${Math.round(v * 100)}%` }} />
            </span>
          </span>
        ))}
      </span>
    </div>
  );
}

function Thoughts() {
  const [b] = useState(() => computeBeliefs([...loadDiary(), loadToday()]));
  const lines = describeBeliefs(b);
  return (
    <div className="row">
      <span className="row-label">
        {tr('Что Mimi думает о тебе', 'What Mimi thinks of you')}
        <small>
          {lines.length
            ? lines.join('; ')
            : tr('пока присматривается — нужно ещё несколько дней вместе', 'still getting to know you; a few more days together')}
        </small>
      </span>
    </div>
  );
}

const MOON_EMOJI: Record<MoonName, string> = {
  new: '🌑',
  waxingCrescent: '🌒',
  firstQuarter: '🌓',
  waxingGibbous: '🌔',
  full: '🌕',
  waningGibbous: '🌖',
  lastQuarter: '🌗',
  waningCrescent: '🌘',
};

/** небо сегодня: луна и ближайший звездопад — то же, что видит Mimi */
function Sky() {
  const [now] = useState(() => new Date());
  const phase = moonPhase(now);
  const name = moonName(phase);
  const parts = [`${tr(...MOON_NAMES[name])}, ${tr('светится', 'lit')} ${Math.round(moonLight(phase) * 100)}%`];
  const toFull = Math.round(daysToFull(now));
  if (name !== 'full' && toFull > 0)
    parts.push(`${tr('полнолуние через', 'full moon in')} ${toFull} ${plural(toFull, ['день', 'дня', 'дней'], ['day', 'days'])}`);
  const tonight = showerTonight(now);
  if (tonight) parts.push(`${tr('этой ночью звездопад', 'meteor shower tonight')}: ${tr(tonight.ru, tonight.en)}`);
  else {
    const next = nextShower(now);
    const date = next.date.toLocaleDateString(tr('ru-RU', 'en-US'), { day: 'numeric', month: 'long' });
    parts.push(`${tr('звездопад', 'meteor shower')} ${tr(next.shower.ru, next.shower.en)} — ${date}`);
  }
  return (
    <div className="row">
      <span className="row-label">
        {tr('Небо', 'Sky')}
        <small>{parts.join(' · ')}</small>
      </span>
      <span className="row-control">
        <output>{MOON_EMOJI[name]}</output>
      </span>
    </div>
  );
}

function World() {
  const [done] = useState(loadDiscoveries);
  const ids = DISCOVERY_ORDER.filter((id) => done[id]);
  return (
    <div className="row world">
      <span className="row-label">
        {tr('Что Mimi понял о мире', 'What Mimi has figured out')}
        <small>
          {ids.length
            ? ids.map((id) => `${tr(...DISCOVERIES[id].title)} (${formatDate(done[id]!)})`).join('; ')
            : tr('пока только осматривается', 'still looking around')}
        </small>
      </span>
      <span className="row-control">
        <output>
          {ids.length} / {DISCOVERY_ORDER.length}
        </output>
      </span>
    </div>
  );
}

/** гости: открытка своего Mimi, приглашение по чужой открытке, книга гостей */
function Guests({ s }: { s: Settings }) {
  const [sign, setSign] = useState('');
  const [saved, setSaved] = useState('');
  const [invited, setInvited] = useState('');
  const [book, setBook] = useState(loadGuestBook);
  useEffect(() => {
    const t = window.setInterval(() => setBook(loadGuestBook()), 5000);
    return () => clearInterval(t);
  }, []);
  const save = async () => {
    const card = makeCard(s, sign);
    try {
      const path = await invoke<string>('save_card', { name: `mimi-card-${card.made}`, text: JSON.stringify(card) });
      setSaved(`${tr('Сохранено', 'Saved')}: ${path}`);
    } catch (e) {
      setSaved(`${tr('Не удалось сохранить', 'Could not save')}: ${e}`);
    }
  };
  const pick = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 64 * 1024) return setInvited(tr('Это не открытка Mimi', 'That’s not a Mimi postcard'));
    void file.text().then((text) => {
      const card = parseCard(text);
      if (!card) return setInvited(tr('Это не открытка Mimi', 'That’s not a Mimi postcard'));
      void emit('guest-invite', text);
      setInvited(card.from ? tr(`Mimi от ${card.from} идёт в гости!`, `Mimi from ${card.from} is coming over!`) : tr('Гость идёт!', 'A guest is coming!'));
    });
  };
  const visits = [...book].reverse().slice(0, 8);
  return (
    <section>
      <h2>{tr('Гости', 'Guests')}</h2>
      <div className="row">
        <span className="row-label">
          {tr('Открытка твоего Mimi', 'Your Mimi’s postcard')}
          <small>{tr('файл .mimi: отправь другу — пусть перетащит его на своего Mimi, и твой придёт в гости', 'a .mimi file: send it to a friend, they drop it on their Mimi and yours comes to visit')}</small>
        </span>
      </div>
      <div className="guest-actions">
        <input type="text" maxLength={24} placeholder={tr('подпись (необязательно)', 'signature (optional)')} value={sign} onChange={(e) => setSign(e.target.value)} />
        <button className="btn" disabled={!IS_TAURI} onClick={() => void save()}>
          {tr('Сохранить открытку', 'Save postcard')}
        </button>
      </div>
      {saved && <small className="guest-note">{saved}</small>}
      <Row label={tr('Пригласить гостя', 'Invite a guest')} hint={tr('выбери открытку другого Mimi (или перетащи её на робота)', 'pick another Mimi’s postcard (or drop it on the robot)')}>
        <input type="file" accept=".mimi" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />
      </Row>
      {invited && <small className="guest-note">{invited}</small>}
      <div className="row">
        <span className="row-label">
          {tr('Книга гостей', 'Guest book')}
          <small>
            {visits.length
              ? visits.map((v) => `${v.from || 'Mimi'} (${formatDate(v.date)})`).join(' · ')
              : tr('пока никто не приходил', 'no visitors yet')}
          </small>
        </span>
        <span className="row-control">
          <output>{book.length}</output>
        </span>
      </div>
    </section>
  );
}

/** что Mimi любит есть и что уже ел (только вкусы, никаких имён файлов) */
function Food() {
  const [eaten] = useState(loadTastes);
  const fav = favoriteTaste(readTemperament());
  const list = (Object.entries(eaten) as [Taste, number][]).sort((a, b) => b[1] - a[1]);
  return (
    <div className="row">
      <span className="row-label">
        {tr('Еда', 'Food')}
        <small>
          {`${tr('любимое', 'favourite')}: ${TASTE_ICON[fav]} ${tr(...TASTE_NAMES[fav])}`}
          {list.length
            ? ` · ${tr('ел', 'ate')}: ${list.map(([t, n]) => `${TASTE_ICON[t]} ${n}`).join(' ')}`
            : ` · ${tr('перетащи на него файл — распробует по названию, не открывая', 'drop a file on Mimi to taste it by name, without opening it')}`}
        </small>
      </span>
    </div>
  );
}

const ZONE_LABELS: Record<string, [string, string]> = {
  head: ['голова', 'head'],
  left: ['ручка слева', 'left hand'],
  right: ['ручка справа', 'right hand'],
};

/** секретное рукопожатие: какое оно и сколько раз здоровались */
function Handshake() {
  const [h, setH] = useState(loadHandshake);
  useEffect(() => {
    const t = window.setInterval(() => setH(loadHandshake()), 5000);
    return () => clearInterval(t);
  }, []);
  const text = h?.learned
    ? `${h.seq.map((z) => tr(...ZONE_LABELS[z])).join(' → ')} · ${tr('здоровались', 'used')} ${h.count} ${plural(h.count, ['раз', 'раза', 'раз'], ['time', 'times'])}`
    : h
      ? tr('уже придумал, учит — повтори касания по порядку', 'invented, now teaching: repeat the touches in order')
      : tr('придумает через пару дней знакомства', 'Mimi will invent one after a couple of days together');
  return (
    <div className="row">
      <span className="row-label">
        {tr('Секретное рукопожатие', 'Secret handshake')}
        <small>{text}</small>
      </span>
      <span className="row-control">
        <output>{h?.learned ? '🤝' : '·'}</output>
      </span>
    </div>
  );
}

/** холст с рисунком Mimi нужного размера */
function DrawingCanvas({ d, w, h, onClick }: { d: Drawing; w: number; h: number; onClick?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const c = cv.getContext('2d')!;
    c.scale(dpr, dpr);
    renderDrawing(c, d, w, h);
  }, [d, w, h]);
  return <canvas ref={ref} style={{ width: w, height: h }} className={onClick ? 'drawing-thumb' : 'drawing-big'} onClick={onClick} />;
}

/** рисунки Mimi: миниатюры, по клику — крупно, оттуда можно сохранить в PNG */
function Drawings() {
  const [list, setList] = useState(loadDrawings);
  const [open, setOpen] = useState<Drawing | null>(null);
  const [saved, setSaved] = useState('');
  useEffect(() => {
    const t = window.setInterval(() => setList(loadDrawings()), 5000);
    return () => clearInterval(t);
  }, []);
  const save = async (d: Drawing) => {
    const cv = document.createElement('canvas');
    cv.width = 1200;
    cv.height = 900;
    renderDrawing(cv.getContext('2d')!, d, 1200, 900);
    const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'));
    if (!blob) return;
    const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
    try {
      const path = await invoke<string>('save_picture', { name: `mimi-${d.date}-${d.id}`, bytes });
      setSaved(path);
    } catch (e) {
      setSaved(`${tr('Не удалось сохранить', 'Could not save')}: ${e}`);
    }
  };
  const items = [...list].reverse();
  return (
    <div className="row drawings">
      <span className="row-label">
        {tr('Рисунки', 'Drawings')}
        <small>
          {items.length
            ? tr('как Mimi представляет того, кто за экраном; нажми, чтобы посмотреть', 'how Mimi imagines whoever is behind the screen; click to look')
            : tr('пока ничего не рисовал — через пару дней знакомства начнёт', 'no drawings yet; Mimi will start after a couple of days together')}
        </small>
      </span>
      {items.length > 0 && (
        <div className="drawing-list">
          {items.map((d) => (
            <figure key={d.id} title={`${tr(...STAGE_TITLES[d.stage])} · ${formatDate(d.date)}`}>
              <DrawingCanvas d={d} w={104} h={78} onClick={() => setOpen(d)} />
            </figure>
          ))}
        </div>
      )}
      {open && (
        <div className="drawing-view">
          <DrawingCanvas d={open} w={320} h={240} />
          <div className="drawing-caption">
            {tr(...STAGE_TITLES[open.stage])} · {formatDate(open.date)}
          </div>
          <div className="drawing-actions">
            <button className="btn" disabled={!IS_TAURI} onClick={() => void save(open)}>
              {tr('Сохранить PNG', 'Save PNG')}
            </button>
            <button className="link" onClick={() => (setOpen(null), setSaved(''))}>
              {tr('Закрыть', 'Close')}
            </button>
          </div>
          {saved && <small className="drawing-saved">{saved}</small>}
        </div>
      )}
    </div>
  );
}

function Diary() {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(0);
  const ref = useRef<HTMLDetailsElement>(null);
  // из меню робота: «Дневник» открывает настройки сразу на нём
  useEffect(() => {
    const show = () => {
      setOpen(true);
      window.setTimeout(() => ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
    };
    if (location.hash === '#diary') show();
    if (!IS_TAURI) return;
    const off = listen<string>('settings-section', ({ payload }) => payload === 'diary' && show());
    return () => void off.then((f) => f());
  }, []);
  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNow((n) => n + 1), 10_000);
    return () => clearInterval(t);
  }, [open]);
  void now;
  const temperament = readTemperament();
  const born = temperament ? new Date(`${temperament.born}T00:00:00`) : null;
  const ageOn = (date: string) => (born ? Math.max(0, Math.round((new Date(`${date}T00:00:00`).getTime() - born.getTime()) / 86_400_000)) : 1);
  const past = loadDiary();
  const today = loadToday();
  const days = [...past, today].filter((d, i, a) => a.findIndex((x) => x.date === d.date) === i);
  const entries = days
    .map((log, i) => ({
      log,
      text: composeEntry(log, {
        temperament,
        age: ageOn(log.date),
        today: log.date === today.date,
        hadLegendaryBefore: days.slice(0, i).some((d) => d.finds.some((f) => f.legendary)),
      }),
    }))
    .reverse();
  return (
    <details ref={ref} id="diary" className="diary" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>
        {tr('Дневник Mimi', 'Mimi’s diary')}
        <small> · {entries.length} {plural(entries.length, ['запись', 'записи', 'записей'], ['entry', 'entries'])}</small>
      </summary>
      {entries.map(({ log, text }) => (
        <div key={log.date} className="diary-entry">
          <div className="diary-date">
            {formatDate(log.date)}
            {log.date === today.date && <small> — {tr('сегодня, ещё пишется', 'today, still writing')}</small>}
          </div>
          <p>{text}</p>
        </div>
      ))}
    </details>
  );
}

const HABIT_LABELS: Record<HabitAction, [string, string]> = {
  tinker: ['мастерская', 'tinkering'],
  mug: ['кружка', 'the mug'],
  yoyo: ['йо-йо', 'the yo-yo'],
  find: ['поиск находок', 'looking for finds'],
  stroll: ['прогулки', 'strolls'],
  climb: ['прыжки на окна', 'climbing onto windows'],
  peek: ['заглядывания в окна', 'peeking into windows'],
  prank: ['проказы', 'pranks'],
};

const PART_LABELS: Record<string, [string, string]> = {
  morning: ['утром', 'in the morning'],
  day: ['днём', 'during the day'],
  evening: ['вечером', 'in the evening'],
  night: ['ночью', 'at night'],
};

function Learned() {
  const [fav, setFav] = useState(favorites);
  useEffect(() => {
    const t = window.setInterval(() => setFav(favorites()), 5000);
    return () => clearInterval(t);
  }, []);
  const parts = (['morning', 'day', 'evening', 'night'] as const).filter((p) => fav[p]);
  const text = parts.length
    ? parts.map((p) => `${tr(...PART_LABELS[p])} — ${tr(...HABIT_LABELS[fav[p]!])}`).join(', ')
    : tr('пока присматривается, что вам нравится', 'still figuring out what you like');
  const forget = () => {
    if (!confirm(tr('Забыть всё, чему Mimi научился?', 'Forget everything Mimi has learned?'))) return;
    forgetHabits();
    setFav({});
    void emit('habits-reset');
  };
  return (
    <div className="row">
      <span className="row-label">
        {tr('Чему научился', 'What Mimi learned')}
        <small>
          {parts.length ? `${tr('по вашим реакциям', 'from your reactions')}: ${text}` : text}
        </small>
      </span>
      <span className="row-control">
        <button className="btn" disabled={!IS_TAURI || !parts.length} onClick={forget}>
          {tr('Забыть', 'Forget')}
        </button>
      </span>
    </div>
  );
}

interface CallState {
  active: boolean;
  apps: string[];
}

/** «Тихо на созвонах» и кто сейчас держит микрофон или камеру */
function CallQuiet({ s, set }: { s: Settings; set: Setter }) {
  const [call, setCall] = useState<CallState>({ active: false, apps: [] });
  useEffect(() => {
    if (!IS_TAURI) return;
    void invoke<CallState>('call_state').then(setCall, () => {});
    const un = listen<CallState>('call', ({ payload }) => setCall(payload));
    return () => void un.then((f) => f());
  }, []);
  const hint = call.active
    ? `${tr('сейчас микрофон или камеру держит', 'mic or camera is now used by')}: ${call.apps.join(', ')}`
    : tr('микрофон или камера заняты: молчит, не шалит и не гуляет', 'mic or camera in use: no sounds, bubbles, pranks or walks');
  return (
    <Row label={tr('Тихо на созвонах', 'Quiet during calls')} hint={hint}>
      <input type="checkbox" checked={s.callQuiet} onChange={(e) => set('callQuiet', e.target.checked)} />
    </Row>
  );
}

function Pomodoro({ s, set }: { s: Settings; set: Setter }) {
  const [state, setState] = useState<FocusState>({ phase: 'off', endsAt: 0 });
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!IS_TAURI) return;
    const un = listen<FocusState>('focus-state', ({ payload }) => setState(payload));
    void emit('focus-query');
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      void un.then((f) => f());
      clearInterval(t);
    };
  }, []);
  const left = Math.max(0, Math.round((state.endsAt - now) / 1000));
  const status =
    state.phase === 'focus'
      ? `${tr('фокус, осталось', 'focus, left')} ${mmss(left)}`
      : state.phase === 'break'
        ? `${tr('перерыв, ещё', 'break, left')} ${mmss(left)}`
        : tr('тихо сторожит, пока вы работаете, потом зовёт отдохнуть', 'quietly keeps watch while you work, then calls you to rest');
  return (
    <>
      <div className="row">
        <span className="row-label">
          {tr('Помидорка', 'Pomodoro')}
          <small>{status}</small>
        </span>
        <span className="row-control">
          <button className={`btn ${state.phase === 'off' ? 'primary' : ''}`} disabled={!IS_TAURI} onClick={() => void emit('focus', state.phase === 'off')}>
            {state.phase === 'off' ? tr('Начать', 'Start') : tr('Остановить', 'Stop')}
          </button>
        </span>
      </div>
      <Row label={tr('Фокус', 'Focus')}>
        <Slider value={s.focusMin} min={10} max={60} step={5} onChange={(v) => set('focusMin', v)} format={minutes} />
      </Row>
      <Row label={tr('Перерыв', 'Break')}>
        <Slider value={s.breakMin} min={3} max={20} step={1} onChange={(v) => set('breakMin', v)} format={minutes} />
      </Row>
    </>
  );
}

function SoundFiles() {
  const help = tr(
    'Положите сюда записи звуков Mimi: имя файла — имя звука (happy.ogg, greeting.wav). ' +
      'Несколько вариантов одного звука: bang-1.ogg, bang-2.ogg — будет играть случайный. ' +
      'Форматы: ogg, wav, mp3, m4a, flac, webm. Потом нажмите «Перечитать звуки» в настройках. Имена звуков:',
    'Put recordings of Mimi sounds here: the file name is the sound name (happy.ogg, greeting.wav). ' +
      'Several variants of one sound: bang-1.ogg, bang-2.ogg — a random one plays. ' +
      'Formats: ogg, wav, mp3, m4a, flac, webm. Then press “Reload sounds” in settings. Sound names:',
  );
  return (
    <Row label={tr('Свои записи звуков', 'Recorded sounds')} hint={tr('вместо синтеза, если файл есть', 'used instead of synthesis when present')}>
      <button
        className="btn"
        disabled={!IS_TAURI}
        onClick={() =>
          void invoke('open_sounds_folder', { names: soundNames(), help }).catch((e) =>
            alert(`${tr('Не удалось открыть папку звуков', 'Could not open the sounds folder')}: ${e}`),
          )
        }
      >
        {tr('Папка', 'Folder')}
      </button>
      <button className="btn" disabled={!IS_TAURI} onClick={() => void emit('sounds-reload')}>
        {tr('Перечитать', 'Reload')}
      </button>
    </Row>
  );
}

export default function SettingsApp() {
  const [s, setS] = useState<Settings>(loadSettings);
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const [metronome, setMetronome] = useState<MetronomeState>({ bpm: null, click: false });

  // язык меняется сразу: все строки ниже читают его при отрисовке
  setLang(resolveLang(s.lang));

  useEffect(() => onSettingsChanged(setS), []);
  useEffect(() => {
    if (IS_TAURI) autostartEnabled().then(setAutostart, () => setAutostart(null));
  }, []);
  useEffect(() => {
    const title = tr('Mimi — настройки', 'Mimi — settings');
    document.title = title;
    if (IS_TAURI) void getCurrentWindow().setTitle(title).catch(() => {});
  }, [s.lang]);

  const set: Setter = (key, value) => {
    const next = { ...s, [key]: value };
    setS(next);
    void publishSettings(next);
  };

  const toggleAutostart = async (on: boolean) => {
    try {
      if (on) await enableAutostart();
      else await disableAutostart();
      setAutostart(on);
      await invoke('sync_tray', { autostart: on });
    } catch (e) {
      alert(`${tr('Не удалось изменить автозапуск', 'Could not change autostart')}: ${e}`);
    }
  };

  return (
    <div className="settings">
      <h1>Mimi</h1>

      <section>
        <Row label={tr('Язык', 'Language')}>
          <select value={s.lang} onChange={(e) => set('lang', e.target.value as LangChoice)}>
            <option value="auto">{tr('Как в системе', 'System')}</option>
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>
        </Row>
      </section>

      <Appearance s={s} set={set} />

      <section>
        <h2>{tr('Поведение', 'Behavior')}</h2>
        <Row label={tr('Следить за курсором', 'Follow the cursor')}>
          <input type="checkbox" checked={s.followCursor} onChange={(e) => set('followCursor', e.target.checked)} />
        </Row>
        <Row label={tr('Гравитация', 'Gravity')} hint={tr('падает до панели задач или на окно', 'falls to the taskbar or onto a window')}>
          <input type="checkbox" checked={s.gravity} onChange={(e) => set('gravity', e.target.checked)} />
        </Row>
        <Row label={tr('Гулять самому', 'Walk around')} hint={tr('по панели задач и заголовкам окон', 'along the taskbar and window title bars')}>
          <input type="checkbox" disabled={!s.gravity} checked={s.walkAround && s.gravity} onChange={(e) => set('walkAround', e.target.checked)} />
        </Row>
        <Row label={tr('Проказы', 'Pranks')} hint={tr('иногда уворачивается от курсора и притворяется спящим', 'sometimes dodges the cursor and pretends to sleep')}>
          <input type="checkbox" checked={s.pranks} onChange={(e) => set('pranks', e.target.checked)} />
        </Row>
        <Row label={tr('Чувствительность к тряске', 'Shake sensitivity')}>
          <Slider value={s.shakeSensitivity} min={0} max={1} step={0.05} onChange={(v) => set('shakeSensitivity', v)} format={pct} />
        </Row>
        <Row label={tr('Может злиться', 'Can get angry')} hint={tr('иначе только раздражается', 'otherwise only gets annoyed')}>
          <input type="checkbox" checked={s.allowAnger} onChange={(e) => set('allowAnger', e.target.checked)} />
        </Row>
        <Row label={tr('Ваш день рождения', 'Your birthday')} hint={tr('робот поздравит тортиком', 'Mimi will bring a cake')}>
          <input type="date" value={s.birthday ? `2000-${s.birthday}` : ''} onChange={(e) => set('birthday', e.target.value ? e.target.value.slice(5) : '')} />
        </Row>
        <Row label={tr('Засыпать через', 'Fall asleep after')}>
          <Slider value={s.sleepAfterMin} min={1} max={30} step={1} onChange={(v) => set('sleepAfterMin', v)} format={minutes} />
        </Row>
      </section>

      <section>
        <h2>{tr('Mimi и вы', 'Mimi and you')}</h2>
        <Character />
        <Friendship />
        <Finds />
        <Workshop />
        <SkillsRow />
        <Learned />
        <Thoughts />
        <World />
        <Sky />
        <Drawings />
        <Handshake />
        <Food />
        <Diary />
        <Pomodoro s={s} set={set} />
      </section>

      <Guests s={s} />

      <section>
        <h2>{tr('Игры', 'Games')}</h2>
        <p className="hint">
          {tr(
            'Угадай руку — щёлкните по ручке, где звёздочка. Поймай курсор — 30 секунд Mimi ловит курсор головой. Мячик бросайте мышью, правый клик по нему — убрать. Игры есть и в меню трея.',
            'Guess the hand: click the hand holding the star. Catch the cursor: for 30 seconds Mimi tries to catch the cursor with its head. Throw the ball with the mouse; right-click it to put it away. Games are also in the tray menu.',
          )}
        </p>
        <div className="walk-debug">
          <button className="btn" disabled={!IS_TAURI} onClick={() => void emit('game', 'hand')}>
            {tr('Угадай руку', 'Guess the hand')}
          </button>
          <button className="btn" disabled={!IS_TAURI} onClick={() => void emit('game', 'chase')}>
            {tr('Поймай курсор', 'Catch the cursor')}
          </button>
          <button className="btn" disabled={!IS_TAURI} onClick={() => void emit('game', 'ball')}>
            {tr('Мячик', 'Ball')}
          </button>
        </div>
      </section>

      <section>
        <h2>{tr('Музыка', 'Music')}</h2>
        <Row label={tr('Танцевать под музыку', 'Dance to music')}>
          <input type="checkbox" checked={s.musicEnabled} onChange={(e) => set('musicEnabled', e.target.checked)} />
        </Row>
        <Row label={tr('Чувствительность', 'Sensitivity')}>
          <Slider value={s.musicSensitivity} min={0} max={1} step={0.05} onChange={(v) => set('musicSensitivity', v)} format={pct} />
        </Row>
        <AudioMeter sensitivity={s.musicSensitivity} />
      </section>

      <section>
        <h2>{tr('Звук', 'Sound')}</h2>
        <Row label={tr('Громкость', 'Volume')}>
          <Slider value={s.volume} min={0} max={1} step={0.05} onChange={(v) => set('volume', v)} format={pct} />
        </Row>
        <Row label={tr('Реакции', 'Reactions')} hint={tr('эмоции, клики, ласка', 'emotions, clicks, petting')}>
          <Slider value={s.reactionVolume} min={0} max={1} step={0.05} onChange={(v) => set('reactionVolume', v)} format={pct} />
        </Row>
        <Row label={tr('Голос', 'Voice')} hint={tr('живой — каждый раз новая фраза из писков', 'live: a new beep phrase every time')}>
          <select value={s.voice} onChange={(e) => set('voice', e.target.value as Settings['voice'])}>
            <option value="live">{tr('Живой', 'Live')}</option>
            <option value="classic">{tr('Классический', 'Classic')}</option>
          </select>
        </Row>
        <Row label={tr('Реплики в облачке', 'Speech bubble')} hint={tr('короткие фразы над головой, без ИИ', 'short phrases above the head, no AI')}>
          <select value={s.chatter} onChange={(e) => set('chatter', e.target.value as Settings['chatter'])}>
            <option value="often">{tr('Часто', 'Often')}</option>
            <option value="sometimes">{tr('Иногда', 'Sometimes')}</option>
            <option value="never">{tr('Никогда', 'Never')}</option>
          </select>
        </Row>
        <Row label={tr('Сценки', 'Scenes')} hint={tr('мультики на экране, игры', 'screen cartoons, games')}>
          <Slider value={s.sceneVolume} min={0} max={1} step={0.05} onChange={(v) => set('sceneVolume', v)} format={pct} />
        </Row>
        <Row label={tr('Без звука', 'Mute')}>
          <input type="checkbox" checked={s.muted} onChange={(e) => set('muted', e.target.checked)} />
        </Row>
        <SoundFiles />
      </section>

      <section>
        <h2>{tr('Система', 'System')}</h2>
        <Row label={tr('Без вспышек', 'No flashes')} hint={tr('для тех, кому неприятно мерцание', 'for those sensitive to flicker')}>
          <input type="checkbox" checked={s.noFlashes} onChange={(e) => set('noFlashes', e.target.checked)} />
        </Row>
        <CallQuiet s={s} set={set} />
        <Row label={tr('Смотреть видео с попкорном', 'Watch videos with popcorn')} hint={tr('видео на весь экран: остаётся рядом и жуёт попкорн', 'fullscreen video: stays and munches popcorn')}>
          <input type="checkbox" checked={s.popcorn} onChange={(e) => set('popcorn', e.target.checked)} />
        </Row>
        <Row label={tr('Прятаться в играх', 'Hide in games')} hint={tr('когда игра (или видео без попкорна) на весь экран', 'when a game (or a video without popcorn) is fullscreen')}>
          <input type="checkbox" checked={s.hideInFullscreen} onChange={(e) => set('hideInFullscreen', e.target.checked)} />
        </Row>
        <Row label={tr('Не беспокоить', 'Do not disturb')} hint={tr('спит и ни на что не реагирует', 'sleeps and ignores everything')}>
          <input type="checkbox" checked={s.dnd} onChange={(e) => set('dnd', e.target.checked)} />
        </Row>
        <Row label={tr('Запускать с Windows', 'Start with Windows')}>
          <input type="checkbox" disabled={autostart === null} checked={!!autostart} onChange={(e) => void toggleAutostart(e.target.checked)} />
        </Row>
      </section>

      <section>
        <h2>{tr('Обновления', 'Updates')}</h2>
        <Updates />
      </section>

      <section>
        <h2>{tr('Отладка', 'Debug')}</h2>
        <div className="walk-debug">
          <button className="btn" onClick={() => void emit('debug-walk', 'stroll')}>
            {tr('Прогулка', 'Stroll')}
          </button>
          <button className="btn" onClick={() => void emit('debug-walk', 'climb')} title={tr('через 3 с — успейте открыть нужное окно', 'in 3 s — switch to the window you want')}>
            {tr('На окно (3 с)', 'Onto a window (3 s)')}
          </button>
          <button className="btn" onClick={() => void emit('debug-walk', 'hop')}>
            {tr('Спрыгнуть', 'Hop down')}
          </button>
          <button className="btn" onClick={() => void emit('debug-twin')}>
            {tr('Двойник', 'Twin')}
          </button>
          <button className="btn" onClick={() => void emit('debug-draw')}>
            {tr('Рисунок', 'Drawing')}
          </button>
          <button className="btn" onClick={() => void emit('debug-handshake')}>
            {tr('Рукопожатие', 'Handshake')}
          </button>
        </div>
        <DevPanel
          onPick={(emotion, intensity) => void emit('debug-emotion-intensity', { emotion, intensity })}
          onReact={(r) => void emit('debug-reaction', r)}
          onScene={(s) => void emit('debug-scene', s)}
          metronome={metronome}
          onMetronome={(m) => {
            setMetronome(m);
            void emit('debug-metronome', m);
          }}
        />
      </section>

      <footer>
        <button
          className="link"
          onClick={() => {
            setS(DEFAULT_SETTINGS);
            void publishSettings(DEFAULT_SETTINGS);
          }}
        >
          {tr('Сбросить настройки', 'Reset settings')}
        </button>
      </footer>
    </div>
  );
}
