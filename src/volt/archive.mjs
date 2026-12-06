// Persistence for the electric work order. A saved piece is a validated snapshot
// plus an operation log; reopening rebuilds the live position by replaying the
// log, so pre-planned or untaken replies can never have deducted a cell.
import {mountOrder, pull, readNext} from './bench.mjs';
import {inherit, judge, measure} from './receiving.mjs';

const format='cleat-line-volt-1';
const maxSteps=240;

export function saveOrder(state, relay=null){
  const payload={
    format, id:state.id, caps:{...state.caps}, steps:state.history.length
      ? [...state.read.flatMap((n, track)=>Array.from({length:n}, ()=>['read', track]))]
        .concat(state.history.map(row=>['pull', row.track, row.start, row.head]))
      : state.read.flatMap((n, track)=>Array.from({length:n}, ()=>['read', track])),
    relay: relay ? serializeRelay(relay) : null,
  };
  return JSON.stringify(payload, null, 2)+'\n';
}

function serializeRelay(relay){
  return {
    parent:relay.parent,
    seal:relay.seal,
    rails:[...relay.rails],
    copperCells:relay.copperCells,
    probe:relay.probe,
  };
}

function validate(raw){
  if (raw?.format!==format || typeof raw.id!=='string' || !/^[a-z0-9-]{1,80}$/.test(raw.id) ||
      !Array.isArray(raw.steps) || raw.steps.length>maxSteps || !raw.steps.every(Array.isArray) ||
      !raw.caps || !Number.isInteger(raw.caps.maxMoves) || !Number.isInteger(raw.caps.maxCells) ||
      raw.caps.maxMoves<0 || raw.caps.maxCells<0){
    throw new RangeError('Choose an electric Cleat Line work order file.');
  }
  return raw;
}

export function loadOrder(text){
  const raw=validate(JSON.parse(text));
  let state=mountOrder(raw.id, raw.caps);
  for (const step of raw.steps){
    if (step[0]==='read') state=readNext(state, step[1]);
    else if (step[0]==='pull') state=pull(state, {track:step[1], start:step[2], head:step[3]});
    else throw new RangeError('The work order log contains an unknown operation.');
  }
  let relay=null;
  if (raw.relay){
    relay=inherit(raw.relay.seal);
    // Replay only real local measurements; they never touch the upstream order.
    if (raw.relay.probe!==null) relay=judge(measure(relay, raw.relay.probe));
  }
  return {state, relay};
}

// Round-trip equality helper used by the bench and the tests.
export function reopen(state, relay=null){
  return loadOrder(saveOrder(state, relay));
}

export function newId(){ return crypto.randomUUID(); }
