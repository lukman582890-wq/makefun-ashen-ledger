'use strict';
/* ============================================================================
   ASHEN LEDGER — an original roguelike deckbuilder.
   One static page, zero dependencies, zero network requests.
   Every run is seeded: the same seed always deals the same tower, map,
   enemies, rewards and shop, so a run can be shared and replayed exactly.
   ============================================================================ */

/* ------------------------------------------------------------- seeded RNG */
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function makeRng(seedStr) {
  let a = hashSeed(seedStr) || 1;
  const next = () => { // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    shuffle(arr) {
      const a2 = arr.slice();
      for (let i = a2.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a2[i], a2[j]] = [a2[j], a2[i]];
      }
      return a2;
    },
    weighted(pairs) { // [[value, weight], ...]
      let total = 0; for (const [, w] of pairs) total += w;
      let roll = next() * total;
      for (const [v, w] of pairs) { roll -= w; if (roll <= 0) return v; }
      return pairs[pairs.length - 1][0];
    },
  };
}
const SEED_WORDS = ['EMBER', 'ASHEN', 'CINDER', 'LEDGER', 'PYRE', 'SMOKE', 'FLINT', 'CHAR', 'SOOT', 'BRAND'];
function randomSeed() {
  const r = Math.random;
  return SEED_WORDS[Math.floor(r() * SEED_WORDS.length)] + '-' + Math.floor(r() * 9000 + 1000);
}

/* ------------------------------------------------------------------ cards
   fx keys: dmg (per hit), hits, aoe, block, draw, energy, poison, vuln,
   weak, str, heal, gold, exhaust (self), thorns, retainBlock, maxHp.
   `up` overrides fields when the card is upgraded (+).                     */
const CARDS = {
  // starter
  strike:    { name: 'Strike', cost: 1, type: 'attack', rar: 'starter', art: '🗡', fx: { dmg: 6 }, up: { dmg: 9 } },
  defend:    { name: 'Defend', cost: 1, type: 'skill', rar: 'starter', art: '🛡', fx: { block: 5 }, up: { block: 8 } },
  bash:      { name: 'Ledger Bash', cost: 2, type: 'attack', rar: 'starter', art: '📕', fx: { dmg: 8, vuln: 2 }, up: { dmg: 11, vuln: 3 } },
  // common attacks
  jab:       { name: 'Cinder Jab', cost: 0, type: 'attack', rar: 'common', art: '✦', fx: { dmg: 4 }, up: { dmg: 6 } },
  cleave:    { name: 'Ash Cleave', cost: 1, type: 'attack', rar: 'common', art: '🪓', fx: { dmg: 5, aoe: 1 }, up: { dmg: 8 } },
  twin:      { name: 'Twin Brands', cost: 1, type: 'attack', rar: 'common', art: '🔥', fx: { dmg: 4, hits: 2 }, up: { dmg: 5 } },
  poisonTip: { name: 'Sooted Dart', cost: 1, type: 'attack', rar: 'common', art: '🎯', fx: { dmg: 3, poison: 3 }, up: { dmg: 5, poison: 4 } },
  lunge:     { name: 'Ember Lunge', cost: 1, type: 'attack', rar: 'common', art: '➶', fx: { dmg: 7, weak: 1 }, up: { dmg: 10, weak: 2 } },
  pommel:    { name: 'Pommel Note', cost: 1, type: 'attack', rar: 'common', art: '✎', fx: { dmg: 5, draw: 1 }, up: { dmg: 7, draw: 2 } },
  // common skills
  brace:     { name: 'Brace', cost: 1, type: 'skill', rar: 'common', art: '🧱', fx: { block: 7 }, up: { block: 10 } },
  shrug:     { name: 'Shrug It Off', cost: 1, type: 'skill', rar: 'common', art: '🍃', fx: { block: 5, draw: 1 }, up: { block: 7, draw: 1 } },
  venom:     { name: 'Venom Vial', cost: 1, type: 'skill', rar: 'common', art: '🧪', fx: { poison: 5 }, up: { poison: 7 } },
  trip:      { name: 'Tripwire', cost: 0, type: 'skill', rar: 'common', art: '🪢', fx: { weak: 2, vuln: 1 }, up: { weak: 3, vuln: 2 } },
  secondWind:{ name: 'Second Wind', cost: 1, type: 'skill', rar: 'common', art: '🌬', fx: { heal: 4, exhaust: 1 }, up: { heal: 7 } },
  // uncommon
  heavy:     { name: 'Falling Beam', cost: 2, type: 'attack', rar: 'uncommon', art: '🪵', fx: { dmg: 14 }, up: { dmg: 19 } },
  flurry:    { name: 'Flurry of Pages', cost: 1, type: 'attack', rar: 'uncommon', art: '📄', fx: { dmg: 2, hits: 4 }, up: { dmg: 3 } },
  siphon:    { name: 'Siphon Ink', cost: 1, type: 'attack', rar: 'uncommon', art: '🖋', fx: { dmg: 6, heal: 3 }, up: { dmg: 8, heal: 5 } },
  wall:      { name: 'Ledger Wall', cost: 2, type: 'skill', rar: 'uncommon', art: '🏰', fx: { block: 14 }, up: { block: 19 } },
  adrenaline:{ name: 'Adrenaline', cost: 0, type: 'skill', rar: 'uncommon', art: '⚡', fx: { energy: 1, draw: 1, exhaust: 1 }, up: { energy: 1, draw: 2 } },
  catalyst:  { name: 'Catalyst', cost: 1, type: 'skill', rar: 'uncommon', art: '⚗', fx: { poisonMult: 2, exhaust: 1 }, up: { poisonMult: 3 } },
  inflame:   { name: 'Inflame', cost: 1, type: 'power', rar: 'uncommon', art: '🌋', fx: { str: 2 }, up: { str: 3 } },
  barricade: { name: 'Barricade', cost: 2, type: 'power', rar: 'uncommon', art: '🚧', fx: { retainBlock: 1 }, up: { cost: 1 } },
  thorncoat: { name: 'Thorncoat', cost: 1, type: 'power', rar: 'uncommon', art: '🌵', fx: { thorns: 3 }, up: { thorns: 5 } },
  footwork:  { name: 'Footwork', cost: 1, type: 'power', rar: 'uncommon', art: '👣', fx: { dex: 2 }, up: { dex: 3 } },
  acrobatics:{ name: 'Acrobatics', cost: 1, type: 'skill', rar: 'uncommon', art: '🤸', fx: { draw: 3 }, up: { draw: 4 } },
  uppercut:  { name: 'Uppercut', cost: 2, type: 'attack', rar: 'uncommon', art: '🥊', fx: { dmg: 11, weak: 1, vuln: 1 }, up: { dmg: 14, weak: 2, vuln: 2 } },
  // rare
  immolate:  { name: 'Immolate', cost: 2, type: 'attack', rar: 'rare', art: '☄', fx: { dmg: 16, aoe: 1 }, up: { dmg: 22 } },
  bludgeon:  { name: 'Final Entry', cost: 3, type: 'attack', rar: 'rare', art: '⚖', fx: { dmg: 28 }, up: { dmg: 36 } },
  offering:  { name: 'Blood Offering', cost: 0, type: 'skill', rar: 'rare', art: '🩸', fx: { selfDmg: 5, energy: 2, draw: 3, exhaust: 1 }, up: { selfDmg: 4, energy: 2, draw: 4 } },
  demonForm: { name: 'Demon Ledger', cost: 3, type: 'power', rar: 'rare', art: '😈', fx: { strPerTurn: 2 }, up: { strPerTurn: 3 } },
  impervious:{ name: 'Impervious', cost: 2, type: 'skill', rar: 'rare', art: '💎', fx: { block: 24, exhaust: 1 }, up: { block: 32 } },
  corpse:    { name: 'Corpse Burst', cost: 2, type: 'attack', rar: 'rare', art: '💥', fx: { poisonBurst: 1, exhaust: 1 }, up: { cost: 1 } },
  reaper:    { name: 'Reaper’s Audit', cost: 2, type: 'attack', rar: 'rare', art: '🌙', fx: { dmg: 6, aoe: 1, healPerHit: 2, exhaust: 1 }, up: { dmg: 8, healPerHit: 3 } },
  vault:     { name: 'Vault of Ash', cost: 1, type: 'skill', rar: 'rare', art: '🔐', fx: { gold: 35, exhaust: 1 }, up: { gold: 55 } },
  // curse / status (never offered as rewards)
  regret:    { name: 'Regret', cost: 99, type: 'skill', rar: 'curse', art: '🕯', fx: {}, unplayable: 1 },
};
const REWARD_POOL = Object.keys(CARDS).filter((id) => ['common', 'uncommon', 'rare'].includes(CARDS[id].rar));

function cardFx(inst) {
  const base = CARDS[inst.id];
  const fx = Object.assign({}, base.fx);
  let cost = base.cost;
  if (inst.up) {
    for (const [k, v] of Object.entries(base.up || {})) {
      if (k === 'cost') cost = v; else fx[k] = v;
    }
  }
  return { base, fx, cost };
}
function cardText(inst) {
  const { fx } = cardFx(inst);
  const parts = [];
  if (fx.dmg) parts.push(`Deal <b>${fx.dmg}</b> damage${fx.hits ? ` <b>${fx.hits}</b> times` : ''}${fx.aoe ? ' to <b>ALL</b> enemies' : ''}.`);
  if (fx.poisonBurst) parts.push('Deal damage equal to <b>twice</b> the target’s Poison to <b>ALL</b> enemies.');
  if (fx.block) parts.push(`Gain <b>${fx.block}</b> Block.`);
  if (fx.poison) parts.push(`Apply <b>${fx.poison}</b> Poison.`);
  if (fx.poisonMult) parts.push(`<b>Multiply</b> the target’s Poison by <b>${fx.poisonMult}</b>.`);
  if (fx.vuln) parts.push(`Apply <b>${fx.vuln}</b> Vulnerable.`);
  if (fx.weak) parts.push(`Apply <b>${fx.weak}</b> Weak.`);
  if (fx.str) parts.push(`Gain <b>${fx.str}</b> Strength.`);
  if (fx.dex) parts.push(`Gain <b>${fx.dex}</b> Dexterity.`);
  if (fx.thorns) parts.push(`Gain <b>${fx.thorns}</b> Thorns.`);
  if (fx.retainBlock) parts.push('Block is <b>not removed</b> at the start of your turn.');
  if (fx.strPerTurn) parts.push(`At the start of your turn, gain <b>${fx.strPerTurn}</b> Strength.`);
  if (fx.energy) parts.push(`Gain <b>${fx.energy}</b> Energy.`);
  if (fx.draw) parts.push(`Draw <b>${fx.draw}</b> card${fx.draw > 1 ? 's' : ''}.`);
  if (fx.heal) parts.push(`Heal <b>${fx.heal}</b> HP.`);
  if (fx.healPerHit) parts.push(`Heal <b>${fx.healPerHit}</b> HP per enemy hit.`);
  if (fx.gold) parts.push(`Gain <b>${fx.gold}</b> Gold.`);
  if (fx.selfDmg) parts.push(`Lose <b>${fx.selfDmg}</b> HP.`);
  if (CARDS[inst.id].unplayable) parts.push('Unplayable. At the end of your turn, lose <b>1</b> HP per card in hand.');
  if (fx.exhaust) parts.push('<i>Exhaust.</i>');
  return parts.join(' ');
}
function needsTarget(inst) {
  const { fx } = cardFx(inst);
  return !fx.aoe && !!(fx.dmg || fx.poison || fx.poisonMult || fx.poisonBurst || fx.vuln || fx.weak);
}

/* ---------------------------------------------------------------- enemies
   moves: atk n (x hits), block, buffStr, debuff (weak/vuln on hero),
   poisonHero, heal. Pattern cycles; `wild` picks randomly instead.      */
const ENEMIES = {
  imp:      { name: 'Cinder Imp', art: '👺', hp: [26, 32], moves: [{ atk: 6 }, { atk: 4, hits: 2 }, { buffStr: 2 }] },
  cultist:  { name: 'Ash Cultist', art: '🧙', hp: [40, 48], moves: [{ buffStr: 3 }, { atk: 7 }, { atk: 7 }] },
  jaw:      { name: 'Ledger Jaw', art: '🦷', hp: [38, 46], moves: [{ atk: 9 }, { block: 8, buffStr: 1 }, { atk: 6, hits: 2 }] },
  slime:    { name: 'Soot Slime', art: '🟢', hp: [30, 38], moves: [{ debuff: 'weak' }, { atk: 8 }, { atk: 5, debuff: 'vuln' }] },
  wraith:   { name: 'Margin Wraith', art: '👻', hp: [34, 42], moves: [{ atk: 5, hits: 3 }, { debuff: 'vuln' }, { atk: 11 }] },
  golem:    { name: 'Index Golem', art: '🗿', hp: [52, 62], moves: [{ block: 12 }, { atk: 13 }, { atk: 8, block: 6 }] },
  serpent:  { name: 'Ink Serpent', art: '🐍', hp: [44, 54], moves: [{ poisonHero: 3 }, { atk: 9 }, { atk: 6, poisonHero: 2 }] },
  knight:   { name: 'Charred Knight', art: '♞', hp: [56, 68], moves: [{ atk: 12 }, { block: 10, buffStr: 2 }, { atk: 7, hits: 2 }] },
  // elites
  sentinel: { name: 'Vault Sentinel', art: '🛡', hp: [96, 110], elite: 1, moves: [{ block: 14, buffStr: 2 }, { atk: 15 }, { atk: 8, hits: 2 }] },
  pyre:     { name: 'Pyre Herald', art: '🔥', hp: [88, 102], elite: 1, moves: [{ buffStr: 3 }, { atk: 6, hits: 3 }, { atk: 16 }] },
  collector:{ name: 'Debt Collector', art: '🎩', hp: [92, 106], elite: 1, moves: [{ atk: 10, debuff: 'weak' }, { atk: 14 }, { heal: 12, block: 8 }] },
  // boss
  auditor:  { name: 'THE AUDITOR', art: '👁', hp: [195, 195], boss: 1, moves: [{ atk: 12, hits: 2 }, { buffStr: 3, block: 12 }, { atk: 22 }, { debuff: 'vuln', atk: 9 }] },
};
const NORMAL_POOL = ['imp', 'cultist', 'jaw', 'slime', 'wraith', 'golem', 'serpent', 'knight'];
const ELITE_POOL = ['sentinel', 'pyre', 'collector'];

const RELICS = {
  emberHeart: { name: 'Ember Heart', art: '❤', text: 'At the start of combat, gain 8 Block.' },
  whetstone:  { name: 'Whetstone', art: '🪨', text: 'At the start of combat, gain 1 Strength.' },
  lantern:    { name: 'Paper Lantern', art: '🏮', text: 'Gain 1 extra Energy on your first turn of combat.' },
  quill:      { name: 'Swift Quill', art: '🪶', text: 'Draw 1 extra card on your first turn of combat.' },
  coinpurse:  { name: 'Bottomless Purse', art: '👛', text: 'Gain 25% more Gold from combat.' },
  bloodvial:  { name: 'Blood Vial', art: '🩸', text: 'Heal 3 HP after each combat.' },
  thornband:  { name: 'Thorn Band', art: '🌿', text: 'Gain 2 Thorns in every combat.' },
  anchor:     { name: 'Ledger Anchor', art: '⚓', text: 'Start each combat with 10 Block, and Block decays by half instead of vanishing.' },
  prayerBeads:{ name: 'Prayer Beads', art: '📿', text: 'Potions are twice as strong.' },
  abacus:     { name: 'Golden Abacus', art: '🧮', text: 'Shop prices are 20% lower.' },
  phoenix:    { name: 'Phoenix Feather', art: '🪶', text: 'The first time you would die, revive at 30% HP instead.' },
  hourglass:  { name: 'Ash Hourglass', art: '⏳', text: 'Every 3rd turn, gain 1 extra Energy.' },
};
const POTIONS = {
  fire:   { name: 'Fire Potion', art: '🔥', text: 'Deal 20 damage to a random enemy.' },
  block:  { name: 'Block Potion', art: '🧱', text: 'Gain 12 Block.' },
  energy: { name: 'Energy Potion', art: '⚡', text: 'Gain 2 Energy.' },
  heal:   { name: 'Regen Potion', art: '💚', text: 'Heal 15 HP.' },
  poison: { name: 'Poison Potion', art: '🧪', text: 'Apply 8 Poison to a random enemy.' },
  str:    { name: 'Strength Potion', art: '💪', text: 'Gain 2 Strength this combat.' },
};

/* ------------------------------------------------------------------- state */
const $ = (sel) => document.querySelector(sel);
const stage = () => $('#stage');
let uid = 1;
const inst = (id, up) => ({ uid: uid++, id, up: !!up });

let S = null; // run state
function newRun(seed) {
  const rng = makeRng(seed);
  const deck = [];
  for (let i = 0; i < 5; i++) deck.push(inst('strike'));
  for (let i = 0; i < 4; i++) deck.push(inst('defend'));
  deck.push(inst('bash'));
  S = {
    seed, rng, screen: 'map', floor: -1, nodeId: null,
    hp: 78, maxHp: 78, gold: 99, deck, relics: [], potions: [null, null, null],
    map: genMap(rng), combat: null, pending: null, phoenixUsed: false,
    stats: { kills: 0, cardsPlayed: 0, goldEarned: 0, dmgDealt: 0, dmgTaken: 0, floors: 0, started: Date.now() },
    log: [],
  };
  return S;
}

/* --------------------------------------------------------------------- map
   15 floors of 3–4 nodes, then the boss. Edges only to the next floor,
   each node linked to the 1–2 nearest lanes above it.                    */
const NODE_KINDS = {
  battle: { art: '⚔', label: 'Battle' }, elite: { art: '💀', label: 'Elite' },
  rest: { art: '🔥', label: 'Rest' }, shop: { art: '🛒', label: 'Shop' },
  event: { art: '❓', label: 'Event' }, treasure: { art: '🎁', label: 'Treasure' },
  boss: { art: '👁', label: 'THE AUDITOR' },
};
function genMap(rng) {
  const floors = [];
  for (let f = 0; f < 15; f++) {
    const count = f === 0 ? 3 : rng.int(3, 4);
    const nodes = [];
    for (let i = 0; i < count; i++) {
      let kind;
      if (f === 0) kind = 'battle';
      else if (f === 7) kind = 'treasure';
      else if (f === 13) kind = 'rest';
      else if (f < 4) kind = rng.weighted([['battle', 62], ['event', 22], ['shop', 8], ['rest', 8]]);
      else kind = rng.weighted([['battle', 46], ['elite', 16], ['event', 16], ['rest', 12], ['shop', 10]]);
      nodes.push({ id: `f${f}n${i}`, floor: f, lane: count === 1 ? 0.5 : i / (count - 1), kind, next: [], done: false });
    }
    floors.push(nodes);
  }
  floors.push([{ id: 'boss', floor: 15, lane: 0.5, kind: 'boss', next: [], done: false }]);
  for (let f = 0; f < floors.length - 1; f++) {
    for (const node of floors[f]) {
      const above = floors[f + 1].slice().sort((a, b) => Math.abs(a.lane - node.lane) - Math.abs(b.lane - node.lane));
      node.next.push(above[0].id);
      if (above[1] && rng.chance(0.55)) node.next.push(above[1].id);
    }
    // guarantee every node above is reachable from somewhere below
    for (const up of floors[f + 1]) {
      if (!floors[f].some((n) => n.next.includes(up.id))) {
        const nearest = floors[f].slice().sort((a, b) => Math.abs(a.lane - up.lane) - Math.abs(b.lane - up.lane))[0];
        nearest.next.push(up.id);
      }
    }
  }
  return floors;
}
const allNodes = () => S.map.flat();
const nodeById = (id) => allNodes().find((n) => n.id === id);
function openNodes() {
  if (!S.nodeId) return S.map[0];
  const cur = nodeById(S.nodeId);
  return cur.next.map(nodeById).filter((n) => n && !n.done);
}

/* ------------------------------------------------------------------ combat */
function scaleHp(base, floor, def) {
  if (def && def.boss) return base; // the Auditor is tuned flat, not scaled
  return Math.round(base * (1 + Math.max(0, floor - 1) * 0.028));
}
function spawnEnemy(id) {
  const def = ENEMIES[id];
  const hp = scaleHp(S.rng.int(def.hp[0], def.hp[1]), S.floor, def);
  return {
    uid: uid++, id, def, name: def.name, art: def.art, hp, maxHp: hp, block: 0,
    poison: 0, vuln: 0, weak: 0, str: 0, moveIdx: S.rng.int(0, def.moves.length - 1),
    intent: null, dead: false, hitFlash: false,
  };
}
function encounterFor(kind) {
  const f = S.floor;
  if (kind === 'boss') return ['auditor'];
  if (kind === 'elite') return [S.rng.pick(ELITE_POOL)];
  // Enemy tiers unlock as the deck grows: no knights on floor 3.
  const early = ['imp', 'cultist', 'jaw', 'slime'];
  const mid = early.concat(['wraith', 'serpent']);
  if (f <= 1) return [S.rng.pick(early)];
  if (f <= 3) return S.rng.chance(0.3) ? [S.rng.pick(early), S.rng.pick(early)] : [S.rng.pick(mid)];
  if (f <= 6) return S.rng.chance(0.45) ? [S.rng.pick(mid), S.rng.pick(early)] : [S.rng.pick(mid.concat(['golem']))];
  const n = S.rng.weighted([[1, 40], [2, 48], [3, 12]]);
  return Array.from({ length: n }, () => S.rng.pick(NORMAL_POOL));
}
function hasRelic(id) { return S.relics.includes(id); }

function startCombat(kind) {
  const foes = encounterFor(kind).map(spawnEnemy);
  const C = {
    kind, foes, turn: 0, energy: 3, maxEnergy: 3,
    drawPile: S.rng.shuffle(S.deck.slice()), hand: [], discard: [], exhausted: [],
    heroBlock: 0, heroStr: 0, heroDex: 0, heroThorns: 0, retainBlock: false,
    strPerTurn: 0, heroWeak: 0, heroVuln: 0, heroPoison: 0,
    selected: null, over: false, busy: false,
  };
  S.combat = C;
  S.screen = 'combat';
  if (hasRelic('emberHeart')) C.heroBlock += 8;
  if (hasRelic('anchor')) C.heroBlock += 10;
  if (hasRelic('whetstone')) C.heroStr += 1;
  if (hasRelic('thornband')) C.heroThorns += 2;
  log(`<b>${foes.map((f) => f.name).join(' + ')}</b> ${foes.length > 1 ? 'block' : 'blocks'} the stair.`);
  beginHeroTurn(true);
  render();
}
function drawCards(n) {
  const C = S.combat;
  for (let i = 0; i < n; i++) {
    if (C.hand.length >= 10) { log('Hand is full — a card burns away.'); break; }
    if (!C.drawPile.length) {
      if (!C.discard.length) break;
      C.drawPile = S.rng.shuffle(C.discard);
      C.discard = [];
      log('Discard pile shuffled back into the draw pile.');
    }
    C.hand.push(C.drawPile.pop());
  }
}
function beginHeroTurn(first) {
  const C = S.combat;
  C.turn++;
  C.energy = C.maxEnergy;
  if (first && hasRelic('lantern')) C.energy += 1;
  if (C.turn % 3 === 0 && hasRelic('hourglass')) C.energy += 1;
  if (!first) {
    if (C.retainBlock) { /* keep all */ }
    else if (hasRelic('anchor')) C.heroBlock = Math.floor(C.heroBlock / 2);
    else C.heroBlock = 0;
  }
  if (C.strPerTurn) C.heroStr += C.strPerTurn;
  if (C.heroPoison > 0) {
    hurtHero(C.heroPoison, 'Poison');
    C.heroPoison = Math.max(0, C.heroPoison - 1);
    if (checkDeath()) return;
  }
  let draw = 5;
  if (first && hasRelic('quill')) draw += 1;
  drawCards(draw);
  for (const foe of C.foes) if (!foe.dead) foe.intent = foe.def.moves[foe.moveIdx % foe.def.moves.length];
  C.selected = null;
}
function intentText(foe) {
  const m = foe.intent || {};
  const bits = [];
  if (m.atk) {
    let per = m.atk + foe.str;
    if (foe.weak > 0) per = Math.floor(per * 0.75);
    bits.push(`⚔ ${per}${m.hits ? '×' + m.hits : ''}`);
  }
  if (m.block) bits.push(`🛡 ${m.block}`);
  if (m.buffStr) bits.push(`💪 +${m.buffStr} Str`);
  if (m.debuff) bits.push(m.debuff === 'weak' ? '🌀 Weak' : '🎯 Vulnerable');
  if (m.poisonHero) bits.push(`🧪 ${m.poisonHero} Poison`);
  if (m.heal) bits.push(`💚 Heal ${m.heal}`);
  return bits.join(' · ') || '…';
}
function intentClass(foe) {
  const m = foe.intent || {};
  if (m.atk) return 'atk';
  if (m.debuff || m.poisonHero) return 'debuff';
  if (m.block || m.heal) return 'def';
  return 'buff';
}

function damageFoe(foe, raw, source) {
  if (foe.dead) return 0;
  let amount = raw;
  if (foe.vuln > 0) amount = Math.floor(amount * 1.5);
  const blocked = Math.min(foe.block, amount);
  foe.block -= blocked;
  const dealt = amount - blocked;
  foe.hp -= dealt;
  S.stats.dmgDealt += dealt;
  foe.hitFlash = true;
  floatNum(foe, dealt > 0 ? `-${dealt}` : 'Blocked', dealt > 0 ? '' : 'block');
  log(`${source} hits <b>${foe.name}</b> for <span class="dmg">${dealt}</span>${blocked ? ` (${blocked} blocked)` : ''}.`);
  if (foe.hp <= 0 && !foe.dead) {
    foe.dead = true; foe.hp = 0; S.stats.kills++;
    log(`<b>${foe.name}</b> crumbles to ash.`);
    sfx('kill');
  }
  return dealt;
}
function hurtHero(raw, source) {
  const C = S.combat;
  let amount = raw;
  if (C && C.heroVuln > 0 && source !== 'Poison') amount = Math.floor(amount * 1.5);
  let blocked = 0;
  if (C && source !== 'Poison' && source !== 'Blood Offering') {
    blocked = Math.min(C.heroBlock, amount);
    C.heroBlock -= blocked;
  }
  const dealt = amount - blocked;
  S.hp -= dealt;
  S.stats.dmgTaken += dealt;
  if (dealt > 0) floatNum('hero', `-${dealt}`, '');
  log(`${source} deals <span class="dmg">${dealt}</span> to you${blocked ? ` (${blocked} blocked)` : ''}.`);
  if (dealt > 0) sfx('hurt');
  return dealt;
}
function healHero(n) {
  const before = S.hp;
  S.hp = Math.min(S.maxHp, S.hp + n);
  if (S.hp > before) { floatNum('hero', `+${S.hp - before}`, 'heal'); log(`You heal <span class="heal">${S.hp - before}</span> HP.`); }
}
function checkDeath() {
  if (S.hp > 0) return false;
  if (hasRelic('phoenix') && !S.phoenixUsed) {
    S.phoenixUsed = true;
    S.hp = Math.max(1, Math.floor(S.maxHp * 0.3));
    log('<b>The Phoenix Feather burns!</b> You rise from the ash.');
    toast('🪶 Phoenix Feather — you refuse to die.');
    sfx('relic');
    return false;
  }
  S.hp = 0;
  S.screen = 'dead';
  saveBest();
  render();
  return true;
}

function playCard(handIdx, targetUid) {
  const C = S.combat;
  if (!C || C.over || C.busy) return;
  const card = C.hand[handIdx];
  if (!card) return;
  const { base, fx, cost } = cardFx(card);
  if (base.unplayable) { toast('That card cannot be played.'); return; }
  if (cost > C.energy) { toast('Not enough Energy.'); sfx('deny'); return; }
  const alive = C.foes.filter((f) => !f.dead);
  let targets = [];
  if (fx.aoe) targets = alive;
  else if (needsTarget(card)) {
    const t = alive.find((f) => f.uid === targetUid) || (alive.length === 1 ? alive[0] : null);
    if (!t) { C.selected = handIdx; render(); return; } // wait for a target click
    targets = [t];
  }
  C.energy -= cost;
  C.hand.splice(handIdx, 1);
  C.selected = null;
  S.stats.cardsPlayed++;
  log(`You play <b>${base.name}${card.up ? '+' : ''}</b>.`);
  sfx(base.type === 'attack' ? 'slash' : base.type === 'power' ? 'power' : 'card');

  if (fx.selfDmg) hurtHero(fx.selfDmg, base.name);
  if (fx.dmg) {
    for (const foe of targets) {
      for (let h = 0; h < (fx.hits || 1); h++) {
        let per = fx.dmg + C.heroStr;
        if (C.heroWeak > 0) per = Math.floor(per * 0.75);
        damageFoe(foe, Math.max(0, per), base.name);
        if (fx.healPerHit) healHero(fx.healPerHit);
        if (foe.dead) break;
      }
    }
  }
  if (fx.poisonBurst && targets[0]) {
    const burst = targets[0].poison * 2;
    for (const foe of alive) damageFoe(foe, burst, base.name);
  }
  for (const foe of targets) {
    if (foe.dead) continue;
    if (fx.poison) { foe.poison += fx.poison; log(`<b>${foe.name}</b> gains ${fx.poison} Poison.`); }
    if (fx.poisonMult) { foe.poison *= fx.poisonMult; log(`<b>${foe.name}</b>’s Poison multiplies to ${foe.poison}.`); }
    if (fx.vuln) foe.vuln += fx.vuln;
    if (fx.weak) foe.weak += fx.weak;
  }
  if (fx.block) { const b = fx.block + C.heroDex; C.heroBlock += b; floatNum('hero', `+${b} 🛡`, 'block'); }
  if (fx.str) C.heroStr += fx.str;
  if (fx.dex) C.heroDex += fx.dex;
  if (fx.thorns) C.heroThorns += fx.thorns;
  if (fx.retainBlock) C.retainBlock = true;
  if (fx.strPerTurn) C.strPerTurn += fx.strPerTurn;
  if (fx.energy) C.energy += fx.energy;
  if (fx.draw) drawCards(fx.draw);
  if (fx.heal) healHero(fx.heal);
  if (fx.gold) { S.gold += fx.gold; S.stats.goldEarned += fx.gold; floatNum('hero', `+${fx.gold}g`, 'gold'); }

  if (base.type === 'power' || fx.exhaust) C.exhausted.push(card);
  else C.discard.push(card);

  if (checkDeath()) return;
  if (C.foes.every((f) => f.dead)) return winCombat();
  render();
}

function endTurn() {
  const C = S.combat;
  if (!C || C.over || C.busy) return;
  C.busy = true;
  // Regret-style curses bite for every card left in hand.
  const curses = C.hand.filter((c) => CARDS[c.id].unplayable).length;
  if (curses) hurtHero(curses * C.hand.length, 'Regret');
  C.discard.push(...C.hand);
  C.hand = [];
  C.selected = null;
  if (checkDeath()) return;
  render();
  // Enemy phase, one foe at a time so intents read clearly.
  const queue = C.foes.filter((f) => !f.dead);
  let i = 0;
  const step = () => {
    if (S.screen !== 'combat') return;
    if (i >= queue.length) {
      for (const foe of C.foes) { foe.vuln = Math.max(0, foe.vuln - 1); foe.weak = Math.max(0, foe.weak - 1); }
      C.heroWeak = Math.max(0, C.heroWeak - 1);
      C.heroVuln = Math.max(0, C.heroVuln - 1);
      C.busy = false;
      beginHeroTurn(false);
      if (S.screen === 'combat') render();
      return;
    }
    const foe = queue[i++];
    if (foe.dead) return step();
    // Poison ticks before the foe acts.
    if (foe.poison > 0) {
      damageFoe(foe, foe.poison, 'Poison');
      foe.poison = Math.max(0, foe.poison - 1);
      if (C.foes.every((f) => f.dead)) { C.busy = false; return winCombat(); }
      if (foe.dead) { render(); return setTimeout(step, 420); }
    }
    foe.block = 0;
    const m = foe.intent || {};
    if (m.block) foe.block += m.block;
    if (m.buffStr) { foe.str += m.buffStr; log(`<b>${foe.name}</b> gains ${m.buffStr} Strength.`); }
    if (m.heal) { foe.hp = Math.min(foe.maxHp, foe.hp + m.heal); log(`<b>${foe.name}</b> heals ${m.heal}.`); }
    if (m.debuff === 'weak') { C.heroWeak += 2; log(`<b>${foe.name}</b> Weakens you.`); }
    if (m.debuff === 'vuln') { C.heroVuln += 2; log(`<b>${foe.name}</b> makes you Vulnerable.`); }
    if (m.poisonHero) { C.heroPoison += m.poisonHero; log(`<b>${foe.name}</b> poisons you (${m.poisonHero}).`); }
    if (m.atk) {
      for (let h = 0; h < (m.hits || 1); h++) {
        let per = m.atk + foe.str;
        if (foe.weak > 0) per = Math.floor(per * 0.75);
        hurtHero(Math.max(0, per), foe.name);
        if (C.heroThorns > 0 && !foe.dead) damageFoe(foe, C.heroThorns, 'Thorns');
        if (checkDeath()) return;
      }
    }
    foe.moveIdx++;
    if (C.foes.every((f) => f.dead)) { C.busy = false; return winCombat(); }
    render();
    setTimeout(step, 560);
  };
  setTimeout(step, 380);
}

function winCombat() {
  const C = S.combat;
  C.over = true;
  const kind = C.kind;
  let gold = kind === 'boss' ? 0 : kind === 'elite' ? S.rng.int(55, 80) : S.rng.int(16, 32);
  if (hasRelic('coinpurse')) gold = Math.round(gold * 1.25);
  S.gold += gold;
  S.stats.goldEarned += gold;
  if (hasRelic('bloodvial')) healHero(3);
  sfx('victory');
  if (kind === 'boss') { S.screen = 'victory'; saveBest(true); render(); return; }
  const reward = { gold, cards: rollCardRewards(kind === 'elite'), relic: null, potion: null };
  if (kind === 'elite') reward.relic = rollRelic();
  if (S.rng.chance(0.38)) reward.potion = S.rng.pick(Object.keys(POTIONS));
  S.pending = reward;
  S.screen = 'reward';
  render();
}
function rollCardRewards(elite) {
  const picks = [];
  const used = new Set();
  for (let i = 0; i < 3; i++) {
    const rar = elite
      ? S.rng.weighted([['uncommon', 55], ['rare', 45]])
      : S.rng.weighted([['common', 62], ['uncommon', 30], ['rare', 8]]);
    let pool = REWARD_POOL.filter((id) => CARDS[id].rar === rar && !used.has(id));
    if (!pool.length) pool = REWARD_POOL.filter((id) => !used.has(id));
    const id = S.rng.pick(pool);
    used.add(id);
    picks.push(inst(id, S.rng.chance(0.12)));
  }
  return picks;
}
function rollRelic() {
  const left = Object.keys(RELICS).filter((id) => !S.relics.includes(id));
  return left.length ? S.rng.pick(left) : null;
}
function gainRelic(id) {
  if (!id || S.relics.includes(id)) return;
  S.relics.push(id);
  toast(`${RELICS[id].art} Relic gained: ${RELICS[id].name}`);
  sfx('relic');
}
function gainPotion(id) {
  const slot = S.potions.indexOf(null);
  if (slot < 0) { toast('Potion slots full — left behind.'); return false; }
  S.potions[slot] = id;
  toast(`${POTIONS[id].art} ${POTIONS[id].name} added.`);
  return true;
}
function usePotion(slot) {
  const id = S.potions[slot];
  if (!id || S.screen !== 'combat' || !S.combat || S.combat.busy) return;
  const mult = hasRelic('prayerBeads') ? 2 : 1;
  const C = S.combat;
  const alive = C.foes.filter((f) => !f.dead);
  S.potions[slot] = null;
  log(`You drink <b>${POTIONS[id].name}</b>.`);
  sfx('potion');
  if (id === 'fire' && alive.length) damageFoe(S.rng.pick(alive), 20 * mult, 'Fire Potion');
  if (id === 'block') C.heroBlock += 12 * mult;
  if (id === 'energy') C.energy += 2 * mult;
  if (id === 'heal') healHero(15 * mult);
  if (id === 'poison' && alive.length) { const t = S.rng.pick(alive); t.poison += 8 * mult; log(`<b>${t.name}</b> gains ${8 * mult} Poison.`); }
  if (id === 'str') C.heroStr += 2 * mult;
  if (C.foes.every((f) => f.dead)) return winCombat();
  render();
}

/* ------------------------------------------------------------ node visits */
function visitNode(node) {
  S.nodeId = node.id;
  S.floor = node.floor;
  S.stats.floors = Math.max(S.stats.floors, node.floor + 1);
  node.done = true;
  sfx('step');
  if (node.kind === 'battle' || node.kind === 'elite' || node.kind === 'boss') return startCombat(node.kind);
  if (node.kind === 'treasure') {
    S.pending = { relic: rollRelic(), gold: S.rng.int(30, 60) };
    S.screen = 'treasure';
  } else if (node.kind === 'rest') {
    S.screen = 'rest';
  } else if (node.kind === 'shop') {
    S.pending = makeShop();
    S.screen = 'shop';
  } else if (node.kind === 'event') {
    S.pending = makeEvent();
    S.screen = 'event';
  }
  render();
}
function backToMap() { S.pending = null; S.combat = null; S.screen = 'map'; render(); }

function makeShop() {
  const price = (base) => Math.round(base * (hasRelic('abacus') ? 0.8 : 1));
  const cards = rollCardRewards(false).concat(rollCardRewards(true).slice(0, 2)).map((c) => ({
    card: c, sold: false,
    price: price(CARDS[c.id].rar === 'rare' ? S.rng.int(140, 175) : CARDS[c.id].rar === 'uncommon' ? S.rng.int(70, 95) : S.rng.int(42, 60)),
  }));
  const relicId = rollRelic();
  return {
    cards,
    relic: relicId ? { id: relicId, price: price(S.rng.int(150, 190)), sold: false } : null,
    potion: { id: S.rng.pick(Object.keys(POTIONS)), price: price(S.rng.int(38, 55)), sold: false },
    removePrice: price(75),
    removed: false,
  };
}

const EVENTS = [
  {
    art: '🕯', title: 'The Shrine of Margins',
    story: 'A shrine built from torn-out pages. A brass bowl waits, and something in the ash is <em>listening</em>.',
    choices: [
      { label: 'Offer 50 Gold', desc: 'Gain a random relic.', can: () => S.gold >= 50,
        run: () => { S.gold -= 50; gainRelic(rollRelic()); return 'The bowl empties itself. Something cold and useful settles in your pack.'; } },
      { label: 'Offer blood', desc: 'Lose 8 HP. Upgrade a random card.', can: () => S.hp > 8,
        run: () => { S.hp -= 8; const c = upgradeRandom(); return c ? `The page drinks. ${CARDS[c.id].name} burns brighter now.` : 'The page drinks, but finds nothing to improve.'; } },
      { label: 'Walk away', desc: 'Nothing happens.', can: () => true, run: () => 'You leave the bowl to its listening.' },
    ],
  },
  {
    art: '📚', title: 'The Collapsed Library',
    story: 'Shelves lean like drunk giants. One book still glows between the rubble — and the rubble <em>shifts</em> when you look away.',
    choices: [
      { label: 'Dig for the glowing book', desc: 'Gain a random rare card. 50% chance to lose 10 HP.', can: () => true,
        run: () => { const id = S.rng.pick(REWARD_POOL.filter((x) => CARDS[x].rar === 'rare')); S.deck.push(inst(id));
          if (S.rng.chance(0.5)) { S.hp = Math.max(1, S.hp - 10); return `You tear ${CARDS[id].name} free as a shelf crashes down on you. (-10 HP)`; }
          return `You slip ${CARDS[id].name} out cleanly.`; } },
      { label: 'Search the safe shelves', desc: 'Gain 45 Gold.', can: () => true,
        run: () => { S.gold += 45; S.stats.goldEarned += 45; return 'Coin-purses of readers who never finished chapter one.'; } },
      { label: 'Rest among the stacks', desc: 'Heal 12 HP.', can: () => true,
        run: () => { healHero(12); return 'Dust, quiet, and a chapter that ends well.'; } },
    ],
  },
  {
    art: '🎲', title: 'The Gambler’s Ghost',
    story: '“One roll, climber. The house is dead, but the house <em>remembers</em>.”',
    choices: [
      { label: 'Bet 40 Gold', desc: '50% win 110 Gold, 50% lose the bet.', can: () => S.gold >= 40,
        run: () => { S.gold -= 40; if (S.rng.chance(0.5)) { S.gold += 110; S.stats.goldEarned += 70; return 'The dice land on fire. You win 110 Gold.'; } return 'Snake eyes. The ghost bows and keeps your coin.'; } },
      { label: 'Bet a card', desc: 'Remove a random card. Gain a random upgraded card.', can: () => S.deck.length > 5,
        run: () => { const i = S.rng.int(0, S.deck.length - 1); const [gone] = S.deck.splice(i, 1);
          const id = S.rng.pick(REWARD_POOL); S.deck.push(inst(id, true));
          return `The ghost takes ${CARDS[gone.id].name} and deals you ${CARDS[id].name}+.`; } },
      { label: 'Refuse the game', desc: 'Gain a potion.', can: () => true,
        run: () => { gainPotion(S.rng.pick(Object.keys(POTIONS))); return '“For the road, then.” A bottle rolls to your feet.'; } },
    ],
  },
  {
    art: '🌑', title: 'The Inkwell Door',
    story: 'A door with no handle, only a keyhole shaped like a <em>mouth</em>. It whispers your name in your own handwriting.',
    choices: [
      { label: 'Feed it a memory', desc: 'Gain Regret (curse). Gain a relic and 60 Gold.', can: () => true,
        run: () => { S.deck.push(inst('regret')); gainRelic(rollRelic()); S.gold += 60; S.stats.goldEarned += 60;
          return 'The door opens onto treasure — and something follows you out, quietly.'; } },
      { label: 'Pry it open', desc: 'Lose 12 HP. Gain 90 Gold.', can: () => S.hp > 12,
        run: () => { S.hp -= 12; S.gold += 90; S.stats.goldEarned += 90; return 'It bites. You take the gold anyway.'; } },
      { label: 'Knock politely', desc: 'Heal 8 HP. Nothing else. Probably.', can: () => true,
        run: () => { healHero(8); return 'Something knocks back, once, and the ache in your chest eases.'; } },
    ],
  },
  {
    art: '🧙‍♀️', title: 'The Card Sharp',
    story: 'She fans a deck that has no backs — every card faces you at once. “Trade, climber? I only take <em>fair</em> deals.”',
    choices: [
      { label: 'Trade two cards', desc: 'Remove 2 random cards. Gain 1 random rare card.', can: () => S.deck.length > 6,
        run: () => { const gone = []; for (let i = 0; i < 2; i++) gone.push(CARDS[S.deck.splice(S.rng.int(0, S.deck.length - 1), 1)[0].id].name);
          const id = S.rng.pick(REWARD_POOL.filter((x) => CARDS[x].rar === 'rare')); S.deck.push(inst(id));
          return `She pockets ${gone.join(' and ')}; ${CARDS[id].name} is yours.`; } },
      { label: 'Buy her blessing', desc: 'Pay 60 Gold. Raise Max HP by 6 and heal 6.', can: () => S.gold >= 60,
        run: () => { S.gold -= 60; S.maxHp += 6; healHero(6); return 'Her thumbprint burns warm between your shoulder blades.'; } },
      { label: 'Ask about the Auditor', desc: 'Upgrade a random card.', can: () => true,
        run: () => { const c = upgradeRandom(); return c ? `“He fears a prepared hand.” ${CARDS[c.id].name} sharpens as she speaks.` : '“He fears a prepared hand.” Yours already is.'; } },
    ],
  },
];
function makeEvent() { return { ev: S.rng.pick(EVENTS), result: null }; }
function upgradeRandom() {
  const pool = S.deck.filter((c) => !c.up && CARDS[c.id].rar !== 'curse');
  if (!pool.length) return null;
  const c = S.rng.pick(pool);
  c.up = true;
  return c;
}

/* ------------------------------------------------------------------- audio */
let audioCtx = null, muted = false;
function sfx(kind) {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime;
    const tone = (freq, dur, type, gain, slideTo) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(t); o.stop(t + dur);
    };
    if (kind === 'slash') tone(720, 0.14, 'sawtooth', 0.06, 140);
    else if (kind === 'card') tone(520, 0.09, 'triangle', 0.07, 780);
    else if (kind === 'power') { tone(220, 0.35, 'sine', 0.1, 440); tone(330, 0.35, 'sine', 0.06, 660); }
    else if (kind === 'hurt') tone(160, 0.22, 'square', 0.08, 70);
    else if (kind === 'kill') tone(400, 0.4, 'sawtooth', 0.07, 40);
    else if (kind === 'deny') tone(140, 0.16, 'square', 0.06, 110);
    else if (kind === 'step') tone(300, 0.08, 'triangle', 0.05, 420);
    else if (kind === 'potion') tone(600, 0.25, 'sine', 0.08, 980);
    else if (kind === 'relic') [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.08), i * 90));
    else if (kind === 'victory') [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.09), i * 120));
    else if (kind === 'gold') tone(1180, 0.16, 'sine', 0.07, 1560);
  } catch (e) { /* audio is decoration; never break the game for it */ }
}

/* -------------------------------------------------------------- fx helpers */
function log(html) {
  if (!S) return;
  S.log.push(html);
  if (S.log.length > 80) S.log.shift();
  const el = $('#log');
  if (el) { el.innerHTML = S.log.slice(-30).join('<br>'); el.scrollTop = el.scrollHeight; }
}
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
function floatNum(target, text, cls) {
  const anchor = target === 'hero' ? $('#hero-anchor') : document.querySelector(`[data-foe="${target.uid}"]`);
  if (!anchor) return;
  const r = anchor.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'floatnum ' + (cls || '');
  el.textContent = text;
  el.style.left = (r.left + r.width / 2 - 20 + (Math.random() * 36 - 18)) + 'px';
  el.style.top = (r.top + 18) + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1050);
}
function saveBest(won) {
  try {
    const prev = JSON.parse(localStorage.getItem('ashen-ledger-best') || '{}');
    const best = {
      floor: Math.max(prev.floor || 0, S.stats.floors),
      wins: (prev.wins || 0) + (won ? 1 : 0),
      runs: (prev.runs || 0) + (S.counted ? 0 : 1),
    };
    S.counted = true;
    localStorage.setItem('ashen-ledger-best', JSON.stringify(best));
  } catch (e) { /* private mode */ }
}
function loadBest() {
  try { return JSON.parse(localStorage.getItem('ashen-ledger-best') || '{}'); } catch (e) { return {}; }
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------------------------------------------------------------- rendering */
function cardHtml(card, opts) {
  opts = opts || {};
  const { base, cost } = cardFx(card);
  const rar = base.rar === 'starter' ? 'common' : base.rar;
  const cls = ['card', base.type, rar, card.up ? 'upgraded' : '', opts.cls || ''].join(' ');
  const style = opts.style ? ` style="${opts.style}"` : '';
  const attrs = opts.attrs || '';
  return `<button class="${cls}"${style} ${attrs} aria-label="${esc(base.name)}${card.up ? ' upgraded' : ''}, cost ${cost}">
    <span class="cost">${cost > 9 ? '—' : cost}</span>
    ${opts.key ? `<span class="key">${opts.key}</span>` : ''}
    <span class="cname">${esc(base.name)}${card.up ? '+' : ''}</span>
    <span class="art">${base.art}</span>
    <span class="ctype">${base.type}</span>
    <span class="ctext">${cardText(card)}</span>
    <span class="rar">${base.rar}</span>
    ${opts.price != null ? `<span class="price">🪙 ${opts.price}</span>` : ''}
  </button>`;
}
function statusesHtml(u, isHero) {
  const bits = [];
  const C = S.combat;
  const block = isHero ? C.heroBlock : u.block;
  if (block > 0) bits.push(`<span class="st block">🛡 ${block}</span>`);
  const str = isHero ? C.heroStr : u.str;
  if (str) bits.push(`<span class="st str">💪 ${str}</span>`);
  if (isHero && C.heroDex) bits.push(`<span class="st block">🦶 ${C.heroDex} Dex</span>`);
  const poison = isHero ? C.heroPoison : u.poison;
  if (poison > 0) bits.push(`<span class="st poison">🧪 ${poison}</span>`);
  const vuln = isHero ? C.heroVuln : u.vuln;
  if (vuln > 0) bits.push(`<span class="st vuln">🎯 ${vuln} Vuln</span>`);
  const weak = isHero ? C.heroWeak : u.weak;
  if (weak > 0) bits.push(`<span class="st weak">🌀 ${weak} Weak</span>`);
  if (isHero && C.heroThorns) bits.push(`<span class="st thorns">🌵 ${C.heroThorns}</span>`);
  if (isHero && C.retainBlock) bits.push('<span class="st block">🚧 Barricade</span>');
  return `<div class="statuses">${bits.join('')}</div>`;
}
function renderTop() {
  const el = $('#topbar');
  if (!S || S.screen === 'menu') {
    el.innerHTML = `<span class="brand">ASHEN LEDGER<small>A ROGUELIKE DECKBUILDER</small></span>
      <span class="spacer"></span>
      <button class="topbtn" data-act="howto">How to play</button>
      <button class="topbtn" data-act="mute">${muted ? '🔇 Sound off' : '🔊 Sound on'}</button>`;
    return;
  }
  const hpPct = Math.max(0, Math.round((S.hp / S.maxHp) * 100));
  el.innerHTML = `
    <span class="brand">ASHEN LEDGER<small>SEED ${esc(S.seed)}</small></span>
    <span class="pill hp">❤ <b>${S.hp}/${S.maxHp}</b><span class="hpbar"><i style="width:${hpPct}%"></i></span></span>
    <span class="pill gold">🪙 <b>${S.gold}</b></span>
    <span class="pill floor">🏯 Floor <b>${Math.max(1, S.floor + 1)} / 16</b></span>
    <span class="pill">🂠 Deck <b>${S.deck.length}</b></span>
    <span class="relicrow">${S.relics.map((id) => `<span class="relic" title="${esc(RELICS[id].name)} — ${esc(RELICS[id].text)}">${RELICS[id].art}</span>`).join('')}</span>
    <span class="relicrow">${S.potions.map((id, i) => id
      ? `<button class="potion" data-act="potion" data-i="${i}" title="${esc(POTIONS[id].name)} — ${esc(POTIONS[id].text)}">${POTIONS[id].art}</button>`
      : '<span class="potion empty">·</span>').join('')}</span>
    <span class="spacer"></span>
    <button class="topbtn" data-act="deck">Deck</button>
    <button class="topbtn" data-act="howto">How to play</button>
    <button class="topbtn" data-act="mute">${muted ? '🔇' : '🔊'}</button>
    <button class="topbtn" data-act="quit">Abandon run</button>`;
}
function hint(html) { $('#hintbar').innerHTML = html; }

function renderMenu() {
  const best = loadBest();
  stage().innerHTML = `<div class="screen">
    <div class="bigart">🏯</div>
    <h1 class="title">ASHEN <em>LEDGER</em></h1>
    <p class="tagline">Sixteen floors of burning accounts. Draft a deck, read every intent,
      and settle your debt with <b>THE AUDITOR</b> — or be written off.</p>
    <div class="seedbox">
      <label for="seed">Run seed</label>
      <input id="seed" value="${esc(randomSeed())}" maxlength="24" autocomplete="off">
      <button class="btn ghost" data-act="reseed">🎲 Random</button>
    </div>
    <div class="row"><button class="btn" data-act="start">▶ &nbsp;Begin the climb</button></div>
    ${best.runs ? `<p class="sub" style="margin-top:14px">Runs: <b>${best.runs}</b> · Best floor: <b>${best.floor}/16</b> · Victories: <b>${best.wins || 0}</b></p>` : ''}
    <div class="menu-grid">
      <div class="panel"><h3>🗺 Choose your route</h3><p>A branching tower of battles, elites, shops, rests, events and treasure. Every seed builds a different tower — share it and race the same climb.</p></div>
      <div class="panel"><h3>🂠 Build the deck</h3><p>35 cards across attacks, skills and powers. Draft after every fight, upgrade at rests, purge the junk at shops. Poison, Vulnerable, Weak, Thorns — stack a strategy.</p></div>
      <div class="panel"><h3>👁 Read the intent</h3><p>Every enemy telegraphs its next move. Block the big hit, race the buff, or burst them down first. Relics and potions bend the rules.</p></div>
    </div>
  </div>`;
  hint('Click a card, then click its target · <kbd>1</kbd>–<kbd>9</kbd> play cards · <kbd>E</kbd> end turn · <kbd>M</kbd> mute');
}

function renderMap() {
  const open = new Set(openNodes().map((n) => n.id));
  const rows = S.map.slice().reverse();
  const rowH = 60;
  const width = 860, height = rows.length * rowH;
  const pos = (node) => ({ x: 90 + node.lane * (width - 180), y: (15 - node.floor) * rowH + 30 });
  let lines = '';
  for (const node of allNodes()) {
    const a = pos(node);
    for (const nextId of node.next) {
      const b = pos(nodeById(nextId));
      const live = open.has(nextId) && (node.id === S.nodeId || !S.nodeId);
      lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${live ? '#ff7a2f' : 'rgba(232,217,184,.22)'}" stroke-width="${live ? 3 : 2}" stroke-dasharray="5 6"/>`;
    }
  }
  const floorsHtml = rows.map((nodes) => `<div class="mapfloor">${nodes.map((node) => {
    const kind = NODE_KINDS[node.kind];
    const cls = ['node', node.kind === 'boss' ? 'boss' : '', node.done ? 'done' : '',
      node.id === S.nodeId ? 'here' : '', open.has(node.id) ? 'open' : ''].join(' ');
    return `<button class="${cls}" data-act="node" data-id="${node.id}" ${open.has(node.id) ? '' : 'disabled'}
      title="Floor ${node.floor + 1} — ${kind.label}" aria-label="Floor ${node.floor + 1}, ${kind.label}">${node.done && node.id !== S.nodeId ? '✓' : kind.art}<small>${kind.label.toUpperCase()}</small></button>`;
  }).join('')}</div>`).join('');
  stage().innerHTML = `<div class="screen">
    <h2 class="head">THE TOWER OF ACCOUNTS</h2>
    <p class="sub">${S.nodeId ? 'Choose your next floor. The Auditor waits at the top.' : 'Choose where your climb begins.'}</p>
    <div class="mapwrap" style="height:${height}px">
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
      ${floorsHtml}
    </div>
    <div class="legend">${Object.values(NODE_KINDS).map((k) => `<span>${k.art} ${k.label}</span>`).join('')}</div>
  </div>`;
  hint('Glowing nodes are reachable · elites pay relics · rest before the boss on floor 14');
}

function renderCombat() {
  const C = S.combat;
  const alive = C.foes.filter((f) => !f.dead);
  const selCard = C.selected != null ? C.hand[C.selected] : null;
  const targeting = !!(selCard && needsTarget(selCard));
  const foesHtml = C.foes.map((foe) => `
    <div class="foe ${foe.dead ? 'dead' : ''} ${targeting && !foe.dead ? 'targetable' : ''} ${foe.hitFlash ? 'hit' : ''}"
         data-foe="${foe.uid}" data-act="foe" role="button" aria-label="${esc(foe.name)}, ${foe.hp} of ${foe.maxHp} HP">
      ${foe.dead ? '' : `<span class="intent ${intentClass(foe)}" title="Next move">${intentText(foe)}</span>`}
      <div class="body">${foe.art}</div>
      <div class="name">${esc(foe.name)}</div>
      <div class="hpbar"><i style="width:${Math.max(0, (foe.hp / foe.maxHp) * 100)}%"></i></div>
      <div class="hpnum">❤ ${foe.hp} / ${foe.maxHp}</div>
      ${foe.dead ? '' : statusesHtml(foe, false)}
    </div>`).join('');
  const mid = (C.hand.length - 1) / 2;
  const handHtml = C.hand.map((card, i) => {
    const { cost } = cardFx(card);
    const rot = (i - mid) * 3.2;
    const lift = Math.abs(i - mid) * 5;
    return cardHtml(card, {
      key: i + 1,
      attrs: `data-act="card" data-i="${i}"`,
      cls: `${cost > C.energy || CARDS[card.id].unplayable ? 'unplayable' : ''} ${C.selected === i ? 'selected' : ''}`,
      style: `transform:rotate(${rot}deg) translateY(${lift}px);z-index:${i + 1}`,
    });
  }).join('');
  stage().innerHTML = `<div class="screen arena">
    <div class="foes">${foesHtml}</div>
    <div class="hero-row">
      <div class="hero" id="hero-anchor">
        <div class="body">🧾</div>
        <div class="name">THE DEBTOR</div>
        <div class="hpnum">❤ ${S.hp} / ${S.maxHp}</div>
        ${statusesHtml(null, true)}
      </div>
      <div class="energy"><div class="orb">${C.energy}/${C.maxEnergy}</div><small>ENERGY</small></div>
      <div class="log" id="log">${S.log.slice(-30).join('<br>')}</div>
      <div class="piles">
        <button class="pile" data-act="pile" data-pile="draw">🂠 Draw <b>${C.drawPile.length}</b></button>
        <button class="pile" data-act="pile" data-pile="discard">🗑 Discard <b>${C.discard.length}</b></button>
        <button class="pile" data-act="pile" data-pile="exhausted">🔥 Exhaust <b>${C.exhausted.length}</b></button>
      </div>
      <button class="btn" id="endturn" data-act="endturn" ${C.busy ? 'disabled' : ''}>End Turn ⏭</button>
    </div>
    <div class="hand">${handHtml || '<p class="sub">No cards in hand.</p>'}</div>
  </div>`;
  const el = $('#log'); if (el) el.scrollTop = el.scrollHeight;
  for (const foe of C.foes) foe.hitFlash = false;
  hint(targeting
    ? `Choose a target for <b>${esc(CARDS[selCard.id].name)}</b> — or press <kbd>Esc</kbd> to cancel`
    : `Turn ${C.turn} · ${alive.length} ${alive.length === 1 ? 'enemy' : 'enemies'} remain · <kbd>1</kbd>–<kbd>9</kbd> play · <kbd>E</kbd> end turn`);
}

function renderReward() {
  const R = S.pending;
  stage().innerHTML = `<div class="screen">
    <h2 class="head">VICTORY</h2>
    <p class="sub">Spoils: <span style="color:var(--gold)">🪙 ${R.gold} Gold</span>
      ${R.relic ? ` · ${RELICS[R.relic].art} <b>${esc(RELICS[R.relic].name)}</b> — ${esc(RELICS[R.relic].text)}` : ''}
      ${R.potion ? ` · ${POTIONS[R.potion].art} <b>${esc(POTIONS[R.potion].name)}</b>` : ''}</p>
    <p class="sub">Add one card to your deck:</p>
    <div class="reward-row">${R.cards.map((c, i) => cardHtml(c, { attrs: `data-act="reward-card" data-i="${i}"` })).join('')}</div>
    <div class="row"><button class="btn ghost" data-act="reward-skip">Skip — keep the deck lean</button></div>
  </div>`;
  hint('A smaller deck draws its best cards more often — skipping is a real strategy');
}
function claimRewardExtras() {
  const R = S.pending;
  if (R.relic) gainRelic(R.relic);
  if (R.potion) gainPotion(R.potion);
}

function renderTreasure() {
  const T = S.pending;
  stage().innerHTML = `<div class="screen">
    <div class="bigart">🎁</div>
    <h2 class="head">A FORGOTTEN VAULT</h2>
    <p class="story">Inside: <span style="color:var(--gold)">🪙 ${T.gold} Gold</span>
      ${T.relic ? `and ${RELICS[T.relic].art} <b>${esc(RELICS[T.relic].name)}</b> — ${esc(RELICS[T.relic].text)}` : 'and dust that was once somebody’s fortune'}.</p>
    <div class="row"><button class="btn" data-act="treasure-take">Take it all</button></div>
  </div>`;
  hint('Treasure floors are safe — breathe');
}
function renderRest() {
  const healAmt = Math.floor(S.maxHp * 0.3);
  const canUpgrade = S.deck.some((c) => !c.up && CARDS[c.id].rar !== 'curse');
  stage().innerHTML = `<div class="screen">
    <div class="bigart">🔥</div>
    <h2 class="head">REST SITE</h2>
    <p class="story">A brazier of old receipts. Warm your hands, or sharpen a page of your ledger.</p>
    <div class="choices">
      <button class="choice" data-act="rest-heal"><span class="ic">💤</span><h3>Rest</h3>
        <p>Heal <b>${healAmt}</b> HP (30% of max). You are at ${S.hp}/${S.maxHp}.</p></button>
      <button class="choice" data-act="rest-upgrade" ${canUpgrade ? '' : 'disabled'}><span class="ic">🔨</span><h3>Smith</h3>
        <p>Upgrade a card in your deck — permanently, for the rest of the run.</p></button>
    </div>
  </div>`;
  hint('One choice only — the tower does not wait');
}
function renderShop() {
  const shop = S.pending;
  stage().innerHTML = `<div class="screen">
    <h2 class="head">🛒 THE MARGIN MERCHANT</h2>
    <p class="sub">“Everything must go. Especially you, eventually.” &nbsp;·&nbsp; You have <span style="color:var(--gold)">🪙 ${S.gold}</span></p>
    <div class="reward-row" style="padding-bottom:26px">${shop.cards.map((item, i) =>
      cardHtml(item.card, {
        price: item.sold ? 'SOLD' : item.price,
        cls: item.sold ? 'soldout' : (S.gold < item.price ? 'unplayable' : ''),
        attrs: `data-act="shop-card" data-i="${i}"`,
      })).join('')}</div>
    <div class="choices">
      ${shop.relic ? `<button class="choice" data-act="shop-relic" ${shop.relic.sold || S.gold < shop.relic.price ? 'disabled' : ''}>
        <span class="ic">${RELICS[shop.relic.id].art}</span><h3>${esc(RELICS[shop.relic.id].name)} — 🪙 ${shop.relic.sold ? 'SOLD' : shop.relic.price}</h3>
        <p>${esc(RELICS[shop.relic.id].text)}</p></button>` : ''}
      <button class="choice" data-act="shop-potion" ${shop.potion.sold || S.gold < shop.potion.price ? 'disabled' : ''}>
        <span class="ic">${POTIONS[shop.potion.id].art}</span><h3>${esc(POTIONS[shop.potion.id].name)} — 🪙 ${shop.potion.sold ? 'SOLD' : shop.potion.price}</h3>
        <p>${esc(POTIONS[shop.potion.id].text)}</p></button>
      <button class="choice" data-act="shop-remove" ${shop.removed || S.gold < shop.removePrice ? 'disabled' : ''}>
        <span class="ic">🗑</span><h3>Card Removal — 🪙 ${shop.removed ? 'USED' : shop.removePrice}</h3>
        <p>Strike one card from your deck forever. The merchant eats it. Don’t ask.</p></button>
    </div>
    <div class="row"><button class="btn" data-act="leave">Leave the shop</button></div>
  </div>`;
  hint('Removing a Strike or Defend is often worth more than a new card');
}
function renderEvent() {
  const { ev, result } = S.pending;
  stage().innerHTML = `<div class="screen">
    <div class="bigart">${ev.art}</div>
    <h2 class="head">${esc(ev.title).toUpperCase()}</h2>
    <p class="story">${ev.story}</p>
    ${result
      ? `<p class="story"><em>${esc(result)}</em></p>
         <div class="row"><button class="btn" data-act="leave">Climb on</button></div>`
      : `<div class="choices">${ev.choices.map((ch, i) => `
          <button class="choice" data-act="event-choice" data-i="${i}" ${ch.can() ? '' : 'disabled'}>
            <h3>${esc(ch.label)}</h3><p>${esc(ch.desc)}</p></button>`).join('')}</div>`}
  </div>`;
  hint('Events are gambles — the seed already knows how they land');
}
function statsHtml() {
  const mins = Math.max(1, Math.round((Date.now() - S.stats.started) / 60000));
  const cell = (v, label) => `<div class="panel"><b>${v}</b><span>${label}</span></div>`;
  return `<div class="statgrid">
    ${cell(S.stats.floors + ' / 16', 'Floors climbed')}
    ${cell(S.stats.kills, 'Enemies felled')}
    ${cell(S.stats.cardsPlayed, 'Cards played')}
    ${cell(S.stats.dmgDealt, 'Damage dealt')}
    ${cell(S.stats.dmgTaken, 'Damage taken')}
    ${cell('🪙 ' + S.stats.goldEarned, 'Gold earned')}
    ${cell(S.deck.length, 'Final deck size')}
    ${cell(mins + ' min', 'Run time')}
  </div>
  <p class="sub">Seed <b>${esc(S.seed)}</b> · Deck: ${S.deck.map((c) => esc(CARDS[c.id].name) + (c.up ? '+' : '')).join(', ')}</p>
  <p class="sub">Relics: ${S.relics.length ? S.relics.map((id) => RELICS[id].art + ' ' + esc(RELICS[id].name)).join(' · ') : 'none'}</p>`;
}
function renderEnd(won) {
  stage().innerHTML = `<div class="screen">
    <div class="bigart">${won ? '👑' : '💀'}</div>
    <h1 class="title" style="font-size:clamp(36px,6vw,64px)">${won ? 'DEBT <em>SETTLED</em>' : 'WRITTEN <em>OFF</em>'}</h1>
    <p class="tagline">${won
      ? 'The Auditor closes the ledger, stamps your page PAID IN FULL, and the tower exhales its first cool breath in a century.'
      : `The ledger closes on floor ${Math.max(1, S.floor + 1)}. Your name becomes a margin note — but the next climber inherits your seed.`}</p>
    ${statsHtml()}
    <div class="row">
      <button class="btn" data-act="again-same">↻ Retry seed ${esc(S.seed)}</button>
      <button class="btn ghost" data-act="again-new">🎲 New random run</button>
      <button class="btn ghost" data-act="menu">Main menu</button>
    </div>
  </div>`;
  hint(won ? 'You beat the tower. Try a harder seed — or the same one, faster.' : 'Tip: draft for a plan (Poison? Block? Strength?), not just big numbers');
}
function render() {
  renderTop();
  if (!S || S.screen === 'menu') return renderMenu();
  if (S.screen === 'map') renderMap();
  else if (S.screen === 'combat') renderCombat();
  else if (S.screen === 'reward') renderReward();
  else if (S.screen === 'treasure') renderTreasure();
  else if (S.screen === 'rest') renderRest();
  else if (S.screen === 'shop') renderShop();
  else if (S.screen === 'event') renderEvent();
  else if (S.screen === 'dead') renderEnd(false);
  else if (S.screen === 'victory') renderEnd(true);
}

/* ------------------------------------------------------------------- modal */
function openModal(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; }
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function showCards(title, cards, pickAct) {
  const sorted = cards.slice().sort((a, b) => CARDS[a.id].name.localeCompare(CARDS[b.id].name));
  openModal(`<h2>${esc(title)}</h2><p class="sub" style="text-align:left">${cards.length} card${cards.length === 1 ? '' : 's'}${pickAct ? ' — click one' : ''}</p>
    <div class="grid">${sorted.map((c) => cardHtml(c, {
      cls: pickAct ? 'pickable' : '',
      attrs: pickAct ? `data-act="${pickAct}" data-uid="${c.uid}"` : 'disabled',
    })).join('') || '<p class="sub">Empty.</p>'}</div>
    <div class="row"><button class="btn ghost" data-act="close-modal">Close</button></div>`);
}
function showHowto() {
  openModal(`<h2>How to play ASHEN LEDGER</h2>
  <div style="line-height:1.65;color:var(--parch2);font-size:15.5px">
    <p><b style="color:var(--parch)">The climb.</b> Pick a glowing node on the map. Battles pay Gold and a choice of 1 of 3 cards;
    elites also pay a relic. Rests heal or upgrade a card, shops sell cards/relics/potions and card removal,
    events gamble, treasure is free. Floor 16 is <b style="color:var(--parch)">THE AUDITOR</b>. Die and the run ends — roguelike rules.</p>
    <p style="margin-top:10px"><b style="color:var(--parch)">Combat.</b> Each turn you draw 5 cards and get 3 Energy.
    Click a card to play it; attacks ask you to click a target. The badge above each enemy is its
    <i>intent</i> — exactly what it will do when you end your turn. Block absorbs damage and (usually) vanishes next turn.</p>
    <p style="margin-top:10px"><b style="color:var(--parch)">Statuses.</b> 🧪 Poison ticks at the start of the victim’s turn, then drops by 1.
    🎯 Vulnerable = +50% damage taken. 🌀 Weak = −25% damage dealt. 💪 Strength adds to every hit.
    🌵 Thorns bites attackers back. Powers stay for the whole fight; Exhaust cards leave until the next one.</p>
    <p style="margin-top:10px"><b style="color:var(--parch)">Deckbuilding.</b> A lean deck beats a fat one: skip weak rewards,
    remove Strikes and Defends, upgrade your best cards, and draft around a plan — Poison scaling,
    Block + Barricade, Strength + multi-hits. Potions (top bar) are free actions: click to drink mid-fight.</p>
    <p style="margin-top:10px"><b style="color:var(--parch)">Seeds.</b> The seed on the menu builds the whole tower.
    Same seed, same map, same rewards — share it and compare runs. Keys: <kbd>1</kbd>–<kbd>9</kbd> play a card,
    <kbd>E</kbd> end turn, <kbd>Esc</kbd> cancel/close, <kbd>M</kbd> mute.</p>
  </div>
  <div class="row" style="margin-top:16px"><button class="btn" data-act="close-modal">Back to the climb</button></div>`);
}

/* ----------------------------------------------------------------- actions */
document.addEventListener('click', (e) => {
  const foeEl = e.target.closest('[data-foe]');
  const el = e.target.closest('[data-act]');
  if (foeEl && S && S.screen === 'combat' && S.combat && S.combat.selected != null) {
    playCard(S.combat.selected, Number(foeEl.dataset.foe));
    return;
  }
  if (!el) return;
  const act = el.dataset.act;
  const i = Number(el.dataset.i);
  if (act === 'mute') { muted = !muted; renderTop(); return; }
  if (act === 'howto') return showHowto();
  if (act === 'close-modal') return closeModal();
  if (act === 'reseed') { $('#seed').value = randomSeed(); return; }
  if (act === 'start') {
    const seed = ($('#seed').value || 'EMBER-1').trim().toUpperCase() || 'EMBER-1';
    newRun(seed);
    sfx('relic');
    return render();
  }
  if (act === 'menu') { S = null; closeModal(); return render(); }
  if (act === 'again-same') { const seed = S.seed; newRun(seed); return render(); }
  if (act === 'again-new') { newRun(randomSeed()); return render(); }
  if (act === 'quit') { if (confirm('Abandon this run? The ledger will remember.')) { S = null; render(); } return; }
  if (!S) return;
  if (act === 'deck') return showCards('Your deck', S.deck, null);
  if (act === 'potion') return usePotion(i);
  if (act === 'node') {
    const node = nodeById(el.dataset.id);
    if (node && openNodes().some((n) => n.id === node.id)) visitNode(node);
    return;
  }
  if (act === 'card') {
    const C = S.combat;
    if (C.selected === i) { C.selected = null; render(); return; }
    playCard(i, null);
    return;
  }
  if (act === 'endturn') return endTurn();
  if (act === 'pile') {
    const C = S.combat;
    const names = { draw: 'Draw pile (shuffled order hidden)', discard: 'Discard pile', exhausted: 'Exhausted this combat' };
    return showCards(names[el.dataset.pile], C[el.dataset.pile === 'draw' ? 'drawPile' : el.dataset.pile], null);
  }
  if (act === 'reward-card') {
    const card = S.pending.cards[i];
    S.deck.push(card);
    toast(`🂠 ${CARDS[card.id].name}${card.up ? '+' : ''} added to your deck.`);
    claimRewardExtras();
    return backToMap();
  }
  if (act === 'reward-skip') { claimRewardExtras(); return backToMap(); }
  if (act === 'treasure-take') {
    S.gold += S.pending.gold; S.stats.goldEarned += S.pending.gold;
    if (S.pending.relic) gainRelic(S.pending.relic);
    sfx('gold');
    return backToMap();
  }
  if (act === 'rest-heal') { healHero(Math.floor(S.maxHp * 0.3)); toast('💤 You rest by the brazier.'); return backToMap(); }
  if (act === 'rest-upgrade') {
    return showCards('Choose a card to upgrade', S.deck.filter((c) => !c.up && CARDS[c.id].rar !== 'curse'), 'upgrade-pick');
  }
  if (act === 'upgrade-pick') {
    const card = S.deck.find((c) => c.uid === Number(el.dataset.uid));
    if (card) { card.up = true; toast(`🔨 ${CARDS[card.id].name}+ forged.`); sfx('relic'); }
    closeModal();
    return backToMap();
  }
  if (act === 'shop-card') {
    const item = S.pending.cards[i];
    if (item.sold || S.gold < item.price) { toast('Not enough Gold.'); sfx('deny'); return; }
    S.gold -= item.price; item.sold = true; S.deck.push(item.card);
    toast(`🂠 Bought ${CARDS[item.card.id].name}${item.card.up ? '+' : ''}.`); sfx('gold');
    return render();
  }
  if (act === 'shop-relic') {
    const r = S.pending.relic;
    if (!r || r.sold || S.gold < r.price) return;
    S.gold -= r.price; r.sold = true; gainRelic(r.id);
    return render();
  }
  if (act === 'shop-potion') {
    const p = S.pending.potion;
    if (p.sold || S.gold < p.price) return;
    if (gainPotion(p.id)) { S.gold -= p.price; p.sold = true; }
    return render();
  }
  if (act === 'shop-remove') {
    const shop = S.pending;
    if (shop.removed || S.gold < shop.removePrice) return;
    return showCards('Choose a card to remove forever', S.deck, 'remove-pick');
  }
  if (act === 'remove-pick') {
    const idx = S.deck.findIndex((c) => c.uid === Number(el.dataset.uid));
    if (idx >= 0) {
      const [gone] = S.deck.splice(idx, 1);
      S.gold -= S.pending.removePrice;
      S.pending.removed = true;
      toast(`🗑 ${CARDS[gone.id].name} struck from the ledger.`);
      sfx('gold');
    }
    closeModal();
    return render();
  }
  if (act === 'event-choice') {
    const ch = S.pending.ev.choices[i];
    if (!ch.can()) return;
    S.pending.result = ch.run();
    if (checkDeath()) return;
    return render();
  }
  if (act === 'leave') return backToMap();
});
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

document.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') { muted = !muted; renderTop(); return; }
  if (e.key === 'Escape') {
    if (!$('#modal').hidden) closeModal();
    else if (S && S.combat && S.combat.selected != null) { S.combat.selected = null; render(); }
    return;
  }
  if (!S || S.screen !== 'combat' || !S.combat || S.combat.busy) return;
  if (e.key === 'e' || e.key === 'E' || e.key === ' ') { e.preventDefault(); endTurn(); return; }
  const n = Number(e.key);
  if (n >= 1 && n <= 9 && S.combat.hand[n - 1]) playCard(n - 1, null);
});

/* ------------------------------------------------------------ ember canvas */
(function embers() {
  const cv = $('#embers'), ctx = cv.getContext('2d');
  let W, H, parts = [];
  function resize() {
    W = cv.width = innerWidth; H = cv.height = innerHeight;
    parts = Array.from({ length: Math.min(90, W / 14) }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: 0.8 + Math.random() * 2.2, vy: -(0.25 + Math.random() * 0.8),
      vx: (Math.random() - 0.5) * 0.35, a: 0.25 + Math.random() * 0.65, ph: Math.random() * 6.28,
    }));
  }
  addEventListener('resize', resize);
  resize();
  (function tick(t) {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.y += p.vy; p.x += p.vx + Math.sin(t / 900 + p.ph) * 0.22;
      if (p.y < -6) { p.y = H + 6; p.x = Math.random() * W; }
      const flicker = 0.65 + 0.35 * Math.sin(t / 160 + p.ph);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.283);
      ctx.fillStyle = `rgba(255,${140 + Math.floor(60 * flicker)},60,${(p.a * flicker).toFixed(3)})`;
      ctx.fill();
    }
    requestAnimationFrame(tick);
  })(0);
})();

/* ------------------------------------------------- deterministic demo shots
   #shot=menu|map|combat|reward|shop|boss stages a fixed scene (seed
   EMBER-2026) — used for the entry screenshots and quick visual checks.  */
function stageShot(name) {
  newRun('EMBER-2026');
  if (name === 'menu') { S = null; render(); return; }
  if (name === 'map') {
    // mark a plausible path climbed so the map reads mid-run
    let cur = S.map[0][1];
    for (let f = 0; f < 5; f++) { cur.done = true; S.nodeId = cur.id; S.floor = f; cur = nodeById(cur.next[0]); }
    S.hp = 54; S.gold = 168; S.relics = ['emberHeart', 'lantern']; S.potions = ['fire', null, 'heal'];
    S.deck.push(inst('cleave'), inst('venom'), inst('inflame', true), inst('shrug'));
    render(); return;
  }
  if (name === 'combat' || name === 'boss') {
    S.floor = name === 'boss' ? 15 : 5;
    S.hp = name === 'boss' ? 63 : 54; S.gold = 168;
    S.relics = ['emberHeart', 'whetstone', 'lantern'];
    S.potions = ['fire', 'block', null];
    S.deck.push(inst('cleave'), inst('venom', true), inst('inflame'), inst('twin'), inst('brace'), inst('pommel'));
    startCombat(name === 'boss' ? 'boss' : 'battle');
    const C = S.combat;
    C.hand = [inst('bash'), inst('venom', true), inst('cleave'), inst('defend'), inst('twin')];
    C.heroBlock = 8; C.heroStr = 2;
    if (C.foes[0]) { C.foes[0].poison = 6; C.foes[0].vuln = 2; C.foes[0].hp = Math.max(9, C.foes[0].hp - 18); }
    log('You play <b>Inflame</b>.');
    render(); return;
  }
  if (name === 'reward') {
    S.floor = 4; S.hp = 58; S.gold = 141; S.relics = ['emberHeart'];
    S.pending = { gold: 27, cards: [inst('flurry'), inst('barricade'), inst('immolate')], relic: null, potion: 'energy' };
    S.screen = 'reward'; render(); return;
  }
  if (name === 'shop') {
    S.floor = 6; S.hp = 49; S.gold = 233; S.relics = ['emberHeart', 'coinpurse']; S.potions = ['heal', null, null];
    S.pending = makeShop();
    S.screen = 'shop'; render(); return;
  }
  render();
}

const shotMatch = location.hash.match(/shot=(\w+)/);
if (shotMatch) stageShot(shotMatch[1]);
else render();
// Small handle for automated checks; harmless in play.
window.__ashenLedger = { get state() { return S; }, newRun, visitNode, playCard, endTurn, stageShot, CARDS, ENEMIES };
