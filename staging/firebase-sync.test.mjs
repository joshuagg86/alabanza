import assert from 'node:assert/strict';
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import {mountSelah} from './selah-runtime.mjs';
import {randomUUID} from 'node:crypto';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Only local emulators');
globalThis.crypto??={randomUUID};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){for(let i=0;i<200;i++){if(fn())return;await sleep(100);}throw Error('Timeout: '+label);}
const clients=[];
function client(role){
 const app=firebase.initializeApp({projectId:'demo-selah',apiKey:'demo-key',authDomain:'demo-selah.firebaseapp.com'},role+'-'+randomUUID());
 const auth=app.auth(),db=app.firestore();auth.useEmulator('http://127.0.0.1:9099',{disableWarnings:true});db.useEmulator('127.0.0.1',8080);
 const map=new Map();let state={},status={};const runtime=mountSelah({db,auth,storage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},view:{render:s=>state=s,status:s=>status=s}});
 const c={app,auth,db,runtime,get state(){return state},get status(){return status},get playlist(){return state.collections?.playlists?.documents.find(d=>d.id==='sunday')?.data},async login(){await auth.signInWithEmailAndPassword('lab-'+role+'@example.invalid','SelahDemo2027!');await until(()=>state.status==='connected'&&c.playlist,'login '+role);}};clients.push(c);return c;
}
try{
 const a=client('owner'),b=client('editor'),m=client('musician');await Promise.all([a.login(),b.login(),m.login()]);
 const change=(c,name)=>c.runtime.edit('playlists','sunday',{...c.playlist,name},c.playlist.revision);
 change(a,'Domingo actualizado');await until(()=>b.playlist?.name==='Domingo actualizado'&&m.playlist?.name==='Domingo actualizado'&&a.status.pending===0,'shared update');
 await b.db.disableNetwork();await until(()=>b.state.status==='offline','offline metadata');
 change(b,'Ensayo offline');assert.equal(b.status.pending,1);assert.equal(a.playlist.name,'Domingo actualizado');
 await b.db.enableNetwork();await until(()=>a.playlist?.name==='Ensayo offline'&&b.status.pending===0,'reconnect delivery');
 await b.db.disableNetwork();await until(()=>b.state.status==='offline','offline again');change(b,'Versión local');
 change(a,'Versión servidor');await until(()=>a.status.pending===0&&m.playlist?.name==='Versión servidor','remote update');
 await b.db.enableNetwork();await until(()=>b.status.conflicts===1,'conflict preserved');assert.equal(a.playlist.name,'Versión servidor');
 assert.throws(()=>change(m,'Unauthorized'),/no autorizado/i);
 await m.auth.signOut();await until(()=>m.state.status==='signed-out'&&!Object.keys(m.state.collections||{}).length,'logout isolation');
 console.log('PASS: real Auth + Firestore two-session sync, offline reconnect, conflict protection, musician restrictions, logout');
}finally{for(const c of clients){c.runtime.dispose();await c.app.delete();}}
