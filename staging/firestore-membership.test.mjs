import {readFile} from 'node:fs/promises';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,writeBatch,getDoc} from 'firebase/firestore';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Local only');
const env=await initializeTestEnvironment({projectId:'demo-selah',firestore:{host:'127.0.0.1',port:8080,rules:await readFile(new URL('./firestore.membership-candidate.rules',import.meta.url),'utf8')}});
const root='selahChurches/a',db=u=>env.authenticatedContext(u).firestore();
const pair=(u,target,role,status='active',church='a')=>{const d=db(u),b=writeBatch(d);b.set(doc(d,'selahChurches/'+church+'/members/'+target),{uid:target,name:'Test',role,status,instruments:['Voz']});b.set(doc(d,'selahUsers/'+target+'/memberships/'+church),{churchId:church,role,status});return b.commit();};
try{await env.clearFirestore();await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();for(const [u,role] of [['owner','owner'],['editor','editor'],['musician','musician']]){await setDoc(doc(d,root+'/members/'+u),{uid:u,role,status:'active'});await setDoc(doc(d,'selahUsers/'+u+'/memberships/a'),{churchId:'a',role,status:'active'});}for(const u of ['owner','editor','musician','new'])await setDoc(doc(d,'usuarios/'+u),{nombre:u});});
await assertFails(pair('editor','new','musician'));await assertFails(pair('musician','new','editor'));await assertFails(pair('owner','owner','musician'));await assertFails(pair('owner','new','owner'));await assertFails(pair('owner','new','musician','active','b'));await assertFails(pair('owner','missing','musician'));
await assertFails(setDoc(doc(db('owner'),root+'/members/new'),{uid:'new',name:'Test',role:'musician',status:'active',instruments:[]}));
await assertSucceeds(pair('owner','new','musician'));await assertSucceeds(getDoc(doc(db('new'),root+'/members/new')));await assertSucceeds(pair('owner','new','editor'));await assertSucceeds(pair('owner','new','editor','revoked'));await assertFails(getDoc(doc(db('new'),root+'/members/new')));await assertSucceeds(pair('owner','new','musician'));console.log('PASS membership authorization');
}finally{await env.cleanup();}
