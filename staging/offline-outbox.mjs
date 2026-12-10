// Staging: persistent per-account outbox. Inject durable storage; do not use RAM.
const shared=new Set(['songs','playlists','services','instrumentChords','audioMetadata']);
const personal=new Set(['notes','chords','preferences','mixes']);
const validId=v=>typeof v==='string'&&v.length>0&&!v.includes('/')&&v!=='.'&&v!=='..';
export function createOfflineOutbox({storage,scope,getState,write,onChange=()=>{},newId=()=>crypto.randomUUID()}){
 if(!validId(scope?.uid)||!validId(scope?.church))throw Error('Identidad inválida');
 const key='selah:outbox:v1:'+JSON.stringify([scope.church,scope.uid]);
 let flushing=null;
 const read=()=>{const raw=storage.getItem(key);if(!raw)return [];const q=JSON.parse(raw);if(!Array.isArray(q))throw Error('Cola inválida');return q;};
 const save=q=>{storage.setItem(key,JSON.stringify(q));onChange(q.map(x=>({...x})));};
 const allowed=(state,collection)=>state?.uid===scope.uid&&state?.church===scope.church&&['owner','editor','musician'].includes(state.role)&&(personal.has(collection)||(shared.has(collection)&&['owner','editor'].includes(state.role))||(collection==='settings'&&state.role==='owner'));
 function enqueue(collection,id,data,revision){
  const state=getState();if(!['connected','offline'].includes(state?.status)||!allowed(state,collection)||!validId(id)||!Number.isInteger(revision)||revision<0)throw Error('Cambio no autorizado');
  const q=read(),existing=q.find(x=>x.collection===collection&&x.docId===id);
  if(existing)throw Error('Ya hay una edición pendiente de este documento');
  const item={opId:newId(),collection,docId:id,data:JSON.parse(JSON.stringify(data)),revision,status:'pending',createdAt:Date.now()};
  save([...q,item]);return item.opId;
 }
 async function flush(){
  if(flushing)return flushing;
  const task=async()=>{for(const item of read()){
   if(item.status!=='pending')continue;
   const state=getState();if(state?.status!=='connected'||state.uid!==scope.uid||state.church!==scope.church)break;
   if(!allowed(state,item.collection)){save(read().map(x=>x.opId===item.opId?{...x,status:'blocked'}:x));continue;}
   try{await write(item.collection,item.docId,item.data,item.revision,item.opId);save(read().filter(x=>x.opId!==item.opId));}
   catch(e){const message=String(e?.message||e),code=String(e?.code||'');if(/conflicto de versión/i.test(message)||code==='permission-denied'){save(read().map(x=>x.opId===item.opId?{...x,status:code==='permission-denied'?'blocked':'conflict',message}:x));continue;}break;}
  }return read();};
  flushing=task();try{return await flushing;}finally{flushing=null;}
 }
 function discard(opId){if(flushing)throw Error('Sincronización en curso');save(read().filter(x=>x.opId!==opId));}
 return {enqueue,flush,discard,list:read};
}
