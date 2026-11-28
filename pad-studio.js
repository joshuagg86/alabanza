/* Four offline timbre profiles, applied to the existing pad recordings. */
(function(){
'use strict';
const profiles={original:{label:'Original',detail:'Ambiente natural',hz:18000,low:0,high:0},warm:{label:'Cálido',detail:'Suave y envolvente',hz:1800,low:3,high:-4},bright:{label:'Brillante',detail:'Más presencia',hz:12000,low:-2,high:4},deep:{label:'Profundo',detail:'Oscuro y amplio',hz:950,low:5,high:-6}};
const routes=new Map(),panels=new Map();
let selected='original';try{const s=localStorage.getItem('alabanza_pad_profile');if(profiles[s])selected=s;}catch(_){}
function apply(route){const p=profiles[selected],t=route.ctx.currentTime;route.filter.frequency.setTargetAtTime(p.hz,t,.12);route.low.gain.setTargetAtTime(p.low,t,.12);route.high.gain.setTargetAtTime(p.high,t,.12);}
function connect(ctx,gain,scope){const filter=ctx.createBiquadFilter(),low=ctx.createBiquadFilter(),high=ctx.createBiquadFilter(),trim=ctx.createGain();filter.type='lowpass';filter.Q.value=.3;low.type='lowshelf';low.frequency.value=250;high.type='highshelf';high.frequency.value=2500;trim.gain.value=.65;gain.connect(filter);filter.connect(low);low.connect(high);high.connect(trim);trim.connect(ctx.destination);const route={ctx,filter,low,high,trim,scope};routes.set(gain,route);apply(route);return true;}
function disconnect(gain){const r=routes.get(gain);if(!r)return;for(const n of [r.filter,r.low,r.high,r.trim])n.disconnect();routes.delete(gain);}
function refresh(){for(const p of panels.values())for(const b of p.querySelectorAll('[data-pad-profile]'))b.setAttribute('aria-pressed',String(b.dataset.padProfile===selected));}
function choose(key){if(!profiles[key])return;selected=key;try{localStorage.setItem('alabanza_pad_profile',key);}catch(_){}routes.forEach(apply);refresh();}
function state(scope,playing){panels.get(scope)?.classList.toggle('pad-is-playing',!!playing);}
function mount(parent,scope){if(!parent||panels.has(scope))return;const p=document.createElement('section');p.className='pad-studio';p.innerHTML='<div class="pad-studio-heading"><span>PALETA SONORA</span><strong>Elige tu ambiente</strong></div><div class="pad-studio-wave" aria-hidden="true"></div><div class="pad-studio-profiles" role="group" aria-label="Sonido del pad"></div>';const wave=p.querySelector('.pad-studio-wave');for(let i=0;i<24;i++){const bar=document.createElement('i');bar.style.setProperty('--h',(18+((i*17)%41))+'px');bar.style.setProperty('--delay',(-i*.07)+'s');wave.append(bar);}for(const [key,value] of Object.entries(profiles)){const b=document.createElement('button');b.type='button';b.dataset.padProfile=key;const label=document.createElement('strong');label.textContent=value.label;const detail=document.createElement('small');detail.textContent=value.detail;b.append(label,detail);b.onclick=()=>choose(key);p.querySelector('.pad-studio-profiles').append(b);}parent.append(p);panels.set(scope,p);refresh();return p;}
window.AlabanzaPadStudio={connect,disconnect,mount,state};
document.addEventListener('DOMContentLoaded',()=>{const capsule=document.getElementById('padCapsule');if(capsule)mount(capsule.closest('.bar-section'),'reader');});
})();
