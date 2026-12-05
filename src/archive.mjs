import {mount,pull,readNext,seal} from './bench.mjs';
import {fit,issue,probe} from './receiving.mjs';

const maxSteps=180;

export function begin(key,id){return {id,key,steps:[],bench:mount(key,id),attachment:null};}

export function take(state,step){
  if (state.steps.length>=maxSteps) throw new RangeError('Start a fresh shift before making more moves.');
  const {bench,attachment}=state;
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
