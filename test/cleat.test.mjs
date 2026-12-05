import test from 'node:test';
import assert from 'node:assert/strict';
import {count,extension,heads,original} from '../src/stock.mjs';
import {cut,cuts,longest,nim,segments} from '../src/play.mjs';
import {counted,mount,pull,qualifying,readNext,seal} from '../src/bench.mjs';
import {movesCsv,oldStrip,paintOld,readsCsv,receiptCsv} from '../src/record.mjs';
import {begin,load,save,take} from '../src/archive.mjs';
import {fit,inspect,issue,probe} from '../src/receiving.mjs';
const point=(start,head)=>({track:0,start,head});
function scanned(b){for(let i=0;i<8;i++) b=readNext(b);return b;}
function documented(start=3,head='C'){return seal(pull(scanned(mount('lime','rack-a')),point(start,head))).seal;}
function evidence(state,steps){return steps.reduce(take,state);}
function source(){return evidence(begin('lime','rack-b'),[...Array.from({length:8},()=>['read']),['pull',3,'C'],['seal']]);}
function readAll(other){return [1,2,3].reduce(v=>probe(v),other);}

test('stock | the two original rails have independently fixed shapes',()=>{assert.deepEqual(original('lime').rails,['CCCCSCSS']);assert.deepEqual(original('lake').rails,['CCSCSCSC']);});
test('stock | original counts agree with five copper and three steel',()=>{for(const key of ['lime','lake'])assert.deepEqual(count(original(key).rails),{C:5,S:3});});
test('stock | the forward jaws have exactly three native patterns',()=>{assert.deepEqual(heads,['C','CS','CSC']);assert.ok(Object.isFrozen(heads));});
test('stock | independent rail population matches but direction differs',()=>{const a=extension('lock'),b=extension('twin');assert.notEqual(a.mark,b.mark);assert.deepEqual(count([a.rail]),count([b.rail]));assert.notEqual(a.rail,b.rail);});
test('stock | receiver sleeve only covers first two positions',()=>assert.deepEqual(extension('sleeved').covered,[0,1]));

test('play | a closed jaw cannot reverse or bridge a gap',()=>{assert.throws(()=>cut(['SCC'],point(0,'CS')),RangeError);assert.throws(()=>cut(['C.S'],point(0,'CS')),RangeError);assert.deepEqual(cut(['CSC'],point(0,'CS')),['..C']);});
test('play | isolated steel has no legal moves and a zero value',()=>{assert.deepEqual(cuts(['S.S','SS']),[]);assert.equal(nim(['S.S','SS']),0);});
test('play | independent live segments compose by exclusive or',()=>{assert.deepEqual(segments(['C.C','CS.']),['C','C','CS']);assert.equal(nim(['C.C']),0);assert.equal(nim(['C','C','CSC']),2);});
test('play | exact first window lists real forward positions',()=>{const moves=cuts(original('lime').rails);assert.equal(moves.length,8);assert.equal(moves.filter(m=>m.head==='CSC').length,1);assert.equal(moves.find(m=>m.head==='CSC').start,3);});
test('play | identical census racks can have unequal true game value',()=>{assert.equal(nim(original('lime').rails),3);assert.equal(nim(original('lake').rails),0);assert.equal(longest(['CCC..CSS']),3);});

test('bench | a live pull is blocked until all original slots are read',()=>{const b=readNext(mount('lime','x'));assert.equal(b.read,1);assert.equal(counted(b),false);assert.throws(()=>pull(b,point(3,'C')),RangeError);});
test('bench | actual non dominated first pulls spend different material',()=>{const start=scanned(mount('lime','x'));const a=pull(start,point(3,'C')),b=pull(start,point(3,'CS'));assert.deepEqual([a.history[0].removed,a.history[0].span,b.history[0].removed,b.history[0].span],[1,4,2,3]);assert.ok(qualifying(a));assert.ok(qualifying(b));});
test('bench | lucky looking triple extract still leaves a winning reply',()=>{const b=pull(scanned(mount('lime','x')),point(3,'CSC'));assert.equal(b.history[0].value,1);assert.throws(()=>seal(b),RangeError);});
test('bench | completed turn transfers to the other actual shift',()=>{const b=pull(scanned(mount('lime','x')),point(3,'C'));assert.equal(b.turn,1);assert.deepEqual(b.rails,['CCC.SCSS']);assert.equal(b.history[0].turn,0);});
test('bench | a later opponent move invalidates opening qualifications and seal',()=>{const a=seal(pull(scanned(mount('lime','x')),point(3,'C')));const b=pull(a,point(0,'C'));assert.equal(a.seal.turn,1);assert.equal(b.turn,0);assert.equal(b.seal,null);assert.equal(qualifying(b),false);});

test('record | old strip is identical even when native slots differ',()=>assert.deepEqual(oldStrip(original('lime').rails),oldStrip(original('lake').rails)));
test('record | browser paints sixteen native counts in two material rows',()=>{const writes=[];const context={fillStyle:'',fillRect(...args){writes.push([this.fillStyle,...args]);}};paintOld({getContext:()=>context},['CSC']);assert.equal(writes.length,16);assert.deepEqual(writes[0],['#bc783f',0,0,1,1]);assert.deepEqual(writes[8],['#506b72',0,1,1,1]);});
test('record | a covered original stays unknown in the actual export',()=>{const result=readsCsv(readNext(mount('lime','a')));assert.match(result,/LR-18,1,C,C\nLR-18,2,\?,\?/);assert.equal(result.trim().split('\n').length,9);});
test('record | move ledger distinguishes old piece from its permanent gap',()=>{const b=pull(scanned(mount('lime','x')),point(3,'CS'));assert.match(readsCsv(b),/LR-18,4,C,\./);assert.match(movesCsv(b),/1,1,4,CS,CCC\.\.CSS,2,3,2,0/);});
test('record | receipt CSV carries the fixed seal on every measured row',()=>{const s=documented();const text=receiptCsv(issue(readAll(fit(s,'twin')),s).receipt);assert.equal(text.trim().split('\n').length,4);assert.match(text,/rack-a-4-C,TW-40,2,S,2,2,reject/);});

test('archive | after one physical original read the same work can reopen',()=>{const partial=take(begin('lake','x'),['read']);const restored=load(save(partial));assert.deepEqual(restored,partial);assert.equal(take(restored,['read']).bench.read,2);});
test('archive | a real move restores the handed turn and geometry',()=>{const s=source();assert.deepEqual(load(save(s)).bench,s.bench);assert.equal(s.bench.turn,1);});
test('archive | one side reading resumes without inventing the others',()=>{const s=evidence(source(),[['fit','twin'],['probe']]);const r=load(save(s));assert.deepEqual(r.attachment.reads,['C']);assert.deepEqual(take(r,['probe']).attachment.reads,['C','S']);assert.equal(r.attachment.parent,r.bench.seal.id);});
test('archive | corrupt physical operations cannot appear as completed work',()=>{assert.throws(()=>load('{"format":"cleat-line-1","id":"x","key":"lime","steps":[["pull",3,"C"]]}'),/original slots/);});
test('archive | changing the fixed board invalidates the prior attachment',()=>{const s=evidence(source(),[['fit','lock'],['probe']]);assert.equal(take(s,['pull',0,'C']).attachment,null);assert.throws(()=>take(s,['issue']),RangeError);});

test('receiving | only an issued qualifying head can fit a side rail',()=>assert.throws(()=>fit(null,'lock'),RangeError));
test('receiving | the same sealed board accepts or rejects an independently read rail',()=>{const s=documented();const a=issue(readAll(fit(s,'lock')),s).receipt,b=issue(readAll(fit(s,'twin')),s).receipt;assert.deepEqual([a.seal,b.seal],[s.id,s.id]);assert.deepEqual([a.status,a.value,b.status,b.value],['accept',0,'reject',2]);});
test('receiving | skipped or sleeved slots remain pending',()=>{const s=documented();const a=readAll(fit(s,'sleeved'));assert.deepEqual(a.reads,['?','?','C']);assert.equal(inspect(a,s).status,'pending');assert.throws(()=>issue(a,s),RangeError);});
test('receiving | an attachment refuses a different original seal',()=>{const a=documented(),b=documented(3,'CS');assert.throws(()=>inspect(fit(a,'lock'),b),/changed/);});
test('receiving | reads are physically numbered and cannot extend past the rack',()=>{const a=readAll(fit(documented(),'lock'));assert.deepEqual(a.reads,['S','C','C']);assert.throws(()=>probe(a),/three slots/);});
