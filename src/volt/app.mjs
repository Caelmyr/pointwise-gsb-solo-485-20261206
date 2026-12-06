import {jawCost, rackOf, shifts, voltRacks} from './stock.mjs';
import {advise, sparePoint} from './solver.mjs';
import {finishIfStuck, fullyRead, legalHere, mountOrder, outlook, pull, readNext, tightenCaps} from './bench.mjs';
import {describeMove, inherit, judge, measure, measuredLegalMoves, relayRails} from './receiving.mjs';
import {loadOrder, newId, saveOrder} from './archive.mjs';
import {pullLedgerCsv, relayCsv, slotReadingsCsv} from './record.mjs';

const at=id=>document.getElementById(id);
const storeKey='cleat-line-volt-order';
let state=mountOrder(newId());
let relay=null;
let selected={track:0, start:0, head:'C'};

function say(text){ at('message').textContent=text; }
function cellTag(head){
  const span=document.createElement('span');
  span.className='tag '+(jawCost[head]?'cell':'free');
  span.textContent=jawCost[head]?'1 cell':'free';
  return span;
}
function rackCard(rack, track){
  const card=document.createElement('div');
  card.className='rackcard'+(track===1?' twin':'');
  const head=document.createElement('div');
  head.className='shead';
  const h=document.createElement('h3'); h.textContent=`${rack.name} · ${rack.mark}`;
  const mark=document.createElement('span'); mark.className='mark';
  mark.textContent=`${state.read[track]}/${state.rails[track].length} read`;
  head.append(h, mark);
  const bar=document.createElement('div'); bar.className='readbar';
  const fill=document.createElement('i');
  fill.style.width=`${100*state.read[track]/state.rails[track].length}%`;
  bar.append(fill);
  const grid=document.createElement('div'); grid.className='slots';
  const rail=state.rails[track];
  [...rail].forEach((material, i)=>{
    const shown=i<state.read[track];
    const tile=document.createElement('button');
    tile.className='slot'; tile.dataset.piece=shown?material:'?'; tile.dataset.slot=i+1;
    const number=document.createElement('small'); number.textContent=i+1;
    const glyph=document.createElement('strong');
    glyph.textContent=!shown?'?':material==='.'?'·':material;
    tile.append(number, glyph);
    tile.disabled=!fullyRead(state);
    tile.setAttribute('aria-pressed', String(selected.track===track && selected.start===i));
    tile.setAttribute('aria-label', `Rack ${rack.name} slot ${i+1}, ${shown?material:'unread'}`);
    tile.addEventListener('click', ()=>{ selected={...selected, track, start:i}; syncPickers(); draw(); });
    grid.append(tile);
  });
  card.append(head, bar, grid);
  return card;
}

function row(cells){
  const tr=document.createElement('tr');
  for (const value of cells){ const td=document.createElement('td'); td.textContent=value; tr.append(td); }
  return tr;
}

function advicePanel(nodeId, point, label, variant){
  const panel=at(nodeId);
  panel.replaceChildren();
  const title=document.createElement('h3');
  title.textContent=`${label}: at most ${point?.m ?? '–'} moves, at most ${point?.e ?? '–'} Copper cell(s)`;
  panel.append(title);
  if (!point){ const p=document.createElement('p'); p.className='note'; p.textContent='No winning guarantee is available from this position.'; panel.append(p); return; }
  const options=advise(state.rails, state.cells[0], state.cells[1], point);
  if (!options.length){ const p=document.createElement('p'); p.className='note'; p.textContent='No move attains this guarantee here.'; panel.append(p); return; }
  const list=document.createElement('ul'); list.className='branchlist';
  options.forEach(({move, cost, childFrontier})=>{
    const li=document.createElement('li');
    li.textContent=`${describeMove(move)} — then guarantee (m ${childFrontier.map(p=>p.m).join('/')}, e ${childFrontier.map(p=>p.e).join('/')})`;
    li.append(cellTag(move.head));
    if (selected.track===move.track && selected.start===move.start && selected.head===move.head) li.classList.add('sel');
    li.addEventListener('click', ()=>{ selected={track:move.track, start:move.start, head:move.head}; syncPickers(); draw(); });
    list.append(li);
  });
  panel.append(list);
}

function draw(){
  at('cu-cells').textContent=state.cells[0];
  at('sl-cells').textContent=state.cells[1];
  const flag=at('turn-flag');
  flag.textContent=shifts[state.turn]+(state.won===null?' to play':` · ${shifts[state.won]} wins`);
  flag.className='turnflag'+(state.turn===1?' slate':'');
  at('order-id').textContent=state.id.slice(0,13);
  at('racks').replaceChildren(...voltRacks.map((rack, track)=>rackCard(rack, track)));
  const done=fullyRead(state);
  at('read-note').textContent=done?'Both racks read: choose a legal pull.':'Read every slot of both racks before any jaw may close.';
  at('read-lake').disabled=state.read[0]>=state.rails[0].length;
  at('read-twin').disabled=state.read[1]>=state.rails[1].length;
  at('cap-m').value=state.caps.maxMoves;
  at('cap-e').value=state.caps.maxCells;
  const view=outlook(state);
  const verdict=at('outlook');
  const stuck=done && legalHere(state).length===0;
  verdict.className='verdict'+(view.win?'':' lose');
  verdict.textContent=!done?'A guarantee is computed once both racks are read.':
    stuck?`${shifts[state.turn]} has no legal pull. ${shifts[1-state.turn]} wins.`:
    view.win?`Copper forced win. Guarantees: ${view.frontier.map(p=>`(${p.m} moves, ${p.e} cells)`).join('  ')} · caps ${view.fitsCaps?'fit':'do not fit'}`:
    'Copper cannot guarantee a win from this live position.';
  at('cap-note').textContent=state.capRejected
    ?'No winning strategy fits those caps; the live game is unchanged.'
    :'Caps only select a guarantee; they never replay a pull or deduct a cell.';
  advicePanel('advice-fast', view.preferred, 'Adopted policy (fewest worst moves, then fewest cells)');
  advicePanel('advice-spare', sparePoint(view.frontier), 'Alternative compromise (fewest cells, then fewest moves)');
  fillJawOptions();
  at('pull').disabled=!done || stuck;
  at('manual-note').textContent=jawCost[selected.head]
    ?`This pull costs one ${shifts[state.turn]} cell.`
    :'This pull is free. Planned but untaken pulls never deduct a cell.';
  at('moves').replaceChildren(...state.history.map((r, i)=>row([
    i+1, shifts[r.turn], rackOf(r.track).mark, r.start+1, r.head, r.cost, r.cellsAfter[0], r.cellsAfter[1], r.span,
  ])));
  at('moves-csv').disabled=!state.history.length;
  at('slots-csv').disabled=!state.read.some(Boolean);
  at('inherit').disabled=!state.seal;
  drawRelay();
}

function fillJawOptions(){
  const rackSel=at('pick-rack');
  if (rackSel.options.length!==voltRacks.length){
    rackSel.replaceChildren(...voltRacks.map((r, i)=>new Option(`${r.name} (${r.mark})`, i)));
  }
  rackSel.value=String(selected.track);
  const reading=state.cells[state.turn];
  const heads=['C','CS','CSC'].filter(h=>jawCost[h]<=reading);
  const jawSel=at('pick-jaw');
  jawSel.replaceChildren(...heads.map(h=>new Option([...h].join('–')+(jawCost[h]?' · 1 cell':' · free'), h)));
  if (!heads.includes(selected.head)) selected={...selected, head:heads[0]};
  jawSel.value=selected.head;
  const slotSel=at('pick-slot');
  slotSel.replaceChildren(...[...state.rails[selected.track]].map((_, i)=>new Option(`Slot ${i+1}`, i)));
  if (selected.start>=state.rails[selected.track].length) selected={...selected, start:0};
  slotSel.value=String(selected.start);
}
function syncPickers(){ fillJawOptions(); }

function drawRelay(){
  const box=at('relay-status'), counter=at('relay-counter');
  box.replaceChildren(); counter.replaceChildren();
  at('probe-0').disabled=!relay; at('probe-1').disabled=!relay;
  at('relay-csv').disabled=!relay?.verdict || relay.verdict.status==='pending';
  if (!relay){ box.textContent=state.seal?'The first pull is sealed; inherit it to open the receiving bench.':'Seal appears after the first actual pull.'; return; }
  const p=document.createElement('p');
  p.textContent=`Artifact ${relay.parent} · Slate triple-jaw reading: ${relay.probe??'unmeasured'} · ` +
    (relay.verdict?.status==='pending'?'pending measurement':relay.verdict?`${relay.verdict.status} — ${relay.verdict.statusText}`:'');
  box.append(p);
  if (relay.verdict && relay.verdict.status!=='pending'){
    const detail=document.createElement('p');
    detail.className='note';
    detail.textContent=`Independent legal replies at this reading: ${relay.verdict.legalCount}` +
      (relay.verdict.frontier?` · Copper guarantees ${relay.verdict.frontier.map(x=>`(${x.m},${x.e})`).join(' ')}`:'');
    box.append(detail);
  }
  if (relay.counter?.length){
    const div=document.createElement('div'); div.className='counter';
    div.textContent='Concrete Slate counterexample: '+relay.counter.map((m, i)=>
      `${i+1}. ${describeMove(m)}`).join(' → ');
    counter.append(div);
  }
}

function doPull(){
  try{
    state=finishIfStuck(pull(state, selected));
    draw(); say('Pull recorded; cells reflect actual pulls only.');
  } catch (error){ say(error.message); }
}

at('read-lake').onclick=()=>{ try{ state=readNext(state, 0); draw(); say('Lake slot read.'); }catch(e){ say(e.message); } };
at('read-twin').onclick=()=>{ try{ state=readNext(state, 1); draw(); say('Twin slot read.'); }catch(e){ say(e.message); } };
at('pick-rack').onchange=e=>{ selected={...selected, track:Number(e.target.value)}; draw(); };
at('pick-slot').onchange=e=>{ selected={...selected, start:Number(e.target.value)}; draw(); };
at('pick-jaw').onchange=e=>{ selected={...selected, head:e.target.value}; draw(); };
at('pull').onclick=doPull;
at('apply-cap').onclick=()=>{
  try{
    state=tightenCaps(state, Number(at('cap-m').value), Number(at('cap-e').value));
    draw(); say(state.capRejected?'Caps rejected: no guaranteed strategy fits.':'Caps tightened.');
  } catch (e){ say(e.message); }
};
at('inherit').onclick=()=>{ try{ relay=inherit(state.seal); relay=judge(relay); drawRelay(); say('Sealed artifact inherited.'); }catch(e){ say(e.message); } };
at('probe-0').onclick=()=>{ relay=judge(measure(relay, 0)); drawRelay(); };
at('probe-1').onclick=()=>{ relay=judge(measure(relay, 1)); drawRelay(); };

function download(name, file){
  const url=URL.createObjectURL(file), link=document.createElement('a');
  link.href=url; link.download=name; document.body.append(link); link.click();
  link.remove(); setTimeout(()=>URL.revokeObjectURL(url), 1500);
}
const csv=(name, text)=>download(name, new Blob([text], {type:'text/csv'}));
at('slots-csv').onclick=()=>csv('volt-slot-readings.csv', slotReadingsCsv(state));
at('moves-csv').onclick=()=>csv('volt-pull-ledger.csv', pullLedgerCsv(state));
at('relay-csv').onclick=()=>csv('volt-relay-verdict.csv', relayCsv(relay));
at('save').onclick=()=>{ localStorage.setItem(storeKey, saveOrder(state, relay)); say('Order saved on this bench.'); };
at('reopen').onclick=()=>{
  const text=localStorage.getItem(storeKey);
  if (!text){ say('No saved order.'); return; }
  try{
    const reopened=loadOrder(text); state=reopened.state; relay=reopened.relay;
    selected={track:0, start:0, head:'C'}; draw(); say('Order reopened with racks, empties, turn, cells and relay intact.');
  } catch (e){ say(e.message); }
};
at('export').onclick=()=>download('cleat-electric-order.json', new Blob([saveOrder(state, relay)], {type:'application/json'}));
at('open').onchange=async event=>{
  const input=event.currentTarget, file=input.files[0]; input.value='';
  if (!file) return;
  if (file.size>30000){ say('Choose an order file below 30 KB.'); return; }
  try{
    const reopened=loadOrder(await file.text()); state=reopened.state; relay=reopened.relay;
    selected={track:0, start:0, head:'C'}; draw(); say('Order file opened.');
  } catch (e){ say(e.message); }
};

draw();
