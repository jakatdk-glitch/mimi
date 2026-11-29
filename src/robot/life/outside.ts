import { listen } from '@tauri-apps/api/event';
import { loadProjects } from '../mind/projects';
import type { RobotContext } from '../types';

type Kind = 'usbIn' | 'usbOut' | 'monitorIn' | 'monitorOut' | 'offline' | 'online' | 'binAdded' | 'binEmptied' | 'snip' | 'snipDone';

/**
 * Сигналы снаружи: для Mimi это вести из внешнего мира. Подключили флешку — «посылка!»,
 * появился второй экран — «новый континент!», пропал интернет — связь с внешним миром
 * потеряна (если у него есть радио, оно шипит), очистили корзину — машет вслед, сделали
 * снимок экрана — позирует. Rust сообщает только сам факт: ни файлов, ни адресов, ни картинок.
 * Когда он спит, занят тишиной (фокус, кино, созвон) или в «не беспокоить» — только запоминает.
 */
export function setupOutside(ctx: RobotContext): () => void {
  const { brain } = ctx;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  const last = new Map<string, number>();
  /** не чаще раза в ms по этому поводу */
  const fresh = (key: string, ms: number) => {
    const now = performance.now();
    if (now - (last.get(key) ?? -Infinity) < ms) return false;
    last.set(key, now);
    return true;
  };
  const busy = () => ctx.settings().dnd || brain.quiet || brain.asleep || ctx.game.active !== null;
  let offlineAt = 0;
  let snipAt = 0;

  const on = (kind: Kind) => {
    const now = performance.now();
    switch (kind) {
      case 'usbIn':
        ctx.memory.note('usb');
        if (busy() || !fresh('usb', 60_000)) return;
        brain.activity();
        brain.react('attention');
        later(450, () => brain.trigger('surprised', 900, { then: { emotion: 'curious', ms: 2600 } }));
        later(800, () => ctx.say('parcel'));
        return;
      case 'usbOut':
        if (busy() || !fresh('usbOut', 60_000)) return;
        brain.react('goodbye');
        return;
      case 'monitorIn':
        ctx.memory.note('monitor');
        if (busy()) return;
        brain.activity();
        brain.trigger('surprised', 1000, { intensity: 1.3, then: { emotion: 'happy', ms: 2600, intensity: 1.2 } });
        later(700, () => ctx.say('newLand'));
        return;
      case 'monitorOut':
        if (busy()) return;
        brain.trigger('confused', 2200);
        later(500, () => ctx.say('landGone'));
        return;
      case 'offline':
        offlineAt = now;
        ctx.memory.note('offline');
        if (busy()) return;
        // своё радио ловит только шипение
        if (loadProjects().built.some((b) => b.id === 'radio')) brain.scene('radio', { variant: 1 });
        else brain.trigger('confused', 2500);
        later(900, () => ctx.say('offline'));
        return;
      case 'online': {
        // радуется, только если связи не было хотя бы минуту
        const long = offlineAt > 0 && now - offlineAt > 60_000;
        offlineAt = 0;
        if (!long || busy()) return;
        brain.react('relaxed');
        later(300, () => brain.trigger('happy', 1600));
        later(500, () => ctx.say('online'));
        return;
      }
      case 'binEmptied':
        ctx.memory.note('bin');
        if (busy() || !fresh('bin', 60_000)) return;
        brain.react('goodbye');
        later(1500, () => brain.trigger('scared', 800, { intensity: 0.6 }));
        later(600, () => ctx.say('binEmpty'));
        return;
      case 'binAdded':
        // что-то ушло в корзину — иногда оглядывается, но молча
        if (busy() || !fresh('binAdded', 5 * 60_000) || Math.random() > 0.3) return;
        brain.trigger('curious', 1200);
        return;
      case 'snip':
        snipAt = now;
        return;
      case 'snipDone':
        // затемнение закрывало и его — позирует, когда снимок уже готов
        if (!snipAt || now - snipAt > 60_000) return;
        snipAt = 0;
        ctx.memory.note('photo');
        if (busy() || !fresh('photo', 30_000)) return;
        brain.activity();
        brain.trigger('surprised', 600, { then: { emotion: 'proud', ms: 2800 } });
        later(650, () => brain.scene('sunglasses'));
        later(400, () => ctx.say('photo'));
        return;
    }
  };

  const off = listen<{ kind: Kind }>('outside', ({ payload }) => on(payload.kind));
  if (import.meta.env.DEV) Object.assign(window, { mimiOutside: on });

  return () => {
    timers.forEach(clearTimeout);
    void off.then((un) => un());
  };
}
