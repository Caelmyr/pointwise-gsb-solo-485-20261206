import test from 'node:test';
import assert from 'node:assert/strict';
import {cuts} from '../src/play.mjs';
import {original} from '../src/stock.mjs';
import {begin,load,save,take} from '../src/archive.mjs';
import {
  GRAB_MAX_PULLS,
  createGrab,
  grabPull,
  makeGrab,
  parseTarget,
} from '../src/grab.mjs';
import {
  adviceAfterSecond,
  analyzeOpenings,
  planOpening,
} from '../src/strategy.mjs';

function scannedLake() {
  let s = begin('lake', 'grab-test-id');
  for (let i = 0; i < 8; i++) s = take(s, ['read']);
  return s;
}
function grabStarted(target = {lead: 3, steel: 1}) {
  return take(scannedLake(), ['grab-start', target.lead, target.steel]);
}
function play(steps) {
  return steps.reduce((s, step) => take(s, step), grabStarted());
}
const labels = moves => moves.map(m => `s${m.start + 1}${m.head}`);

test('grab | Lake rack is exactly the read sequence CCSCSCSC', () => {
  assert.deepEqual(original('lake').rails, ['CCSCSCSC']);
  const s = scannedLake();
  assert.equal(s.bench.read, 8);
  assert.deepEqual(s.bench.rails, ['CCSCSCSC']);
  assert.equal(s.grab, null); // entry is an explicit new-level action
});

test('grab | the prescribed first pull slot4 C-S gives CCS..CSC, 5 points and 1 steel badge to Copper', () => {
  const s = take(grabStarted(), ['grab-pull', 3, 'CS']);
  const g = s.grab;
  assert.deepEqual(s.bench.rails, ['CCSCSCSC']); // original bench never moves
  assert.equal(g.rails[0], 'CCS..CSC');
  assert.deepEqual(g.scores, [5, 0]);
  assert.deepEqual(g.badges, [1, 0]);
  assert.deepEqual(g.pieces, [{C: 1, S: 1}, {C: 0, S: 0}]);
  assert.equal(g.pulls, 1);
  assert.equal(g.turn, 1); // Slate to play
  assert.equal(g.over, false);
  assert.equal(g.winner, null);
  const m = g.moves[0];
  assert.deepEqual({
    n: m.n, turn: m.turn, start: m.start, head: m.head, taken: m.taken,
    c: m.c, s: m.s, pts: m.pts, steel: m.steel,
    before: m.railsBefore, after: m.railsAfter,
  }, {
    n: 1, turn: 0, start: 3, head: 'CS', taken: 'CS',
    c: 1, s: 1, pts: 5, steel: 1,
    before: 'CCSCSCSC', after: 'CCS..CSC',
  });
  assert.deepEqual(labels(cuts(g.rails)), ['s1C', 's2C', 's2CS', 's6C', 's6CS', 's6CSC', 's8C']);
});

test('grab | canonical line slot4 CS -> slate slot6 CSC -> copper slot2 CS ends 10:7 with 2 Copper badges', () => {
  let s = play([
    ['grab-pull', 3, 'CS'],    // Copper: slots 4-5 C-S
    ['grab-pull', 5, 'CSC'],   // Slate:  slots 6-8 C-S-C
    ['grab-pull', 1, 'CS'],    // Copper: slots 2-3 C-S
  ]);
  const g = s.grab;
  assert.equal(g.rails[0], 'C.......'); // slot 1 C still present
  assert.deepEqual(g.scores, [10, 7]);
  assert.deepEqual(g.badges, [2, 1]);
  // Copper real takings: move1 CS = C1 S1; move3 CS = C1 S1 -> C2 S2
  assert.deepEqual(g.pieces[0], {C: 2, S: 2});
  // Slate real takings: CSC = C2 S1
  assert.deepEqual(g.pieces[1], {C: 2, S: 1});
  assert.equal(g.pulls, 3);
  assert.equal(GRAB_MAX_PULLS, 3);
  assert.equal(g.over, true);
  assert.equal(g.endReason, 'max-moves');
  assert.equal(g.winner, 0);
  assert.equal(cuts(g.rails).length, 1); // slot1 C is still a legal clamp
  // but the level is closed: another pull is rejected even though a legal jaw exists
  assert.throws(() => take(s, ['grab-pull', 0, 'C']), /已经结束/);
  assert.equal(s.grab.pulls, 3);
});

test('grab | after the first two real moves save/export-style replay preserves board, points, badges, remaining moves and turn', () => {
  const s = play([
    ['grab-pull', 3, 'CS'],
    ['grab-pull', 5, 'CSC'],
  ]);
  const g = s.grab;
  assert.equal(g.rails[0], 'CCS.....');
  assert.deepEqual(g.scores, [5, 7]);
  assert.deepEqual(g.badges, [1, 1]);
  assert.equal(g.pulls, 2);
  assert.equal(g.turn, 0); // Copper's third hand
  assert.equal(g.over, false);
  assert.equal(g.adopted.start, 3);
  assert.equal(g.adopted.head, 'CS');

  const restored = load(save(s));
  assert.deepEqual(restored.grab, g);
  assert.equal(restored.grab.turn, 0);
  assert.equal(restored.grab.pulls, 2);
  assert.equal(restored.grab.rails[0], 'CCS.....');
  assert.deepEqual(restored.grab.scores, [5, 7]);
  assert.deepEqual(restored.grab.badges, [1, 1]);

  // Continue on the reopened page with the real third hand.
  const done = take(restored, ['grab-pull', 1, 'CS']);
  assert.deepEqual(done.grab.scores, [10, 7]);
  assert.deepEqual(done.grab.badges, [2, 1]);
  assert.equal(done.grab.over, true);
  const reopenedDone = load(save(done));
  assert.deepEqual(reopenedDone.grab.scores, [10, 7]);
  assert.equal(reopenedDone.grab.endReason, 'max-moves');
});

test('grab | the alternative Pareto plan slot4 CSC is a real playable tradeoff ending 9:5 with one Copper badge', () => {
  const s = play([
    ['grab-pull', 3, 'CSC'], // Plan B opening: slots 4-6 C-S-C, +7 / +1 badge
    ['grab-pull', 1, 'CS'],  // Slate worst-branch reply: slots 2-3 C-S, +5 / +1
    ['grab-pull', 0, 'C'],   // Copper only single-C closers remain; slot1 C +2
  ]);
  const g = s.grab;
  assert.equal(g.rails[0], '......SC');
  assert.deepEqual(g.scores, [9, 5]);
  assert.deepEqual(g.badges, [1, 1]);
  assert.equal(g.winner, 0);
  assert.equal(g.endReason, 'max-moves');
});

test('strategy | default targets leave exactly two Pareto plans and the system adopts slot4 CS', () => {
  const analysis = analyzeOpenings(['CCSCSCSC'], {lead: 3, steel: 1});
  assert.equal(analysis.plans.length, 11);
  assert.deepEqual(analysis.pareto.map(p => p.label), ['slot4:CS', 'slot4:CSC']);
  const A = analysis.plans.find(p => p.label === 'slot4:CS');
  const B = analysis.plans.find(p => p.label === 'slot4:CSC');
  assert.equal(A.worstLead, 3);
  assert.equal(A.minSteel, 2);
  assert.equal(A.feasible, true);
  assert.equal(A.steelGuaranteeAtLead(3), 2); // joint (3,2) guarantee
  assert.equal(B.worstLead, 4);
  assert.equal(B.minSteel, 1);
  assert.equal(B.feasible, true); // guarantees default (3,1)
  assert.equal(B.steelGuaranteeAtLead(4), 1);
  assert.deepEqual(analysis.system.move, {track: 0, start: 3, head: 'CS'});

  // The canonical tight branch: Slate slot6 CSC forces Copper slot2 CS -> (3,2)
  const tight = A.perBranch.find(pb => pb.branch.response.start === 5 && pb.branch.response.head === 'CSC');
  const winning = tight.branch.options.find(o => o.move && o.move.start === 1 && o.move.head === 'CS');
  assert.deepEqual(winning.outcome, {
    cu: 10, sl: 7, lead: 3, steel: 2, slateSteel: 1,
    board: 'C.......', over: true, endReason: 'max-moves',
  });
  assert.ok(tight.branch.options.some(o => o.outcome.lead >= 3 && o.outcome.steel >= 2));
});

test('strategy | target lead4 + 2 steel has no guaranteed opening and the console stays at opening', () => {
  const hard = analyzeOpenings(['CCSCSCSC'], {lead: 4, steel: 2});
  assert.equal(hard.anyFeasible, false);
  assert.ok(hard.plans.every(p => p.feasible === false));
  assert.deepEqual(hard.pareto.map(p => [`${p.label}`, p.worstLead, p.minSteel]), [
    ['slot4:CS', 3, 2],
    ['slot4:CSC', 4, 1],
  ]);
  // Steel-first system pick stays the badge-rich plan; nothing is pulled.
  assert.deepEqual(hard.system.move, {track: 0, start: 3, head: 'CS'});
  const s = take(grabStarted({lead: 4, steel: 2}), ['grab-target', 4, 2]);
  assert.deepEqual(s.grab.target, {lead: 4, steel: 2});
  assert.equal(s.grab.pulls, 0);
  assert.deepEqual(s.grab.scores, [0, 0]);
  assert.equal(s.grab.over, false);
  const restored = load(save(s));
  assert.deepEqual(restored.grab.target, {lead: 4, steel: 2});
  assert.equal(restored.grab.pulls, 0);
});

test('strategy | after a changed real Slate reply the closing advice follows the actual board', () => {
  // Variant: Copper still opens slot4 CS, but Slate changes to slot2 C-S.
  const s = play([
    ['grab-pull', 3, 'CS'],
    ['grab-pull', 1, 'CS'],
  ]);
  assert.equal(s.grab.rails[0], 'C....CSC');
  const advice = adviceAfterSecond(s.grab, s.grab.target);
  assert.equal(advice.options[0].move.start, 5);
  assert.equal(advice.options[0].move.head, 'CSC'); // best joint result: 12:5 lead 7, 2 badges
  assert.equal(advice.options[0].outcome.cu, 12);
  assert.equal(advice.options[0].outcome.sl, 5);
  assert.equal(advice.options[0].recommended, true);

  // The human is free to take a different real third clamp, e.g. slot6 C-S:
  const ended = take(s, ['grab-pull', 5, 'CS']);
  assert.deepEqual(ended.grab.scores, [10, 5]);
  assert.deepEqual(ended.grab.badges, [2, 1]);
  assert.equal(ended.grab.rails[0], 'C......C');
  assert.equal(ended.grab.winner, 0);
});

test('strategy | another changed response Slate slot6 CS leaves slot2 CS as the live recommendation', () => {
  const s = play([
    ['grab-pull', 3, 'CS'],
    ['grab-pull', 5, 'CS'],
  ]);
  assert.equal(s.grab.rails[0], 'CCS....C');
  const advice = adviceAfterSecond(s.grab);
  assert.equal(advice.options[0].move.start, 1);
  assert.equal(advice.options[0].move.head, 'CS');
  const ended = take(s, ['grab-pull', 1, 'CS']);
  assert.deepEqual(ended.grab.scores, [10, 5]);
  assert.deepEqual(ended.grab.badges, [2, 1]);
});

test('grab | rejected clamps and bad target configs change nothing', () => {
  const s = grabStarted();
  const snapshot = JSON.stringify(s.grab);
  assert.throws(() => grabPull(s.grab, {start: 0, head: 'CSC'}), /不合法/); // CCS != CSC
  assert.throws(() => grabPull(s.grab, {start: 0, head: 'CS'}), /不合法/);  // CC != CS
  assert.equal(JSON.stringify(s.grab), snapshot);
  assert.throws(() => take(s, ['grab-pull', 0, 'CSC']), /不合法/);
  assert.equal(s.grab.pulls, 0);
  assert.deepEqual(s.grab.scores, [0, 0]);
  assert.throws(() => parseTarget(-1, 1), /整数/);
  assert.throws(() => parseTarget(3, 4), /整数/);
  assert.throws(() => parseTarget('x', 1), /整数/);
  assert.throws(() => take(scannedLake(), ['grab-start', -1, 1]), /整数/);
  // entering before all reads is rejected
  const partial = take(begin('lake', 'x'), ['read']);
  assert.throws(() => take(partial, ['grab-start', 3, 1]), /Read all original slots/);
});

test('grab | early no-legal end stops the level before three pulls and still scores the real winner', () => {
  const g = makeGrab(['CS'], {key: 'custom'});
  const after = grabPull(g, {start: 0, head: 'C'}); // remove the leading C -> isolated S
  assert.equal(after.rails[0], '.S');
  assert.equal(after.over, true);
  assert.equal(after.endReason, 'no-legal');
  assert.equal(after.pulls, 1);
  assert.deepEqual(after.scores, [2, 0]);
  assert.equal(after.winner, 0);
  assert.throws(() => grabPull(after, {start: 1, head: 'C'}), /已经结束/);
});

test('archive | old-format shifts without grab ops still reopen with grab disabled', () => {
  function oldSource() {
    let st = begin('lime', 'rack-a');
    for (let i = 0; i < 8; i++) st = take(st, ['read']);
    st = take(st, ['pull', 3, 'C']);
    st = take(st, ['seal']);
    return st;
  }
  const old = oldSource();
  const text = save(old);
  const raw = JSON.parse(text);
  assert.equal(raw.format, 'cleat-line-1');
  assert.ok(!raw.steps.some(step => step[0].startsWith('grab')));
  const restored = load(text);
  assert.equal(restored.grab, null);
  assert.deepEqual(restored.bench, old.bench);
  assert.equal(restored.bench.seal.id, 'rack-a-4-C');
  // the original no-move-loss rules remain directly playable
  const again = take(restored, ['pull', 0, 'C']);
  assert.equal(again.bench.turn, 0);
  assert.equal(again.grab, null);
});

test('strategy | every Lake opening has a finite branch tree and plan metrics are self-consistent', () => {
  for (const opening of cuts(['CCSCSCSC'])) {
    const p = planOpening(['CCSCSCSC'], opening, {lead: 3, steel: 1});
    assert.ok(p.responseCount >= 1);
    assert.equal(p.worstLead, Math.min(...p.perBranch.map(x => x.bestLead)));
    assert.equal(p.minSteel, Math.min(...p.perBranch.map(x => x.bestSteel)));
    for (const pb of p.perBranch) {
      const options = pb.branch.options;
      assert.ok(options.length >= 1);
      for (const opt of options) {
        assert.ok(Number.isInteger(opt.outcome.lead));
        assert.ok(opt.outcome.steel >= 0 && opt.outcome.steel <= 2);
      }
      assert.ok(pb.bestLead >= Math.min(...options.map(o => o.outcome.lead)));
    }
  }
  const g = createGrab('lake');
  assert.deepEqual(g.rails, ['CCSCSCSC']);
  assert.equal(g.turn, 0);
});
