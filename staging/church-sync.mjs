// Staging only: injected Firestore compat instance; never initialize production here.
const shared = new Set(['songs','services','playlists','settings','instrumentChords','audioMetadata']);
const privateCollections = new Set(['notes','chords','preferences','mixes']);
const roles = new Set(['owner','editor','musician']);
const id = v => { if(typeof v!=='string'||!v||v.includes('/')||v==='.'||v==='..') throw Error('Identificador inválido'); return v; };
export class ChurchSync {
 constructor({db,auth,onState=()=>{},onData=()=>{},onError=()=>{}}){
  this.db=db;this.auth=auth;this.onState=onState;this.onData=onData;this.onError=onError;this.generation=0;this.subs=[];this.member=null;
 }
 stop(){this.generation++;for(const unsub of this.subs.splice(0))unsub();this.member=null;this.church=null;this.uid=null;this.onData({reset:true});this.onState({status:'disconnected'});}
 async connect(churchId){
  this.stop();const gen=this.generation,uid=id(this.auth.currentUser?.uid),church=id(churchId);
  const ref=this.db.doc('selahChurches/'+church+'/members/'+uid);
  this.onState({status:'verifying',church,uid});
  const snap=await ref.get({source:'server'});
  if(gen!==this.generation||this.auth.currentUser?.uid!==uid)return;
  if(!snap.exists||snap.data().status!=='active'||!roles.has(snap.data().role))throw Error('Membresía no autorizada');
  this.church=church;this.uid=uid;this.member=snap.data();
  const valid=()=>gen===this.generation&&this.auth.currentUser?.uid===uid;
  const fail=e=>{if(valid()){this.stop();this.onError(e);}};
  this.subs.push(ref.onSnapshot({includeMetadataChanges:true},m=>{
   if(!valid())return;
   if(!m.exists||m.data().status!=='active'||!roles.has(m.data().role)){this.stop();return;}
   this.member=m.data();this.onState({status:m.metadata.fromCache?'offline':'connected',role:this.member.role,church,uid});
  },fail));
  for(const name of ['members',...shared,...privateCollections]){
   const path=(name==='members'||shared.has(name))?'selahChurches/'+church+'/'+name:'selahChurches/'+church+'/personal/'+uid+'/'+name;
   this.subs.push(this.db.collection(path).onSnapshot({includeMetadataChanges:true},snapshot=>{
    if(!valid())return;
    this.onData({church,uid,collection:name,documents:snapshot.docs.map(d=>({id:d.id,data:d.data()})),pending:snapshot.metadata.hasPendingWrites,fromCache:snapshot.metadata.fromCache});
   },fail));
  }
 }
 async write(collection,docId,data,expectedRevision,opId=null){
  if(!this.member||this.auth.currentUser?.uid!==this.uid)throw Error('Sin sesión autorizada');
  const personal=privateCollections.has(collection);
  if(!personal&&!shared.has(collection))throw Error('Colección inválida');
  if(!personal&&(collection==='settings'?this.member.role!=='owner':!['owner','editor'].includes(this.member.role)))throw Error('Sin permiso');
  const uid=this.uid,church=this.church,gen=this.generation;
  const path='selahChurches/'+church+'/'+(personal?'personal/'+uid+'/':'')+collection+'/'+id(docId);
  const ref=this.db.doc(path);
  return this.db.runTransaction(async tx=>{
   if(gen!==this.generation||this.auth.currentUser?.uid!==uid)throw Error('Sesión cambió');
   const current=await tx.get(ref),rev=current.exists?(current.data().revision||0):0;
   if(opId&&current.exists&&current.data().lastOperationId===opId)return rev;
   if(rev!==expectedRevision)throw Error('Conflicto de versión: vuelve a cargar antes de guardar');
   tx.set(ref,{...data,revision:rev+1,lastOperationId:opId});
   return rev+1;
  });
 }
}
