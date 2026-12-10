import {inspectLegacySong} from './legacy-lyrics-inspector.mjs';
function convertLegacySectionsV66(report,role){
 const sections=[],order=[],sourceMap={};let name='Letra',rows=[],headerIndex=null;
 const header=/^(intro|verso|estrofa|pre-?coro|coro(?=\s*(?:\d+\s*)?(?:x\d+\s*)?[:\.]?$)|puente|intermedio|instrumental|final|salida|outro)[\s\w\d\.]*(x\d+)?[:\.]?$/i;
 const flush=()=>{if(!rows.some(l=>l.text.trim())){rows=[];return;}while(rows.length&&!rows.at(-1).text.trim())rows.pop();const content=rows.map(l=>l.text).join('\n'),prefix=role==='bateria'?'bv':'gt';const same=sections.find(x=>x.name===name&&x.text===content);const sec=same||{id:'legacy-'+prefix+'-'+rows[0].sourceIndex,name,text:content,sourceIndices:rows.map(l=>l.sourceIndex)};if(!same)sections.push(sec);const occurrence=order.length;order.push(sec.id);rows.forEach((l,j)=>sourceMap[l.sourceIndex]={sectionId:sec.id,line:j,occurrence});if(headerIndex!==null)sourceMap[headerIndex]={sectionId:sec.id,header:true,occurrence};rows=[];};
 for(const l of report.records.filter(l=>l.visible[role])){const h=l.text.trim(),br=h.match(/^\{([^{}]+)\}$/);if(header.test(h)||br){flush();name=(br?br[1]:h).replace(/[:.]$/,'');headerIndex=l.sourceIndex;}else rows.push(l);}
 flush();if(!sections.length){sections.push({id:'legacy-'+(role==='bateria'?'bv':'gt')+'-empty',name:'Letra',text:''});order.push(sections[0].id);}
 return {sections,order,sourceMap};
}
export function convertLegacySongV66(id,d){const report=inspectLegacySong(id,d),main=convertLegacySectionsV66(report,'guitarra'),voice=convertLegacySectionsV66(report,'bateria');return {id,uid:id,name:String(d.titulo||'Sin título'),artist:String(d.artista||''),key:String(d.tonoOriginal||'—'),bpm:Number(d.bpm)||'—',compas:String(d.compas||''),category:'',sections:main.sections,order:main.order,legacy:true,legacyChordPro:report.raw,legacyVariants:{main,voice},legacyMigrationIssues:report.issues};}
