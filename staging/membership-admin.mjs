// Trusted Admin SDK only. Deploy only after emulator tests and approval.
// Caller identity must originate from verified Firebase callable context.
const allowed = new Set(['editor','musician']);
function segment(value){if(typeof value!=='string'||!value||value.includes('/')||value==='.'||value==='..')throw Error('Invalid identifier');return value;}
export function createMembershipAdmin({db,auth}){
 const member=(church,uid)=>db.doc('selahChurches/'+segment(church)+'/members/'+segment(uid));
 const index=(church,uid)=>db.doc('selahUsers/'+segment(uid)+'/memberships/'+segment(church));
 async function updateMember({callerUid,churchId,targetUid,role,status}){
  segment(callerUid);segment(churchId);segment(targetUid);
  if(!allowed.has(role)||!['active','revoked'].includes(status)||callerUid===targetUid)throw Error('Invalid membership change');
  const user=await auth.getUser(targetUid);
  if(user.disabled&&status==='active')throw Error('Account disabled');
  return db.runTransaction(async tx=>{
   const actor=await tx.get(member(churchId,callerUid)),target=await tx.get(member(churchId,targetUid));
   if(!actor.exists||actor.data().status!=='active'||actor.data().role!=='owner')throw Error('Owner permission required');
   if(target.exists&&target.data().role==='owner')throw Error('Owner protected');
   const data={uid:targetUid,role,status};
   tx.set(member(churchId,targetUid),data,{merge:true});
   tx.set(index(churchId,targetUid),{churchId,role,status});
   return data;
  });
 }
 return {updateMember};
}
