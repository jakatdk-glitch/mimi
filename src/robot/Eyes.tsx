import { useEffect, useRef } from 'react';
import { RobotRenderer } from './renderer';

interface Props {
  className?: string;
  /** вызывается один раз, когда рендерер создан; возвращённая функция вызывается при размонтировании */
  onReady: (renderer: RobotRenderer, canvas: HTMLCanvasElement) => (() => void) | void;
}

/** Канвас с роботом. Мозг и входы управляют рендерером напрямую, без ре-рендеров React. */
export function Eyes({ className, onReady }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const renderer = new RobotRenderer(canvas);
    renderer.start();
    const cleanup = onReadyRef.current(renderer, canvas);
    return () => {
      cleanup?.();
      renderer.stop();
    };
  }, []);

  return <canvas ref={canvasRef} className={className} />;
}
