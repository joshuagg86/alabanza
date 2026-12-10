// Explicit emulator-only seed. Synthetic users and songs; never production credentials.
import {initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Start both local emulators first');
const app=initializeApp({projectId:'demo-selah'}),auth=getAuth(app),db=getFirestore(app);
const root='selahChurches/lab-church';
await db.doc(root).set({name:'Iglesia de pruebas'});
for(const role of ['owner','editor','musician']){
 const uid='lab-'+role,email=uid+'@example.invalid';
 try{await auth.getUser(uid);}catch(e){if(e.code!=='auth/user-not-found')throw e;await auth.createUser({uid,email,password:'SelahDemo2027!',displayName:'Prueba '+role});}
 await db.doc(root+'/members/'+uid).set({uid,name:'Prueba '+role,role,status:'active'});
 await db.doc('selahUsers/'+uid+'/memberships/lab-church').set({churchId:'lab-church',role,status:'active'});
}
await db.doc(root+'/songs/demo-song').set({uid:'demo-song',name:'Canción de prueba',key:'C',sections:[{id:'verse',name:'Verso',text:'[C]Letra de prueba'}],order:['verse'],revision:1});
const ref=db.doc(root+'/playlists/sunday');if(!(await ref.get()).exists)await ref.create({name:'Domingo',day:0,entries:[{uid:'demo-song',key:'C'}],revision:1});
console.log('Synthetic owner, editor, musician and catalog ready.');
