// Fixtures for the electric chuck work order.
// The order keeps the original jaw directions, slot semantics and rack marks:
// Lake is the original main rack, Twin is the independent add rack.
import {extensions, heads, rigs, shifts as shiftNames} from '../stock.mjs';

export const voltRacks=Object.freeze([
  Object.freeze({key:'lake', kind:'main', name:'Lake main rack', mark:rigs.lake.mark, rail:rigs.lake.rails[0]}),
  Object.freeze({key:'twin', kind:'add', name:'Twin add rack', mark:extensions.twin.mark, rail:extensions.twin.rail}),
]);

export const jawHeads=heads; // ['C','CS','CSC'] — forward only, same native patterns
// Single copper (C) and copper-steel (CS) jaws use no cell.
// The copper-steel-copper triple jaw (CSC) consumes one cell of the acting shift
// for every pull that is actually made.
export const jawCost=Object.freeze({C:0, CS:0, CSC:1});
export const shifts=shiftNames; // ['Copper shift','Slate shift']
export const rackOf=track=>voltRacks[track];

export function fixture(index){
  const rack=voltRacks[index];
  if (!rack) throw new RangeError('Mount a Lake main rack and a Twin add rack.');
  return rack;
}
