/* Audio-only downloads. Lyrics are synced automatically and are never listed here. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 function panel(){
   let p=$('offlineAudioPanel');if(p)return p;
   p=document.createElement('section');p.id='offlineAudioPanel';
   p.className='offline-lyrics-panel';p.hidden=true;p.setAttribute('aria-label','Descargas de audio');
   p.innerHTML='<div class="offline-lyrics-head"><div><small>DISPONIBLE SIN CONEXIÓN</small><h2>Mis descargas</h2><p>Gestiona tus pads y pistas de ensayo guardados en este dispositivo.</p></div></div><div id="offlineAudioStatus" role="status"></div><section id="offlineAudioLibrary"><h3>Pads y canciones</h3><p id="offlineStorageUsage" aria-live="polite"></p><div id="offlineAudioItems"></div></section>';
   $('viewList').appendChild(p);
   return p;
 }
 function notify(text){const el=$('offlineAudioStatus');if(el)el.textContent=text;}
 async function render(){
   panel();
   const container=$('offlineAudioItems');container.innerHTML='<div class="premium-skeleton"></div><div class="premium-skeleton"></div>';
   try{
     const uid=window.firebase?.auth?.().currentUser?.uid;
     const entries=await window.AlabanzaAudioOffline.entries(uid);
     const info=await window.AlabanzaAudioOffline.storageInfo(uid);
     const sizes=bytes=>bytes>=1073741824?(bytes/1073741824).toFixed(2)+' GB':(bytes/1048576).toFixed(1)+' MB';
     $('offlineStorageUsage').textContent=entries.length+' archivos · '+sizes(info.bytes)+' de audio descargado'+(info.quota?' · Espacio disponible aproximado: '+sizes(Math.max(0,info.quota-(info.usage||0))):'');
     container.replaceChildren();
     if(!entries.length){
       const empty=document.createElement('p');empty.className='offline-empty';
       empty.textContent='Todavía no tienes pistas ni pads descargados.';container.appendChild(empty);return;
     }
     for(const entry of entries){
       const item=document.createElement('div');item.className='offline-lyrics-item';
       const meta=document.createElement('div');
       const title=document.createElement('strong');
       title.textContent=entry.kind==='pad'?'Pad · '+entry.tone:entry.title;
       const detail=document.createElement('small');
       detail.textContent=(entry.kind==='song'?entry.stems.length+' instrumentos · ':'')+Math.round(entry.bytes/1048576)+' MB';
       meta.append(title,detail);
       const remove=document.createElement('button');remove.type='button';remove.textContent='Eliminar';
       remove.setAttribute('aria-label','Eliminar '+title.textContent);
       remove.addEventListener('click',async()=>{
         if(!window.confirm('¿Eliminar '+title.textContent+' del celular? Después tendrás que descargarlo de nuevo.'))return;
         remove.disabled=true;
         try{
           if(entry.kind==='pad')await window.AlabanzaAudioOffline.deletePad(entry.tone);
           else if(uid)await window.AlabanzaAudioOffline.deleteSong(uid,entry.id);
           notify('Audio eliminado del dispositivo.');await render();
         }catch(_){notify('No se pudo eliminar el archivo.');remove.disabled=false;}
       });
       item.append(meta,remove);container.appendChild(item);
     }
   }catch(_){container.textContent='No fue posible consultar las descargas.';}
 }
 function closeDownloads(scroll=true){const p=$('offlineAudioPanel');if(p)p.hidden=true;$('viewList')?.classList.remove('show-downloads');if(scroll){window.AlabanzaMobile?.selectTab(typeof tabActual==='string'?tabActual:'home');window.scrollTo(0,0);}}
 async function showDownloads(){window.AlabanzaMobile?.stopPad();panel().hidden=false;$('viewList').classList.remove('mobile-show-pads');if($('mobilePadsScreen'))$('mobilePadsScreen').hidden=true;$('viewList').classList.add('show-downloads');window.scrollTo(0,0);await render();}
 let padCheck=0;
 async function refreshReaderPad(){const button=$('downloadSelectedPad'),tone=$('padKeySelect')?.value;if(!button||!tone)return;const seq=++padCheck;button.hidden=true;try{const saved=await window.AlabanzaAudioOffline.getPad(tone);if(seq===padCheck)button.hidden=!!saved;}catch(_){if(seq===padCheck)button.hidden=false;}}
 function init(){
   const pad=$('padCapsule');
   if(pad&&!$('downloadSelectedPad')){
     const button=document.createElement('button');button.type='button';
     button.id='downloadSelectedPad';button.className='offline-save-button';
     button.textContent='Descargar pad';button.hidden=true;
     button.addEventListener('click',async()=>{
       const tone=$('padKeySelect')?.value;if(!tone)return;
       button.disabled=true;
       try{
         if(!navigator.onLine)throw new Error('Sin conexión');
         button.textContent='Descargando '+tone+'…';
         await window.AlabanzaAudioOffline.downloadPad(tone,text=>{button.textContent=text;});
         button.textContent='✓ Pad '+tone+' guardado';
       }catch(error){button.textContent=!navigator.onLine?'Sin conexión':String(error.message||'Error al descargar');}
       finally{button.disabled=false;await refreshReaderPad();}
     });
     pad.parentElement?.appendChild(button);
     $('padKeySelect')?.addEventListener('change',refreshReaderPad);
     window.addEventListener('alabanza:song-opened',()=>queueMicrotask(refreshReaderPad));
     void refreshReaderPad();
   }
   window.AlabanzaAudioOfflineUI={render,showDownloads,closeDownloads};
   window.addEventListener('alabanza:audio-library-changed',()=>{
     void refreshReaderPad();if($('offlineAudioPanel')&&!$('offlineAudioPanel').hidden)void render();
   });
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
