// CSV records for the electric work order: slot readings, the actual pull ledger
// (with per-pull cell deductions) and the receiving bench's independent verdict.
import {rackOf} from './stock.mjs';

function csv(columns, rows){
  return [columns, ...rows].map(cells=>cells.join(',')).join('\n')+'\n';
}

export function slotReadingsCsv(state){
  const rows=[];
  state.rails.forEach((rail, track)=>{
    const rack=rackOf(track);
    for (let i=0; i<rail.length; i++){
      rows.push([rack.mark, rack.kind, i+1, i<state.read[track]?rack.rail[i]:'?',
        i<state.read[track]?rail[i]:'?']);
    }
  });
  return csv(['rack','kind','slot','original','current'], rows);
}

export function pullLedgerCsv(state){
  return csv(['move','shift','rack','slot','jaw','cellCost','copperLeft','slateLeft','removed','span','rails'],
    state.history.map((row, i)=>[
      i+1, row.turn===0?'copper':'slate', rackOf(row.track).mark, row.start+1, row.head,
      row.cost, row.cellsAfter[0], row.cellsAfter[1], row.removed, row.span, row.rails.join(' | '),
    ]));
}

export function relayCsv(relay){
  if (!relay?.verdict) return csv(['parent','status'],[['','no verdict']]);
  const rows=[
    [relay.parent,'artifact',relay.seal.id],
    [relay.parent,'copperCells',relay.copperCells],
    [relay.parent,'slateTripleJawReading',relay.probe??'pending'],
    [relay.parent,'legalReplies',relay.verdict.legalCount??''],
    [relay.parent,'verdict',relay.verdict.status],
  ];
  if (relay.counter?.length){
    relay.counter.forEach((move, i)=>rows.push(
      [relay.parent,`counterexample-${i+1}`,
        `${rackOf(move.track).mark} slot ${move.start+1} ${move.head}${move.cost?' (1 cell)':''}`]));
  }
  return csv(['parent','field','value'], rows);
}
