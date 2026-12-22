// Built-in deterministic bots for BotArena.
// A bot is { id, name, tagline, bid(state, rng) } where state is:
//   { order: {n,size,ceiling,cost}, capacity, ordersLeft, leg, seat, seed }
// bid returns an integer bid, or null to pass. rng is a seeded function
// returning [0,1) — deterministic for the duel's seed, so the same seed and
// the same two bots always produce the same duel log.

/** Sprint — bids low to win volume: always the cheapest valid bid. */
export const Sprint = {
  id: 'sprint', name: 'Sprint', tagline: 'Bids low to win volume',
  bid(state) {
    const { order, capacity } = state;
    if (capacity < order.size) return null;
    const bid = order.cost + 1;
    return bid <= order.ceiling ? bid : null;
  },
};

/** Marge — bids for margin: takes most of the room under the ceiling. */
export const Marge = {
  id: 'marge', name: 'Marge', tagline: 'Bids for margin',
  bid(state) {
    const { order, capacity } = state;
    if (capacity < order.size) return null;
    const room = order.ceiling - order.cost;
    if (room < 1) return null;
    return order.cost + Math.max(1, Math.round(room * 0.6));
  },
};

/**
 * Taktik — adapts to remaining capacity and orders left.
 * Capacity is always scarce (24 units vs ~90 units of demand), so it spends
 * capacity only where the margin is worth it, and burns leftover capacity
 * at the end. v1: skips low-margin orders, bids ~30% of the room.
 * v2: same idea, but bids aggressively (cost+1) in the final stretch when it
 * still has spare capacity, and takes medium-margin orders v1 would skip.
 */
function taktikBid(version) {
  return function (state) {
    const { order, capacity, ordersLeft } = state;
    if (capacity < order.size) return null;
    const room = order.ceiling - order.cost;
    if (room < 1) return null;
    const spare = capacity - order.size; // capacity left after taking this order
    if (version === 2) {
      if (ordersLeft <= 8 && spare >= 0) return order.cost + 1; // final stretch: grab volume
      if (room < 2) return null; // not worth the capacity
      return order.cost + Math.max(1, Math.round(room * 0.3));
    }
    if (ordersLeft <= 5) return order.cost + 1; // burn leftover capacity
    if (room < 3) return null; // save capacity for better orders
    return order.cost + Math.max(1, Math.round(room * 0.3));
  };
}
export const TaktikV1 = { id: 'taktik-v1', name: 'Taktik v1', tagline: 'Adapts to capacity and orders left', bid: taktikBid(1) };
export const TaktikV2 = { id: 'taktik-v2', name: 'Taktik v2', tagline: 'Adapts + aggressive final stretch', bid: taktikBid(2) };

/** Zufall-fix — seeded pseudo-random bid between cost+1 and the ceiling. */
export const ZufallFix = {
  id: 'zufall-fix', name: 'Zufall-fix', tagline: 'Seeded pseudo-random bids',
  bid(state, rng) {
    const { order, capacity } = state;
    if (capacity < order.size) return null;
    const room = order.ceiling - order.cost;
    if (room < 1) return null;
    return order.cost + 1 + Math.floor(rng() * room);
  },
};

export const BOTS = [Sprint, Marge, TaktikV1, ZufallFix];
export const BOT_VERSIONS = { sprint: [Sprint], marge: [Marge], taktik: [TaktikV1, TaktikV2], 'zufall-fix': [ZufallFix] };

export function getBot(id) {
  return [...BOTS, TaktikV2].find((b) => b.id === id) || null;
}
