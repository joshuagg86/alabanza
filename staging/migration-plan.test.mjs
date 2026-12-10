import assert from 'node:assert/strict';
import {buildMigrationPlan,applyEmulatorPlan} from './migration-plan.mjs';
export async function runTests(build=buildMigrationPlan,apply=applyEmulatorPlan,check=assert){
 const args={churchId:'church-a',ownerUid:'owner-a',members:[{uid:'owner-a',role:'owner',status:'active'},{uid:'musician-a',role:'musician',status:'active'}],legacySongs:[{id:'song-a',data:{titulo:'Prueba',letraChordPro:'Coro\n[C]Prueba'}}],notesByUid:{'musician-a':{email:'test@example.invalid',documents:[{id:'musician-a_song-a',data:{usuarioEmail:'test@example.invalid',cancionId:'song-a',notas:{1:'_Nota'}}}]}}};
 const p=build(args);check.equal(p.hash,build(args).hash);check.equal(p.summary.songs,1);check.equal(p.summary.members,2);check.equal(p.ops.some(x=>x.path==='selahChurches/church-a/personal/musician-a/notes/song-a-1-text'),true);
 const map=new Map();const db={projectId:'demo-selah',doc:path=>({path,get:async()=>({exists:map.has(path),data:()=>map.get(path)})}),runTransaction:async fn=>fn({get:r=>r.get(),create:(r,d)=>{if(map.has(r.path))throw Error('exists');map.set(r.path,d)}})};
 const config={db,projectId:'demo-selah',plan:p,approvedHash:p.hash,env:{FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080'}};
 await check.rejects(apply({...config,projectId:'production'}));await check.rejects(apply({...config,approvedHash:'invalid'}));check.equal(map.size,0);
 check.equal((await apply(config)).created,p.ops.length);check.equal((await apply(config)).created,0);
 map.set(p.ops.at(-1).path,{modified:true});await check.rejects(apply(config));check.equal(map.get(p.ops.at(-1).path).modified,true);
 const tampered={...p,ops:p.ops.slice(1)};await check.rejects(apply({...config,plan:tampered}));
 return 'PASS: deterministic plan, original IDs, private note paths, production refusal, approval hash, idempotency and conflict protection';
}
if(typeof process!=='undefined'&&process.argv[1]?.endsWith('migration-plan.test.mjs'))console.log(await runTests());
