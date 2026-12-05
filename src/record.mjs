import {count,original} from './stock.mjs';

export function oldStrip(rails){
  const totals=count(rails);
  return Array.from({length:16},(_,i)=>i<8?(i<totals.C?'C':'.'):(i-8<totals.S?'S':'.'));
}

export const inks=Object.freeze({C:'#bc783f',S:'#506b72','.':'#e7e2d6'});

export function paintOld(canvas,rails){
  const ctx=canvas.getContext('2d');
  for(const [i,symbol] of oldStrip(rails).entries()){
    ctx.fillStyle=inks[symbol];ctx.fillRect(i%8,Math.floor(i/8),1,1);
  }
}

function csv(columns,rows){return [columns,...rows].map(row=>row.join(',')).join('\n')+'\n';}

export function readsCsv(state){
  return csv(['rack','slot','original','current'],[...original(state.key).rails[0]].map((piece,i)=>[
    original(state.key).mark,i+1,i<state.read?piece:'?',i<state.read?state.rails[0][i]:'?',
  ]));
}

export function movesCsv(state){
  return csv(['turn','shift','slot','head','remaining','removed','span','next','value'],state.history.map((row,i)=>[
    i+1,row.turn+1,row.start+1,row.head,row.rails[0],row.removed,row.span,row.next+1,row.value,
  ]));
}

export function receiptCsv(r){
  return csv(['seal','side','slot','read','next','value','status'],r.reads.map((material,i)=>[
    r.seal,r.sideMark,i+1,material,r.turn+1,r.value,r.status,
  ]));
}
