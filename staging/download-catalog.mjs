// Staging: persistent download catalog, separate from audio files.
export function createDownloadCatalog({storage,downloads,scope}){
 const key='selah:downloads:v1:'+JSON.stringify([scope.church,scope.uid]);
 let queue=Promise.resolve();
 function list(){const value=JSON.parse(storage.getItem(key)||'[]');if(!Array.isArray(value))throw Error('Índice de descargas inválido');return value;}
 function serialize(fn){const p=queue.catch(()=>{}).then(fn);queue=p;return p;}
 async function save(options){return serialize(async()=>{
  const record=await downloads.download({...options,scope});
  const old=list(),prior=old.filter(r=>r.id===record.id);
  try{storage.setItem(key,JSON.stringify([...old.filter(r=>r.id!==record.id),record]));}
  catch(e){await downloads.remove(scope,record.id,record.generation).catch(()=>{});throw e;}
  for(const r of prior){try{await downloads.remove(scope,r.id,r.generation);}catch(e){console.warn('Archivo anterior pendiente de limpieza',e);}}
  return record;
 });}
 async function remove(id){return serialize(async()=>{
  const old=list(),record=old.find(r=>r.id===id);if(!record)return;
  await downloads.remove(scope,id,record.generation);
  storage.setItem(key,JSON.stringify(old.filter(r=>r.id!==id)));
 });}
 async function inspect(){return serialize(async()=>{
  const entries=[];
  for(const r of list()){
   let available=false;
   try{const manifest=await downloads.manifest(scope,r.id,r.generation);available=!!manifest&&manifest.bytes===r.bytes;}catch{}
   entries.push({...r,available});
  }
  return {entries,bytes:entries.filter(r=>r.available).reduce((n,r)=>n+r.bytes,0),backend:downloads.backend};
 });}
 async function open(id,name){const record=list().find(r=>r.id===id);if(!record)throw Error('No descargado');return downloads.playback(scope,id,record.generation,name);}
 return {save,remove,inspect,open};
}
