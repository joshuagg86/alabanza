import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSong, readingView, can, DEFAULT_INSTRUMENTS} from './model.js';
const song={schemaVersion:2,sections:[
{id:'v',label:'Estrofa',lines:[{id:'l1',chordPro:'[D]Primera [G]línea'}]},
{id:'c',label:'Coro',lines:[{id:'l2',chordPro:'[A]Coro'}]}
],order:[{id:'o1',sectionId:'v'},{id:'o2',sectionId:'c'},{id:'o3',sectionId:'v'}]};
test('full repeats references, compact deduplicates',()=>{
 assert.deepEqual(readingView(song).map(x=>x.sectionId),['v','c','v']);
 assert.deepEqual(readingView(song,{layout:'compact'}).map(x=>x.sectionId),['v','c']);
});
test('one edit changes every occurrence',()=>{
 const copy=structuredClone(song);copy.sections[0].lines[0].chordPro='[D]Cambio';
 const view=readingView(copy);assert.equal(view[0].lines[0].chordPro,view[2].lines[0].chordPro);
});
test('personal > instrument > master; no mutation',()=>{
 const result=readingView(song,{instrument:{'l1:0':'D/F#','l1:1':'Em'},personal:{'l1:1':'G/B'}});
 assert.equal(result[0].lines[0].chordPro,'[D/F#]Primera [G/B]línea');
 assert.equal(song.sections[0].lines[0].chordPro,'[D]Primera [G]línea');
 assert.equal(readingView(song,{showChords:false})[0].lines[0].chordPro,'Primera línea');
});
test('reject dangling and duplicate references',()=>{
 assert.throws(()=>validateSong({...song,order:[{id:'x',sectionId:'missing'}]}));
 assert.throws(()=>validateSong({...song,order:[song.order[0],song.order[0]]}));
});
test('permissions deny unknown and inactive members',()=>{
 assert.equal(can({role:'musician',status:'active'},'editSong'),false);
 assert.equal(can({role:'editor',status:'active'},'deleteSong'),true);
 assert.equal(can({role:'editor',status:'active'},'assignRoles'),false);
 assert.equal(can({role:'owner',status:'active'},'invite'),true);
 assert.equal(can({role:'owner',status:'inactive'},'read'),false);
 assert.equal(can({role:'owner',status:'active'},'unknown'),false);
 assert.ok(DEFAULT_INSTRUMENTS.some(x=>x.id==='bajo'));
});
