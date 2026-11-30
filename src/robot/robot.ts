import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { LogicalSize } from '@tauri-apps/api/window';
import { IS_TAURI, WindowTracker } from '../platform/tauri';
import { loadSettings, onSettingsChanged, publishSettings, type Settings } from '../settings/settings';
import { Brain } from './brain';
import { EMOTION_KEYS, EMOTION_NAMES, type EmotionName, type ReactionName, type SceneName } from './emotions';
import { setupFeed } from './input/feed';
import { SCENES } from './scenes';
import { setupAudio } from './input/audio';
import { setupEdge } from './input/edge';
import { setupPointer } from './input/pointer';
import { setupGestures } from './input/gestures';
import { setupShake } from './input/shake';
import { setupWalk } from './input/walk';
import { setupMenu } from './input/menu';
import { setupGames } from './games';
import { setupLife, type LifeControl } from './life';
import { setupPranks } from './life/pranks';
import { setupTwin } from './life/twin';
import { setupWinter } from './life/winter';
import { setupHandshake } from './life/handshake';
import { setupGuests } from './life/guest';
import { winterSeason } from '../decor/state';
import { Bond } from './life/bond';
import { Habits } from './life/habits';
import { setupSpeech } from './speech/speech';
import { DayMemory } from './mind/memory';
import { Skills } from './mind/skills';
import { setupMind } from './mind/mind';
import { setupDreams, type Dreams } from './mind/dreams';
import { setupRecall } from './mind/recall';
import { setupArtist } from './mind/artist';
import { isMimiBirthday, loadTemperament } from './mind/temperament';
import { setPhraseTemperament } from './speech/phrases';
import { seasonalAccessory } from './skins';
import { resolveLang, setLang } from '../i18n';
import { BASE, type RobotRenderer } from './renderer';
import { SoundFx } from './sound';
import type { RobotContext } from './types';

export interface Robot {
  brain: Brain;
  renderer: RobotRenderer;
  /** отладочный метроном: танцует без музыки; bpm = null выключает */
  setMetronome(bpm: number | null, click: boolean): void;
  dispose(): void;
}

export interface MetronomeEvent {
  bpm: number | null;
  click: boolean;
}

interface TrayEvent {
  action: 'mute' | 'dnd' | 'focus';
  checked: boolean;
}

interface FullscreenEvent {
  full: boolean;
  /** похоже на видео (браузер, плеер), а не на игру */
  video: boolean;
}

/** Собирает рендерер, мозг, звуки и все входы в одно целое. */
export function createRobot(
  renderer: RobotRenderer,
  canvas: HTMLCanvasElement,
  onEmotion?: (e: EmotionName) => void,
): Robot {
  const brain = new Brain();
  const sound = new SoundFx();
  const bond = new Bond();
  const habits = new Habits();
  const temperament = loadTemperament();
  setPhraseTemperament(temperament);
  const memory = new DayMemory();
  const quietReasons = new Set<string>();
  let settings = loadSettings();
  let disposed = false;
  const cleanups: (() => void)[] = [() => brain.dispose(), () => memory.dispose()];
  /** пересмотреть тишину на созвоне, когда меняются настройки */
  let recheckCall: (() => void) | null = null;

  brain.onChange((next, prev, intensity) => {
    renderer.setEmotion(next, intensity);
    // примерка из меню: только лицо, без звуков и сценок
    if (brain.previewChange) {
      onEmotion?.(next);
      return;
    }
    if (next !== prev) sound.play(next, prev, intensity);
    // гладят всё дольше — мурлычет снова
    else if (next === 'love' && intensity > 1) {
      sound.play('love', undefined, intensity);
      if (intensity >= 2) ctx.say('purr');
    }
    onEmotion?.(next);
    // додумался! после размышления часто загорается лампочка
    if (prev === 'thinking' && next !== 'thinking' && Math.random() < 0.6) brain.scene('idea');
    // погладили, пока над головой тучка, — выглядывает радуга
    if (next === 'love' && renderer.sceneName === 'raincloud') renderer.playScene('rainbow');
    if (next === prev) {
      // очень долгая ласка — одно большое сердце на весь экран
      if (next === 'love' && intensity >= 3) brain.scene('bigheart');
      return;
    }
    if (next === 'angry') brain.scene('steam');
    if (next === 'sleepy') brain.scene('yawn');
    if (next === 'thinking' && Math.random() < 0.5) brain.scene('gears');
  });

  // сценки: у бурных (взрыв, глитч) есть пауза, чтобы не надоедали
  const COOLDOWN: Partial<Record<SceneName, number>> = {
    explosion: 20_000,
    glitch: 10_000,
    confetti: 15_000,
    steam: 6000,
    sweat: 8000,
    bigheart: 10_000,
    overheat: 10 * 60_000,
  };
  const lastScene = new Map<SceneName, number>();
  brain.onScene((name, data) => {
    const now = performance.now();
    if (now - (lastScene.get(name) ?? -Infinity) < (COOLDOWN[name] ?? 0)) return;
    if (renderer.playScene(name, data)) lastScene.set(name, now);
  });
  renderer.onSceneCue = (s) => sound.playScene(s);
  renderer.onSceneEnd = (name) => {
    const then = SCENES[name].then;
    if (then) brain.trigger(then.emotion, then.ms, { intensity: then.intensity });
  };
  brain.onReact((r, intensity) => {
    renderer.play(r, intensity);
    sound.playReaction(r, intensity);
  });

  let audio: ReturnType<typeof setupAudio> | null = null;
  let edge: ReturnType<typeof setupEdge> | null = null;
  let tracker: WindowTracker | null = null;
  let life: LifeControl | null = null;
  let dreams: Dreams | null = null;

  const apply = (s: Settings, prev: Settings | null) => {
    settings = s;
    const lang = resolveLang(s.lang);
    setLang(lang);
    if (IS_TAURI && (!prev || prev.lang !== s.lang)) void invoke('set_language', { lang }).catch(() => {});
    renderer.setEyeColor(s.eyeColor);
    renderer.setShell(s.shell);
    renderer.setAccessory(s.accessory === 'auto' ? seasonalAccessory(new Date(), s.birthday, isMimiBirthday(temperament)) : s.accessory);
    renderer.setFollowEnabled(s.followCursor);
    renderer.setCalm(s.noFlashes);
    sound.volume = s.volume;
    sound.voice = s.voice;
    sound.reactionVolume = s.reactionVolume;
    sound.sceneVolume = s.sceneVolume;
    sound.muted = s.muted || s.dnd || quietReasons.size > 0;
    // с привязанностью настроение само держится повыше
    brain.moodBase = 0.5 + 0.2 * bond.level;
    brain.sleepAfterMs = s.sleepAfterMin * 60_000;
    brain.allowAnger = s.allowAnger;
    brain.setDnd(s.dnd);
    audio?.setEnabled(s.musicEnabled && !s.dnd && quietReasons.size === 0);
    if (tracker && (!prev || prev.size !== s.size)) {
      void tracker.win.setSize(new LogicalSize(BASE * s.size, BASE * s.size));
    }
    if (prev && prev.gravity !== s.gravity) edge?.resettle();
    if (IS_TAURI && (!prev || prev.muted !== s.muted || prev.dnd !== s.dnd)) {
      void invoke('sync_tray', { mute: s.muted, dnd: s.dnd }).catch(() => {});
    }
    if (prev && prev.callQuiet !== s.callQuiet) recheckCall?.();
  };

  const update = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    apply(next, settings);
    void publishSettings(next);
  };

  apply(settings, null);
  cleanups.push(onSettingsChanged((s) => apply(s, settings)));

  // горячие клавиши для отладки: 1..9, 0, -, =, q..t переключают эмоции (Shift — сильнее)
  const onKey = (e: KeyboardEvent) => {
    const i = EMOTION_KEYS.indexOf(e.key.toLowerCase());
    if (i >= 0 && i < EMOTION_NAMES.length) {
      brain.trigger(EMOTION_NAMES[i], 4000, { force: true, intensity: e.shiftKey ? 1.6 : 1 });
    }
  };
  window.addEventListener('keydown', onKey);
  cleanups.push(() => window.removeEventListener('keydown', onKey));

  const ctx: RobotContext = {
    renderer,
    brain,
    sound,
    canvas,
    tracker: null,
    settings: () => settings,
    game: { active: null, onClick: null },
    cursor: null,
    bond,
    setQuiet(reason, on) {
      if (on) quietReasons.add(reason);
      else quietReasons.delete(reason);
      brain.quiet = quietReasons.size > 0;
      apply(settings, settings);
    },
    quietFor: (reason) => quietReasons.has(reason),
    clickHook: null,
    habits,
    temperament,
    trait: (t) => temperament.traits[t] ?? 0.5,
    memory,
    skills: new Skills(),
    say: () => {},
    nudge: (kind) => {
      if (kind !== 'played') habits.feedback(kind);
    },
  };

  const init = async () => {
    if (IS_TAURI) {
      tracker = await WindowTracker.create();
      if (disposed) return tracker.dispose();
      ctx.tracker = tracker;
      cleanups.push(() => tracker?.dispose());

      const offTray = await listen<TrayEvent>('tray', ({ payload }) => {
        if (payload.action === 'mute') update({ muted: payload.checked });
        if (payload.action === 'dnd') update({ dnd: payload.checked });
        if (payload.action === 'focus') life?.focus.set(payload.checked);
      });
      const offDebug = await listen<EmotionName>('debug-emotion', ({ payload }) =>
        brain.trigger(payload, 4000, { force: true }),
      );
      const offMetronome = await listen<MetronomeEvent>('debug-metronome', ({ payload }) =>
        setMetronome(payload.bpm, payload.click),
      );
      const offIntensity = await listen<{ emotion: EmotionName; intensity: number }>('debug-emotion-intensity', ({ payload }) =>
        brain.trigger(payload.emotion, 4000, { force: true, intensity: payload.intensity }),
      );
      const offReaction = await listen<ReactionName>('debug-reaction', ({ payload }) => brain.react(payload));
      const offScene = await listen<SceneName>('debug-scene', ({ payload }) => renderer.playScene(payload, { files: 1 }));
      // трей: прощание перед выходом или скрытием, приветствие при показе
      const offFarewell = await listen('farewell', () => {
        brain.react('goodbye');
        // спрятали сразу после его занятия — значит, не понравилось
        ctx.nudge('hidden');
      });
      const offHabits = await listen('habits-reset', () => habits.reload());
      cleanups.push(offHabits);
      const offHello = await listen('hello', () => brain.react('greeting'));
      // записанные звуки: при запуске и по кнопке «Перечитать звуки» в настройках
      void sound.loadSamples();
      const offSounds = await listen('sounds-reload', () => void sound.loadSamples());
      cleanups.push(offSounds);
      // спрятан (в трей, Alt+F4 или на время игры) — окно живёт дальше, но Mimi молчит,
      // не рисует и не затевает занятий, пока его не покажут
      const setHidden = (hidden: boolean) => {
        if (hidden) renderer.stop();
        else renderer.start();
        ctx.setQuiet('hidden', hidden);
      };
      // на весь экран: видео — смотрим вместе с попкорном, игра — прячемся и ничего не считаем,
      // чтобы не мешать и не тратить ресурсы
      let hiddenByFullscreen = false;
      let watchingVideo = false;
      const offFullscreen = await listen<FullscreenEvent>('fullscreen', async ({ payload }) => {
        const win = tracker!.win;
        const popcorn = payload.full && payload.video && settings.popcorn;
        if (popcorn && !watchingVideo && !hiddenByFullscreen && (await win.isVisible())) {
          watchingVideo = true;
          ctx.setQuiet('video', true);
          renderer.playScene('popcorn');
          memory.note('popcorn');
        } else if (!popcorn && watchingVideo) {
          watchingVideo = false;
          renderer.stopScene('popcorn');
          ctx.setQuiet('video', false);
        }
        if (payload.full && !popcorn && settings.hideInFullscreen && (await win.isVisible())) {
          hiddenByFullscreen = true;
          setHidden(true);
          await win.hide();
        } else if (!payload.full && hiddenByFullscreen) {
          hiddenByFullscreen = false;
          await win.show();
          setHidden(false);
        }
      });
      const offVisible = await listen<boolean>('main-visible', ({ payload }) => {
        // показали из трея посреди полноэкранной игры — по её окончании прятать уже не нужно
        if (payload) hiddenByFullscreen = false;
        setHidden(!payload);
      });
      cleanups.push(offVisible);
      // датчики компьютера: перегрев и батарейка
      let hot = 0;
      let lastBatteryWarn = 101;
      let wasCharging = true;
      const offStats = await listen<{ cpu: number; battery: number | null; charging: boolean }>('system-stats', ({ payload }) => {
        hot = payload.cpu > 0.9 ? hot + 1 : 0;
        if (hot >= 6) {
          hot = 0;
          brain.scene('overheat');
        }
        const b = payload.battery;
        if (b !== null) {
          if (!payload.charging && b <= 20 && lastBatteryWarn - b >= 5) {
            lastBatteryWarn = b;
            brain.scene('lowbattery');
          }
          // подключили зарядку после разряда — радуется
          if (payload.charging && !wasCharging && lastBatteryWarn <= 20) brain.trigger('happy', 2000);
          if (payload.charging) lastBatteryWarn = 101;
        }
        wasCharging = payload.charging;
      });
      cleanups.push(offTray, offDebug, offMetronome, offIntensity, offReaction, offScene, offFarewell, offHello, offStats, offFullscreen);
    }
    if (disposed) return;

    cleanups.push(setupPointer(ctx), setupGestures(ctx), setupShake(ctx), setupFeed(ctx));
    edge = setupEdge(ctx);
    const walk = setupWalk(ctx, edge);
    const speech = setupSpeech(ctx);
    ctx.say = (topic, data) => speech.say(topic, data);
    cleanups.push(() => speech.dispose());
    if (IS_TAURI) cleanups.push(await watchCall(speech));
    life = setupLife(ctx);
    const mind = setupMind(ctx, walk);
    dreams = setupDreams(ctx);
    const artist = setupArtist(ctx);
    const handshake = setupHandshake(ctx);
    cleanups.push(() => dreams?.dispose(), setupRecall(ctx), () => artist.dispose(), () => handshake.dispose());
    cleanups.push(() => mind.dispose(), setupPranks(ctx, walk), setupTwin(ctx, walk, edge), setupWinter(ctx, walk, edge));
    const guests = setupGuests(ctx, walk, edge);
    cleanups.push(() => guests.dispose());
    const games = setupGames(ctx, edge, walk);
    cleanups.push(() => walk.dispose(), () => games.dispose(), () => life?.dispose());
    cleanups.push(
      setupMenu(ctx, {
        games,
        artist,
        handshake,
        focus: () => life?.focus ?? null,
        dance,
        update,
        hush: () => speech.hush(),
      }),
    );
    // для отладки через инструменты разработчика: window.mimi.brain.emotion и т.п.
    if (import.meta.env.DEV) Object.assign(window, { mimi: { brain, renderer, edge, tracker, ctx, walk } });
    audio = setupAudio(ctx);
    cleanups.push(
      () => edge?.dispose(),
      () => audio?.dispose(),
    );
    // повторно: теперь есть окно (размер, трей) и аудио
    apply(settings, null);
    // робот здоровается, когда появляется
    const hi = window.setTimeout(() => brain.react('greeting'), 700);
    cleanups.push(() => clearTimeout(hi));
  };
  void init();

  /**
   * Созвон: микрофон или камера заняты. Mimi замечает это, замирает и молчит — без звуков,
   * облачков, проказ и прогулок; по клику по-прежнему моргает, но беззвучно.
   * После долгого разговора выдыхает и хвастается, что сидел тихо.
   */
  async function watchCall(speech: { hush(): void }) {
    let active = false;
    let quiet = false;
    let since = 0;
    const sync = () => {
      const want = active && settings.callQuiet;
      if (want === quiet) return;
      quiet = want;
      if (want) {
        since = performance.now();
        ctx.setQuiet('call', true);
        speech.hush();
        if (!brain.asleep) brain.react('attention');
        return;
      }
      ctx.setQuiet('call', false);
      const long = performance.now() - since > 60_000;
      if (long) memory.note('call');
      if (!brain.asleep && !active) {
        brain.react('relaxed');
        if (long) ctx.say('callOver');
      }
    };
    const off = await listen<{ active: boolean }>('call', ({ payload }) => {
      active = payload.active;
      sync();
    });
    void invoke<{ active: boolean }>('call_state')
      .then((s) => {
        active = s.active;
        sync();
      })
      .catch(() => {});
    recheckCall = sync;
    return () => {
      off();
      recheckCall = null;
    };
  }

  /** потанцевать по просьбе из меню: свой счёт без звука, ~10 секунд */
  let danceTimer = 0;
  function dance() {
    if (brain.quiet || settings.dnd) return;
    clearTimeout(danceTimer);
    brain.activity();
    ctx.say('letsDance');
    setMetronome(116, false);
    danceTimer = window.setTimeout(() => {
      setMetronome(null, false);
      brain.trigger('happy', 1600);
      ctx.bond.add(1);
    }, 10_000);
  }
  cleanups.push(() => clearTimeout(danceTimer));

  let metronome = 0;
  function setMetronome(bpm: number | null, click: boolean) {
    clearTimeout(metronome);
    metronome = 0;
    if (!bpm) {
      brain.setCondition('metronome', null);
      return;
    }
    sound.unlock();
    brain.setCondition('metronome', 'dance');
    const period = 60_000 / bpm;
    const start = performance.now();
    let n = 0;
    // считаем от старта, а не от предыдущего щелчка, чтобы не накапливался дрейф таймера
    const tick = () => {
      renderer.onset();
      if (click) sound.tick(n % 4 === 0);
      n++;
      metronome = window.setTimeout(tick, Math.max(0, start + n * period - performance.now()));
    };
    tick();
  }
  cleanups.push(() => clearTimeout(metronome));

  // ----- время и даты: часики, сны, снег, праздники -----
  let lastClockHour = new Date().getHours();
  let lastDream = 0;
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const once = (key: string, value: string) => {
    try {
      if (localStorage.getItem(key) === value) return false;
      localStorage.setItem(key, value);
    } catch {
      // без хранилища покажем ещё раз — не страшно
    }
    return true;
  };
  const checkTime = () => {
    const d = new Date();
    const now = performance.now();
    const h = d.getHours();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    // каждый час — часики
    if (d.getMinutes() === 0 && h !== lastClockHour && brain.emotion !== 'sleep') {
      lastClockHour = h;
      brain.scene('clock', { hour: h, minute: 0 });
    }
    // во сне снится прожитый день, а если вспомнить нечего — овечки
    if (brain.emotion === 'sleep' && now - lastDream > 45_000) {
      lastDream = now;
      if (dreams) dreams.dream();
      else renderer.playScene('dream');
    }
    // Новый год: в первые минуты 1 января
    if (m === 1 && day === 1 && h === 0 && once('mimi.newyear', String(d.getFullYear()))) {
      brain.scene('newyear', { text: String(d.getFullYear()) });
    }
    // день рождения пользователя — раз в день
    const bday = settings.birthday;
    if (bday && bday === `${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}` && once('mimi.birthday', dayKey(d))) {
      brain.scene('birthday');
    }
    // «по сезону»: аксессуар меняется сам, когда наступает праздник
    if (settings.accessory === 'auto') renderer.setAccessory(seasonalAccessory(d, settings.birthday, isMimiBirthday(temperament, d)));
    // зима (декабрь–февраль): иногда идёт снег, от снегопадов растёт сугроб у снеговика
    const winter = winterSeason(d) !== null;
    if (winter && brain.emotion === 'idle' && Math.random() < 1 / 30) brain.scene('snow');
  };
  const timeTimer = window.setInterval(checkTime, 20_000);
  const firstCheck = window.setTimeout(checkTime, 4000);
  cleanups.push(() => clearInterval(timeTimer), () => clearTimeout(firstCheck));

  return {
    brain,
    renderer,
    setMetronome,
    dispose() {
      disposed = true;
      cleanups.reverse().forEach((fn) => fn());
    },
  };
}
