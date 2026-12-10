// Dependency-injected session controller. No production initialization.
import {ChurchSync} from './church-sync.mjs';
export function createChurchSession({db,auth,onChange=()=>{},Sync=ChurchSync}){
 let epoch=0,uid=null,church=null,memberships=[],collections={},status='signed-out',role=null,error=null;
 const publish=()=>onChange({uid,church,memberships:structuredClone(memberships),collections:structuredClone(collections),status,role,error});
 const sync=new Sync({db,auth,onState:s=>{if(s.status==='disconnected'){collections={};role=null;church=null;status=uid?'select-church':'signed-out';}else{status=s.status;role=s.role||null;church=s.church||church;}publish();},onData:e=>{if(e.reset)collections={};else if(e.uid===uid&&e.church===church)collections[e.collection]={documents:e.documents,pending:e.pending,fromCache:e.fromCache};publish();},onError:e=>{error=e.message;status='error';publish();}});
 async function refresh(user=auth.currentUser){
  const token=++epoch;uid=null;sync.stop();memberships=[];error=null;uid=user?.uid||null;status=uid?'loading':'signed-out';publish();if(!uid)return;
  try{const snap=await db.collection('selahUsers/'+uid+'/memberships').get({source:'server'});if(token!==epoch||auth.currentUser?.uid!==uid)return;memberships=snap.docs.map(d=>({churchId:d.id,...d.data()})).filter(m=>m.status==='active'&&['owner','editor','musician'].includes(m.role));status=memberships.length?'select-church':'no-membership';publish();if(memberships.length===1)await select(memberships[0].churchId);}catch(e){if(token===epoch){error=e.message;status='error';publish();}}
 }
 async function select(id){if(!uid||auth.currentUser?.uid!==uid||!memberships.some(m=>m.churchId===id))throw Error('Iglesia no autorizada');const token=++epoch;error=null;try{await sync.connect(id);}catch(e){if(token===epoch){sync.stop();error=e.message;status='error';publish();}throw e;}}
 function save(collection,id,data,revision,opId=null){if(status!=='connected')throw Error('Sin conexión verificada');const doc=collections[collection]?.documents.find(d=>d.id===id);return sync.write(collection,id,data,revision??doc?.data.revision??0,opId);}
 function stop(){epoch++;uid=null;memberships=[];error=null;sync.stop();}
 const unsubscribe=auth.onAuthStateChanged(user=>{refresh(user).catch(()=>{});});
 return {select,save,refresh,stop(){unsubscribe();stop();},getState:()=>structuredClone({uid,church,memberships,collections,status,role,error})};
}
