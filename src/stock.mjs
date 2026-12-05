export const rigs=Object.freeze({
  lime:Object.freeze({name:'Lime rack',mark:'LR-18',rails:Object.freeze(['CCCCSCSS'])}),
  lake:Object.freeze({name:'Lake rack',mark:'LK-81',rails:Object.freeze(['CCSCSCSC'])}),
});
export const heads=Object.freeze(['C','CS','CSC']);
export const shifts=Object.freeze(['Copper shift','Slate shift']);
export const extensions=Object.freeze({
  lock:Object.freeze({name:'Lock rail',mark:'LK-04',rail:'SCC'}),
  twin:Object.freeze({name:'Twin rail',mark:'TW-40',rail:'CSC'}),
  sleeved:Object.freeze({name:'Sleeved rail',mark:'SL-24',rail:'SCC',covered:Object.freeze([0,1])}),
});

export function original(key){
  if (!Object.hasOwn(rigs,key)) throw new RangeError('Mount an original rack.');
  return rigs[key];
}

export function extension(key){
  if (!Object.hasOwn(extensions,key)) throw new RangeError('Fit an independent side rail.');
  return extensions[key];
}

export function count(rails){
  const pieces=rails.join('');
  return {C:pieces.split('C').length-1,S:pieces.split('S').length-1};
}
