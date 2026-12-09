// Staging only. Uses a named compat app, not Music's default production app.
export function createStagingMusic({firebase, MusicPlatform, storage, publicKey, deviceId, host='localhost'}) {
  if (!['localhost','127.0.0.1'].includes(host)) throw new Error('Solo emulador local');
  if (!deviceId || !publicKey || !storage) throw new Error('Configuración de prueba incompleta');
  const name='selah-platform-v18-local';
  if (firebase.apps.some(app=>app.name===name)) throw new Error('Sesión staging ya inicializada');
  if (typeof firebase.functions!=='function') throw new Error('Falta Firebase Functions compat');
  const app=firebase.initializeApp({apiKey:'demo-key',projectId:'demo-selah-staging',authDomain:'demo-selah-staging.firebaseapp.com'},name);
  try {
    const auth=app.auth(), functions=app.functions('us-central1');
    auth.useEmulator('http://'+host+':9099');
    functions.useEmulator(host,5001);
    const music=new MusicPlatform({auth,functions,storage,publicKey,deviceId,
      httpsCallable:(instance,method)=>instance.httpsCallable(method),
      onAuthStateChanged:(instance,listener)=>instance.onAuthStateChanged(listener)});
    return {music,auth,async dispose(){music.stop?.();await app.delete();}};
  } catch(error) { void app.delete().catch(()=>{}); throw error; }
}
