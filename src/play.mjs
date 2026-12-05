import {heads} from './stock.mjs';

export function cuts(rails){
  return rails.flatMap((rail,track)=>[...rail].flatMap((_,start)=>heads
    .filter(head=>rail.startsWith(head,start)).map(head=>({track,start,head}))));
}

export function cut(rails,{track,start,head}){
  if (!Number.isInteger(track) || !Number.isInteger(start) || start<0 ||
      !heads.includes(head) || !rails[track]?.startsWith(head,start)) {
    throw new RangeError('That jaw cannot close on those slots.');
  }
  return rails.map((rail,i)=>i===track?rail.slice(0,start)+'.'.repeat(head.length)+rail.slice(start+head.length):rail);
}

const values=new Map([['',0]]);
function segmentValue(segment){
  if (!values.has(segment)) {
    const seen=new Set(cuts([segment]).map(move=>nim(cut([segment],move))));
    let value=0;
    while (seen.has(value)) value++;
    values.set(segment,value);
  }
  return values.get(segment);
}

export function segments(rails){
  return rails.flatMap(rail=>rail.split('.').filter(Boolean));
}

export function nim(rails){
  return segments(rails).reduce((total,segment)=>total^segmentValue(segment),0);
}

export function longest(rails){
  return Math.max(0,...segments(rails).map(segment=>segment.length));
}
