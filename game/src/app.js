// BotArena UI — all five screens driven by the real duel engine (src/engine.js).
import { playDuel, roundRobin, START_CAPACITY } from './engine.js';
import { BOTS, getBot, TaktikV1, TaktikV2, Sprint, Marge, ZufallFix } from './bots.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// ---------- tabs ----------
document.querySelectorAll('#tabs button').forEach((b) => {
  b.addEventListener('click', () => showTab(b.dataset.tab));
});
function showTab(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('main section').forEach((s) => s.classList.toggle('on', s.id === name));
  if (name === 'board' && !$('boardTable').innerHTML) runBoard();
  if (name === 'compare' && !$('cmpOut').innerHTML) runCompare();
}

// ---------- bot selects ----------
function fillSelect(sel, bots, selectedId) {
  sel.innerHTML = bots.map((b) => `<option value="${b.id}"${b.id === selectedId ? ' selected' : ''}>${esc(b.name)} — ${esc(b.tagline)}</option>`).join('');
}
fillSelect($('arenaBotA'), BOTS, 'sprint');
fillSelect($('arenaBotB'), BOTS, 'marge');
fillSelect($('replayBotA'), BOTS, 'sprint');
fillSelect($('replayBotB'), BOTS, 'marge');
fillSelect($('cmpX'), [TaktikV1, TaktikV2], 'taktik-v1');
fillSelect($('cmpY'), [TaktikV1, TaktikV2], 'taktik-v2');

// Leg 2 is stored from the swapped seat's perspective: map it back to botA/botB.
function mapLeg2Row(r) {
  return { ...r, bidA: r.bidB, bidB: r.bidA, validA: r.validB, validB: r.validA,
    reasonA: r.reasonB, reasonB: r.reasonA, capA: r.capB, capB: r.capA,
    scoreA: r.scoreB, scoreB: r.scoreA,
    winner: r.winner === 'A' ? 'B' : r.winner === 'B' ? 'A' : null };
}
const bidCell = (bid, valid, reason) => bid === null ? '<span class="mut">pass</span>'
  : valid ? `<b>${bid}</b>` : `<b class="red">${bid}</b> <span class="mut" title="${esc(reason)}">✗</span>`;
const winPill = (w, nameA, nameB) => w === 'A' ? `<span class="pill a">${esc(nameA)}</span>`
  : w === 'B' ? `<span class="pill b">${esc(nameB)}</span>` : '<span class="pill none">nobody</span>';

function orderTableHTML(log, legIdx, upto, curGlobal) {
  const leg = log.legs[legIdx];
  const rows = leg.rows.map((r0, i) => {
    const r = legIdx === 1 ? mapLeg2Row(r0) : r0;
    const global = legIdx * 30 + i + 1;
    if (global > upto) return '';
    const cls = [global === curGlobal ? 'cur' : '', r.winner === 'A' ? 'winA' : r.winner === 'B' ? 'winB' : ''].join(' ');
    return `<tr class="${cls}"><td>#${r.n}</td><td>${r.size}</td><td>${r.ceiling}</td><td>${r.cost}</td>`
      + `<td>${bidCell(r.bidA, r.validA, r.reasonA)}</td><td>${bidCell(r.bidB, r.validB, r.reasonB)}</td>`
      + `<td>${winPill(r.winner, log.botAName, log.botBName)}</td><td>${r.capA}</td><td>${r.capB}</td>`
      + `<td>${r.scoreA}</td><td>${r.scoreB}</td></tr>`;
  }).join('');
  return `<tr><th>#</th><th>Size</th><th>Ceil</th><th>Cost</th><th>${esc(log.botAName)} bid</th><th>${esc(log.botBName)} bid</th><th>Winner</th><th>Cap A</th><th>Cap B</th><th>Score A</th><th>Score B</th></tr>${rows}`;
}

// State at a given global step (0..60): score/capacity after that many orders.
function stateAt(log, step) {
  let scoreA = 0, scoreB = 0, capA = START_CAPACITY, capB = START_CAPACITY;
  for (let g = 1; g <= step; g++) {
    const legIdx = g <= 30 ? 0 : 1;
    const r0 = log.legs[legIdx].rows[g <= 30 ? g - 1 : g - 31];
    const r = legIdx === 1 ? mapLeg2Row(r0) : r0;
    scoreA = r.scoreA; scoreB = r.scoreB; capA = r.capA; capB = r.capB;
  }
  return { scoreA, scoreB, capA, capB };
}

// ---------- Arena ----------
let arena = { log: null, step: 0, timer: null };
function newArenaDuel(seed, botAId, botBId) {
  const botA = getBot(botAId), botB = getBot(botBId);
  arena.log = playDuel(seed, botA, botB);
  arena.step = 0;
  stopPlay();
  $('leg1Label').textContent = `${botA.name} in seat A`;
  renderArena();
}
function renderArena() {
  const { log, step } = arena;
  if (!log) return;
  $('arenaSeedbar').innerHTML = `Seed <b>${log.seed}</b> &nbsp;·&nbsp; Log hash <b>#${log.hash}</b> <small>· ${esc(log.botAName)} vs ${esc(log.botBName)} · ${esc(log.result)}</small>`;
  const st = stateAt(log, step);
  const card = (name, tag, score, cap, cls) => `<h3>${esc(name)} <span class="tag">${esc(tag)}</span></h3>`
    + `<div class="score">${score} <span class="mut" style="font-size:15px">pts</span></div>`
    + `<div class="mut">Capacity left: ${cap} / ${START_CAPACITY}</div>`
    + `<div class="capbar"><i class="${cap <= 6 ? 'low' : ''}" style="width:${(cap / START_CAPACITY) * 100}%"></i></div>`;
  $('cardA').innerHTML = card(log.botAName, getBot(log.botA).tagline, st.scoreA, st.capA);
  $('cardB').innerHTML = card(log.botBName, getBot(log.botB).tagline, st.scoreB, st.capB);
  $('tableLeg1').innerHTML = orderTableHTML(log, 0, Math.min(step, 30), step);
  $('tableLeg2').innerHTML = orderTableHTML(log, 1, Math.max(0, step - 30), step);
  $('arenaProgress').textContent = step === 0 ? 'Duel ready — press Play or Step.'
    : step >= 60 ? `Finished: ${log.result} — ${log.totalA} vs ${log.totalB}`
    : `Order ${step} of 60 (leg ${step <= 30 ? 1 : 2}, order ${step <= 30 ? step : step - 30} of 30)`;
  $('playBtn').textContent = arena.timer ? '⏸ Pause' : '▶ Play';
}
function stopPlay() { if (arena.timer) { clearInterval(arena.timer); arena.timer = null; } }
$('newDuel').addEventListener('click', () => newArenaDuel(+$('arenaSeed').value || 1, $('arenaBotA').value, $('arenaBotB').value));
$('stepFwd').addEventListener('click', () => { if (arena.step < 60) { arena.step++; renderArena(); } });
$('stepBack').addEventListener('click', () => { if (arena.step > 0) { arena.step--; renderArena(); } });
$('playBtn').addEventListener('click', () => {
  if (arena.timer) { stopPlay(); renderArena(); return; }
  if (arena.step >= 60) arena.step = 0;
  arena.timer = setInterval(() => {
    if (arena.step >= 60) { stopPlay(); renderArena(); return; }
    arena.step++; renderArena();
  }, 450);
  renderArena();
});
newArenaDuel(42, 'sprint', 'marge');

// ---------- Replay ----------
let replay = { log: null, step: 0 };
function openReplay(log, step = 0) {
  replay.log = log; replay.step = step;
  renderReplay();
}
function renderReplay() {
  const { log, step } = replay;
  if (!log) return;
  $('replaySeedbar').innerHTML = `Seed <b>${log.seed}</b> &nbsp;·&nbsp; Log hash <b>#${log.hash}</b> <small>· ${esc(log.botAName)} vs ${esc(log.botBName)} · ${esc(log.result)}</small>`;
  $('replaySlider').value = step;
  $('replayTable1').innerHTML = orderTableHTML(log, 0, Math.min(step, 30), step);
  $('replayTable2').innerHTML = orderTableHTML(log, 1, Math.max(0, step - 30), step);
  if (step === 0) {
    $('replayWhy').textContent = 'Step forward to see order #1. The why-box explains every order: bids, validity, and who won it and why.';
    $('replayProgress').textContent = 'Duel loaded — 60 orders (2 legs of 30).';
  } else {
    const legIdx = step <= 30 ? 0 : 1;
    const r0 = log.legs[legIdx].rows[step <= 30 ? step - 1 : step - 31];
    const r = legIdx === 1 ? mapLeg2Row(r0) : r0;
    const seatNote = legIdx === 1 ? ' (leg 2: seats swapped — ' + log.botBName + ' sits in seat A)' : '';
    const bidWord = (bid, valid, reason) => bid === null ? 'passed'
      : valid ? `bid <b>${bid}</b>` : `bid <b>${bid}</b> (invalid: ${esc(reason)})`;
    $('replayWhy').innerHTML = `<b>Leg ${legIdx + 1}, order #${r.n}${seatNote}:</b> size ${r.size}, ceiling ${r.ceiling}, cost ${r.cost}. `
      + `${esc(log.botAName)} ${bidWord(r.bidA, r.validA, r.reasonA)}; `
      + `${esc(log.botBName)} ${bidWord(r.bidB, r.validB, r.reasonB)}. `
      + `<b>${r.winner ? (r.winner === 'A' ? log.botAName : log.botBName) + ' won it' : 'Nobody won it'}</b> — ${esc(r.why)}. `
      + `Score now ${r.scoreA}–${r.scoreB}, capacity ${r.capA}–${r.capB}.`;
    $('replayProgress').textContent = `Order ${step} of 60 · final result: ${log.result} (${log.totalA}–${log.totalB})`;
  }
}
$('openDuel').addEventListener('click', () => {
  const log = playDuel(+$('replaySeed').value || 1, getBot($('replayBotA').value), getBot($('replayBotB').value));
  openReplay(log, 0);
});
$('replayFwd').addEventListener('click', () => { if (replay.log && replay.step < 60) { replay.step++; renderReplay(); } });
$('replayBack').addEventListener('click', () => { if (replay.log && replay.step > 0) { replay.step--; renderReplay(); } });
$('replaySlider').addEventListener('input', (e) => { if (replay.log) { replay.step = +e.target.value; renderReplay(); } });

// ---------- Leaderboard ----------
function runBoard() {
  const rows = roundRobin(BOTS, [1, 2, 3, 4, 5]);
  $('boardTable').innerHTML = `<tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>Games</th></tr>`
    + rows.map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r.name)}</b> <span class="mut">${esc(getBot(r.id).tagline)}</span></td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td><b>${r.pts}</b></td><td>${r.avg}</td><td>${r.games}</td></tr>`).join('');
  $('boardNote').textContent = `Round-robin complete: ${BOTS.length} bots, ${rows.reduce((s, r) => s + r.games, 0) / 2} duels, seeds 1–5, both seat orders. 3 points per win, 1 per draw.`;
}
$('runBoard').addEventListener('click', runBoard);

// ---------- Version comparison ----------
const CMP_SEEDS = [7, 42, 99];
const CMP_OPPONENTS = [Sprint, Marge, ZufallFix];
// Re-label a duel log so "A" is always the version bot under test, in both legs.
// (Leg 2 is stored from the swapped seat's perspective, so map it first.)
function normToVersion(log, versionIsFirst) {
  const legs = log.legs.map((leg, i) => ({ ...leg, rows: leg.rows.map((r) => (i === 1 ? mapLeg2Row(r) : r)) }));
  if (versionIsFirst) return { ...log, legs };
  const swap = (r) => ({ ...r, bidA: r.bidB, bidB: r.bidA, validA: r.validB, validB: r.validA,
    reasonA: r.reasonB, reasonB: r.reasonA, capA: r.capB, capB: r.capA,
    scoreA: r.scoreB, scoreB: r.scoreA, winner: r.winner === 'A' ? 'B' : r.winner === 'B' ? 'A' : null });
  return { ...log, legs: legs.map((leg) => ({ ...leg, rows: leg.rows.map(swap) })),
    totalA: log.totalB, totalB: log.totalA, winner: log.winner === 'A' ? 'B' : log.winner === 'B' ? 'A' : null };
}
function runCompare() {
  const x = getBot($('cmpX').value), y = getBot($('cmpY').value);
  let sumX = 0, sumY = 0, games = 0, changed = [];
  const rows = [];
  for (const opp of CMP_OPPONENTS) {
    for (const seed of CMP_SEEDS) {
      for (const [first, second] of [[x, opp], [opp, x]]) {
        const lx = normToVersion(playDuel(seed, first, second), first === x);
        const ly = normToVersion(playDuel(seed, first === x ? y : first, first === x ? second : y), first === x);
        // NOTE: the Y duel mirrors the X duel's seats: version bot first when X was first.
        const vx = lx.totalA, vy = ly.totalA;
        sumX += vx; sumY += vy; games++;
        const seat = first === x ? `${x.name} in seat A` : `${x.name} in seat B`;
        rows.push({ opp: opp.name, seed, seat, vx, vy, diff: vy - vx });
        // per-order outcome for the version bot: W/L/none (A is the version bot now, both legs)
        for (let leg = 0; leg < 2; leg++) {
          for (let i = 0; i < 30; i++) {
            const rx = lx.legs[leg].rows[i];
            const ry = ly.legs[leg].rows[i];
            const ox = rx.winner === 'A' ? 'W' : rx.winner === 'B' ? 'L' : '-';
            const oy = ry.winner === 'A' ? 'W' : ry.winner === 'B' ? 'L' : '-';
            if (ox !== oy) changed.push({ opp: opp.name, seed, leg: leg + 1, n: i + 1, x: ox, y: oy,
              bidX: rx.bidA, bidY: ry.bidA, size: rx.size, ceiling: rx.ceiling });
          }
        }
      }
    }
  }
  const diff = sumY - sumX;
  $('cmpOut').innerHTML = `
    <div class="grid3">
      <div class="card"><h3 style="margin-top:0">${esc(x.name)}</h3><div class="big">${sumX} pts</div><div class="mut">${games} duels · avg ${(sumX / games).toFixed(1)}</div></div>
      <div class="card"><h3 style="margin-top:0">${esc(y.name)}</h3><div class="big">${sumY} pts</div><div class="mut">${games} duels · avg ${(sumY / games).toFixed(1)}</div></div>
      <div class="card"><h3 style="margin-top:0">Difference</h3><div class="big ${diff > 0 ? 'grn' : diff < 0 ? 'red' : ''}">${diff > 0 ? '+' : ''}${diff} pts</div><div class="mut">${esc(y.name)} ${diff > 0 ? 'beats' : diff < 0 ? 'loses to' : 'ties'} ${esc(x.name)} · ${changed.length} orders changed outcome</div></div>
    </div>
    <div class="card" style="margin-top:10px"><h3 style="margin-top:0">Per duel (same opponent, same seed, same seats)</h3>
      <table><tr><th>Opponent</th><th>Seed</th><th>Seats</th><th>${esc(x.name)}</th><th>${esc(y.name)}</th><th>Diff</th></tr>
      ${rows.map((r) => `<tr><td>${esc(r.opp)}</td><td>${r.seed}</td><td>${esc(r.seat)}</td><td>${r.vx}</td><td>${r.vy}</td><td class="${r.diff > 0 ? 'grn' : r.diff < 0 ? 'red' : ''}">${r.diff > 0 ? '+' : ''}${r.diff}</td></tr>`).join('')}</table></div>
    <div class="card" style="margin-top:10px"><h3 style="margin-top:0">Orders where the result changed (${changed.length})</h3>
      ${changed.length ? `<div class="scroll"><table><tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size</th><th>Ceiling</th><th>${esc(x.name)} bid</th><th>${esc(y.name)} bid</th><th>X outcome</th><th>Y outcome</th></tr>
      ${changed.map((c) => `<tr><td>${esc(c.opp)}</td><td>${c.seed}</td><td>${c.leg}</td><td>#${c.n}</td><td>${c.size}</td><td>${c.ceiling}</td><td>${c.bidX === null ? 'pass' : c.bidX}</td><td>${c.bidY === null ? 'pass' : c.bidY}</td><td>${c.x}</td><td>${c.y}</td></tr>`).join('')}</table></div>`
      : '<p class="mut">No order changed outcome between the two versions on these seeds.</p>'}</div>`;
}
$('runCmp').addEventListener('click', runCompare);

// ---------- Developer: export / import ----------
$('exportLog').addEventListener('click', () => {
  if (!arena.log) return;
  $('logBox').value = JSON.stringify(arena.log, null, 2);
  $('logMsg').textContent = `Exported the Arena duel (seed ${arena.log.seed}, hash #${arena.log.hash}).`;
  const blob = new Blob([$('logBox').value], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-duel-seed-${arena.log.seed}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
$('copyLog').addEventListener('click', async () => {
  if (!$('logBox').value) $('exportLog').click();
  try { await navigator.clipboard.writeText($('logBox').value); $('logMsg').textContent = 'Copied to clipboard.'; }
  catch { $('logMsg').textContent = 'Copy failed — select the text manually.'; }
});
$('importLog').addEventListener('click', () => {
  try {
    const log = JSON.parse($('logBox').value);
    if (typeof log.seed !== 'number' || !Array.isArray(log.legs) || log.legs.length !== 2) throw new Error('not a BotArena duel log');
    const botA = getBot(log.botA), botB = getBot(log.botB);
    if (!botA || !botB) throw new Error('log names a bot this build does not know');
    // Re-verify determinism: replaying the same seed + bots must give the same hash.
    const check = playDuel(log.seed, botA, botB);
    $('replayBotA').value = log.botA; $('replayBotB').value = log.botB; $('replaySeed').value = log.seed;
    openReplay(log, 0);
    showTab('replay');
    $('logMsg').textContent = check.hash === log.hash
      ? `Imported duel seed ${log.seed} — hash #${log.hash} matches a fresh replay. Deterministic ✓`
      : `Imported duel seed ${log.seed}, but its hash #${log.hash} differs from a fresh replay (#${check.hash}).`;
  } catch (e) {
    $('logMsg').textContent = 'Import failed: ' + e.message;
  }
});

// ---------- screenshot staging (?shot=1..4) ----------
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  document.body.classList.add('shot');
  if (shot === '1') { showTab('arena'); newArenaDuel(42, 'sprint', 'marge'); arena.step = 14; renderArena(); }
  if (shot === '2') { showTab('replay'); openReplay(playDuel(42, getBot('sprint'), getBot('marge')), 12); }
  if (shot === '3') { showTab('board'); runBoard(); }
  if (shot === '4') { showTab('compare'); runCompare(); }
}

// Test hook: live state for automated checks (not part of the UI).
window.__botarena = {
  state: () => ({ arenaStep: arena.step, arenaLog: arena.log, replayStep: replay.step, replayLog: replay.log }),
  playDuel, roundRobin,
};
