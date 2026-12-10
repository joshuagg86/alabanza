// Server-side staging migration. No production writes. Only a demo Firebase emulator target.
import {createHash} from 'node:crypto';
import {convertLegacySongV66} from './legacy-lyrics-converter.mjs';
import {planLegacyAnnotations,inspectRehearsalMarks} from './legacy-annotation-plan.mjs';
const segment=x=>{if(typeof x!=='string'||!x||x.includes('/')||x==='.'||x==='..')throw Error('Invalid ID');return x;};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const digest=x=>createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');
export function buildMigrationPlan({churchId,churchName='SELAH',ownerUid,members,legacySongs,notesByUid={},marksBySong={}}){
 const root='selahChurches/'+segment(churchId),ops=[],issues=[];segment(ownerUid);
 if(!Array.isArray(members)||members.filter(m=>m.role==='owner').length!==1||!members.some(m=>m.uid===ownerUid&&m.role==='owner'&&m.status==='active'))throw Error('Verified owner required');
 const seen=new Set(),uids=new Set();
 const add=(path,data)=>{if(seen.has(path))throw Error('Duplicate target: '+path);seen.add(path);const clean=JSON.parse(JSON.stringify(data));if(Buffer.byteLength(JSON.stringify(clean))>800000)throw Error('Oversize document: '+path);ops.push({path,data:clean});};
 if(typeof churchName!=='string'||!churchName.trim())throw Error('Church name required');add(root,{name:churchName.trim(),migrationVersion:1});
 for(const m of members){const uid=segment(m.uid);if(!['owner','editor','musician'].includes(m.role)||m.status!=='active'||uids.has(uid))throw Error('Invalid approved membership');uids.add(uid);add(root+'/members/'+uid,{...m,uid});add('selahUsers/'+uid+'/memberships/'+churchId,{churchId,role:m.role,status:'active'});}
 const songs=legacySongs.map(d=>convertLegacySongV66(segment(d.id),d.data));
 for(const s of songs){add(root+'/songs/'+s.uid,{...s,revision:1});for(const issue of s.legacyMigrationIssues)issues.push({songId:s.uid,...issue});const m=inspectRehearsalMarks(s.uid,marksBySong[s.uid]);if(m.status==='valid')add(root+'/audioMetadata/'+s.uid,{songId:s.uid,legacyAudioId:s.uid,marks:m.payload,revision:1});else if(m.status==='review')issues.push({songId:s.uid,type:'marks-review'});else add(root+'/audioMetadata/'+s.uid,{songId:s.uid,legacyAudioId:s.uid,revision:1});}
 for(const [uid,source] of Object.entries(notesByUid)){if(!uids.has(uid))throw Error('Notes owner not approved');const result=planLegacyAnnotations({uid,email:source.email,documents:source.documents,songs});issues.push(...result.issues.map(x=>({...x,uid})));for(const a of result.annotations){const key=segment(a.songId)+'-'+a.sourceIndex+'-'+a.kind;add(root+'/personal/'+uid+'/notes/'+key,{...a,revision:1});}}
 const body={churchId,ownerUid,ops,issues};return {...body,hash:digest(body),dryRun:true,summary:{songs:songs.length,members:members.length,documents:ops.length,issues:issues.length}};
}
export async function applyEmulatorPlan({db,projectId,plan,approvedHash,env=process.env}){
 if(projectId!=='demo-selah'||env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||db.projectId!==projectId)throw Error('Only the isolated demo emulator is authorized');
 const {churchId,ownerUid,ops,issues}=plan;if(approvedHash!==plan.hash||digest({churchId,ownerUid,ops,issues})!==approvedHash)throw Error('Plan changed or not approved');
 // Inspect every target before any writes, then use create-only batches; never overwrite.
 for(const op of ops){const snap=await db.doc(op.path).get();if(snap.exists&&digest(snap.data())!==digest(op.data))throw Error('Target conflict: '+op.path);}
 let created=0,skipped=0;for(const op of ops){const ref=db.doc(op.path);const result=await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.exists){if(digest(snap.data())!==digest(op.data))throw Error('Concurrent conflict: '+op.path);return false;}tx.create(ref,op.data);return true;});if(result)created++;else skipped++;}
 return {created,skipped,emulatorOnly:true};
}
