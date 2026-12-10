// Read-only conversion inventory. Preserve every source line and legacy visibility.
// Does not write Firebase, deduplicate lyrics, or change any source IDs.
export function inspectLegacySong(id,data){
 const raw=String(data.letraChordPro||''),lines=raw.split(/\r?\n/),issues=[],records=[];
 let solo=false,repeat=false;
 const marker=/\[(INICIO-SOLO-GT|FIN-SOLO-GT|INICIO-REPETICION|FIN-REPETICION|REPETICION|SOLO-G-T)\]/g;
 for(const [index,rawLine] of lines.entries()){
  const tags=[...rawLine.matchAll(marker)].map(m=>m[1]);let control=false;
  for(const tag of ['INICIO-SOLO-GT','FIN-SOLO-GT','INICIO-REPETICION','FIN-REPETICION']){
   if(!tags.includes(tag))continue;control=true;
   if(tag==='INICIO-SOLO-GT'){if(solo)issues.push({index,type:'nested-solo'});solo=true;}
   if(tag==='FIN-SOLO-GT'){if(!solo)issues.push({index,type:'unmatched-solo-end'});solo=false;}
   if(tag==='INICIO-REPETICION'){if(repeat)issues.push({index,type:'nested-repeat'});repeat=true;}
   if(tag==='FIN-REPETICION'){if(!repeat)issues.push({index,type:'unmatched-repeat-end'});repeat=false;}
  }
  const text=rawLine.replace(marker,'').trim();
  if(control&&text)issues.push({index,type:'content-on-control-line'});
  const visible={bateria:!control&&!solo&&!tags.includes('SOLO-G-T'),voz:!control&&!solo&&!tags.includes('SOLO-G-T'),guitarra:!control&&!repeat&&!tags.includes('REPETICION'),teclado:!control&&!repeat&&!tags.includes('REPETICION')};
  const lyric=text.replace(/\[[^\]]+\]/g,'').trim();
  records.push({id:'line-'+index,sourceIndex:index,raw:rawLine,text,lyric,visible,control,tags});
 }
 if(solo||repeat)issues.push({type:'unclosed-block'});
 if(!raw.trim())issues.push({type:'empty-lyrics'});
 const views=Object.fromEntries(['bateria','voz','guitarra','teclado'].map(role=>[role,records.filter(x=>x.visible[role]).map(x=>({id:x.id,text:x.text,lyric:x.lyric}))]));
 // Bass/custom roles require explicit mapping; legacy renderer treats block and inline markers differently.
 return {id,title:data.titulo||'',raw,records,views,issues,requiresReview:issues.length>0,sourceLineMap:Object.fromEntries(records.map(x=>[x.sourceIndex,x.id]))};
}
