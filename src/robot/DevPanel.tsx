import { useState, type RefObject } from 'react';
import type { Brain } from './brain';
import {
  EMOTIONS,
  EMOTION_KEYS,
  EMOTION_NAMES,
  REACTIONS,
  REACTION_NAMES,
  SCENE_NAMES,
  SCENES_LABELS,
  type EmotionName,
  type ReactionName,
  type SceneName,
} from './emotions';

const INTENSITIES = [
  { value: 0.5, label: 'слабо' },
  { value: 1, label: 'обычно' },
  { value: 1.6, label: 'сильно' },
];

const BPM_PRESETS = [90, 110, 128, 150];

export interface MetronomeState {
  bpm: number | null;
  click: boolean;
}

interface Props {
  /** в главном окне: прямой доступ к мозгу; в окне настроек: отправка события */
  brain?: RefObject<Brain | null>;
  onPick?: (e: EmotionName, intensity: number) => void;
  onReact?: (r: ReactionName) => void;
  onScene?: (s: SceneName) => void;
  emotion?: EmotionName;
  metronome?: MetronomeState;
  onMetronome?: (m: MetronomeState) => void;
  /** оценённый темп и текущее движение танца */
  danceInfo?: { bpm: number; move: string } | null;
}

/** Кнопки ручного переключения эмоций и метроном для отладки танца. */
export function DevPanel({ brain, onPick, onReact, onScene, emotion, metronome, onMetronome, danceInfo }: Props) {
  const [intensity, setIntensity] = useState(1);
  const pick = (e: EmotionName) => {
    if (onPick) onPick(e, intensity);
    else brain?.current?.trigger(e, 4000, { force: true, intensity });
  };
  const react = (r: ReactionName) => {
    if (onReact) onReact(r);
    else brain?.current?.react(r);
  };
  return (
    <div className="dev-panel">
      {emotion && (
        <div className="dev-current">
          Сейчас: <b>{EMOTIONS[emotion].label}</b>
          {emotion === 'dance' && danceInfo && (
            <>
              {' '}
              · {danceInfo.move} · {danceInfo.bpm} BPM
            </>
          )}
        </div>
      )}
      <div className="dev-buttons">
        {EMOTION_NAMES.map((e, i) => (
          <button key={e} className={e === emotion ? 'active' : ''} onClick={() => pick(e)} title={`Клавиша ${EMOTION_KEYS[i]} (Shift — сильнее)`}>
            {EMOTIONS[e].label}
          </button>
        ))}
      </div>
      <div className="dev-metronome">
        <span>Сила:</span>
        <div className="dev-buttons">
          {INTENSITIES.map((it) => (
            <button key={it.value} className={intensity === it.value ? 'active' : ''} onClick={() => setIntensity(it.value)}>
              {it.label}
            </button>
          ))}
        </div>
      </div>
      {onScene && (
        <div className="dev-metronome">
          <span>Сценки:</span>
          <div className="dev-buttons">
            {SCENE_NAMES.filter((n) => n !== 'feedReady' && n !== 'reboot').map((n) => (
              <button key={n} onClick={() => onScene(n)}>
                {SCENES_LABELS[n]}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="dev-metronome">
        <span>Реакции:</span>
        <div className="dev-buttons">
          {REACTION_NAMES.map((r) => (
            <button key={r} onClick={() => react(r)}>
              {REACTIONS[r]}
            </button>
          ))}
        </div>
      </div>

      {metronome && onMetronome && (
        <div className="dev-metronome">
          <span>Метроном:</span>
          <div className="dev-buttons">
            <button className={metronome.bpm === null ? 'active' : ''} onClick={() => onMetronome({ ...metronome, bpm: null })}>
              Выкл
            </button>
            {BPM_PRESETS.map((bpm) => (
              <button key={bpm} className={metronome.bpm === bpm ? 'active' : ''} onClick={() => onMetronome({ ...metronome, bpm })}>
                {bpm}
              </button>
            ))}
          </div>
          <label className="dev-check">
            <input type="checkbox" checked={metronome.click} onChange={(e) => onMetronome({ ...metronome, click: e.target.checked })} />
            щелчок
          </label>
        </div>
      )}
    </div>
  );
}
