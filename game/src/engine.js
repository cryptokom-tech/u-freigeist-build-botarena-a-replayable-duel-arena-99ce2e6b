// BotArena duel engine — deterministic sealed-bid delivery-order duels.
// Rules: 30 orders per leg, each 1-5 capacity units, price ceiling 8-28 points.
// Each bot starts with 24 capacity. A bid is valid only if it is an integer
// above cost (3 points per capacity unit), not above the price ceiling, and the
// bot has enough capacity left. Lowest valid bid wins; equal bids go to seat A
// (fixed seat priority, shown in the UI). Winner spends the capacity and earns
// bid minus cost. The same order sequence is played twice with the seats
// swapped; higher total wins, equal totals are a draw. An order with no valid
// bid goes to nobody.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

/** mulberry32 — small deterministic PRNG. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit hash, rendered as 8 hex chars — the duel-log hash. */
export function fnv1aHex(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ('0000000' + (h >>> 0).toString(16)).slice(-8);
}

/** The 30 orders for a seed. size 1-5, ceiling 8-28. */
export function genOrders(seed) {
  const rng = mulberry32(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21);
    orders.push({ n: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

function validBid(bid, order, capacity) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer' };
  if (bid <= order.cost) return { valid: false, reason: `bid ${bid} not above cost ${order.cost}` };
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} above ceiling ${order.ceiling}` };
  if (capacity < order.size) return { valid: false, reason: `needs ${order.size} capacity, has ${capacity}` };
  return { valid: true, reason: '' };
}

/** One leg: the same orders, seats as given. Returns the leg log. */
function playLeg(orders, botA, botB, seed, leg) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const rows = [];
  for (const order of orders) {
    const ordersLeft = ORDERS_PER_DUEL - order.n + 1;
    const stateA = { order, capacity: cap.A, ordersLeft, leg, seat: 'A', seed };
    const stateB = { order, capacity: cap.B, ordersLeft, leg, seat: 'B', seed };
    let bidA = null, bidB = null;
    try { bidA = botA.bid(stateA, legRng(seed, botA.id, leg, order.n)); } catch { bidA = null; }
    try { bidB = botB.bid(stateB, legRng(seed, botB.id, leg, order.n)); } catch { bidB = null; }
    const va = validBid(bidA, order, cap.A);
    const vb = validBid(bidB, order, cap.B);
    let winner = null, why = '';
    if (va.valid && vb.valid) {
      if (bidA < bidB) { winner = 'A'; why = `lowest valid bid (${bidA} < ${bidB})`; }
      else if (bidB < bidA) { winner = 'B'; why = `lowest valid bid (${bidB} < ${bidA})`; }
      else { winner = 'A'; why = `equal bids ${bidA} — fixed seat priority: seat A`; }
    } else if (va.valid) { winner = 'A'; why = `only valid bid (${bidA}); B ${vb.reason}`; }
    else if (vb.valid) { winner = 'B'; why = `only valid bid (${bidB}); A ${va.reason}`; }
    else { why = `no valid bid — A ${va.reason}, B ${vb.reason}`; }
    if (winner) {
      const bid = winner === 'A' ? bidA : bidB;
      cap[winner] -= order.size;
      score[winner] += bid - order.cost;
    }
    rows.push({
      n: order.n, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bidA, bidB, validA: va.valid, validB: vb.valid,
      reasonA: va.reason, reasonB: vb.reason,
      winner, why, capA: cap.A, capB: cap.B, scoreA: score.A, scoreB: score.B,
    });
  }
  return { leg, rows, scoreA: score.A, scoreB: score.B, capA: cap.A, capB: cap.B };
}

/** Deterministic per-order RNG for a bot: seed + bot id + leg + order. */
function legRng(seed, botId, leg, n) {
  let h = seed >>> 0;
  for (let i = 0; i < botId.length; i++) h = (Math.imul(h, 31) + botId.charCodeAt(i)) >>> 0;
  h = (h ^ Math.imul(leg, 97) ^ Math.imul(n, 13)) >>> 0;
  return mulberry32(h);
}

/**
 * Play a full duel: leg 1 with A in seat A, leg 2 with the seats swapped.
 * botA/botB are bot objects {id, name, bid(state, rng)}.
 * Returns the full duel log (JSON-serialisable, deterministic for seed+bots).
 */
export function playDuel(seed, botA, botB) {
  const orders = genOrders(seed);
  const leg1 = playLeg(orders, botA, botB, seed, 1);
  const leg2 = playLeg(orders, botB, botA, seed, 2); // seats swapped
  // leg2 rows are from B's seat-A perspective; re-map to A/B totals.
  const totalA = leg1.scoreA + leg2.scoreB;
  const totalB = leg1.scoreB + leg2.scoreA;
  const winner = totalA > totalB ? 'A' : totalB > totalA ? 'B' : null;
  const log = {
    game: 'BotArena sealed-bid delivery duel',
    seed, botA: botA.id, botB: botB.id,
    botAName: botA.name, botBName: botB.name,
    orders, legs: [leg1, leg2],
    totalA, totalB, winner,
    result: winner === 'A' ? `${botA.name} wins` : winner === 'B' ? `${botB.name} wins` : 'draw',
  };
  log.hash = fnv1aHex(JSON.stringify({ seed, a: botA.id, b: botB.id, legs: [leg1, leg2], totalA, totalB }));
  return log;
}

/** Round-robin leaderboard over bots, both seat orders, given seeds. */
export function roundRobin(bots, seeds) {
  const table = {};
  for (const b of bots) table[b.id] = { id: b.id, name: b.name, w: 0, d: 0, l: 0, pts: 0, scoreSum: 0, games: 0 };
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        for (const [x, y] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
          const log = playDuel(seed, x, y);
          const tx = table[x.id], ty = table[y.id];
          tx.scoreSum += log.totalA; ty.scoreSum += log.totalB;
          tx.games++; ty.games++;
          if (log.winner === 'A') { tx.w++; ty.l++; tx.pts += 3; }
          else if (log.winner === 'B') { ty.w++; tx.l++; ty.pts += 3; }
          else { tx.d++; ty.d++; tx.pts++; ty.pts++; }
        }
      }
    }
  }
  return Object.values(table)
    .map((r) => ({ ...r, avg: r.games ? +(r.scoreSum / r.games).toFixed(1) : 0 }))
    .sort((a, b) => b.pts - a.pts || b.avg - a.avg);
}
