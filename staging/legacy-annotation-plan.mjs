// Read-only migration plan. Caller supplies an explicitly approved UID/email and catalog.
export function planLegacyAnnotations({uid,email,documents,songs}){
 if(!uid||!email)throw Error('Identidad requerida');
 const index=new Map(songs.map(s=>[s.uid,s])),groups=new Map(),issues=[],annotations=[];
 for(const doc of documents){
  const d=doc.data;if(d.usuarioEmail!==email){issues.push({docId:doc.id,type:'foreign-owner'});continue;}
  const id=d.cancionId||(doc.id.startsWith(uid+'_')?doc.id.slice(uid.length+1):null);
  if(!id||!index.has(id)){issues.push({docId:doc.id,type:'missing-song'});continue;}
  const previous=groups.get(id)||{},canonical=doc.id===uid+'_'+id;
  groups.set(id,canonical?{...previous,...d.notas}:{...d.notas,...previous});
 }
 for(const [songId,notes] of groups){
  const song=index.get(songId),raw=song.legacyChordPro.split(/\r?\n/);
  for(const [key,value] of Object.entries(notes)){
   const match=key.match(/^(acordes_)?(\d+)$/),sourceIndex=match?Number(match[2]):-1;
   if(!match||typeof value!=='string'||sourceIndex>=raw.length){issues.push({songId,key,type:'invalid-note'});continue;}
   const targets=Object.fromEntries(Object.entries(song.legacyVariants).flatMap(([variant,v])=>v.sourceMap[sourceIndex]?[[variant,v.sourceMap[sourceIndex]]]:[]));
   let payload;
   if(match[1]){
    try{const a=JSON.parse(value),lyrics=x=>x.replace(/\[[^\]]+\]/g,'');if(a.original!==raw[sourceIndex]||typeof a.arrangement!=='string'||/[\r\n<>]/.test(a.arrangement)||lyrics(a.original)!==lyrics(a.arrangement)||![...a.arrangement.matchAll(/\[([^\]]+)\]/g)].every(m=>/^[A-G](?:#|b)?[A-Za-z0-9+#b()°ø\/-]*$/.test(m[1])))throw Error();payload={kind:'chord-arrangement',original:a.original,arrangement:a.arrangement};}
    catch{issues.push({songId,key,type:'arrangement-needs-review'});continue;}
   }else payload={kind:'text',text:value.startsWith('_')?value.slice(1):value,placement:value.startsWith('_')?'below':'above'};
   if(!Object.keys(targets).length)issues.push({songId,key,type:'hidden-or-unmapped-line'});
   annotations.push({uid,songId,sourceIndex,targets,...payload,originalValue:value});
  }
 }
 return {dryRun:true,annotations,issues};
}
export function inspectRehearsalMarks(songId,doc){
 if(!doc)return {songId,status:'missing'};
 try{const p=JSON.parse(doc.payload);if(p.format!=='selah-rehearsal-sections'||p.version!==1||p.songId!==songId||!Array.isArray(p.sections)||!p.sections.length||!p.sections.every((s,i)=>typeof s.name==='string'&&s.name.trim()&&Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.start>=0&&s.end>s.start&&(!i||s.start>=p.sections[i-1].end)))throw Error();return {songId,status:'valid',payload:p};}catch{return {songId,status:'review',originalPayload:doc.payload};}
}
