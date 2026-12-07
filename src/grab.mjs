import {cuts, cut} from './play.mjs';
import {original} from './stock.mjs';

export const GRAB_MAX_PULLS = 3;
export const PIECE_VALUE = Object.freeze({C: 2, S: 3});
export const DEFAULT_GRAB_TARGET = Object.freeze({lead: 3, steel: 1});
export const GRAB_SHIFT_NAMES = Object.freeze(['Copper shift', 'Slate shift']);
export const GRAB_SHIFT_CN = Object.freeze(['铜班', '石板班']);

export function parseTarget(leadRaw, steelRaw) {
  const lead = Number(leadRaw);
  const steel = Number(steelRaw);
  if (!Number.isInteger(lead) || lead < 0 || lead > 20 ||
      !Number.isInteger(steel) || steel < 0 || steel > 3) {
    throw new RangeError('要求需为整数：最低领先 0–20 分、至少钢章 0–3 枚。');
  }
  return {lead, steel};
}

export function makeGrab(rails, options = {}) {
  const {key = 'custom', target = DEFAULT_GRAB_TARGET, adopted = null} = options;
  return {
    key,
    rails: [...rails],
    target: {lead: target.lead ?? DEFAULT_GRAB_TARGET.lead, steel: target.steel ?? DEFAULT_GRAB_TARGET.steel},
    turn: 0,
    pulls: 0,
    scores: [0, 0],
    badges: [0, 0],
    pieces: [{C: 0, S: 0}, {C: 0, S: 0}],
    moves: [],
    over: false,
    endReason: null, // 'max-moves' | 'no-legal'
    winner: null,     // 0 copper, 1 slate, 'draw'
    adopted,           // {start, head} opening the console currently commits to
  };
}

export function createGrab(key, target = DEFAULT_GRAB_TARGET, adopted = null) {
  const fixture = original(key);
  return makeGrab(fixture.rails, {key, target, adopted});
}

export function remainingPulls(grab) {
  return Math.max(0, GRAB_MAX_PULLS - grab.pulls);
}

export function grabWinner(scores) {
  if (scores[0] === scores[1]) return 'draw';
  return scores[0] > scores[1] ? 0 : 1;
}

// Apply one real clamp. Pure: returns a new grab state; throws on any rejected
// action so the caller's board, scores, badges and turn stay untouched.
export function grabPull(grab, move) {
  if (!grab || !Array.isArray(grab.rails)) throw new RangeError('三手夺钢尚未开局。');
  if (grab.over || grab.pulls >= GRAB_MAX_PULLS) {
    throw new RangeError('三手夺钢本局已经结束，不能再拔。');
  }
  const track = Number.isInteger(move.track) ? move.track : 0;
  const start = move.start;
  const head = move.head;
  const legal = cuts(grab.rails).find(m => m.track === track && m.start === start && m.head === head);
  if (!legal) throw new RangeError('That jaw cannot close on those slots. 该夹头对当前原槽不合法，动作被拒绝。');

  const taken = [...head]; // the validated window is exactly the jaw pattern
  const cCount = taken.filter(m => m === 'C').length;
  const sCount = taken.filter(m => m === 'S').length;
  const gained = cCount * PIECE_VALUE.C + sCount * PIECE_VALUE.S;
  const badgesGained = sCount;
  const turn = grab.turn;

  const rails = cut(grab.rails, {track, start, head});
  const scores = [...grab.scores];
  const badges = [...grab.badges];
  const pieces = grab.pieces.map(p => ({...p}));
  scores[turn] += gained;
  badges[turn] += badgesGained;
  pieces[turn].C += cCount;
  pieces[turn].S += sCount;

  const pulls = grab.pulls + 1;
  const nextTurn = 1 - turn;
  let over = false;
  let endReason = null;
  if (pulls >= GRAB_MAX_PULLS) {
    over = true;
    endReason = 'max-moves'; // third real pull always ends the level, legal or not
  } else if (cuts(rails).length === 0) {
    over = true;
    endReason = 'no-legal'; // next shift has no legal clamp at all
  }
  const winner = over ? grabWinner(scores) : null;

  const record = {
    n: pulls,
    turn,
    track,
    start,
    head,
    taken: head,
    c: cCount,
    s: sCount,
    pts: gained,
    steel: badgesGained,
    railsBefore: grab.rails[0],
    railsAfter: rails[0],
    scoresAfter: [...scores],
    badgesAfter: [...badges],
  };

  return {
    ...grab,
    rails,
    turn: nextTurn,
    pulls,
    scores,
    badges,
    pieces,
    moves: [...grab.moves, record],
    over,
    endReason,
    winner,
  };
}

export function setGrabTarget(grab, target) {
  const parsed = parseTarget(target.lead, target.steel);
  return {...grab, target: parsed};
}

export function adoptOpening(grab, adopted) {
  if (!adopted || !Number.isInteger(adopted.start) || !['C', 'CS', 'CSC'].includes(adopted.head)) {
    throw new RangeError('Choose a real opening clamp to adopt.');
  }
  return {...grab, adopted: {start: adopted.start, head: adopted.head}};
}

export function headLabel(head) {
  return [...head].join('–');
}

export function shiftCn(turn) {
  return GRAB_SHIFT_CN[turn] ?? `Shift ${turn + 1}`;
}
