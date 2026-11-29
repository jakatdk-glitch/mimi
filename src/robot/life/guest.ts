// Гости — другие Mimi. Открытку (.mimi) другого Mimi перетаскивают на робота или выбирают
// в настройках — и гость приходит: появляется рядом, как телепортом, они переглядываются,
// машут, танцуют вместе под общий счёт, чихают друг на друга, гость дарит находку
// и уходит. Ответ на вопрос двойника «может, где-то есть и другие Mimi?» — без всякой сети.

import { invoke } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import { getLang } from '../../i18n';
import { addGuestVisit, loadGuestBook, parseCard, visitedToday, type MimiCard } from '../../guest/card';
import type { GuestCmd } from '../../guest/types';
import type { EmotionName } from '../emotions';
import type { EdgeControl } from '../input/edge';
import type { WalkControl } from '../input/walk';
import { BASE, FEET } from '../renderer';
import type { RobotContext } from '../types';
import { addFind, FINDS } from './finds';

const DANCE_BPM = 112;

class Gone extends Error {}

export interface Guests {
  /** пригласить гостя по открытке; false — сейчас не до гостей */
  invite(card: MimiCard): Promise<boolean>;
  dispose(): void;
}

export function setupGuests(ctx: RobotContext, walk: WalkControl, edge: EdgeControl): Guests {
  const { brain, renderer, tracker } = ctx;
  let running = false;
  let gone = false;
  let leaveSent = false;
  let metronome = 0;
  const unlisten = [listen('guest-gone', () => (gone = true))];

  const send = (c: GuestCmd) => void emitTo('guest', 'guest-cmd', c);
  const interrupted = () => !edge.settled || ctx.settings().dnd || ctx.quietFor('call');
  const wait = (ms: number) =>
    new Promise<void>((resolve, reject) =>
      window.setTimeout(() => {
        if (interrupted() || (gone && !leaveSent)) return reject(new Gone());
        // в гостях не уснёшь
        brain.activity();
        resolve();
      }, ms),
    );
  const guestEmotion = (emotion: EmotionName, ms: number, intensity = 1) => {
    send({ kind: 'emotion', emotion, intensity });
    window.setTimeout(() => running && send({ kind: 'emotion', emotion: 'idle' }), ms);
  };
  const leave = () => {
    if (leaveSent) return;
    leaveSent = true;
    send({ kind: 'leave' });
  };
  const stopDance = () => {
    clearInterval(metronome);
    metronome = 0;
    brain.setCondition('guestDance', null);
  };

  /** где встать гостю: рядом на той же опоре */
  const place = () => {
    if (!tracker) return null;
    const sf = edge.surface();
    if (!sf) return null;
    const k = tracker.k;
    const size = Math.round(BASE * k);
    const min = Math.max(sf.left, sf.area.x) + 20 * k - FEET.left * k;
    const max = Math.min(sf.right, sf.area.x + sf.area.w) - 20 * k - FEET.right * k;
    const gap = size * 0.72;
    const fits = (s: number) => tracker.x + s * gap >= min && tracker.x + s * gap <= max;
    // где больше места — оттуда и приходит
    let side = sf.right - tracker.x > tracker.x - sf.left ? 1 : -1;
    if (!fits(side)) side = -side;
    if (!fits(side)) return null;
    return { side, x: Math.round(tracker.x + side * gap), y: Math.round(tracker.y), size };
  };

  const invite = async (card: MimiCard) => {
    if (!tracker || running) return false;
    // занят игрой, прогулкой или тишиной — подождём немного, гость не обидится
    for (let i = 0; i < 40 && (ctx.game.active || walk.busy || brain.quiet || !edge.settled); i++) await new Promise((r) => setTimeout(r, 500));
    if (ctx.game.active || walk.busy || interrupted()) {
      ctx.say('guestLater');
      return false;
    }
    const spot = place();
    if (!spot) {
      ctx.say('guestLater');
      return false;
    }
    const first = loadGuestBook().length === 0;
    const again = visitedToday(card.id);
    const ru = getLang() === 'ru';
    const from = card.from;
    const { side } = spot;
    running = true;
    gone = false;
    leaveSent = false;
    ctx.game.active = 'guest';
    brain.activity();
    const atGuest = { x: 150 + side * 240, y: 160 };
    const atMimi = { x: 150 - side * 240, y: 160 };
    try {
      const ready = new Promise<void>((resolve) => {
        const off = listen('guest-ready', () => {
          void off.then((f) => f());
          resolve();
        });
        window.setTimeout(resolve, 2500);
      });
      await invoke('open_guest', { x: spot.x, y: spot.y, size: spot.size });
      await ready;
      send({ kind: 'show', card });
      send({ kind: 'look', at: atMimi });
      await wait(900);

      // заметил: в первый раз — потрясён, что есть и другие
      renderer.setLookAt(atGuest);
      brain.react('attention');
      brain.trigger('surprised', 1300, { intensity: first ? 1.5 : 1, then: { emotion: 'happy', ms: 2200, intensity: 1.2 } });
      await wait(700);
      ctx.say(first ? 'guestFirst' : from ? 'guestHelloFrom' : 'guestHello', { item: from });
      await wait(1400);

      // машут друг другу
      send({ kind: 'react', reaction: 'greeting' });
      await wait(500);
      brain.react('greeting');
      await wait(1800);

      // танцуют вместе под общий счёт
      ctx.say('guestDance');
      await wait(900);
      brain.setCondition('guestDance', 'dance');
      renderer.onset();
      metronome = window.setInterval(() => renderer.onset(), 60_000 / DANCE_BPM);
      send({ kind: 'dance', bpm: DANCE_BPM });
      await wait(7000);
      stopDance();
      send({ kind: 'dance', bpm: null });
      brain.trigger('happy', 1500, { intensity: 1.2 });
      guestEmotion('happy', 1500, 1.2);
      await wait(1500);

      // чихают друг на друга
      brain.scene('sneeze');
      await wait(1900);
      send({ kind: 'react', reaction: 'startled' });
      await wait(600);
      send({ kind: 'react', reaction: 'giggle' });
      await wait(900);
      send({ kind: 'scene', scene: 'sneeze' });
      await wait(1900);
      brain.react('startled');
      await wait(500);
      brain.react('giggle');
      ctx.say('guestSneeze');
      await wait(2200);

      // подарок — один раз в день от одного гостя
      if (card.gift && !again) {
        guestEmotion('proud', 1600);
        await wait(500);
        const isNew = addFind(card.gift);
        ctx.memory.find({ id: card.gift, first: isNew, legendary: FINDS[card.gift].rarity === 'legendary' });
        brain.trigger('love', 2200, { intensity: 1.2 });
        const f = FINDS[card.gift];
        ctx.say('guestGift', { item: ru ? f.ruAcc : f.en.toLowerCase() });
        await wait(2600);
      }

      // прощаются
      send({ kind: 'react', reaction: 'goodbye' });
      await wait(400);
      brain.react('goodbye');
      ctx.say('guestBye');
      await wait(1400);
      leave();
      for (let i = 0; i < 40 && !gone; i++) await new Promise((r) => window.setTimeout(r, 50));
      await wait(300);
      brain.trigger('happy', 2000);
    } catch (e) {
      if (!(e instanceof Gone)) console.warn('гость:', e);
      leave();
      await new Promise((r) => window.setTimeout(r, 900));
    } finally {
      stopDance();
      ctx.memory.note('guest');
      ctx.memory.guest(from);
      addGuestVisit(card);
      renderer.setLookAt(null);
      void invoke('close_guest').catch(() => {});
      if (ctx.game.active === 'guest') ctx.game.active = null;
      running = false;
    }
    return true;
  };

  // открытка из настроек (выбрали файл) — приходит событием
  const offInvite = listen<string>('guest-invite', ({ payload }) => {
    const card = parseCard(payload);
    if (card) void invite(card);
  });
  if (import.meta.env.DEV) Object.assign(window, { mimiGuest: (text: string) => invite(parseCard(text)!) });

  return {
    invite,
    dispose() {
      stopDance();
      void offInvite.then((f) => f());
      for (const u of unlisten) void u.then((f) => f());
      if (running) void invoke('close_guest').catch(() => {});
    },
  };
}
