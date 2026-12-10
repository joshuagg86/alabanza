import assert from 'node:assert/strict';
import {createOfflineOutbox} from './offline-outbox.mjs';
export async function runTests(factory=createOfflineOutbox,check=assert){
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 let state={uid:'u',church:'a',role:'editor',status:'offline'},n=0,fail='',writes=[];
 const options={storage,scope:{uid:'u',church:'a'},getState:()=>state,newId:()=>String(++n),write:async(...x)=>{if(fail)throw Error(fail);writes.push(x);}};
 let q=factory(options);q.enqueue('playlists','sun',{entries:[]},2);q=factory(options);check.equal(q.list().length,1);await q.flush();check.equal(writes.length,0);
 state.status='connected';fail='network';await q.flush();check.equal(q.list().length,1);fail='';await q.flush();check.equal(writes[0][3],2);check.equal(q.list().length,0);
 q.enqueue('songs','s',{},1);fail='Conflicto de versión';await q.flush();check.equal(q.list()[0].status,'conflict');q.discard(q.list()[0].opId);
 q.enqueue('playlists','sun',{},3);state.role='musician';await q.flush();check.equal(q.list()[0].status,'blocked');
 state.role='editor';q.enqueue('notes','n',{},0);state.uid='other';await q.flush();check.equal(q.list().length,2);check.equal(factory({...options,scope:{uid:'other',church:'a'}}).list().length,0);
 return 'PASS: reopen, offline retention, reconnect, network retry, conflict, revoked edit permission and account isolation';
}
if(typeof process!=='undefined'&&process.argv[1]?.endsWith('offline-outbox.test.mjs'))console.log(await runTests());
