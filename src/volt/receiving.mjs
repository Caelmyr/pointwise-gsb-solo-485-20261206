// Receiving bench: inherits one sealed artifact whose first move was genuinely
// pulled, then judges the position where the Slate shift is to move. It works
// only from the two racks' current condition and the newly measured legal moves,
// and re-checks the reading available to Slate's triple jaw (tried at 0 then 1).
// Changing a field reading never rewrites an upstream pull or cell deduction.
import {jawCost, rackOf, voltRacks} from './stock.mjs';
import {counterLine, legalMoves, solve} from './solver.mjs';

export function inherit(seal){
  if (!seal?.id || seal.sealedAt!==1 || !Array.isArray(seal.rails) || seal.turn!==1){
    throw new RangeError('The relay only accepts a sealed artifact with a real first pull.');
  }
  return {
    parent:seal.id,
    seal:JSON.parse(JSON.stringify(seal)),
    rails:seal.rails.map(String),
    copperCells:seal.cells[0],
    probe:null,            // measured reading available to Slate's CSC jaw
    verdict:null,
    counter:null,
  };
}

// The receiver measures the reading itself, first trying 0 then 1. Re-measuring
// only overwrites the local reading; upstream records stay untouched.
export function measure(relay, reading){
  if (!Number.isInteger(reading) || reading<0 || reading>1){
    throw new RangeError('Try the Slate triple-jaw reading at 0 first, then 1.');
  }
  return {...relay, probe:reading};
}

export function measuredLegalMoves(relay){
  if (relay.probe===null) return null;
  return legalMoves(relay.rails, relay.probe);
}

// Independent judgment of whether Copper is still guaranteed to win, based on
// the two current racks and the actually available legal replies.
export function judge(relay){
  if (relay.probe===null) return {...relay, verdict:{status:'pending', reason:'Slate triple-jaw reading not measured yet.'}};
  const slateCells=relay.probe;
  const node=solve(relay.rails, 1, relay.copperCells, slateCells);
  if (node.win){
    return {...relay, verdict:{status:'accept', statusText:'Copper still guaranteed to win.',
      frontier:node.frontier, slateCells, legalCount:legalMoves(relay.rails, slateCells).length}, counter:null};
  }
  const counter=counterLine(relay.rails, 1, relay.copperCells, slateCells);
  return {...relay, verdict:{status:'reject', statusText:'Copper is no longer guaranteed to win.',
    slateCells, legalCount:legalMoves(relay.rails, slateCells).length}, counter};
}

export function describeMove(move){
  const rack=rackOf(move.track);
  return `${rack.name} slot ${move.start+1}, jaw ${[...move.head].join('–')}` +
    (jawCost[move.head]?` (1 cell)`:' (free)');
}

export function relayRails(relay){
  return voltRacks.map((rack, track)=>({...rack, rail:relay.rails[track]}));
}
