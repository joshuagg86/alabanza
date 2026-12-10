// UI bridge: injected session, persistent metadata storage and view callback.
// No Firebase initialization or production deployment.
import {createOfflineOutbox} from './offline-outbox.mjs';
export function createSyncBridge({session,storage,onChange=()=>{},Outbox=createOfflineOutbox}){
 let scope=null,box=null,running=null,disposed=false,problem=null;
 const same=(a,b)=>a&&b&&a.uid===b.uid&&a.church===b.church;
 function update(){
  const state=session.getState(),valid=['connected','offline'].includes(state.status)&&state.uid&&state.church&&state.role;
  if(!valid){scope=null;box=null;problem=null;return state;}
  if(!same(scope,state)){scope={uid:state.uid,church:state.church};problem=null;const captured=scope;box=Outbox({storage,scope,getState:()=>session.getState(),write:(...args)=>{if(!same(captured,session.getState()))throw Error('Sesión cambió');return session.save(...args);},onChange:()=>publish()});}
  return state;
 }
 function publish(){
  if(disposed)return;
  const state=update();let items=[];
  try{items=box?.list()||[];}catch(e){problem=e.message;}
  onChange({status:state.status,pending:items.filter(x=>x.status==='pending').length,conflicts:items.filter(x=>x.status==='conflict').length,blocked:items.filter(x=>x.status==='blocked').length,flushing:!!running,error:problem||state.error||null});
 }
 async function flush(){
  if(disposed)return;if(running)return running;
  const state=update(),current=box;if(!current||state.status!=='connected')return;
  const task=Promise.resolve().then(()=>current.flush());running=task;publish();
  try{await task;}catch(e){problem=e.message;}finally{running=null;publish();if(!disposed&&box&&box!==current&&session.getState().status==='connected')void flush();}
 }
 function changed(){if(disposed)return;publish();if(session.getState().status==='connected')void flush();}
 function edit(collection,id,data,revision){if(disposed)throw Error('Sesión cerrada');update();if(!box)throw Error('Sin membresía verificada');const op=box.enqueue(collection,id,data,revision);changed();return op;}
 function discard(id){update();if(!box)throw Error('Sin sesión');box.discard(id);publish();}
 function pending(){update();return box?.list()||[];}
 return {changed,edit,flush,discard,pending,dispose(){disposed=true;scope=null;box=null;}};
}
