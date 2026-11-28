import { useEffect, useRef } from 'react';
import { MOVE_LIST, movePose } from './dance';
import {
  EMOTIONS,
  EMOTION_NAMES,
  REACTIONS,
  REACTION_NAMES,
  SCENE_NAMES,
  SCENES_LABELS,
  type EmotionName,
  type ReactionName,
  type SceneName,
} from './emotions';
import { SCENES } from './scenes';
import { REACTION_CLIPS } from './expressions';
import { RobotRenderer } from './renderer';

const FRAMES = 8;

type Shot =
  | { kind: 'dance'; move: string; beat: number }
  | { kind: 'emotion'; emotion: EmotionName; t: number; intensity: number }
  | { kind: 'reaction'; reaction: ReactionName; t: number }
  | { kind: 'scene'; scene: SceneName; t: number };

function Frame({ shot }: { shot: Shot }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const r = new RobotRenderer(ref.current!);
    if (shot.kind === 'dance') r.renderStill(movePose(shot.move, shot.beat));
    else if (shot.kind === 'emotion') r.renderSnapshot({ emotion: shot.emotion, t: shot.t, intensity: shot.intensity });
    else if (shot.kind === 'reaction') r.renderSnapshot({ emotion: 'idle', t: shot.t, reaction: shot.reaction });
    else r.renderSnapshot({ emotion: 'idle', t: shot.t, scene: shot.scene });
  }, [shot]);
  return <canvas ref={ref} className="story-frame" />;
}

interface Row {
  key: string;
  label: string;
  shots: { shot: Shot; caption: string; accent?: boolean }[];
}

/** сколько секунд жизни эмоции показывать: сонливость — целая сценка */
const EMOTION_SPAN: Partial<Record<EmotionName, number>> = { sleepy: 12, sad: 8, love: 5, dizzy: 3.5, scared: 4 };

const times = (span: number) => Array.from({ length: FRAMES }, (_, i) => (i * span) / (FRAMES - 1));

const ROWS: { title: string; rows: Row[] }[] = [
  {
    title: 'Эмоции (кадры от начала, вместе со сценкой входа)',
    rows: [
      ...EMOTION_NAMES.filter((e) => e !== 'dance').map((e) => ({
        key: e,
        label: EMOTIONS[e].label,
        shots: times(EMOTION_SPAN[e] ?? 2.5).map((t) => ({
          shot: { kind: 'emotion' as const, emotion: e, t, intensity: 1 },
          caption: `${t.toFixed(1)} с`,
        })),
      })),
      ...(['happy', 'scared'] as const).map((e) => ({
        key: e + '-strong',
        label: `${EMOTIONS[e].label} (сильно)`,
        shots: times(EMOTION_SPAN[e] ?? 2.5).map((t) => ({
          shot: { kind: 'emotion' as const, emotion: e, t, intensity: 1.6 },
          caption: `${t.toFixed(1)} с`,
        })),
      })),
    ],
  },
  {
    title: 'Реакции',
    rows: REACTION_NAMES.map((r) => ({
      key: r,
      label: REACTIONS[r],
      shots: times(REACTION_CLIPS[r].duration * 0.95).map((t) => ({
        shot: { kind: 'reaction' as const, reaction: r, t },
        caption: `${t.toFixed(2)} с`,
      })),
    })),
  },
  {
    title: 'Сценки «экрана-театра»',
    rows: SCENE_NAMES.map((n) => ({
      key: n,
      label: SCENES_LABELS[n],
      shots: times(Math.min(SCENES[n].duration, SCENES[n].loop ? 1 : 99) * 0.96).map((t) => ({
        shot: { kind: 'scene' as const, scene: n, t },
        caption: `${t.toFixed(2)} с`,
      })),
    })),
  },
  {
    title: 'Танец (доля = момент удара)',
    rows: MOVE_LIST.map((m) => ({
      key: m.name,
      label: m.label,
      shots: Array.from({ length: FRAMES }, (_, i) => {
        const beat = (i * m.cycle) / FRAMES;
        const on = Number.isInteger(beat);
        return { shot: { kind: 'dance' as const, move: m.name, beat }, caption: on ? `доля ${beat + 1}` : beat.toFixed(2), accent: on };
      }),
    })),
  },
];

/** Раскадровка: эмоции, реакции и танец кадрами (открыть #storyboard в браузере). */
export function Storyboard() {
  return (
    <div className="storyboard">
      <h1>Раскадровка</h1>
      {ROWS.map((g) => (
        <div key={g.title}>
          <p>{g.title}</p>
          {g.rows.map((row) => (
            <section key={row.key}>
              <h2>{row.label}</h2>
              <div className="story-row">
                {row.shots.map((s, i) => (
                  <figure key={i}>
                    <Frame shot={s.shot} />
                    <figcaption className={s.accent ? 'on-beat' : ''}>{s.caption}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          ))}
        </div>
      ))}
    </div>
  );
}
