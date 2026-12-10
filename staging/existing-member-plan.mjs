// Staging only. Read-only planning; no account creation or database writes.
export async function planExistingMembers({db,auth,ownerUid,approved}){
 if(typeof ownerUid!=='string'||!ownerUid||!Array.isArray(approved))throw Error('Se requiere propietario y lista explícita');
 const seen=new Set(),result=[];
 for(const item of [{uid:ownerUid,role:'owner'},...approved]){
  const {uid,role}=item;
  if(typeof uid!=='string'||!uid||uid.includes('/')||seen.has(uid)||!['owner','editor','musician'].includes(role)||(role==='owner'&&uid!==ownerUid))throw Error('Lista inválida o duplicada');
  seen.add(uid);
  const account=await auth.getUser(uid);
  if(account.disabled)throw Error('Cuenta deshabilitada: '+uid);
  const profile=await db.collection('usuarios').doc(uid).get();
  if(!profile.exists)throw Error('Perfil de Alabanza no encontrado: '+uid);
  const data=profile.data();
  result.push({uid,role,status:'active',name:account.displayName||data.nombre||account.email||uid,legacyRole:data.rol||null});
 }
 return {dryRun:true,ownerUid,members:result,requiresApproval:true};
}
