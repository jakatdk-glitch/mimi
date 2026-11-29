import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { disable as disableAutostart, enable as enableAutostart, isEnabled as autostartEnabled } from '@tauri-apps/plugin-autostart';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IS_TAURI } from '../platform/tauri';
import { DevPanel, type MetronomeState } from '../robot/DevPanel';
import { AUDIO_EVENT, loudnessThreshold, type AudioFrame } from '../robot/input/audio';
import { readBond } from '../robot/life/bond';
import type { FocusState } from '../robot/life/focus';
import { DEFAULT_SETTINGS, EYE_COLORS, loadSettings, onSettingsChanged, publishSettings, type Settings } from './settings';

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
    <div className="meter" title="Текущая громкость системного звука и порог танца">
      <div className={`meter-fill ${level > thr ? 'loud' : ''}`} style={{ width: `${pos(level)}%` }} />
      <div className="meter-thr" style={{ left: `${pos(thr)}%` }} />
    </div>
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
    idle: 'проверяются сами раз в несколько часов',
    checking: 'проверяю…',
    latest: 'у вас последняя версия',
    available: status.kind === 'available' ? `вышла версия ${status.info.version}` : '',
    installing: 'скачиваю, потом Mimi перезапустится…',
    error: status.kind === 'error' ? `не получилось: ${status.message}` : '',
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
            <button className="btn primary" onClick={() => void install()}>Установить</button>
          ) : (
            <button className="btn" disabled={!IS_TAURI || status.kind === 'checking' || status.kind === 'installing'} onClick={() => void check()}>
              Проверить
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
  const days = bond.days;
  const word = days % 10 === 1 && days % 100 !== 11 ? 'день' : [2, 3, 4].includes(days % 10) && ![12, 13, 14].includes(days % 100) ? 'дня' : 'дней';
  return (
    <div className="row">
      <span className="row-label">
        Дружба
        <small>растёт, когда вы рядом, гладите и играете</small>
      </span>
      <span className="row-control">
        <span className="hearts" aria-label={`${bond.hearts} из 5`}>
          {'♥'.repeat(bond.hearts)}
          <span className="hearts-empty">{'♥'.repeat(5 - bond.hearts)}</span>
        </span>
        <output>
          {days} {word}
        </output>
      </span>
    </div>
  );
}

function Pomodoro({ s, set }: { s: Settings; set: <K extends keyof Settings>(key: K, value: Settings[K]) => void }) {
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
      ? `фокус, осталось ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
      : state.phase === 'break'
        ? `перерыв, ещё ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
        : 'тихо сторожит, пока вы работаете, потом зовёт отдохнуть';
  return (
    <>
      <div className="row">
        <span className="row-label">
          Помидорка
          <small>{status}</small>
        </span>
        <span className="row-control">
          <button className={`btn ${state.phase === 'off' ? 'primary' : ''}`} disabled={!IS_TAURI} onClick={() => void emit('focus', state.phase === 'off')}>
            {state.phase === 'off' ? 'Начать' : 'Остановить'}
          </button>
        </span>
      </div>
      <Row label="Фокус">
        <Slider value={s.focusMin} min={10} max={60} step={5} onChange={(v) => set('focusMin', v)} format={(v) => `${v} мин`} />
      </Row>
      <Row label="Перерыв">
        <Slider value={s.breakMin} min={3} max={20} step={1} onChange={(v) => set('breakMin', v)} format={(v) => `${v} мин`} />
      </Row>
    </>
  );
}

export default function SettingsApp() {
  const [s, setS] = useState<Settings>(loadSettings);
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const [metronome, setMetronome] = useState<MetronomeState>({ bpm: null, click: false });

  useEffect(() => onSettingsChanged(setS), []);
  useEffect(() => {
    if (IS_TAURI) autostartEnabled().then(setAutostart, () => setAutostart(null));
  }, []);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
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
      alert(`Не удалось изменить автозапуск: ${e}`);
    }
  };

  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <div className="settings">
      <h1>Mimi</h1>

      <section>
        <h2>Внешний вид</h2>
        <Row label="Цвет глаз">
          <span className="swatches">
            {EYE_COLORS.map((c) => (
              <button key={c} className={`swatch ${c === s.eyeColor ? 'active' : ''}`} style={{ background: c }} onClick={() => set('eyeColor', c)} aria-label={c} />
            ))}
            <input type="color" value={s.eyeColor} onChange={(e) => set('eyeColor', e.target.value)} />
          </span>
        </Row>
        <Row label="Размер">
          <Slider value={s.size} min={0.5} max={1.6} step={0.05} onChange={(v) => set('size', v)} format={pct} />
        </Row>
      </section>

      <section>
        <h2>Поведение</h2>
        <Row label="Следить за курсором">
          <input type="checkbox" checked={s.followCursor} onChange={(e) => set('followCursor', e.target.checked)} />
        </Row>
        <Row label="Гравитация" hint="падает до панели задач или на окно">
          <input type="checkbox" checked={s.gravity} onChange={(e) => set('gravity', e.target.checked)} />
        </Row>
        <Row label="Гулять самому" hint="по панели задач и заголовкам окон">
          <input type="checkbox" disabled={!s.gravity} checked={s.walkAround && s.gravity} onChange={(e) => set('walkAround', e.target.checked)} />
        </Row>
        <Row label="Чувствительность к тряске">
          <Slider value={s.shakeSensitivity} min={0} max={1} step={0.05} onChange={(v) => set('shakeSensitivity', v)} format={pct} />
        </Row>
        <Row label="Может злиться" hint="иначе только раздражается">
          <input type="checkbox" checked={s.allowAnger} onChange={(e) => set('allowAnger', e.target.checked)} />
        </Row>
        <Row label="Ваш день рождения" hint="робот поздравит тортиком">
          <input
            type="date"
            value={s.birthday ? `2000-${s.birthday}` : ''}
            onChange={(e) => set('birthday', e.target.value ? e.target.value.slice(5) : '')}
          />
        </Row>
        <Row label="Засыпать через">
          <Slider value={s.sleepAfterMin} min={1} max={30} step={1} onChange={(v) => set('sleepAfterMin', v)} format={(v) => `${v} мин`} />
        </Row>
      </section>

      <section>
        <h2>Mimi и вы</h2>
        <Friendship />
        <Pomodoro s={s} set={set} />
      </section>

      <section>
        <h2>Игры</h2>
        <p className="hint">
          Угадай руку — щёлкните по ручке, где звёздочка. Поймай курсор — 30 секунд Mimi ловит курсор головой. Мячик бросайте мышью, правый
          клик по нему — убрать. Игры есть и в меню трея.
        </p>
        <div className="walk-debug">
          <button className="btn" disabled={!IS_TAURI} onClick={() => void emit('game', 'hand')}>Угадай руку</button>
          <button className="btn" disabled={!IS_TAURI} onClick={() => void emit('game', 'chase')}>Поймай курсор</button>
          <button className="btn" disabled={!IS_TAURI} onClick={() => void emit('game', 'ball')}>Мячик</button>
        </div>
      </section>

      <section>
        <h2>Музыка</h2>
        <Row label="Танцевать под музыку">
          <input type="checkbox" checked={s.musicEnabled} onChange={(e) => set('musicEnabled', e.target.checked)} />
        </Row>
        <Row label="Чувствительность">
          <Slider value={s.musicSensitivity} min={0} max={1} step={0.05} onChange={(v) => set('musicSensitivity', v)} format={pct} />
        </Row>
        <AudioMeter sensitivity={s.musicSensitivity} />
      </section>

      <section>
        <h2>Звук и система</h2>
        <Row label="Громкость">
          <Slider value={s.volume} min={0} max={1} step={0.05} onChange={(v) => set('volume', v)} format={pct} />
        </Row>
        <Row label="Без звука">
          <input type="checkbox" checked={s.muted} onChange={(e) => set('muted', e.target.checked)} />
        </Row>
        <Row label="Без вспышек" hint="для тех, кому неприятно мерцание">
          <input type="checkbox" checked={s.noFlashes} onChange={(e) => set('noFlashes', e.target.checked)} />
        </Row>
        <Row label="Смотреть видео с попкорном" hint="видео на весь экран: остаётся рядом и жуёт попкорн">
          <input type="checkbox" checked={s.popcorn} onChange={(e) => set('popcorn', e.target.checked)} />
        </Row>
        <Row label="Прятаться в играх" hint="когда игра (или видео без попкорна) на весь экран">
          <input type="checkbox" checked={s.hideInFullscreen} onChange={(e) => set('hideInFullscreen', e.target.checked)} />
        </Row>
        <Row label="Не беспокоить" hint="спит и ни на что не реагирует">
          <input type="checkbox" checked={s.dnd} onChange={(e) => set('dnd', e.target.checked)} />
        </Row>
        <Row label="Запускать с Windows">
          <input type="checkbox" disabled={autostart === null} checked={!!autostart} onChange={(e) => void toggleAutostart(e.target.checked)} />
        </Row>
      </section>

      <section>
        <h2>Обновления</h2>
        <Updates />
      </section>

      <section>
        <h2>Отладка</h2>
        <div className="walk-debug">
          <button className="btn" onClick={() => void emit('debug-walk', 'stroll')}>Прогулка</button>
          <button className="btn" onClick={() => void emit('debug-walk', 'climb')} title="через 3 с — успейте открыть нужное окно">
            На окно (3 с)
          </button>
          <button className="btn" onClick={() => void emit('debug-walk', 'hop')}>Спрыгнуть</button>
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
        <button className="link" onClick={() => { setS(DEFAULT_SETTINGS); void publishSettings(DEFAULT_SETTINGS); }}>
          Сбросить настройки
        </button>
      </footer>
    </div>
  );
}
