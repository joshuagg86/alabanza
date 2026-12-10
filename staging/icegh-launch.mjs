// ICEGH launch configuration. No credentials or automatic production writes.
export const ICEGH=Object.freeze({churchId:'icegh',name:'ICEGH'});
export async function planIceghOwner({auth,db,ownerEmail,expectedUid}){
 if(typeof ownerEmail!=='string'||!ownerEmail.includes('@')||typeof expectedUid!=='string'||!expectedUid)throw Error('Se requiere correo y UID previamente verificado');
 const account=await auth.getUserByEmail(ownerEmail);
 if(account.uid!==expectedUid||account.disabled||account.email?.toLowerCase()!==ownerEmail.toLowerCase())throw Error('Identidad del propietario no coincide');
 const profile=await db.collection('usuarios').doc(account.uid).get();
 if(!profile.exists)throw Error('Perfil original no encontrado');
 return {churchId:ICEGH.churchId,churchName:ICEGH.name,ownerUid:account.uid,members:[{uid:account.uid,name:account.displayName||profile.data().nombre||'Propietario',role:'owner',status:'active'}],dryRun:true};
}
