/* Native-only, fail-closed signed update manifest. Never reload during use. */
(function(){
'use strict';
const cap=window.Capacitor;
if(!cap?.isNativePlatform?.())return;
const updater=cap.Plugins?.CapacitorUpdater || cap.registerPlugin?.('CapacitorUpdater');
if(!updater)return;
const config=window.AlabanzaUpdateConfig||{};
const api='https://api.github.com/repos/joshuagg86/alabanza/releases/latest';
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const validVersion=v=>typeof v==='string'&&/^1\.0\.[0-9]{1,12}$/.test(v);
const number=v=>validVersion(v)?Number(v.split('.')[2]):0;
let checked=false;
async function check(){
 if(checked||!config.publicKey||!navigator.onLine)return;
 checked=true;
 try{
  const response=await fetch(api,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
  if(!response.ok)return;
  const release=await response.json();
  if(release.draft||release.prerelease||!release.tag_name?.startsWith('web-v'))return;
  const envelope=JSON.parse(release.body||'');
  if(typeof envelope.payload!=='string'||typeof envelope.signature!=='string')return;
  const key=await crypto.subtle.importKey('spki',decode(config.publicKey),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  const bytes=decode(envelope.payload);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(envelope.signature),bytes))return;
  const m=JSON.parse(new TextDecoder().decode(bytes));
  if(m.schema!==1||m.nativeCompatibility!==1||!validVersion(m.version)||! /^[a-f0-9]{64}$/.test(m.checksum)||release.tag_name!=='web-v'+m.version)return;
  const expected='https://github.com/joshuagg86/alabanza/releases/download/web-v'+m.version+'/alabanza.zip';
  if(m.url!==expected)return;
  const current=await updater.current();
  if(number(m.version)<=Math.max(number(current.bundle?.version),number(config.version)))return;
  const next=await updater.getNextBundle();
  if(next?.version===m.version)return;
  const stored=(await updater.list()).bundles||[];
  // Never retry a known failed bundle; publish a new version to recover.
  if(stored.some(b=>b.version===m.version&&b.status==='error'))return;
  const bundle=stored.find(b=>b.version===m.version&&b.status==='success'&&b.checksum===m.checksum)||
    await updater.download({url:m.url,version:m.version,checksum:m.checksum});
  if(bundle.id)await updater.next({id:bundle.id});
 }catch(error){console.warn('Actualización no aplicada; se conserva la versión actual.',error);}
}
async function boot(){
 // Require the core reader and auth shell to have initialized, not a network login.
 if(!document.getElementById('viewList')||!document.getElementById('viewSong')||
    typeof abrirCancion!=='function'||!window.AlabanzaLyricsStore)return;
 try{await updater.notifyAppReady();}catch(error){console.warn('No se pudo confirmar el inicio.',error);return;}
 // Do not check while viewing a song; download only, native activation on next lifecycle.
 const safe=()=>document.visibilityState==='visible'&&document.getElementById('viewSong')?.style.display!=='flex';
 const tryCheck=()=>{if(safe())void check();};
 setTimeout(tryCheck,1500);
 window.addEventListener('online',tryCheck);
 document.addEventListener('visibilitychange',tryCheck);
 document.getElementById('viewSong')&&new MutationObserver(tryCheck).observe(document.getElementById('viewSong'),{attributes:true,attributeFilter:['style']});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else void boot();
})();
