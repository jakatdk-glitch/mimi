import { useCallback, useEffect, useRef, useState } from 'react';
import { IS_TAURI } from './platform/tauri';
import type { Brain } from './robot/brain';
import { DevPanel, type MetronomeState } from './robot/DevPanel';
import { Eyes } from './robot/Eyes';
import { Storyboard } from './robot/Storyboard';
import type { EmotionName } from './robot/emotions';
import { createRobot, type Robot } from './robot/robot';

export default function App() {
  const storyboard = useHashFlag('#storyboard');
  const robotRef = useRef<Robot | null>(null);
  const brainRef = useRef<Brain | null>(null);
  const [emotion, setEmotion] = useState<EmotionName>('idle');
  const [metronome, setMetronome] = useState<MetronomeState>({ bpm: null, click: true });
  const [danceInfo, setDanceInfo] = useState<{ bpm: number; move: string } | null>(null);

  const onReady = useCallback((renderer: Parameters<typeof createRobot>[0], canvas: HTMLCanvasElement) => {
    const robot = createRobot(renderer, canvas, setEmotion);
    robotRef.current = robot;
    brainRef.current = robot.brain;
    return () => robot.dispose();
  }, []);

  // в браузере показываем текущее движение и оценённый темп
  useEffect(() => {
    if (IS_TAURI || emotion !== 'dance') return;
    const id = setInterval(() => setDanceInfo(robotRef.current?.renderer.danceInfo() ?? null), 250);
    return () => clearInterval(id);
  }, [emotion]);

  const changeMetronome = (m: MetronomeState) => {
    setMetronome(m);
    robotRef.current?.setMetronome(m.bpm, m.click);
  };

  if (IS_TAURI) return <Eyes className="robot" onReady={onReady} />;
  if (storyboard) return <Storyboard />;

  // браузерный режим разработки: робот + панель отладки
  return (
    <div className="browser-stage">
      <div className="browser-robot">
        <Eyes className="robot" onReady={onReady} />
      </div>
      <a className="dev-link" href="#storyboard">Раскадровка →</a>
      <DevPanel
        brain={brainRef}
        emotion={emotion}
        metronome={metronome}
        onMetronome={changeMetronome}
        danceInfo={danceInfo}
        onScene={(s) => robotRef.current?.renderer.playScene(s, { files: 1 })}
      />
    </div>
  );
}

function useHashFlag(hash: string) {
  const [on, setOn] = useState(() => location.hash === hash);
  useEffect(() => {
    const h = () => setOn(location.hash === hash);
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, [hash]);
  return on;
}
