// Guaranteed-win solver for the two-rack electric work order.
// State: rails = [lake, twin] strings with '.' for slots left empty in place;
// turn 0 = Copper, 1 = Slate. Each shift has its own shared cell balance across
// both racks. C and CS are free; an actual CSC pull costs one cell of the acting
// shift. A shift reading 0 can still use every free jaw.
//
// The solver returns the non-dominated guarantee frontier of (m, e):
//   m = worst-case total remaining plies until the opponent has no legal move
//   e = largest number of Copper cells the strategy may actually spend
// Dominated points (another point with no larger m and no larger e) are removed.
import {jawCost, jawHeads} from './stock.mjs';

export function legalMoves(rails, turnCells){
  const moves=[];
  rails.forEach((rail, track)=>{
    for (let start=0; start<rail.length; start++){
      for (const head of jawHeads){
        if (jawCost[head] > turnCells) continue; // not affordable with this reading
        if (rail.startsWith(head, start)) moves.push({track, start, head});
      }
    }
  });
  return moves;
}

export function applyPull(rails, move){
  if (!Number.isInteger(move.track) || !Number.isInteger(move.start) ||
      !jawHeads.includes(move.head) || !rails[move.track]?.startsWith(move.head, move.start)) {
    throw new RangeError('That jaw cannot close on those slots.');
  }
  return rails.map((rail, i)=>i===move.track
    ? rail.slice(0, move.start)+'.'.repeat(move.head.length)+rail.slice(move.start+move.head.length)
    : rail);
}

const memo=new Map();
const stateKey=(rails, turn, copperCells, slateCells)=>
  `${rails.join('|')}#${turn}#${copperCells}#${slateCells}`;

function undominated(points){
  const unique=new Map();
  for (const p of points) unique.set(`${p.m}/${p.e}`, {m:p.m, e:p.e});
  const list=[...unique.values()];
  return list.filter(p=>!list.some(q=>q!==p && q.m<=p.m && q.e<=p.e))
    .sort((a,b)=>a.m-b.m || a.e-b.e);
}

// {win, frontier:[{m,e}]} where win is always from the Copper shift's perspective.
export function solve(rails, turn, copperCells, slateCells){
  const key=stateKey(rails, turn, copperCells, slateCells);
  const cached=memo.get(key);
  if (cached) return cached;
  const reading=turn===0?copperCells:slateCells;
  const moves=legalMoves(rails, reading);
  let result;
  if (!moves.length){
    // The shift to move has no legal pull and therefore loses.
    result={win:turn===1, frontier:turn===1?[{m:0, e:0}]:[]};
  } else if (turn===0){
    // Copper chooses: a winning branch is enough; guarantees are OR-picks.
    const options=[];
    for (const move of moves){
      const child=solve(applyPull(rails, move), 1, copperCells-jawCost[move.head], slateCells);
      if (child.win){
        for (const p of child.frontier){
          options.push({m:1+p.m, e:jawCost[move.head]+p.e});
        }
      }
    }
    result=options.length?{win:true, frontier:undominated(options)}:{win:false, frontier:[]};
  } else {
    // Slate may answer with ANY legal move: Copper wins only if every branch wins.
    let allWin=true;
    let combos=[[]];
    for (const move of moves){
      const child=solve(applyPull(rails, move), 0, copperCells, slateCells-jawCost[move.head]);
      if (!child.win){ allWin=false; break; }
      const grown=[];
      for (const combo of combos) for (const p of child.frontier) grown.push([...combo, p]);
      combos=grown;
    }
    if (!allWin){
      result={win:false, frontier:[]};
    } else {
      const options=combos.map(combo=>({
        m:1+Math.max(...combo.map(p=>p.m)),
        e:Math.max(...combo.map(p=>p.e)),
      }));
      result={win:true, frontier:undominated(options)};
    }
  }
  memo.set(key, result);
  return result;
}

export function guarantees(rails, turn, copperCells, slateCells){
  return solve(rails.map(String), turn, copperCells, slateCells).frontier;
}

// Is some winning strategy available whose worst-case move count is at most maxMoves
// and whose Copper spend is at most maxCells? The caps are independent tighteners.
export function feasible(rails, turn, copperCells, slateCells, maxMoves, maxCells){
  if (!Number.isInteger(maxMoves) || !Number.isInteger(maxCells) || maxMoves<0 || maxCells<0) {
    throw new RangeError('The cell and move caps need non-negative whole numbers.');
  }
  function walk(rails, turn, cu, sl, moveRoom, cellRoom){
    if (moveRoom<0 || cellRoom<0) return false;
    const moves=legalMoves(rails, turn===0?cu:sl);
    if (!moves.length) return turn===1;
    if (turn===0){
      return moves.some(move=>walk(applyPull(rails, move), 1, cu-jawCost[move.head], sl,
        moveRoom-1, cellRoom-jawCost[move.head]));
    }
    return moves.every(move=>walk(applyPull(rails, move), 0, cu, sl-jawCost[move.head],
      moveRoom-1, cellRoom));
  }
  return walk(rails.map(String), turn, copperCells, slateCells, maxMoves, maxCells);
}

const byMoves=(a,b)=>a.m-b.m || a.e-b.e;
const byCells=(a,b)=>a.e-b.e || a.m-b.m;

// The adopted policy: minimize worst moves first, then cell spend. No dominated
// guarantee can ever be selected because the frontier is already undominated.
export function preferredPoint(frontier){
  return [...frontier].sort(byMoves)[0] ?? null;
}
export function sparePoint(frontier){
  return [...frontier].sort(byCells)[0] ?? null;
}

// Concrete advised Copper moves that attain the chosen guarantee point at this
// live position. Each entry carries the child guarantee so an untaken branch can
// still be inspected without spending anything.
export function advise(rails, copperCells, slateCells, point){
  if (!point) return [];
  const node=solve(rails.map(String), 0, copperCells, slateCells);
  if (!node.win) return [];
  return legalMoves(rails, copperCells).flatMap(move=>{
    const child=solve(applyPull(rails, move), 1, copperCells-jawCost[move.head], slateCells);
    const matches=child.win && child.frontier.some(p=>
      1+p.m===point.m && jawCost[move.head]+p.e===point.e);
    return matches ? [{move, cost:jawCost[move.head], childFrontier:child.frontier}] : [];
  });
}

// A legal opponent line that actually defeats Copper from the given position.
// Used by the receiving bench as a concrete reject counterexample.
export function counterLine(rails, turn, copperCells, slateCells){
  const line=[];
  let r=rails.map(String), t=turn, cu=copperCells, sl=slateCells;
  for (let guard=0; guard<64; guard++){
    const node=solve(r, t, cu, sl);
    if (node.win) return null; // Copper is already guaranteed to win
    const moves=legalMoves(r, t===0?cu:sl);
    if (!moves.length) break; // current shift is lost; the line is complete
    let chosen=null;
    for (const move of moves){
      const child=solve(applyPull(r, move), 1-t, t===0?cu-jawCost[move.head]:cu,
        t===1?sl-jawCost[move.head]:sl);
      if (!child.win){ chosen=move; break; }
    }
    if (!chosen) return null;
    line.push({turn:t, ...chosen, cost:jawCost[chosen.head]});
    r=applyPull(r, chosen);
    if (t===0) cu-=jawCost[chosen.head]; else sl-=jawCost[chosen.head];
    t=1-t;
  }
  return line;
}
