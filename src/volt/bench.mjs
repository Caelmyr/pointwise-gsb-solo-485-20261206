// Live two-rack bench state machine for the electric work order.
// Reading happens per rack; no jaw can close until both racks are fully read.
// Empty slots stay where the jaws pulled them. Cell balances are per shift,
// shared across both racks, and only change on an actually performed pull.
import {jawCost, jawHeads, rackOf, voltRacks} from './stock.mjs';
import {applyPull, feasible, guarantees, preferredPoint, solve} from './solver.mjs';

export const defaultCaps=Object.freeze({maxMoves:5, maxCells:2});

export function mountOrder(id, caps=defaultCaps){
  const rails=voltRacks.map(r=>r.rail);
  return {
    id,
    rails,
    read:[0, 0],            // slots actually read on each rack
    turn: 0,                // Copper starts
    cells:[2, 0],           // Copper reading 2, Slate reading 0
    caps:{maxMoves:caps.maxMoves, maxCells:caps.maxCells},
    history: [],
    seal: null,
    won: null,              // set to the winning shift when the other has no move
  };
}

export function fullyRead(state){
  return state.read.every((n, track)=>n===state.rails[track].length);
}

export function readNext(state, track){
  const rack=rackOf(track);
  if (state.read[track]>=state.rails[track].length){
    throw new RangeError(`Every ${rack.name} slot has been read.`);
  }
  const read=[...state.read];
  read[track]+=1;
  return {...state, read};
}

export function legalHere(state){
  if (!fullyRead(state)) return [];
  const reading=state.cells[state.turn];
  const moves=[];
  state.rails.forEach((rail, track)=>{
    for (let start=0; start<rail.length; start++){
      for (const head of jawHeads){
        if (jawCost[head]>reading) continue;
        if (rail.startsWith(head, start)) moves.push({track, start, head});
      }
    }
  });
  return moves;
}

function longestSpan(rails){
  return Math.max(0, ...rails.flatMap(rail=>rail.split('.').filter(Boolean).map(part=>part.length)));
}

// Perform a real pull. Planned or merely inspected moves never reach here, so no
// cell is ever deducted for a branch that was not taken.
export function pull(state, move){
  if (!fullyRead(state)) throw new RangeError('Read both racks before closing a jaw.');
  if (!Number.isInteger(move.track) || !Number.isInteger(move.start) ||
      !jawHeads.includes(move.head) ||
      !state.rails[move.track]?.startsWith(move.head, move.start) ||
      jawCost[move.head]>state.cells[state.turn]){
    throw new RangeError('That jaw cannot close on those slots.');
  }
  const rails=applyPull(state.rails, move);
  const turn=state.turn;
  const cost=jawCost[move.head];
  const cells=[...state.cells];
  cells[turn]-=cost;
  const next=1-turn;
  const row={
    move, track:move.track, start:move.start, head:move.head,
    turn, cost, cellsAfter:[...cells], removed:move.head.length,
    span:longestSpan(rails), rails:[...rails],
  };
  let seal=state.seal;
  if (state.history.length===0){
    // The first actual pull is the artifact the receiving bench can inherit.
    seal={
      id:`${state.id}-L${move.track+1}-${move.start+1}-${move.head}`,
      sealedAt:1,
      rails:[...rails],
      turn:next,
      cells:[...cells],
      opening:{...row},
      caps:{...state.caps},
    };
  }
  return {...state, rails, cells, turn:next, history:[...state.history, row], seal};
}

// A fresh guarantee analysis of the live position from the Copper viewpoint.
export function outlook(state){
  const node=solve(state.rails, state.turn, state.cells[0], state.cells[1]);
  return {
    win:node.win,
    turn:state.turn,
    frontier:node.frontier,
    preferred:preferredPoint(node.frontier),
    fitsCaps:node.win && feasible(state.rails, state.turn, state.cells[0], state.cells[1],
      state.caps.maxMoves, state.caps.maxCells),
  };
}

export function guaranteePoints(state){
  return guarantees(state.rails, state.turn, state.cells[0], state.cells[1]);
}

// Tightening the caps never replays or mutates a pull; it only changes which
// guarantee may be adopted. If no winning strategy fits, the live game is kept.
export function tightenCaps(state, maxMoves, maxCells){
  if (!Number.isInteger(maxMoves) || !Number.isInteger(maxCells) || maxMoves<0 || maxCells<0){
    throw new RangeError('The cell and move caps need non-negative whole numbers.');
  }
  const caps={maxMoves, maxCells};
  const fits=feasible(state.rails, state.turn, state.cells[0], state.cells[1], maxMoves, maxCells);
  return {...state, caps, capRejected:!fits};
}

export function finishIfStuck(state){
  if (!fullyRead(state) || legalHere(state).length) return state;
  // The shift whose turn it is has no legal pull; the other shift wins.
  return {...state, won:1-state.turn};
}
