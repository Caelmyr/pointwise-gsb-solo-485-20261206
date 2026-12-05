import {count,extensions,heads,original,rigs,shifts} from './stock.mjs';
import {cuts,nim} from './play.mjs';
import {counted,qualifying} from './bench.mjs';
import {inspect} from './receiving.mjs';
import {movesCsv,paintOld,readsCsv,receiptCsv} from './record.mjs';
import {begin,load,save,take} from './archive.mjs';

const at=id=>document.getElementById(id);
const key='cleat-line-shift';
const newId=()=>crypto.randomUUID();
let work=begin('lime',newId());
let selected=0;

function print(id,text){at(id).textContent=text;}
function options(id,labels,selectedKey){
  at(id).replaceChildren(...labels.map(([value,label])=>new Option(label,value,value===selectedKey,value===selectedKey)));
}
function pieceTile(i,material,active=false){
  const tile=document.createElement(active?'button':'div');
  tile.className='slot';tile.dataset.piece=material;tile.dataset.slot=i+1;
  const number=document.createElement('small');number.textContent=i+1;
  const glyph=document.createElement('strong');glyph.textContent=material==='.'?'·':material;
  tile.append(number,glyph);
  if(active){
    tile.setAttribute('aria-pressed',String(i===selected));
    tile.setAttribute('aria-label',`Slot ${i+1}, ${ {C:'copper',S:'steel','.':'empty','?':'unread'}[material]}`);
    tile.addEventListener('click',()=>{selected=i;draw();at('slots').children[i].focus();});
  }
  return tile;
}
function row(cells){
  const row=document.createElement('tr');
  for(const cell of cells){const td=document.createElement('td');td.textContent=cell;row.append(td);}
  return row;
}
function draw(){
  const {bench,attachment}=work,fixture=original(work.key),live=bench.rails[0],complete=counted(bench);
  print('rack-mark',fixture.mark);
  print('rack-note',`${bench.read}/${live.length} original slots read · ${shifts[bench.turn]} to play`);
  at('slots').replaceChildren(...[...live].map((material,i)=>pieceTile(i,i<bench.read?material:'?',true)));
  print('chosen',`From slot ${selected+1}`);
  const possible=complete?cuts(bench.rails):[];
  print('verdict',!complete?'Read the rack to check the starting position.':
    !possible.length?`${shifts[bench.turn]} has no legal pull. Position value 0.`:`Position value ${nim(bench.rails)} · ${possible.length} legal pulls`);
  at('read').disabled=complete;
  at('pull').disabled=!complete || !possible.length;
  at('seal').disabled=!qualifying(bench) || !!bench.seal;
  print('part',bench.seal?.id??'Seal a qualifying first move to fit a side rail.');
  const totals=count(fixture.rails);print('copper',totals.C);print('steel',totals.S);paintOld(at('legacy'),fixture.rails);
  at('moves').replaceChildren(...bench.history.map((move,i)=>row([
    i+1,shifts[move.turn],move.start+1,move.head,move.removed,move.span,move.value,
  ])));
  at('moves-csv').disabled=!bench.history.length;
  at('fit').disabled=!bench.seal;
  at('side-slots').replaceChildren(...Array.from({length:3},(_,i)=>pieceTile(i,attachment?.reads[i]??'?')));
  const relay=attachment?inspect(attachment,bench.seal):null;
  at('probe').disabled=!attachment || attachment.reads.length===3;
  at('issue').disabled=!relay || relay.status==='pending' || !!attachment.receipt;
  at('receipt').disabled=!attachment?.receipt;
  print('relay-note',!relay?'Read an independent side rail.':relay.status==='pending'?
    `${attachment.mark} · ${attachment.reads.length}/3 checked · pending actual slot readings`:
    `${attachment.mark} · combined value ${relay.value} · ${relay.status}${attachment.receipt?' · receipt issued':''}`);
}
function refreshPicks(){at('rig').value=work.key;at('side').value=work.attachment?.key??'lock';}
function apply(op){
  try{work=take(work,op);draw();print('message','');}
  catch(error){print('message',error.message);}
}
function restore(text){
  try{work=load(text);selected=0;refreshPicks();draw();print('message','Shift reopened.');}
  catch(error){print('message',error.message);}
}
function download(name,file){
  const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=name;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
const csv=(name,text)=>download(name,new Blob([text],{type:'text/csv'}));
options('rig',Object.entries(rigs).map(([k,r])=>[k,r.name]),work.key);
options('jaw',heads.map(k=>[k,[...k].join('–')]),'C');
options('side',Object.entries(extensions).map(([k,r])=>[k,r.name]),'lock');
at('mount').onclick=()=>{work=begin(at('rig').value,newId());selected=0;refreshPicks();draw();print('message','Original rack mounted.');};
at('read').onclick=()=>apply(['read']);
at('pull').onclick=()=>apply(['pull',selected,at('jaw').value]);
at('seal').onclick=()=>apply(['seal']);
at('fit').onclick=()=>apply(['fit',at('side').value]);
at('probe').onclick=()=>apply(['probe']);
at('issue').onclick=()=>apply(['issue']);
at('old').onclick=()=>at('legacy').toBlob(blob=>download('old-tally.png',blob),'image/png');
at('slots-csv').onclick=()=>csv('slot-reads.csv',readsCsv(work.bench));
at('moves-csv').onclick=()=>csv('shift-moves.csv',movesCsv(work.bench));
at('receipt').onclick=()=>csv('rail-receipt.csv',receiptCsv(work.attachment.receipt));
at('save').onclick=()=>{localStorage.setItem(key,save(work));print('message','Shift saved.');};
at('reopen').onclick=()=>{const item=localStorage.getItem(key);if(item)restore(item);else print('message','No saved shift.');};
at('export').onclick=()=>download('cleat-shift.json',new Blob([save(work)],{type:'application/json'}));
at('open').onchange=async event=>{
  const input=event.currentTarget,file=input.files[0];input.value='';
  if(file){if(file.size>30000)print('message','Choose a shift file below 30 KB.');else restore(await file.text());}
};
draw();
