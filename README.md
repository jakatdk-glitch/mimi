<p align="center">
  <img src="docs/images/hero.png" alt="Mimi in different moods and shell colors: happy, in love, curious, asleep, in sunglasses, dancing in a party hat" width="100%">
</p>

# Mimi

A tiny robot that lives on your Windows desktop. Mimi walks along the taskbar, jumps onto window title bars,
reacts to your cursor, dances to whatever music is playing — and slowly grows a personality of his own.

**[Download for Windows](https://github.com/jakatdk-glitch/mimi-releases/releases/latest)** ·
[Changelog](CHANGELOG.md) ·
[Русская версия](README.ru.md)

## What he does

- **Expressive face.** 16 emotions and about 50 little cartoons on his face screen. Click him, pet him
  (rest the cursor on his head), shake him, pick him up and drop him — he reacts to all of it.
- **Lives on your desktop.** Strolls along the taskbar, climbs onto the active window and rides along when you
  drag it, falls off when you close it, peeks into windows, gets scared at the edge of the screen.
- **Dances to music.** Listens to the system audio and dances on the beat, with five moves that change every
  eight beats.
- **Has a life of his own.** Tinkers with a wrench, plays with a yo-yo, collects finds, builds a radio, a
  telescope and a rocket, keeps a diary, dreams about his day, draws what he imagines you look like, builds a
  snowman in winter and watches the real moon phase at night.
- **Gets to know you.** Learns when you usually show up and what you like; friendship only grows and never
  nags. Every Mimi is born with his own temperament and invents his own secret handshake with you.
- **Knows when to be quiet.** Goes silent during calls (mic or camera in use), hides in full-screen games,
  watches videos with you eating popcorn, has a pomodoro focus mode and do-not-disturb.
- **Plays.** Guess-the-hand, catch-the-cursor and a ball you can throw. Right-click him for a menu that
  orbits his head.
- **Yours to customize.** Seven shell colors, seasonal hats, Russian or English, and your own sound
  recordings instead of the built-in voice.

## Install

Download `Mimi_x.y.z_x64-setup.exe` from [Releases](https://github.com/jakatdk-glitch/mimi-releases/releases/latest)
and run it. Windows 11 x64 (Windows 10 should work but hasn't been tested yet).

The installer isn't code-signed yet, so SmartScreen will warn on first run: click **More info → Run anyway**.
Mimi then updates himself: he checks for a new version every 6 hours and installs it only when you agree.

## Privacy

Mimi works offline. His only network request is the update check against GitHub Releases.

- **Typing:** he notices *that* you are typing, never *what* — keys are not read.
- **Music:** system audio is analyzed in memory to find the beat; nothing is recorded or saved.
- **Calls:** he checks which app holds the microphone or camera (the same list Windows uses for the tray
  icon) — not the sound or the picture.
- **Apps:** he knows the name of the active program (to tell a code editor from a video player), not
  window titles or contents.
- **Feeding:** files dropped on him are judged by extension and size only; they are not opened.

Everything he remembers — diary, finds, habits — stays on your computer.

## Build from source

You need Node.js, Rust (stable, MSVC toolchain) and Visual Studio Build Tools with the Windows SDK.

```bash
npm install
npm run tauri dev
```

`npm run dev` alone runs the robot in a regular browser at http://localhost:1420 — handy for working on
drawing and behavior without Rust. `npm run tauri build` makes the NSIS installer.

## Documentation

The detailed docs are in Russian:

- [FEATURES.md](docs/FEATURES.md) — everything Mimi does, with exact triggers
- [CHARACTER.md](docs/CHARACTER.md) — who Mimi is: beliefs, fears, how he talks
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the code is organized, how the dance works
- [DEVELOPMENT.md](docs/DEVELOPMENT.md) — running, debugging, building, releasing
- [ROADMAP.md](docs/ROADMAP.md) — plans and ideas
- [SPEC.md](docs/SPEC.md) — the original spec the project started from

Built with Tauri 2 (Rust + WebView2), React, TypeScript and Canvas 2D. The robot, his cartoons and his
voice are generated in code — there are no image or audio assets.

## Credits

Inspired by Eilik, the desk robot by Energize Lab. Mimi is an independent fan
project and is not affiliated with or endorsed by Energize Lab; his look, code and behavior are original.

## License

[MIT](LICENSE). Licenses of the open-source libraries Mimi uses are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); both files are installed alongside the app.
