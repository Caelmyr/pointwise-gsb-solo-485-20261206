import {extension} from './stock.mjs';
import {nim} from './play.mjs';

export function fit(seal,key){
  const rig=extension(key);
  if (!seal?.id || seal.turn!==1 || nim(seal.rails)!==0) throw new RangeError('Fit a genuinely sealed first move.');
  return {parent:seal.id,key,mark:rig.mark,reads:[],receipt:null};
}

export function probe(attachment){
  const rig=extension(attachment.key),position=attachment.reads.length;
  if (position>=rig.rail.length) throw new RangeError('All three slots have been checked.');
  const material=rig.covered?.includes(position)?'?':rig.rail[position];
  return {...attachment,reads:[...attachment.reads,material]};
}

export function inspect(attachment,seal){
  if (!seal || attachment.parent!==seal.id) throw new RangeError('The parent seal has changed.');
  if (attachment.reads.length!==3 || attachment.reads.includes('?')) return {status:'pending',value:null,side:null};
  const side=attachment.reads.join(''),value=nim([...seal.rails,side]);
  return {status:value?'reject':'accept',value,side};
}

export function issue(attachment,seal){
  const result=inspect(attachment,seal);
  if (result.status==='pending') throw new RangeError('The side rail still has unread slots.');
  return {...attachment,receipt:{seal:seal.id,sideMark:attachment.mark,turn:seal.turn,reads:[...attachment.reads],...result}};
}
