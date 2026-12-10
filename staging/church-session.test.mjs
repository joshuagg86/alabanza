import assert from 'node:assert/strict';
import {createChurchSession} from './church-session.mjs';
export async function runTests(factory=createChurchSession,check=assert){
 let callback;const auth={currentUser:{uid:'a'},onAuthStateChanged:cb=>{callback=cb;return ()=>{callback=null;};}};
 const db={collection:path=>({get:async()=>({docs:path.includes('/a/')?[{id:'church1',data:()=>({status:'active',role:'owner'})}]:[]})})};
 class MockSync{constructor(opts){this.opts=opts;}stop(){this.opts.onData({reset:true});this.opts.onState({status:'disconnected'});}async connect(church){this.stop();this.opts.onState({status:'verifying',church});this.opts.onData({uid:auth.currentUser.uid,church,collection:'playlists',documents:[{id:'sun',data:{revision:2}}]});this.opts.onState({status:'connected',role:'owner',church});}write(...args){return args;}}
 const s=factory({db,auth,Sync:MockSync});await s.refresh();check.equal(s.getState().church,'church1');check.equal(s.getState().collections.playlists.documents.length,1);check.equal(s.save('playlists','sun',{})[3],2);await check.rejects(s.select('foreign'));auth.currentUser={uid:'b'};await s.refresh();check.equal(s.getState().status,'no-membership');check.equal(Object.keys(s.getState().collections).length,0);s.stop();check.equal(callback,null);return 'PASS: church resolution, early snapshots, revision writes, foreign church rejection, account isolation and logout';
}
if(typeof process!=='undefined'&&process.argv[1]?.endsWith('church-session.test.mjs'))console.log(await runTests());
