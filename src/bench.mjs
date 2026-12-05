import {original} from './stock.mjs';
import {cut,longest,nim} from './play.mjs';

export function mount(key,id){
  const fixture=original(key);
  return {key,id,rails:[...fixture.rails],read:0,turn:0,history:[],seal:null};
}

export function readNext(state){
  if (state.read>=state.rails[0].length) throw new RangeError('Every slot has been read.');
  return {...state,read:state.read+1};
}

export function counted(state){return state.read===state.rails[0].length;}

export function pull(state,move){
  if (!counted(state)) throw new RangeError('Read the original slots first.');
  const rails=cut(state.rails,move),next=1-state.turn;
  const row={...move,turn:state.turn,rails,removed:move.head.length,span:longest(rails),next,value:nim(rails)};
  return {...state,rails,turn:next,seal:null,history:[...state.history,row]};
}

export function qualifying(state){
  return state.history.length===1 && state.turn===1 && state.history[0].value===0;
}

export function seal(state){
  if (!qualifying(state)) throw new RangeError('A seal needs the real first move to leave a zero position.');
  const {key,id,history,turn,rails}=state,opening=history[0];
  return {...state,seal:{id:`${id}-${opening.start+1}-${opening.head}`,key,original:original(key).mark,
    rails:[...rails],turn,opening:{...opening,rails:[...opening.rails]}}};
}
