import test from 'node:test';
import assert from 'node:assert/strict';
import {jawCost, jawHeads, rackOf, voltRacks} from '../src/volt/stock.mjs';
import {advise, applyPull, counterLine, feasible, guarantees, legalMoves, preferredPoint,
  solve, sparePoint} from '../src/volt/solver.mjs';
import {defaultCaps, finishIfStuck, fullyRead, guaranteePoints, legalHere, mountOrder,
  outlook, pull, readNext, tightenCaps} from '../src/volt/bench.mjs';
import {describeMove, inherit, judge, measure, measuredLegalMoves} from '../src/volt/receiving.mjs';
import {loadOrder, reopen, saveOrder} from '../src/volt/archive.mjs';
import {pullLedgerCsv, relayCsv, slotReadingsCsv} from '../src/volt/record.mjs';

const readAll=state=>voltRacks.reduce((s, _, track)=>{
  let next=s; for (let i=next.read[track];i<next.rails[track].length;i++) next=readNext(next, track); return next;
}, state);
const move=(track, start, head)=>({track, start, head});

test('volt stock | Lake main and Twin add keep fixed shapes, marks and jaw costs',()=>{
  assert.deepEqual(voltRacks.map(r=>r.rail), ['CCSCSCSC','CSC']);
  assert.equal(rackOf(0).mark, 'LK-81');
  assert.equal(rackOf(1).mark, 'TW-40');
  assert.deepEqual(jawHeads, ['C','CS','CSC']);
  assert.deepEqual([jawCost.C, jawCost.CS, jawCost.CSC], [0,0,1]);
});

test('volt solver | opening case is a forced Copper win with two tight guarantees',()=>{
  const root=solve(['CCSCSCSC','CSC'], 0, 2, 0);
  assert.equal(root.win, true);
  assert.deepEqual(root.frontier, [{m:5,e:2},{m:7,e:0}]);
  assert.deepEqual(guarantees(['CCSCSCSC','CSC'], 0, 2, 0), [{m:5,e:2},{m:7,e:0}]);
  assert.deepEqual(preferredPoint(root.frontier), {m:5,e:2});
  assert.deepEqual(sparePoint(root.frontier), {m:7,e:0});
});

test('volt solver | both caps are tight: no dominated or stronger guarantee exists',()=>{
  const rails=['CCSCSCSC','CSC'];
  assert.equal(feasible(rails, 0, 2, 0, 5, 2), true);
  assert.equal(feasible(rails, 0, 2, 0, 7, 0), true);
  assert.equal(feasible(rails, 0, 2, 0, 5, 1), false);
  assert.equal(feasible(rails, 0, 2, 0, 4, 2), false);
  assert.equal(feasible(rails, 0, 2, 0, 6, 1), false);
  assert.equal(feasible(rails, 0, 2, 0, 7, 2), true);
});

test('volt solver | adopted min-moves policy really holds 5 moves and 2 cells on every reply',()=>{
  const start=['CCSCSCSC','CSC'];
  let worstM=0, worstE=0, leaves=0;
  function walk(rails, turn, cu, sl, plies, spent){
    const moves=legalMoves(rails, turn===0?cu:sl);
    if (!moves.length){
      assert.equal(turn, 1); // Slate is always the side stuck without a legal pull
      worstM=Math.max(worstM, plies); worstE=Math.max(worstE, spent); leaves++; return;
    }
    if (turn===0){
      const point=preferredPoint(solve(rails, 0, cu, sl).frontier);
      const options=advise(rails, cu, sl, point);
      assert.ok(options.length);
      const {move:mv}=options[0];
      walk(applyPull(rails, mv), 1, cu-jawCost[mv.head], sl, plies+1, spent+jawCost[mv.head]);
    } else {
      for (const mv of moves) walk(applyPull(rails, mv), 0, cu, sl-jawCost[mv.head], plies+1, spent);
    }
  }
  walk(start, 0, 2, 0, 0, 0);
  assert.equal(worstM, 5);
  assert.equal(worstE, 2);
  assert.ok(leaves>=2);
});

test('volt solver | spare min-cells policy trades to 7 worst moves while spending nothing',()=>{
  const start=['CCSCSCSC','CSC'];
  let worstM=0, worstE=0;
  function walk(rails, turn, cu, sl, plies, spent){
    const moves=legalMoves(rails, turn===0?cu:sl);
    if (!moves.length){ assert.equal(turn, 1); worstM=Math.max(worstM, plies); worstE=Math.max(worstE, spent); return; }
    if (turn===0){
      const point=sparePoint(solve(rails, 0, cu, sl).frontier);
      const {move:mv}=advise(rails, cu, sl, point)[0];
      walk(applyPull(rails, mv), 1, cu-jawCost[mv.head], sl, plies+1, spent+jawCost[mv.head]);
    } else {
      for (const mv of moves) walk(applyPull(rails, mv), 0, cu, sl-jawCost[mv.head], plies+1, spent);
    }
  }
  walk(start, 0, 2, 0, 0, 0);
  assert.equal(worstM, 7);
  assert.equal(worstE, 0);
});

test('volt solver | opening advice matches each guarantee and lists the real jaws',()=>{
  const rails=['CCSCSCSC','CSC'];
  const fast=advise(rails, 2, 0, {m:5,e:2}).map(o=>`${o.move.track}:${o.move.start}:${o.move.head}`).sort();
  assert.deepEqual(fast, ['0:1:CSC','0:5:CSC','1:0:CSC']);
  const free=advise(rails, 2, 0, {m:7,e:0});
  assert.equal(free.length, 11);
  assert.ok(free.every(o=>o.cost===0));
  assert.ok(free.every(o=>o.childFrontier.length)); // untaken branch guarantee still inspectable
});

test('volt solver | zero reading keeps free jaws but hides the triple jaw',()=>{
  const withTwo=legalMoves(['CCSCSCSC','CSC'], 2).length;
  const withZero=legalMoves(['CCSCSCSC','CSC'], 0).length;
  assert.equal(withTwo, 15);
  assert.equal(withZero, 11);
  assert.ok(legalMoves(['CCSCSCSC','CSC'], 0).every(m=>m.head!=='CSC'));
});

test('volt bench | jaws stay closed until both racks are actually read',()=>{
  let s=mountOrder('order-a');
  assert.equal(fullyRead(s), false);
  assert.deepEqual(legalHere(s), []);
  assert.throws(()=>pull(s, move(0,0,'C')), /Read both racks/);
  s=readNext(s, 0);
  assert.equal(s.read[0], 1);
  s=readAll(s);
  assert.equal(fullyRead(s), true);
  assert.equal(legalHere(s).length, 15);
});

test('volt bench | a real CSC pull deducts exactly one shared Copper cell',()=>{
  let s=readAll(mountOrder('order-b'));
  assert.deepEqual(s.cells, [2,0]);
  s=pull(s, move(0,1,'CSC'));
  assert.deepEqual(s.cells, [1,0]);
  assert.equal(s.history[0].cost, 1);
  assert.equal(s.turn, 1);
  assert.equal(s.rails[0], 'C...SCSC'); // emptied slots stay in place
  // Slate reads 0: triple jaw unavailable, free jaws remain.
  assert.ok(legalHere(s).every(m=>m.head!=='CSC'));
});

test('volt bench | free pulls never touch either balance and turns alternate per move',()=>{
  let s=readAll(mountOrder('order-c'));
  s=pull(s, move(0,0,'C'));
  assert.deepEqual(s.cells, [2,0]);
  assert.equal(s.turn, 1);
  assert.ok(s.seal && s.seal.sealedAt===1 && s.seal.turn===1);
  s=pull(s, move(1,0,'CS'));
  assert.deepEqual(s.cells, [2,0]);
  assert.equal(s.turn, 0);
  assert.equal(s.rails[1], '..C');
});

test('volt bench | the live outlook never recommends a dominated guarantee',()=>{
  const s=readAll(mountOrder('order-d'));
  const view=outlook(s);
  assert.equal(view.win, true);
  assert.deepEqual(view.preferred, {m:5,e:2});
  assert.equal(view.fitsCaps, true);
  assert.deepEqual(guaranteePoints(s), [{m:5,e:2},{m:7,e:0}]);
});

test('volt bench | tightening past feasibility leaves the live game untouched',()=>{
  const s=readAll(mountOrder('order-e'));
  const railsBefore=[...s.rails], cellsBefore=[...s.cells];
  const tighter=tightenCaps(s, 4, 2);
  assert.equal(tighter.capRejected, true);
  assert.deepEqual(tighter.rails, railsBefore);
  assert.deepEqual(tighter.cells, cellsBefore);
  const okay=tightenCaps(s, 5, 2);
  assert.equal(okay.capRejected, false);
  assert.deepEqual(okay.caps, {maxMoves:5, maxCells:2});
  assert.throws(()=>tightenCaps(s, -1, 0), /non-negative/);
});

test('volt bench | no legal pull loses for the shift whose turn it is',()=>{
  let s=readAll(mountOrder('order-f'));
  // Empty both racks with legal pulls, then hand over; the next shift must lose.
  for (const m of [move(1,2,'C'), move(1,0,'CS'), move(0,7,'C'), move(0,5,'CS'),
      move(0,3,'CS'), move(0,1,'CS'), move(0,0,'C')]){
    s=pull(s, m);
  }
  assert.equal(s.rails.join(''), '...........');
  assert.deepEqual(legalHere(s), []);
  const done=finishIfStuck(s);
  assert.equal(done.won, 1-s.turn);
});

test('volt receiving | only a genuinely sealed first pull can be inherited',()=>{
  assert.throws(()=>inherit(null), /real first pull/);
  const fake={id:'x', sealedAt:2, rails:['CCSCSCSC','CSC'], turn:1, cells:[2,0]};
  assert.throws(()=>inherit(fake), /real first pull/);
});

test('volt receiving | Lake slot-one single pull control accepts at reading 0',()=>{
  let s=readAll(mountOrder('order-g'));
  s=pull(s, move(0,0,'C')); // receiving control: single copper at first Lake slot
  assert.deepEqual(s.rails, ['.CSCSCSC','CSC']);
  assert.deepEqual(s.cells, [2,0]);
  let relay=inherit(s.seal);
  assert.equal(relay.probe, null);
  assert.deepEqual(measuredLegalMoves(relay), null);
  relay=judge(relay);
  assert.equal(relay.verdict.status, 'pending');
  relay=judge(measure(relay, 0));
  assert.equal(relay.verdict.status, 'accept');
  assert.deepEqual(relay.verdict.frontier, [{m:6,e:0}]);
  assert.ok(relay.verdict.legalCount>0);
});

test('volt receiving | reading 1 independently rejects with a legal Slate counterexample',()=>{
  let s=readAll(mountOrder('order-h'));
  s=pull(s, move(0,0,'C'));
  let relay=judge(measure(inherit(s.seal), 1));
  assert.equal(relay.verdict.status, 'reject');
  assert.ok(relay.counter && relay.counter.length);
  assert.deepEqual(relay.counter[0], {turn:1, track:1, start:0, head:'C', cost:0});
  // The named counter is a move the Slate shift can really make from the live racks.
  assert.ok(measuredLegalMoves(relay).some(m=>m.track===1 && m.start===0 && m.head==='C'));
  // Following the whole counter line reaches a position Copper cannot win.
  let rails=relay.rails.map(String), turn=1, cu=2, sl=1;
  for (const step of relay.counter){
    rails=applyPull(rails, step);
    if (step.turn===0) cu-=step.cost; else sl-=step.cost;
    turn=1-turn;
  }
  assert.equal(solve(rails, turn, cu, sl).win, false);
  assert.match(describeMove(relay.counter[0]), /Twin add rack slot 1, jaw C/);
});

test('volt receiving | a re-measurement changes the field reading but not the upstream order',()=>{
  let s=readAll(mountOrder('order-i'));
  s=pull(s, move(0,0,'C'));
  const cellsBefore=[...s.cells], historyBefore=s.history.length;
  let relay=judge(measure(inherit(s.seal), 1));
  assert.equal(relay.verdict.status, 'reject');
  relay=judge(measure(relay, 0));
  assert.equal(relay.verdict.status, 'accept');
  assert.deepEqual(s.cells, cellsBefore);
  assert.equal(s.history.length, historyBefore);
});

test('volt archive | a real first pull survives save and reopen with every live field',()=>{
  let s=readAll(mountOrder('order-j'));
  s=pull(s, move(0,1,'CSC'));
  s=tightenCaps(s, 5, 2);
  const {state:restored}=reopen(s);
  assert.deepEqual(restored.rails, s.rails);
  assert.deepEqual(restored.read, s.read);
  assert.equal(restored.turn, 1);
  assert.deepEqual(restored.cells, [1,0]);
  assert.deepEqual(restored.seal.id, s.seal.id);
  assert.deepEqual(restored.caps, {maxMoves:5, maxCells:2});
  assert.deepEqual(restored.history[0].head, 'CSC');
});

test('volt archive | partial reads reopen and planned branches never spent a cell',()=>{
  let s=mountOrder('order-k');
  s=readNext(s, 0); s=readNext(s, 1);
  const text=saveOrder(s);
  const {state:restored}=loadOrder(text);
  assert.deepEqual(restored.read, [1,1]);
  assert.deepEqual(restored.cells, [2,0]);
  // Inspecting advice is not a pull: balances stay untouched after reopening.
  const full=readAll(mountOrder('order-k2'));
  advise(full.rails, 2, 0, preferredPoint(guaranteePoints(full)));
  const again=loadOrder(saveOrder(full)).state;
  assert.deepEqual(again.cells, [2,0]);
  assert.equal(again.history.length, 0);
});

test('volt archive | relay verdict round-trips and corrupt files are refused',()=>{
  let s=readAll(mountOrder('order-l'));
  s=pull(s, move(0,0,'C'));
  const relay=judge(measure(inherit(s.seal), 1));
  const text=saveOrder(s, relay);
  const reopened=loadOrder(text);
  assert.equal(reopened.relay.verdict.status, 'reject');
  assert.deepEqual(reopened.relay.counter[0].head, 'C');
  assert.throws(()=>loadOrder('{"format":"cleat-line-1","id":"x"}'), /electric Cleat Line/);
  assert.throws(()=>loadOrder('{"format":"cleat-line-volt-1","id":"x","steps":[["pull",0,0,"C"]]}'), /electric Cleat Line/);
});

test('volt record | ledger shows the actual cell cost and slot CSV keeps empties in place',()=>{
  let s=readAll(mountOrder('order-m'));
  s=pull(s, move(0,1,'CSC'));
  assert.match(pullLedgerCsv(s), /1,copper,LK-81,2,CSC,1,1,0,3/);
  const slots=slotReadingsCsv(s);
  assert.match(slots, /LK-81,main,2,C,\./);
  assert.match(slots, /TW-40,add,1,C,C/);
  const first=pull(readAll(mountOrder('order-n')), move(0,0,'C'));
  const relay=judge(measure(inherit(first.seal), 1));
  assert.match(relayCsv(relay), /counterexample-1,TW-40 slot 1 C/);
});

test('volt solver | slate holding one cell still loses from the opening but changes the frontier',()=>{
  const node=solve(['CCSCSCSC','CSC'], 0, 2, 1);
  assert.equal(node.win, true);
  assert.deepEqual(node.frontier, [{m:5,e:2},{m:7,e:1}]);
  assert.equal(counterLine(['CCSCSCSC','CSC'], 0, 2, 1), null);
});

test('volt bench | default caps match the adopted guarantee and remain immutable',()=>{
  assert.deepEqual(defaultCaps, {maxMoves:5, maxCells:2});
  assert.throws(()=>{ defaultCaps.maxMoves=4; }, TypeError);
});

test('volt bench | planning every legal branch spends no cell until a pull is really made',()=>{
  const s=readAll(mountOrder('order-p'));
  const branches=legalHere(s);
  assert.equal(branches.length, 15);
  // Inspecting branches, including the four CSC options, changes nothing.
  for (const point of guaranteePoints(s)) advise(s.rails, 2, 0, point);
  assert.deepEqual(s.cells, [2,0]);
  assert.equal(s.history.length, 0);
  // A rejected, unaffordable jaw cannot be pulled at a zero reading.
  const slateTurn=pull(s, move(0,0,'C'));
  assert.equal(slateTurn.cells[1], 0);
  assert.throws(()=>pull(slateTurn, move(1,0,'CSC')), /cannot close/);
  assert.deepEqual(slateTurn.cells, [2,0]);
});

test('volt bench | one shift balance is shared across both racks, the other stays independent',()=>{
  let s=readAll(mountOrder('order-q'));
  s=pull(s, move(1,0,'CSC')); // Copper triple jaw on the Twin add rack
  assert.deepEqual(s.cells, [1,0]);
  s=pull(s, move(0,0,'C'));   // Slate free pull on Lake
  assert.deepEqual(s.cells, [1,0]);
  s=pull(s, move(0,3,'CSC')); // second Copper triple jaw, now on Lake
  assert.deepEqual(s.cells, [0,0]);
  assert.equal(s.history.filter(r=>r.cost===1).length, 2);
  // At 0 cells the triple jaw disappears but free pulls remain legal.
  assert.ok(legalHere(s).length>0);
  assert.ok(legalHere(s).every(m=>m.head!=='CSC'));
});

test('volt archive | cap and step tampering is refused rather than silently played',()=>{
  const good=saveOrder(readAll(mountOrder('order-r')));
  const parsed=JSON.parse(good);
  parsed.caps={maxMoves:-1, maxCells:2};
  assert.throws(()=>loadOrder(JSON.stringify(parsed)), /electric Cleat Line/);
  const bad=JSON.parse(good);
  bad.steps.push(['pull', 9, 0, 'C']);
  assert.throws(()=>loadOrder(JSON.stringify(bad)), RangeError);
  const unknown=JSON.parse(good);
  unknown.steps.push(['weld']);
  assert.throws(()=>loadOrder(JSON.stringify(unknown)), /unknown operation/);
});

test('volt solver | every advised Copper move is truly legal and affordable at the reading',()=>{
  const rails=['CCSCSCSC','CSC'];
  for (const point of guarantees(rails, 0, 2, 0)){
    for (const {move, cost} of advise(rails, 2, 0, point)){
      assert.ok(legalMoves(rails, 2).some(m=>m.track===move.track && m.start===move.start && m.head===move.head));
      assert.ok(cost<=2);
    }
  }
});
