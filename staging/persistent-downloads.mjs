// Persistent download adapter. Staging only. No credentials or signed URLs stored.
const DB='selah-downloads-v1', STORE='files';
const safe=s=>{if(typeof s!=='string'||!s||s.length>180||s==='.'||s==='..')throw Error('Identificador inválido');return encodeURIComponent(s).replace(/\./g,'%2E');};
const key=(scope,id)=>[safe(scope.church),safe(scope.uid),safe(id)].join('/');
const fileName=n=>safe(n)+'.audio';
const base64=bytes=>{let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out);};
async function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function browserOp(mode,fn){const db=await openDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),r=fn(tx.objectStore(STORE));tx.oncomplete=()=>resolve(r?.result);tx.onabort=tx.onerror=()=>reject(tx.error||Error('Storage transaction failed'));});}finally{db.close();}}
export function createDownloads({capacitor=globalThis.Capacitor,fetcher=globalThis.fetch}={}){
 const native=!!capacitor?.isNativePlatform?.(),fs=native?(capacitor.Plugins?.Filesystem||capacitor.registerPlugin?.('Filesystem')):null;
 if(native&&!fs)throw Error('Filesystem nativo requerido');
 const directory='DATA',root='selah-downloads/';
 const writeJSON=async(path,obj)=>fs.writeFile({path,directory,encoding:'utf8',data:JSON.stringify(obj),recursive:true});
 const readJSON=async path=>JSON.parse((await fs.readFile({path,directory,encoding:'utf8'})).data);
 const manifest=async(scope,id,generation)=>{
  const path=key(scope,id)+'/'+safe(generation);
  try{return native?await readJSON(root+path+'/manifest.json'):await browserOp('readonly',s=>s.get(path+'/manifest'));}catch(e){if(/not found|does not exist|ENOENT|File does not exist/i.test(String(e)))return null;throw e;}
 };
 async function download({scope,id,version,tracks,authorize,onProgress=()=>{},signal}){
  if(!Array.isArray(tracks)||!tracks.length||tracks.length>32||new Set(tracks.map(t=>t.name)).size!==tracks.length)throw Error('Pistas inválidas');
  if(typeof authorize!=='function'||!await authorize(scope))throw Error('Membresía no autorizada');
  const generation=crypto.randomUUID(),path=key(scope,id)+'/'+generation,records=[];let total=0;
  try{
   for(const t of tracks){
    if(signal?.aborted)throw Error('Descarga cancelada');
    if(!await authorize(scope))throw Error('Membresía no autorizada');
    const name=fileName(t.name),url=new URL(t.url);
    if(url.protocol!=='https:')throw Error('URL no segura');
    const response=await fetcher(url.href,{cache:'no-store',signal});if(!response.ok)throw Error('Error descargando '+t.name);
    let bytes=0;
    if(native){
     if(!response.body?.getReader)throw Error('Descarga por streaming no disponible');
     const reader=response.body.getReader();let first=true;
     try{while(true){const {done,value}=await reader.read();if(done)break;if(signal?.aborted)throw Error('Descarga cancelada');
      for(let i=0;i<value.length;i+=262144){const chunk=value.subarray(i,i+262144),data=base64(chunk);if(first){await fs.writeFile({path:root+path+'/'+name,directory,data,recursive:true});first=false;}else await fs.appendFile({path:root+path+'/'+name,directory,data});bytes+=chunk.length;onProgress({track:t.name,bytes,total:total+bytes});}
     }}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
     if(!bytes)throw Error('Archivo vacío');
     const stat=await fs.stat({path:root+path+'/'+name,directory});if(Number(stat.size)!==bytes)throw Error('Tamaño de archivo incorrecto');
    }else{
     const blob=await response.blob();bytes=blob.size;if(!bytes)throw Error('Archivo vacío');
     await browserOp('readwrite',s=>s.put(blob,path+'/'+name));onProgress({track:t.name,bytes,total:total+bytes});
    }
    records.push({name:t.name,file:name,bytes});total+=bytes;
   }
   if(signal?.aborted||!await authorize(scope))throw Error('Descarga cancelada o no autorizada');
   const record={generation,version:String(version),id,tracks:records,bytes:total,savedAt:Date.now()};
   if(native)await writeJSON(root+path+'/manifest.json',record);else await browserOp('readwrite',s=>s.put(record,path+'/manifest'));
   return record;
  }catch(e){await remove(scope,id,generation).catch(()=>{});throw e;}
 }
 async function remove(scope,id,generation){
  const path=key(scope,id)+'/'+safe(generation);
  if(native){await fs.rmdir({path:root+path,directory,recursive:true});return;}
  await browserOp('readwrite',s=>s.delete(IDBKeyRange.bound(path+'/',path+'/\uffff')));
 }
 async function playback(scope,id,generation,name){
  const m=await manifest(scope,id,generation);if(!m)throw Error('Descarga incompleta');
  const track=m.tracks.find(t=>t.name===name);if(!track)throw Error('Pista no disponible');
  const path=key(scope,id)+'/'+safe(generation)+'/'+track.file;
  if(native){const stat=await fs.stat({path:root+path,directory});if(Number(stat.size)!==track.bytes)throw Error('Archivo dañado');const uri=await fs.getUri({path:root+path,directory});return {url:capacitor.convertFileSrc(uri.uri),release(){}};}
  const blob=await browserOp('readonly',s=>s.get(path));if(!(blob instanceof Blob)||blob.size!==track.bytes)throw Error('Archivo dañado');
  const url=URL.createObjectURL(blob);return {url,release(){URL.revokeObjectURL(url);}};
 }
 async function requestPersistence(){if(native)return true;return !!await globalThis.navigator?.storage?.persist?.();}
 return {download,manifest,playback,remove,requestPersistence,backend:native?'native-data':'indexeddb'};
}
