import {readFile} from 'node:fs/promises';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,collection,getDocs} from 'firebase/firestore';
import assert from 'node:assert/strict';

if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Run only against the loopback Firestore emulator');
const env=await initializeTestEnvironment({projectId:'demo-selah',firestore:{host:'127.0.0.1',port:8080,rules:await readFile(new URL('./firestore.merged-candidate.rules',import.meta.url),'utf8')}});
const root='selahChurches/a',other='selahChurches/b';
const member=(db,uid)=>doc(db,root+'/members/'+uid);
const path=(db,c,id)=>doc(db,root+'/'+c+'/'+id);
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  for(const [uid,role,status] of [['owner','owner','active'],['editor','editor','active'],['musician','musician','active'],['revoked','editor','revoked']])await setDoc(member(db,uid),{uid,role,status});
  await setDoc(doc(db,other+'/members/foreign'),{uid:'foreign',role:'owner',status:'active'});
  await setDoc(doc(db,root+'/songs/s'),{revision:1,name:'Test'});
  await setDoc(doc(db,root+'/playlists/p'),{revision:1,entries:[]});
  await setDoc(doc(db,root+'/personal/musician/notes/n'),{text:'private'});
  await setDoc(doc(db,'selahUsers/musician/memberships/a'),{role:'musician',status:'active'});
 });
 const db=uid=>env.authenticatedContext(uid).firestore();
 const anon=env.unauthenticatedContext().firestore();
 await assertFails(getDoc(path(anon,'songs','s')));
 for(const uid of ['foreign','revoked'])await assertFails(getDoc(path(db(uid),'songs','s')));
 for(const uid of ['owner','editor','musician']){await assertSucceeds(getDoc(path(db(uid),'songs','s')));await assertSucceeds(getDocs(collection(db(uid),root+'/members')));}
 await assertFails(updateDoc(path(db('musician'),'songs','s'),{name:'bad'}));
 await assertFails(setDoc(path(db('musician'),'playlists','q'),{entries:[]}));
 await assertSucceeds(updateDoc(path(db('editor'),'playlists','p'),{revision:2,entries:[]}));
 await assertSucceeds(setDoc(path(db('editor'),'services','d'),{date:'2027-01-01'}));
 await assertSucceeds(deleteDoc(path(db('editor'),'services','d')));
 await assertFails(setDoc(path(db('editor'),'settings','s'),{name:'bad'}));
 await assertSucceeds(setDoc(path(db('owner'),'settings','s'),{name:'ok'}));
 for(const uid of ['owner','editor','musician'])await assertFails(updateDoc(member(db(uid),uid),{role:'owner'}));
 await assertFails(setDoc(doc(db('owner'),'selahUsers/foreign/memberships/a'),{role:'editor'}));
 const privatePath=root+'/personal/musician/notes/n';
 await assertSucceeds(getDoc(doc(db('musician'),privatePath)));
 await assertSucceeds(updateDoc(doc(db('musician'),privatePath),{text:'mine'}));
 for(const uid of ['owner','editor','foreign'])await assertFails(getDoc(doc(db(uid),privatePath)));
 await assertFails(setDoc(doc(db('musician'),root+'/personal/musician/unknown/n'),{text:'bad'}));
 await assertSucceeds(getDoc(doc(db('musician'),'selahUsers/musician/memberships/a')));
 await assertFails(getDoc(doc(db('editor'),'selahUsers/musician/memberships/a')));
 await env.withSecurityRulesDisabled(async ctx=>updateDoc(member(ctx.firestore(),'musician'),{status:'revoked'}));
 await assertFails(getDoc(doc(db('musician'),privatePath)));
 await assertFails(getDoc(path(db('musician'),'playlists','p')));
 // Legacy regression checks using synthetic accounts, including notes and rehearsal marks.
 const old=db('old-user'),admin=env.authenticatedContext('legacy-admin',{email:'joshua@genesaret.com'}).firestore(),noteOwner=env.authenticatedContext('note-owner',{email:'note@example.invalid'}).firestore(),noteOther=env.authenticatedContext('note-other',{email:'other@example.invalid'}).firestore();
 await assertSucceeds(setDoc(doc(old,'canciones/legacy'),{titulo:'Prueba'}));
 await assertSucceeds(getDoc(doc(old,'canciones/legacy')));
 await assertFails(getDoc(doc(anon,'canciones/legacy')));
 await assertSucceeds(updateDoc(doc(old,'canciones/legacy'),{titulo:'Actualizada'}));
 await assertFails(deleteDoc(doc(old,'canciones/legacy')));
 await assertSucceeds(setDoc(doc(old,'configuracion/test'),{canciones:[]}));
 await assertSucceeds(setDoc(doc(old,'roles/test'),{fecha:'2027-01-01'}));
 await assertSucceeds(setDoc(doc(old,'usuarios/old-user'),{rol:'voz'}));
 await assertFails(setDoc(doc(old,'usuarios/another'),{rol:'voz'}));
 await assertSucceeds(setDoc(doc(noteOwner,'notas_personales/n'),{usuarioEmail:'note@example.invalid',notas:{0:'Prueba'}}));
 await assertSucceeds(getDoc(doc(noteOwner,'notas_personales/n')));
 await assertFails(getDoc(doc(noteOther,'notas_personales/n')));
 await assertSucceeds(setDoc(doc(admin,'secciones_ensayo/legacy'),{payload:'{}'}));
 await assertSucceeds(getDoc(doc(old,'secciones_ensayo/legacy')));
 await assertFails(updateDoc(doc(old,'secciones_ensayo/legacy'),{payload:'{}'}));
 await assertFails(setDoc(doc(admin,'secciones_ensayo/nonexistent'),{payload:'{}'}));
 await assertFails(setDoc(doc(admin,'secciones_ensayo/legacy'),{payload:'{}',extra:true}));
 await assertFails(getDoc(path(admin,'songs','s')));
 await assertSucceeds(deleteDoc(doc(admin,'canciones/legacy')));
 console.log('PASS: merged rules preserve legacy permissions and SELAH isolation');
}finally{await env.cleanup();}
