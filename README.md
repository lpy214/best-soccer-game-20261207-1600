# Lantern Yard Football

Five-a-side soccer under the floodlights: the **Amber Foxes** vs the
**Teal Herons**, three minutes, most goals wins. A complete, original
browser game — no libraries, no network requests, no build step.

## Play

Serve `game/` with any static server and open `index.html` in a desktop
browser, or run a one-liner from this directory:

```sh
python3 -m http.server --directory game 8080
```

Then open http://localhost:8080.

- **WASD / arrows** — move the ringed player (control auto-switches to the
  Fox nearest the ball)
- **Shift** — sprint, draining the stamina bar; it refills as you jog
- **Click** — pass toward the pointer
- **Space** — hold to charge a shot, release to shoot (it rises)
- **Z** — slide tackle to win the ball back
- **Q** — switch to the next Fox · **P** — pause · **M** — mute · **R** — restart

The Herons press, tackle and shoot on their own; the keeper rushes out
and distributes. Goals set off the crowd and a confetti burst, and the
clock runs down to full time.

## Layout

- `game/index.html` — canvas plus the scoreboard and overlays
- `game/style.css` — page chrome around the canvas
- `game/src/kickoff.js` — entry point: frame loop, HUD, wiring
- `game/src/fixture.js` — the match: phases, score, clock, possession
- `game/src/squad.js` — players, stamina, tackles and team AI
- `game/src/ball.js` — ball flight, bounce, posts and goals
- `game/src/field.js` — pitch, goals and the crowd
- `game/src/render.js` — drawing the players and the match
- `game/src/effects.js` — goal confetti and the ball's trail
- `game/src/controls.js` — keyboard and mouse input
- `game/src/audio.js` — whistle, kicks and cheers, synthesized in WebAudio
- `game/src/settings.js` — dimensions, teams and tuning
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes
  `dossier.json` with the vendored make.fun library)

## License

MIT — see `LICENSE`.
