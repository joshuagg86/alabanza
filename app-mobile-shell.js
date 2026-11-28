/* Mobile navigation: separate pages for Pads, dedicated service switcher. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const TONES=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
let currentTab='home',padKey='C',padSource=null,padGain=null,padContext=null,padPlaying=false,padLoading=false;
const padDecoded=new Map();const padPending=new Map();let padSequence=0;
function showPads(){
  let panel=$('mobilePadsScreen');
  if(panel)return panel;
  panel=document.createElement('section');panel.id='mobilePadsScreen';panel.className='mobile-pads-screen';
  panel.hidden=true;
  panel.innerHTML='<div class="mobile-pads-head"><span class="mobile-eyebrow">AMBIENTE DE ALABANZA</span><h1>Pads</h1><p>Selecciona un tono, reproduce y descarga tus pads para usarlos sin conexión.</p></div><div class="mobile-pad-main"><div class="mobile-pad-note" id="mobilePadNote">C</div><div id="mobilePadState" role="status">Selecciona un tono para comenzar.</div><button type="button" id="mobilePadPlay" class="mobile-pad-primary"><i class="fas fa-play" aria-hidden="true"></i> Reproducir pad</button><button type="button" id="mobilePadDownload" class="mobile-pad-secondary"><i class="fas fa-download" aria-hidden="true"></i> Descargar este tono</button></div><div class="mobile-pad-grid" id="mobilePadGrid" role="group" aria-label="Tonos disponibles"></div>';
  document.getElementById('viewList')?.appendChild(panel);
  for(const key of TONES){
    const button=document.createElement('button');
    button.type='button';button.dataset.tone=key;button.textContent=key;
    button.addEventListener('click',()=>{padKey=key;updatePad();void warmPad(key).catch(()=>{});if(padPlaying||padLoading)startPad().catch(e=>message(padError(e)));});
    $('mobilePadGrid').appendChild(button);
  }
  $('mobilePadPlay').addEventListener('click',async()=>{
    if(padPlaying||padLoading){stopPad();return;}
    try{await startPad();}catch(e){message(padError(e));}
  });
  $('mobilePadDownload').addEventListener('click',async()=>{
    const button=$('mobilePadDownload');
    button.disabled=true;
    try{
      await window.AlabanzaAudioOffline.downloadPad(padKey,message);
      message('Pad '+padKey+' guardado en este dispositivo.');
      await updatePad();
      void warmPad(padKey,true).catch(()=>{});
    }catch(e){message(padError(e));}
    finally{button.disabled=false;}
  });
  const all=document.createElement('button');all.id='mobilePadDownloadAll';all.className='mobile-pad-secondary';all.type='button';all.textContent='Descargar todos';$('mobilePadDownload').after(all);
  const progress=document.createElement('progress');progress.id='padDownloadProgress';progress.max=12;progress.hidden=true;all.after(progress);
  all.onclick=downloadAll;
  const actions=document.createElement('div');actions.className='pad-library-actions';$('mobilePadPlay').before(actions);actions.append($('mobilePadPlay'),$('mobilePadDownload'),all);
  panel.querySelector('.mobile-pad-main').append($('mobilePadGrid'));
  window.AlabanzaPadStudio?.mount(panel.querySelector('.mobile-pad-main'), 'library');
  updatePad();return panel;
}
let downloadingAll=false;
async function refreshDownloadCount(){
 const button=$('mobilePadDownloadAll');if(!button||downloadingAll)return;
 try{const entries=await window.AlabanzaAudioOffline.entries();const count=TONES.filter(k=>entries.some(e=>e.kind==='pad'&&e.tone===k)).length;button.textContent=count===12?'✓ Todos descargados':'Descargar todos · '+count+'/12';button.disabled=count===12;}catch(_){}
}
async function downloadAll(){
 if(downloadingAll)return;const button=$('mobilePadDownloadAll'),one=$('mobilePadDownload'),progress=$('padDownloadProgress');
 downloadingAll=true;button.disabled=true;one.disabled=true;progress.hidden=false;progress.value=0;
 let count=0;
 try{for(const key of TONES){if(!await window.AlabanzaAudioOffline.getPad(key))await window.AlabanzaAudioOffline.downloadPad(key,message);progress.value=++count;button.textContent='Descargando · '+count+'/12';}message('Los 12 pads están disponibles sin conexión.');void warmPad(padKey).catch(()=>{});}
 catch(e){message(padError(e)+' · '+count+'/12 comprobados. Puedes reanudar.');}
 finally{downloadingAll=false;one.disabled=false;button.disabled=false;progress.hidden=true;void refreshDownloadCount();void updatePad();}
}
function message(text){const p=$('mobilePadState');if(p)p.textContent=text;}
function padError(error){return !navigator.onLine||/Failed to fetch|NetworkError|fetch failed/i.test(String(error?.message||error))?'Sin conexión':String(error?.message||'No se pudo reproducir el pad.');}
function fadePad(source,gain){
  if(!source||!gain)return;
  const now=padContext.currentTime;
  if(gain.gain.cancelAndHoldAtTime)gain.gain.cancelAndHoldAtTime(now);
  else {gain.gain.cancelScheduledValues(now);gain.gain.setValueAtTime(gain.gain.value,now);}
  gain.gain.linearRampToValueAtTime(0,now+1.5);
  source.onended=()=>{source.disconnect();window.AlabanzaPadStudio?.disconnect(gain);gain.disconnect();};
  try{source.stop(now+1.55);}catch(_){}
}
function stopPad(cancel=true){
  if(cancel)padSequence++;
  fadePad(padSource,padGain);
  padSource=null;padGain=null;padPlaying=false;padLoading=false;updatePad();
  if(cancel)message('Pad detenido');window.AlabanzaPadStudio?.state('library',false);
}
async function warmPad(key,refresh=false){
  if(refresh)padDecoded.delete(key);
  if(padDecoded.has(key))return padDecoded.get(key);
  if(padPending.has(key))return padPending.get(key);
  const promise=(async()=>{
    const saved=await window.AlabanzaAudioOffline?.getPad(key);
    let bytes;
    if(saved?.blob)bytes=await saved.blob.arrayBuffer();
    else {
      if(!navigator.onLine)throw new Error('Sin conexión');
      const response=await fetch('https://joshuagg86.github.io/alabanza/pads/'+encodeURIComponent(key)+'.mp3');
      if(!response.ok)throw new Error('No se pudo abrir el pad.');
      bytes=await response.arrayBuffer();
    }
    padContext ||=new (window.AudioContext||window.webkitAudioContext)();
    const buffer=await padContext.decodeAudioData(bytes);
    // Keep no more than two decoded pads in RAM; compressed files remain on disk.
    padDecoded.delete(key);padDecoded.set(key,buffer);
    while(padDecoded.size>3)padDecoded.delete(padDecoded.keys().next().value);
    return buffer;
  })();
  padPending.set(key,promise);
  try{return await promise;}finally{padPending.delete(key)}
}
async function startPad(){
  const request=++padSequence;
  const key=padKey;padLoading=true;updatePad();padContext ||=new (window.AudioContext||window.webkitAudioContext)();const resume=padContext.resume().catch(()=>{});
  const ready=padDecoded.has(key);
  if(!ready)message('Cargando audio…');
  let buffer;try{buffer=await warmPad(key);}catch(e){if(request!==padSequence)return;padLoading=false;updatePad();message(padError(e));return;}
  if(request!==padSequence||key!==padKey)return;
  padContext ||=new (window.AudioContext||window.webkitAudioContext)();
  await resume;
  if(request!==padSequence)return;
  stopPad(false);
  const source=padContext.createBufferSource(),gain=padContext.createGain();
  source.buffer=buffer;source.loop=true;gain.gain.setValueAtTime(0,padContext.currentTime);
  source.connect(gain);window.AlabanzaPadStudio?.connect(padContext,gain,'library') || gain.connect(padContext.destination);source.start();gain.gain.linearRampToValueAtTime(.55,padContext.currentTime+1.5);
  padSource=source;padGain=gain;padPlaying=true;padLoading=false;
  updatePad();message('Reproduciendo pad '+key);window.AlabanzaPadStudio?.state('library',true);
}
async function updatePad(){
  if(!$('mobilePadNote'))return;
  $('mobilePadNote').textContent=padKey;
  $('mobilePadPlay').innerHTML=(padPlaying||padLoading)?'<i class="fas fa-stop"></i> Detener pad':'<i class="fas fa-play"></i> Reproducir pad';
  for(const button of document.querySelectorAll('#mobilePadGrid button'))button.setAttribute('aria-pressed',String(button.dataset.tone===padKey));
  const chosen=padKey;
  try{
    const saved=await window.AlabanzaAudioOffline?.getPad(chosen);
    if(chosen===padKey)$('mobilePadDownload').textContent=saved?'✓ Descargado':'↓ Descargar este tono';
  }catch(_){}
}
function init(){
  const list=$('viewList');if(!list)return;
  const parent=list.parentElement;
  const service=document.createElement('div');service.id='mobileServiceSwitch';service.className='mobile-service-switch';service.hidden=true;
  service.innerHTML='<h2>Servicios</h2><div class="mobile-service-options"><button type="button" data-service="playlist">Domingo</button><button type="button" data-service="wednesday">Miércoles</button><button type="button" data-service="rol">Rol</button></div>';
  const existing=$('serviceRoleSummary');
  if(existing)existing.before(service);else $('viewDashboard')?.before(service);
  for(const button of service.querySelectorAll('button'))button.addEventListener('click',()=>selectTab(button.dataset.service));
  const pads=showPads();
  const nav=document.createElement('nav');nav.id='alabanzaBottomNav';nav.className='alabanza-bottom-nav';
  nav.setAttribute('aria-label','Navegación principal');
  const entries=[['home','Inicio','fa-house'],['all','Biblioteca','fa-music'],['services','Servicios','fa-calendar-days'],['pads','Pads','fa-wave-square'],['downloads','Descargas','fa-download']];
  const buttons=new Map();
  for(const [key,label,icon] of entries){
    const button=document.createElement('button');
    button.type='button';button.dataset.destination=key;button.setAttribute('aria-label',label);
    button.innerHTML='<i class="fas '+icon+'" aria-hidden="true"></i><span>'+label+'</span>';
    nav.appendChild(button);buttons.set(key,button);
    button.addEventListener('click',()=>{
      if(key==='downloads'){stopPad();window.AlabanzaAudioOfflineUI?.showDownloads();return;}
      if(key==='pads'){selectTab('pads');return;}
      if(key==='services'){selectTab(['playlist','wednesday','rol'].includes(currentTab)?currentTab:'playlist');return;}
      selectTab(key);
    });
  }
  document.body.appendChild(nav);
  function selectTab(tab){
    window.AlabanzaAudioOfflineUI?.closeDownloads(false);
    const isPads=tab==='pads';
    if(!isPads){
      $('mobilePadsScreen').hidden=true;
      list.classList.remove('mobile-show-pads');
      list.hidden=false;list.style.display='block';
      const id={home:'tabHome',all:'tabAll',playlist:'tabPlaylist',wednesday:'tabWednesday',rol:'tabRol'}[tab];
      $(id)?.click();
    }else{
      list.style.display='block';
      list.classList.add('mobile-show-pads');
      $('mobilePadsScreen').hidden=false;
    }
    if(!isPads)stopPad();
    else {void warmPad(padKey).catch(()=>{});void refreshDownloadCount();}
    currentTab=tab;sync();window.scrollTo({top:0,behavior:'instant'});
  }
  const sync=()=>{
    $('tabPads')?.classList.toggle('active',list.classList.contains('mobile-show-pads'));
    const login=$('loginModal'),reader=$('viewSong');
    const authenticated=login&&getComputedStyle(login).display==='none';
    const viewingSong=reader&&getComputedStyle(reader).display!=='none'&&!reader.hidden;
    nav.hidden=!(authenticated&&!viewingSong);
    service.hidden=!( !list.classList.contains('show-downloads')&&['playlist','wednesday','rol'].includes(currentTab)&&!viewingSong);
    for(const button of service.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.service===currentTab));
    for(const [key,button] of buttons){
      const downloads=list.classList.contains('show-downloads');
      const active=downloads?key==='downloads':(key==='services'?['playlist','wednesday','rol'].includes(currentTab):key===currentTab);
      if(active)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  };
  list.addEventListener('click',e=>{
    const tabs={tabHome:'home',tabAll:'all',tabPlaylist:'playlist',tabWednesday:'wednesday',tabRol:'rol'};
    if(e.target.closest('[id]')?.id in tabs){currentTab=tabs[e.target.closest('[id]').id];list.classList.remove('mobile-show-pads');$('mobilePadsScreen').hidden=true;stopPad();}
    requestAnimationFrame(sync);
  });
  new MutationObserver(sync).observe(list,{attributes:true,attributeFilter:['class']});
  new MutationObserver(()=>{if($('viewSong').style.display==='flex')stopPad();sync();}).observe($('viewSong'),{attributes:true,attributeFilter:['style','hidden']});
  new MutationObserver(sync).observe($('loginModal'),{attributes:true,attributeFilter:['style','hidden']});
  sync();
  window.addEventListener('alabanza:audio-library-changed',()=>{if($('mobilePadsScreen')){void updatePad();void refreshDownloadCount();}});
  window.AlabanzaMobile={selectTab,stopPad};
  $('tabPads')?.addEventListener('click',()=>selectTab('pads'));
  window.addEventListener('alabanza:pad-library-ready',()=>{if(!$('mobilePadsScreen').hidden)void warmPad(padKey).catch(()=>{});});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
})();
