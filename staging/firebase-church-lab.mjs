// Named Firebase app dedicated to the local emulator. Never use real Alabanza credentials.
import {mountSelah} from './selah-runtime.mjs';
export function mountFirebaseLab({firebase,storage,view,host='127.0.0.1',network=globalThis}){
 if(!['localhost','127.0.0.1'].includes(host))throw Error('Solo emulador local');
 const app=firebase.initializeApp({projectId:'demo-selah',apiKey:'demo-key',authDomain:'demo-selah.firebaseapp.com'},'selah-church-lab');
 try{
  const auth=app.auth(),db=app.firestore();
  auth.useEmulator('http://'+host+':9099',{disableWarnings:true});db.useEmulator(host,8080);
  const runtime=mountSelah({db,auth,storage,view,network});
  return {...runtime,login:(email,password)=>auth.signInWithEmailAndPassword(email,password),logout:()=>auth.signOut(),offline:()=>db.disableNetwork(),online:()=>db.enableNetwork(),async close(){runtime.dispose();await app.delete();}};
 }catch(e){void app.delete();throw e;}
}
