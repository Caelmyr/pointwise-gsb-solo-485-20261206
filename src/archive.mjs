import {mount,pull,readNext,seal} from './bench.mjs';
import {fit,issue,probe} from './receiving.mjs';
import {
  adoptOpening,
  createGrab,
  grabPull,
  parseTarget,
  setGrabTarget,
} from './grab.mjs';
import {chooseSystemPlan, analyzeOpenings} from './strategy.mjs';

const maxSteps=180;

export function begin(key,id){return {id,key,steps:[],bench:mount(key,id),attachment:null,grab:null};}

export function take(state,step){
  if (state.steps.length>=maxSteps) throw new RangeError('Start a fresh shift before making more moves.');
  const {bench,attachment,grab}=state;
  const next={...state,steps:[...state.steps,step]};
  switch(step[0]){
    case 'read':return {...next,bench:readNext(bench)};
    case 'pull':return {...next,bench:pull(bench,{track:0,start:step[1],head:step[2]}),attachment:null};
    case 'seal':return {...next,bench:seal(bench)};
    case 'fit':return {...next,attachment:fit(bench.seal,step[1])};
    case 'probe':
      if (attachment) return {...next,attachment:probe(attachment)};
      break;
    case 'issue':
      if (attachment) return {...next,attachment:issue(attachment,bench.seal)};
      break;
    case 'grab-start': {
      if (bench.read<bench.rails[0].length) throw new RangeError('Read all original slots before entering 三手夺钢.');
      if (bench.history.length!==0) throw new RangeError('Mount a fresh rack and read all slots before the grab level.');
      const target=parseTarget(step[1],step[2]);
      const fresh=createGrab(bench.key,target);
      const system=chooseSystemPlan(analyzeOpenings(fresh.rails,target).plans,target);
      const withAdoption=system?adoptOpening(fresh,{start:system.move.start,head:system.move.head}):fresh;
      return {...next,grab:withAdoption};
    }
    case 'grab-target': {
      if (!grab) throw new RangeError('Enter 三手夺钢 first.');
      return {...next,grab:setGrabTarget(grab,parseTarget(step[1],step[2]))};
    }
    case 'grab-adopt': {
      if (!grab) throw new RangeError('Enter 三手夺钢 first.');
      return {...next,grab:adoptOpening(grab,{start:step[1],head:step[2]})};
    }
    case 'grab-pull': {
      if (!grab) throw new RangeError('Enter 三手夺钢 first.');
      return {...next,grab:grabPull(grab,{track:0,start:step[1],head:step[2]})};
    }
  }
  throw new RangeError('An operation has no matching rack or tool.');
}

export function save(state){
  const {id,key,steps}=state;
  return JSON.stringify({format:'cleat-line-1',id,key,steps},null,2)+'\n';
}

export function load(text){
  const raw=JSON.parse(text);
  if (raw?.format!=='cleat-line-1' || typeof raw.id!=='string' || !/^[a-z0-9-]{1,80}$/.test(raw.id) ||
      !Array.isArray(raw.steps) || raw.steps.length>maxSteps || !raw.steps.every(Array.isArray)) {
    throw new RangeError('Choose a Cleat Line shift file.');
  }
  return raw.steps.reduce(take,begin(raw.key,raw.id));
}
