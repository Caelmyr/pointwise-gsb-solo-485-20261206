import {count,extensions,heads,original,rigs,shifts} from './stock.mjs';
import {cuts,nim} from './play.mjs';
import {counted,qualifying} from './bench.mjs';
import {inspect} from './receiving.mjs';
import {movesCsv,paintOld,readsCsv,receiptCsv} from './record.mjs';
import {begin,load,save,take} from './archive.mjs';
import {
  GRAB_MAX_PULLS,
  headLabel,
  parseTarget,
  remainingPulls,
  shiftCn,
} from './grab.mjs';
import {
  adviceAfterFirst,
  adviceAfterSecond,
  analyzeOpenings,
  rankedOptions,
} from './strategy.mjs';

const at=id=>document.getElementById(id);
const key='cleat-line-shift';
const newId=()=>crypto.randomUUID();
let work=begin('lime',newId());
let selected=0;
let mode='original';

function print(id,text){at(id).textContent=text;}
function options(id,labels,selectedKey){
  at(id).replaceChildren(...labels.map(([value,label])=>new Option(label,value,value===selectedKey,value===selectedKey)));
}
function h(tag,props={},children=[]){
  const node=document.createElement(tag);
  for(const [k,v] of Object.entries(props??{})){
    if(v==null) continue;
    if(k==='class') node.className=v;
    else if(k==='text') node.textContent=v;
    else if(k==='onClick') node.addEventListener('click',v);
    else if(k==='dataset') Object.assign(node.dataset,v);
    else if(['id','type','min','max','step','value','aria-label','aria-pressed','role','for','title','style','rowspan','colspan','open','disabled','hidden'].includes(k)) node.setAttribute(k,v===true?'':String(v));
    else node[k]=v;
  }
  for(const child of [].concat(children)){
    if(child==null||child===false) continue;
    node.append(child instanceof Node?child:document.createTextNode(String(child)));
  }
  return node;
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
const moveKey=m=>`${m.start}:${m.head}`;
const moveText=m=>`槽${m.start+1} ${headLabel(m.head)}`;
function grabPhaseText(g){
  if(g.over){
    const reason=g.endReason==='max-moves'?'三手已满，按规结束':'下一班无合法夹，提前结束';
    const who=g.winner==='draw'?'两班同分，和局':g.winner===0?`铜班胜 ${g.scores[0]}:${g.scores[1]}`:`石板班胜 ${g.scores[1]}:${g.scores[0]}`;
    return `${reason} · ${who}`;
  }
  return `第 ${g.pulls+1}/${GRAB_MAX_PULLS} 手 · ${shiftCn(g.turn)}走`;
}
function readTargetInputs(){
  try{return parseTarget(at('target-lead').value,at('target-steel').value);}
  catch(error){print('message',error.message);return null;}
}
function chooseMove(start,head){
  selected=start;
  at('jaw').value=head;
  draw();
}

function draw(){
  const {bench,attachment}=work,fixture=original(work.key),live=bench.rails[0],complete=counted(bench);
  print('rack-mark',fixture.mark);
  const grab=work.grab;
  if(mode==='grab'){
    print('rack-note',`${bench.read}/${live.length} original slots read · ${fixture.mark} · 三手夺钢${grab?` · ${grabPhaseText(grab)}`:' · 等待进入新关'}`);
  }else{
    print('rack-note',`${bench.read}/${live.length} original slots read · ${shifts[bench.turn]} to play`);
  }
  const boardRail=mode==='grab'&&grab?grab.rails[0]:live;
  at('slots').replaceChildren(...[...boardRail].map((material,i)=>pieceTile(i,i<bench.read?material:'?',true)));
  print('chosen',`From slot ${selected+1} · jaw ${at('jaw').value}`);
  const possible=complete?cuts(bench.rails):[];
  if(mode==='grab'){
    if(!grab) print('verdict',complete?'原槽已读满：进入三手夺钢后由铜班先手。':'Read the rack to check the starting position.');
    else print('verdict',`${grabPhaseText(grab)} · 盘 ${grab.rails[0]}`);
    at('read').disabled=complete;
    at('pull').disabled=!grab||grab.over;
    at('seal').hidden=true;
  }else{
    print('verdict',!complete?'Read the rack to check the starting position.':
      !possible.length?`${shifts[bench.turn]} has no legal pull. Position value 0.`:`Position value ${nim(bench.rails)} · ${possible.length} legal pulls`);
    at('read').disabled=complete;
    at('pull').disabled=!complete || !possible.length;
    at('seal').hidden=false;
  }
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
  renderGrab();
}

/* ---------------- 三手夺钢 console ---------------- */

function grabEntryNote(g){
  const b=work.bench;
  if(g) return `本关要求：最低领先 ${g.target.lead} 分、至少 ${g.target.steel} 枚钢章。建议随本局真实应手更新；已拔首手不可更换。`;
  if(b.read<b.rails[0].length) return `请先用上方 Read next slot 逐次读满 Lake rack 的 8 个原槽（实读序列 CCSCSCSC），再进入新关。当前 ${b.read}/8。`;
  if(b.history.length!==0) return '当前架已在原规则下拔过扣；请点 Mount rack 重新挂载 Lake rack，逐次读满 8 槽后再进入三手夺钢。';
  return '原 8 槽已全部实读：CCSCSCSC（槽号 1–8 固定，原槽不会移动）。进入后铜班先手；系统会实际定好一套采用首手，并给出另一套可真正采用的取舍。真拔之前你可以改用任一方案。';
}

function scoreCard(g,side){
  return h('div',{class:`gcard ${side===0?'cu':'sl'}`},[
    h('div',{class:'gname',text:side===0?'铜班 · Copper shift':'石板班 · Slate shift'}),
    h('div',{class:'gscore'},[String(g.scores[side]),h('small',{text:'分'})]),
    h('div',{class:'gbadges',text:`钢章 × ${g.badges[side]}`}),
    h('span',{class:'gpcs',text:`实拔 C × ${g.pieces[side].C}　S × ${g.pieces[side].S}`}),
  ]);
}

function branchTable(perBranch,target,{showResponse=true}={}){
  const table=h('table',{class:'branch-table'});
  table.append(h('thead',{},h('tr',{},[
    h('th',{text:'石板真实应手'}),h('th',{text:'应手所得'}),
    h('th',{text:'铜班第三手（按要求排序）'}),h('th',{text:'终局 铜:石'}),h('th',{text:'领先'}),h('th',{text:'铜钢章'}),
  ])));
  const tbody=h('tbody');
  for(const pb of perBranch){
    const br=pb.branch;
    const resp=br.response;
    const ranked=pb.ranked;
    ranked.forEach((opt,idx)=>{
      const o=opt.outcome;
      const cells=[];
      if(idx===0){
        cells.push(h('td',{rowspan:ranked.length},resp?`${moveText(resp)}`:'—'));
        cells.push(h('td',{rowspan:ranked.length,class:'dim'},
          br.responseRecord?`${br.responseRecord.taken} · +${br.responseRecord.pts}分 · +${br.responseRecord.steel}章`:'提前结束'));
      }
      cells.push(h('td',{},[
        opt.move?moveText(opt.move):'无合法第三夹（提前结束）',
        idx===0&&opt===pb.bestJoint?h('span',{class:'badge-tag',style:'margin-left:6px',text:'首选'}):null,
      ]));
      cells.push(h('td',{class:'rail'},`${o.cu}:${o.sl}`));
      cells.push(h('td',{},String(o.lead)));
      cells.push(h('td',{},String(o.steel)));
      tbody.append(h('tr',{},cells));
    });
  }
  table.append(tbody);
  return table;
}

function planCostText(plan){
  const tightLead=plan.perBranch.slice().sort((a,b)=>a.bestLead-b.bestLead)[0];
  const tightSteel=plan.perBranch.slice().sort((a,b)=>a.bestSteel-b.bestSteel)[0];
  const tb=tightLead.branch;
  const best=tightLead.bestForLead;
  const resp=tb.response?moveText(tb.response):'无应手';
  const respGain=tb.responseRecord?`（${tb.responseRecord.taken}，石板 +${tb.responseRecord.pts}分/${tb.responseRecord.steel}章）`:'';
  const reply=best.move?moveText(best.move):'无第三夹';
  const o=best.outcome;
  let text=`代价证据：最坏领先分支是石板${resp}${respGain}；铜班最优续拔 ${reply}，终局 ${o.cu}:${o.sl}、领先 ${o.lead} 分、铜班 ${o.steel} 章。`;
  if(tightSteel!==tightLead){
    const ts=tightSteel.branch, so=tightSteel.bestJoint?.outcome;
    if(so) text+=` 钢章最紧分支为石板${ts.response?moveText(ts.response):'—'}，铜班最多只能保 ${so.steel} 章。`;
  }
  return text;
}

function openingAdvisor(g){
  const box=h('div');
  const analysis=analyzeOpenings(g.rails,g.target);
  const {target}=analysis;
  box.append(h('h3',{text:`首手打法对比 · 从当前实读未拔的原架 ${g.rails[0]}`}));
  box.append(h('p',{class:'advisor-note',text:'两套指标都按“铜班看到石板班任意真实合法应手后，第三手选当下最优真实夹头”计算：最坏领先取所有应手分支中铜班可保住的最小领先；最少保证钢章取每分支最优钢章后的最小值。指标相同的打法不重复占位，被两项均不差且一项更好的方案已淘汰。'}));

  if(!analysis.anyFeasible){
    box.append(h('div',{class:'guarantee-banner',text:
      `当前要求（最低领先 ${target.lead} 分且至少 ${target.steel} 枚钢章）在 Lake 开局上没有任何一套首手能对石板班全部合法应手联合兑现。下面是最接近的两套无保证打法及其缺口；系统不自动拔手，控制台留在开局，你可手动试任一手或调低要求。`}));
  }else{
    box.append(h('div',{class:'guarantee-banner ok',text:
      `当前要求（领先≥${target.lead}、钢章≥${target.steel}）有 ${analysis.plans.filter(p=>p.feasible).length} 套首手可保证兑现。系统按本关“夺钢”优先级实际采用钢章保证最多、其次最坏领先的方案：${analysis.system?moveText(analysis.system.move):'—'}。`}));
  }

  const grid=h('div',{class:'plan-grid'});
  const letters=['A','B','C','D'];
  analysis.pareto.forEach((plan,i)=>{
    const isSystem=analysis.system&&moveKey(analysis.system.move)===moveKey(plan.move);
    const isAdopted=g.adopted&&moveKey(g.adopted)===moveKey(plan.move);
    const card=h('article',{class:`plan-card${isSystem?' system':''}`});
    card.append(h('div',{class:'plan-title'},[
      `方案 ${letters[i]??i+1} · ${moveText(plan.move)}`,
      isSystem?h('span',{class:'badge-tag',text:'系统实际采用'}):h('span',{class:'badge-tag alt',text:'另一取舍'}),
    ]));
    card.append(h('div',{class:'note',style:'margin:0',text:
      `首拔实得 ${plan.firstRecord.taken}（C×${plan.firstRecord.c} S×${plan.firstRecord.s}）→ +${plan.firstRecord.pts} 分、+${plan.firstRecord.steel} 钢章；拔后盘 ${plan.boardAfterFirst}`}));
    card.append(h('div',{class:'plan-metrics'},[
      h('span',{},['最坏领先 ',h('b',{text:String(plan.worstLead)}),' 分']),
      h('span',{class:'steel'},['最少保证钢章 ',h('b',{text:String(plan.minSteel)}),' 枚']),
      h('span',{class:'dim',text:`（面对 ${plan.responseCount} 种合法应手）`}),
    ]));
    card.append(h('div',{class:`plan-target ${plan.feasible?'ok':'no'}`,text:
      plan.feasible?`✓ 满足当前要求 领先≥${target.lead} / 章≥${target.steel}`
                    :`✗ 不能联合保证 领先≥${target.lead} / 章≥${target.steel}`}));
    card.append(h('p',{class:'plan-cost',text:planCostText(plan)}));
    const adopt=h('button',{class:isAdopted?'chosen':'',text:isAdopted?'✓ 已选定：可用上方 Pull jaw 真拔':'采用此首手（填入槽号与夹头）'});
    adopt.addEventListener('click',()=>{
      apply(['grab-adopt',plan.move.start,plan.move.head]);
      chooseMove(plan.move.start,plan.move.head);
      print('message',`已改用方案 ${letters[i]??i+1}（${moveText(plan.move)}）；首手真拔前仍可再换。`);
    });
    card.append(adopt);
    const det=h('details');
    det.append(h('summary',{text:`展开全部 ${plan.responseCount} 个石板应手分支与铜班第三手`}));
    det.append(branchTable(plan.perBranch,target));
    card.append(det);
    grid.append(card);
  });
  box.append(grid);

  const all=h('details');
  all.append(h('summary',{text:`全部 ${analysis.plans.length} 个合法首手的指标与淘汰情况`}));
  const tbl=h('table',{class:'branch-table'});
  tbl.append(h('thead',{},h('tr',{},[
    '首手','首拔所得','最坏领先','最少钢章','当前目标','Pareto 裁决',
  ].map(t=>h('th',{text:t})))));
  const tb=h('tbody');
  const frontKeys=new Set(analysis.pareto.map(moveKey));
  analysis.plans.slice().sort((a,b)=>b.worstLead-a.worstLead||b.minSteel-a.minSteel).forEach(p=>{
    tb.append(h('tr',{},[
      h('td',{text:moveText(p.move)}),
      h('td',{class:'dim',text:`${p.firstRecord.taken} +${p.firstRecord.pts}分/${p.firstRecord.steel}章`}),
      h('td',{},String(p.worstLead)),
      h('td',{},String(p.minSteel)),
      h('td',{},p.feasible?'✓':'✗'),
      h('td',{class:'dim',text:frontKeys.has(moveKey(p.move))?'保留（前沿）':'被两项指标淘汰'}),
    ]));
  });
  tbl.append(tb);all.append(tbl);box.append(all);
  return box;
}

function firstResponseCoach(g){
  const coach=adviceAfterFirst(g,g.target);
  const box=h('div');
  const m0=g.moves[0];
  box.append(h('h3',{text:'第 2 手 · 石板班选择真实合法应手'}));
  box.append(h('p',{class:'advisor-note',text:
    `铜班首手已实拔 ${moveText(m0)}（${m0.taken}，+${m0.pts}分、+${m0.steel}章），盘为 ${g.rails[0]}。请石板班从下列合法夹头中任选一个实际拔扣：可点快捷按钮填好槽位/夹头后再点 Pull jaw，也可直接点上方槽位瓦片自选。无论你改走哪一手，后续建议都只跟随本局真实发生的应手。`}));
  const grid=h('div',{class:'reply-grid'});
  coach.branches.forEach(br=>{
    const r=br.response;
    const rec=br.responseRecord;
    const btn=h('button',{class:'reply-btn',onClick:()=>chooseMove(r.start,r.head)},[
      h('span',{text:moveText(r)}),
      h('small',{text:`实拔 ${rec.taken} · +${rec.pts}分 · +${rec.steel}章`}),
    ]);
    grid.append(btn);
  });
  box.append(grid);
  const det=h('details',{open:true});
  det.append(h('summary',{text:'各应手之后铜班第三手的实况前瞻（仅供参考，不会替你走）'}));
  det.append(branchTable(coach.perBranch,g.target));
  box.append(det);
  return box;
}

function closingCoach(g){
  const coach=adviceAfterSecond(g,g.target);
  const box=h('div');
  const m1=g.moves[1];
  box.append(h('h3',{text:'第 3 手 · 铜班最后一拔（跟随石板班真实应手）'}));
  box.append(h('p',{class:'advisor-note',text:
    `石板班第 2 手实拔 ${moveText(m1)}（${m1.taken}，+${m1.pts}分、+${m1.steel}章），盘为 ${g.rails[0]}。下列是当前盘上全部真实合法第三夹，按本关要求排序；点选后用上方 Pull jaw 实际拔下。`}));
  const grid=h('div',{class:'reply-grid'});
  coach.options.forEach(opt=>{
    const m=opt.move,o=opt.outcome;
    const recPreview=(()=>{const taken=[...m.head];const c=taken.filter(x=>x==='C').length,s=taken.filter(x=>x==='S').length;return `C×${c} S×${s} · +${c*2+s*3}分 · +${s}章`;})();
    const btn=h('button',{class:`reply-btn${opt.recommended?' recommended':''}`,onClick:()=>chooseMove(m.start,m.head)},[
      h('span',{text:moveText(m)}),
      h('small',{text:`${recPreview} → 终局 ${o.cu}:${o.sl} 领先${o.lead} · 铜章${o.steel}${opt.meets?' · 达标':' · 未达当前要求'}`}),
    ]);
    grid.append(btn);
  });
  box.append(grid);
  const tbl=h('table',{class:'branch-table'});
  tbl.append(h('thead',{},h('tr',{},['第三手','本次所得','预计终局 铜:石','领先','铜钢章','是否满足要求'].map(t=>h('th',{text:t})))));
  const tb=h('tbody');
  coach.options.forEach(opt=>{
    const m=opt.move;
    tb.append(h('tr',{},[
      h('td',{text:moveText(m)}),
      h('td',{class:'dim',text:m.head}),
      h('td',{class:'rail',text:`${opt.outcome.cu}:${opt.outcome.sl}`}),
      h('td',{text:String(opt.outcome.lead)}),
      h('td',{text:String(opt.outcome.steel)}),
      h('td',{class:opt.meets?'':'dim',text:opt.meets?'✓ 满足':`✗ 要求 领先≥${g.target.lead}/章≥${g.target.steel}`}),
    ]));
  });
  tbl.append(tb);box.append(tbl);
  return box;
}

function finalAdvisor(g){
  const box=h('div');
  const cls=g.winner==='draw'?'draw':g.winner===0?'cu':'sl';
  const title=g.winner==='draw'
    ?`和局 · 真实总分 ${g.scores[0]}:${g.scores[1]}`
    :g.winner===0?`铜班获胜 · ${g.scores[0]}:${g.scores[1]}（钢章 ${g.badges[0]}:${g.badges[1]}）`
    :`石板班获胜 · ${g.scores[1]}:${g.scores[0]}（钢章 ${g.badges[1]}:${g.badges[0]}）`;
  box.append(h('div',{class:`final-banner ${cls}`,text:`本局结束：${grabPhaseText(g)}　${title}`}));
  if(g.endReason==='max-moves'){
    const left=cuts(g.rails);
    if(left.length){
      box.append(h('p',{class:'note',text:`第三手已实际用满（铜→石板→铜），即使盘上仍有 ${left.length} 个合法夹（例如 ${left.slice(0,4).map(moveText).join('、')}），本关也不再拔扣。槽位与原槽编号保持不动。`}));
    }else{
      box.append(h('p',{class:'note',text:'第三手用满，且盘上已无合法夹。'}));
    }
  }else{
    box.append(h('p',{class:'note',text:'下一班在当前真实盘上没有任何合法夹，按三手夺钢规则立即结束（未用满三手）；胜负仍按两班真实积分判定，不沿用旧“无手即负”。'}));
  }
  box.append(h('p',{class:'note',text:'可用 Save shift / Export shift 保存当前局面，或 Mount rack 重新挂载 Lake 再开一局；原普通无手判负模式、Seal 侧轨与旧档均不受影响。'}));
  return box;
}

function renderGrab(){
  const panel=at('grab-panel');
  panel.hidden=mode!=='grab';
  if(mode!=='grab') return;
  const g=work.grab;
  at('grab-mark').textContent=original(work.key).mark;
  at('grab-enter').hidden=!!g;
  at('grab-restart').hidden=!g;
  print('grab-entry-note',grabEntryNote(g));

  at('grab-score').replaceChildren(
    scoreCard(g??{scores:[0,0],badges:[0,0],pieces:[{C:0,S:0},{C:0,S:0}]} ,0),
    h('div',{class:'gmeta'},[
      h('div',{text:g?`已拔 ${g.pulls} / ${GRAB_MAX_PULLS} 手`:'尚未开局'}),
      h('div',{text:g?`剩余实拔 ${remainingPulls(g)}`:'剩余实拔 3'}),
      h('div',{class:g&&g.over?'gend':'gturn',text:g?grabPhaseText(g):'铜班先手'}),
    ]),
    scoreCard(g??{scores:[0,0],badges:[0,0],pieces:[{C:0,S:0},{C:0,S:0}]},1),
  );

  if(g&&g.moves.length){
    const m=g.moves[g.moves.length-1];
    print('grab-detail',
      `第 ${m.n} 手 · ${shiftCn(m.turn)} · 原槽${m.start+1} ${headLabel(m.head)} 实拔 ${m.taken}（C×${m.c}、S×${m.s}）：本次真实 +${m.pts} 分、+${m.steel} 枚钢章；拔后盘 ${m.railsAfter}。累计 铜 ${g.scores[0]}:${g.scores[1]} 石板 · 钢章 ${g.badges[0]}:${g.badges[1]}。`);
  }else{
    print('grab-detail','尚未实拔：方案已在下方算定并填入槽位/夹头；你可以直接点 Pull jaw 实拔系统采用首手，也可以先改用另一套方案。');
  }

  const advisor=at('advisor');
  advisor.replaceChildren();
  if(!g){
    advisor.append(h('p',{class:'advisor-note',text:'读满 8 槽并进入三手夺钢后，这里会给出 Pareto 淘汰后的首手打法对比、系统实际采用的首手与另一份可采用取舍。'}));
  }else if(g.over){
    advisor.append(finalAdvisor(g));
  }else if(g.pulls===0){
    advisor.append(openingAdvisor(g));
  }else if(g.pulls===1){
    advisor.append(firstResponseCoach(g));
  }else{
    advisor.append(closingCoach(g));
  }

  at('grab-moves').replaceChildren(...(g?g.moves.map(m=>row([
    m.n,shiftCn(m.turn),m.start+1,headLabel(m.head),m.c,m.s,`+${m.pts}`,m.steel,
    m.railsAfter,m.scoresAfter[0],m.scoresAfter[1],m.badgesAfter[0],m.badgesAfter[1],
  ])):[]));
}

/* ---------------- wiring ---------------- */

function refreshPicks(){at('rig').value=work.key;at('side').value=work.attachment?.key??'lock';}
function apply(op){
  try{work=take(work,op);draw();print('message','');}
  catch(error){print('message',error.message);}
}
function restore(text){
  try{
    work=load(text);selected=0;refreshPicks();
    mode=work.grab?'grab':'original';
    at('mode').value=mode;
    if(work.grab){at('target-lead').value=work.grab.target.lead;at('target-steel').value=work.grab.target.steel;}
    draw();print('message','Shift reopened.');
  }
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
at('pull').onclick=()=>{
  if(mode==='grab') apply(['grab-pull',selected,at('jaw').value]);
  else apply(['pull',selected,at('jaw').value]);
};
at('seal').onclick=()=>apply(['seal']);
at('fit').onclick=()=>apply(['fit',at('side').value]);
at('probe').onclick=()=>apply(['probe']);
at('issue').onclick=()=>apply(['issue']);
at('mode').onchange=event=>{
  mode=event.currentTarget.value;
  if(mode==='grab'&&work.grab){at('target-lead').value=work.grab.target.lead;at('target-steel').value=work.grab.target.steel;}
  draw();
};
at('grab-enter').onclick=()=>{
  const target=readTargetInputs();if(!target)return;
  apply(['grab-start',target.lead,target.steel]);
  if(work.grab){at('target-lead').value=work.grab.target.lead;at('target-steel').value=work.grab.target.steel;
    selected=work.grab.adopted?.start??3;at('jaw').value=work.grab.adopted?.head??'CS';draw();
    print('message','三手夺钢已开局：系统采用首手已填入槽位与夹头。');}
};
at('target-apply').onclick=()=>{
  const target=readTargetInputs();if(!target)return;
  if(work.grab) apply(['grab-target',target.lead,target.steel]);
  print('message',work.grab?`要求已更新为 领先≥${target.lead}、钢章≥${target.steel}，打法已重算。`:'要求已设定；进入三手夺钢时生效。');
};
at('grab-restart').onclick=()=>{
  const target=readTargetInputs();if(!target)return;
  apply(['grab-start',target.lead,target.steel]);
  if(work.grab){selected=work.grab.adopted?.start??3;at('jaw').value=work.grab.adopted?.head??'CS';draw();print('message','同架新一局已开始，铜班先手。');}
};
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
