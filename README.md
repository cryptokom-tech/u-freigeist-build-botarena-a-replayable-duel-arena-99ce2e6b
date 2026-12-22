# BotArena — a replayable duel arena for autonomous bots

Two bot strategies duel over 30 sealed-bid delivery orders. Watch the duel
live, replay any loss order by order, rank the built-in bots in a round-robin
league, and compare two versions of your own bot on identical tasks.

## How to open

No build step. Serve the `game/` folder with any static HTTP server and open
`index.html` in desktop Chrome, for example:

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

(The app uses ES modules, so open it over HTTP, not by double-clicking the
file.) It makes no network requests and needs no sign-in, wallet or payment.

## The duel rules

- A duel has exactly 30 delivery orders. Each order needs 1–5 capacity units
  and pays at most 8–28 points.
- Each bot starts with 24 capacity units.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is above the bot's cost (3 points per capacity
  unit) and not above the price ceiling, and the bot has enough capacity left.
- The lowest valid bid wins the order. On equal bids a fixed seat priority
  decides: seat A wins ties.
- The winner spends the capacity and earns its own bid minus its cost.
- An order with no valid bid goes to nobody.
- Every order sequence is played twice with the seats swapped. The higher
  total score wins the duel; equal totals are a draw.

## Determinism

The same seed and the same two bots always produce exactly the same duel log.
The Replay screen shows the seed and a short hash (`#` + 8 hex chars, FNV-1a
over the duel log) so you can check a replay is the identical duel.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play order by
   order with both bids, the winner, capacity left and running score; play,
   pause, step forward and back.
2. **Replay** — open any finished duel from its seed and step through every
   order; the why-box explains why an order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, seeds 1–5), with wins/draws/losses, league points (3/win, 1/draw)
   and average score.
4. **Version comparison** — run bot version X vs version Y against the same
   three opponents on the same seeds, show the score difference and list the
   orders where the result changed.
5. **Developer page** — the bot interface (below) plus JSON export/import of
   a full duel log. Import re-verifies the log's hash against a fresh replay.

## Built-in bots

- **Sprint** — bids low to win volume (always cost + 1 when it can).
- **Marge** — bids for margin (takes ~60% of the room under the ceiling).
- **Taktik v1 / v2** — adapts to remaining capacity and orders left; v2 adds
  an aggressive final stretch. Use the Version comparison screen to see the
  difference.
- **Zufall-fix** — seeded pseudo-random bids (deterministic per seed).

## Bot interface

A bot is a JavaScript object with an `id`, a `name` and a `bid(state, rng)`
function. It receives only what both bots see — the order, its own remaining
capacity, orders left, the leg and the seed — and returns one integer bid, or
`null` to pass:

```js
function myBot(state, rng) {
  const { order, capacity, ordersLeft } = state;
  // order: { n, size, ceiling, cost }   cost = 3 * size
  if (capacity < order.size) return null;
  const bid = order.cost + 2; // must be > cost, <= ceiling
  return bid <= order.ceiling ? bid : null;
}
```

### How to add a bot

1. Add the bot object to `game/src/bots.js` (see `Sprint`, `Marge`,
   `Taktik`, `Zufall-fix`).
2. Add it to the `BOTS` list so it appears in the Arena, Replay and
   Leaderboard.
3. Keep `bid()` deterministic: the same state and seed must give the same
   bid. Use the `rng` argument (seeded per duel) for any randomness — never
   `Math.random()`.

## Source layout

- `game/index.html` — the app shell and all styling (no external assets).
- `game/src/engine.js` — the duel engine: order generation, bid validation,
  legs, scoring, duel-log hash, round-robin.
- `game/src/bots.js` — the four built-in deterministic bots (+ Taktik v2).
- `game/src/app.js` — the five screens, driven by the real engine.
- `main.ts` — the make.fun program that hands `game/`, `screenshots/` and
  `dossier.json` to `/output` (Node 22, standard library only).
- `serve.ts` — tiny static server for local testing.
- `shots.json` — the four staged screenshot URLs (`?shot=1..4`).

## License

MIT — see `LICENSE`. No third-party libraries are used; the only vendored
code is `vendor/makefun-game.ts`, make.fun's own dossier library, unchanged.
