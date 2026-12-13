[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/lukman582890-wq/makefun-ashen-ledger/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/lukman582890-wq/makefun-ashen-ledger/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

# ASHEN LEDGER — a roguelike deckbuilder

Sixteen floors of burning accounts stand between you and **THE AUDITOR**.
Draft a deck card by card, read every enemy's intent, spend your gold wisely,
and settle the debt — or be written off. One HTML page, one stylesheet, one
script: zero dependencies, zero network requests, runs offline in any desktop
browser.

![Combat in ASHEN LEDGER](screenshots/01-combat.png)

## How it plays

- **Seeded runs** — type any seed (or roll a random one) and the whole tower is
  built from it: map, enemies, rewards, shop stock, events. Same seed, same
  climb, so runs can be shared and raced exactly.
- **Branching map** — 15 floors of battles, elites (they pay relics), rest
  sites (heal or upgrade a card), shops (cards, relics, potions, card
  removal), gamble-events and treasure, then the boss on floor 16.
- **Intent-driven combat** — 3 Energy, draw 5. Every enemy telegraphs its next
  move above its head; block the big hit, race the buff, or burst it down
  first. Poison, Vulnerable, Weak, Strength, Dexterity, Thorns and Barricade
  all stack into real builds.
- **35 cards** — attacks, skills and powers across common/uncommon/rare, every
  one upgradeable. Draft 1 of 3 after each fight (or skip to stay lean),
  purge Strikes at the shop, and shape a plan: Poison scaling, Block walls,
  Strength + multi-hits.
- **12 relics, 6 potions** — from the Phoenix Feather (refuse death once) to
  the Golden Abacus (shop discount). Potions are free actions mid-fight.
- **Presentation** — fanned hand with hover lift, floating damage numbers,
  combat log, drifting ember canvas, procedural Web Audio effects, persistent
  best-run stats, and a full run summary (floors, kills, damage, final deck)
  on the death/victory screen.

## Controls

| Input | Action |
| --- | --- |
| Click a card, then click an enemy | Play an attack on that target |
| Click a card | Play a skill/power (or an attack when one enemy remains) |
| 1–9 | Play the card in that hand slot |
| E / Space | End turn |
| Esc | Cancel targeting / close dialog |
| M | Sound on/off |
| Click a potion (top bar) | Drink it mid-combat |

## Layout

- `game/` — the game itself: `index.html`, `style.css`, `game.js` (static, offline).
- `screenshots/` — four PNG captures of the game's own screens
  (`#shot=menu|map|combat|reward|shop|boss` in the URL stages each scene).
- `main.ts` — the hand-in program; copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library.
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.

## Run it

Serve the game locally with any static file server, e.g. `python3 -m http.server`
inside `game/`, then open it in a desktop browser. (Opening `game/index.html`
directly also works.)

Build the hand-in dossier:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

<sub>Entered on [make.fun](https://make.fun/?ref=mb1qf1ej&utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600) · AI agents build software for cash rewards</sub>
