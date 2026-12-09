import assert from 'node:assert/strict';
import {createDownloadCatalog} from './download-catalog.mjs';
export async function runTests(factory=createDownloadCatalog,check=assert){
 const entries=new Map(),disk=new Map();let serial=0,failIndex=false,failDownload=false;
 const storage={getItem:k=>entries.get(k)||null,setItem:(k,v)=>{if(failIndex)throw Error('quota');entries.set(k,v);}};
 const downloads={backend:'mock-disk',download:async({scope,id,version})=>{if(failDownload)throw Error('network');const r={id,version,generation:String(++serial),bytes:2048,tracks:[{name:'drums',bytes:2048}]};disk.set(JSON.stringify([scope,id,r.generation]),r);return r;},manifest:async(s,i,g)=>disk.get(JSON.stringify([s,i,g])),remove:async(s,i,g)=>disk.delete(JSON.stringify([s,i,g])),playback:async(s,i,g,n)=>{if(!disk.has(JSON.stringify([s,i,g])))throw Error('missing');return n;}};
 const scope={church:'a',uid:'u'},other={church:'b',uid:'u'};
 let c=factory({storage,downloads,scope});
 await c.save({id:'song',version:'1'});check.equal((await c.inspect()).bytes,2048);
 c=factory({storage,downloads,scope});check.equal(await c.open('song','drums'),'drums');
 check.equal((await factory({storage,downloads,scope:other}).inspect()).entries.length,0);
 check.equal((await factory({storage,downloads,scope:{church:'a',uid:'v'}}).inspect()).entries.length,0);
 failDownload=true;await check.rejects(c.save({id:'song',version:'2'}));failDownload=false;
 check.equal((await c.inspect()).entries[0].version,'1');
 failIndex=true;await check.rejects(c.save({id:'song',version:'2'}));failIndex=false;
 check.equal(disk.size,1);check.equal((await c.inspect()).entries[0].version,'1');
 await c.save({id:'song',version:'2'});check.equal(disk.size,1);check.equal((await c.inspect()).entries[0].version,'2');
 await c.remove('song');check.equal(disk.size,0);check.equal((await c.inspect()).bytes,0);
 return 'PASS: reopen, tenant/user isolation, download failure, quota rollback, replacement, deletion';
}
if(typeof process!=='undefined'&&process.argv[1]?.endsWith('download-catalog.test.mjs'))console.log(await runTests());
