(function () {
    'use strict';
    const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
    const endpoint = 'http://127.0.0.1:8765';
    const names = [['vocals', 'Voz', 'fa-microphone'], ['guitar', 'Guitarra', 'fa-guitar'],
        ['bass', 'Bajo', 'fa-guitar'], ['piano', 'Teclado', 'fa-keyboard'],
        ['drums', 'Batería', 'fa-drum'], ['other', 'Otros', 'fa-music']];
    const available = () => status?.stems || ['vocals', 'drums', 'bass', 'other'];
    const el = id => document.getElementById(id);
    let song = null, user = null, engine = null, status = null, timer = null;
    let generation = 0, controller = null, frame = null, loading = false, opened = false, seeking = false;
    let uploading = false, uploadPercent = null;
    let settings = names.map(() => ({ volume: 100, mute: false, solo: false }));
    const format = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    const admin = () => Boolean(user && status?.canPublish);
    const cloudConfig = () => window.REHEARSAL_CLOUD || {};
    const cloudEnabled = () => cloudConfig().enabled && /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(cloudConfig().url);
    async function cloudStatus(identifier) {
        const activeUser = firebase.auth().currentUser;
        if (!activeUser) throw new Error('Inicia sesión para acceder al audio.');
        const token = await activeUser.getIdToken();
        let response;
        if(!navigator.onLine)throw new Error('Sin conexión');
        try {
            response = await fetch(cloudConfig().url + '/functions/v1/rehearsal-audio?song=' + encodeURIComponent(identifier), {
                cache:'no-store', headers:{Authorization:'Bearer '+token, apikey:cloudConfig().publishableKey || ''} });
        } catch(error) {
            if(!navigator.onLine || /Failed to fetch|NetworkError|fetch failed/i.test(String(error.message||error)))
                throw new Error('Sin conexión');
            throw new Error('No se pudo conectar con el servicio de audio.');
        }
        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            throw new Error(body.detail || 'No se pudo cargar el audio compartido.');
        }
        return response.json();
    }
    async function readStatus(identifier) {
        if (local) {
            try {
                const result = await (await request('/songs/'+encodeURIComponent(identifier))).json();
                if (result.ready && result.state==='listo' && result.cloudState==='publicado'
                        && cloudEnabled() && !engine && !loading) {
                    try {
                        const shared=await cloudStatus(identifier);
                        if (shared.ready) return shared;
                    } catch (_) { /* Retain the verified local copy if the cloud is temporarily unavailable. */ }
                }
                if (result.ready || ['pendiente','procesando','error'].includes(result.state) || !cloudEnabled()) return result;
            } catch (error) { if (!cloudEnabled()) throw error; }
        }
        if (cloudEnabled()) {
            const saved = await window.AlabanzaAudioOffline?.getSong(firebase.auth().currentUser?.uid, identifier);
            if (saved && (!navigator.onLine || window.Capacitor?.isNativePlatform?.()))
                return { ready:true,state:'listo',cloud:false,localOffline:true,
                    version:saved.version,stems:saved.stems,frames:saved.frames,sampleRate:saved.sampleRate };
            try { return await cloudStatus(identifier); }
            catch (error) {
                const cached = await window.AlabanzaAudioOffline?.getSong(firebase.auth().currentUser?.uid, identifier);
                if (cached) return { ready:true,state:'listo',cloud:false,localOffline:true,
                    version:cached.version,stems:cached.stems,frames:cached.frames,sampleRate:cached.sampleRate };
                throw error;
            }
        }
        throw new Error('El audio compartido aún no está configurado.');
    }
    function message(text, error = false) {
        el('rehearsalMessage').textContent = text;
        el('rehearsalMessage').dataset.error = String(error);
    }
    async function request(path, options = {}) {
        if (!local) throw new Error('El ensayo está disponible por ahora en la versión local del Mac.');
        const activeUser = firebase.auth().currentUser;
        if (!activeUser) throw new Error('Inicia sesión para acceder al audio.');
        const token = await activeUser.getIdToken();
        let response;
        try {
            response = await fetch(endpoint + path, { ...options, cache: 'no-store',
                headers: { ...options.headers, Authorization: 'Bearer ' + token } });
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            throw new Error('Inicia el servicio de audio en tu Mac y pulsa Actualizar.');
        }
        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            const error = new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo acceder al audio.');
            error.httpStatus = response.status; throw error;
        }
        return response;
    }
    function openPanel(value) {
        opened = value;
        const sheet=el('rehearsalPanel');
        let backdrop=el('rehearsalBackdrop');
        if(!backdrop){
            backdrop=document.createElement('div');
            backdrop.id='rehearsalBackdrop';
            backdrop.className='rehearsal-backdrop';
            backdrop.hidden=true;
            backdrop.addEventListener('click',()=>openPanel(false));
            document.body.appendChild(backdrop);
        }
        // Moving the modal to body avoids the reader's stacking context blurring it.
        // Reattach to reader when closed so the desktop split layout remains unchanged.
        const mobile=window.matchMedia('(max-width:767px)').matches;
        if(value&&mobile&&!sheet.dataset.modalMounted){
            sheet._originalParent=sheet.parentNode;
            sheet._originalNext=sheet.nextSibling;
            document.body.appendChild(sheet);
            sheet.dataset.modalMounted='true';
        }
        sheet.hidden=!value;
        backdrop.hidden=!value;
        if(!value&&sheet.dataset.modalMounted){
            if(sheet._originalParent)sheet._originalParent.insertBefore(sheet,sheet._originalNext);
            delete sheet.dataset.modalMounted;
        }
        el('rehearsalToggle').setAttribute('aria-expanded', String(value));
        el('viewSong').classList.toggle('mixer-open', value&&!mobile);
        document.body.classList.toggle('rehearsal-modal-open',value);
        // Closing the sheet never pauses or disposes the music.
        if(value){paint();if(!status?.ready)refresh();}
        window.dispatchEvent(new Event('resize'));
    }
    const progressCard = document.createElement('section');
    progressCard.className = 'rehearsal-job-progress';
    progressCard.hidden = true;
    progressCard.innerHTML = '<div class="job-progress-header"><strong>Generando multitracks</strong><span></span></div><progress max="100" aria-label="Progreso de la etapa"></progress><div class="job-progress-stage" role="status"></div>';
    el('rehearsalMessage').after(progressCard);
    function paintProgress() {
        let stage = '', percent = null;
        if (uploading) { stage = 'Subiendo archivo original'; percent = uploadPercent; }
        else if (status?.state === 'pendiente') stage = 'En cola de procesamiento';
        else if (status?.state === 'procesando') {
            const labels = {preparing:'Preparando audio',separating:'Separando instrumentos',verifying:'Verificando pistas'};
            stage = labels[status.progress?.stage] || 'Separando instrumentos';
            percent = status.progress?.percent;
        } else if (['pendiente','subiendo'].includes(status?.cloudState)) {
            const p = status.cloudProgress;
            stage = status.cloudState === 'pendiente' ? 'En espera de publicación' :
                p?.stage === 'preparing' ? 'Comprimiendo pistas para la nube…' :
                p?.stage === 'committing' ? 'Verificando publicación…' :
                p?.total ? 'Subiendo pistas a la nube · '+p.completed+' de '+p.total :
                'Publicando pistas en la nube…';
            if (p?.stage === 'uploading' && p.completed > 0) percent = p.percent;
        }
        else if (status?.cloudState === 'publicado') { stage = 'Pistas publicadas'; percent = 100; }
        progressCard.hidden = !song || !stage;
        const measured = Number.isFinite(percent);
        const bar = progressCard.querySelector('progress');
        if (measured) bar.value = Math.max(0,Math.min(100,percent)); else bar.removeAttribute('value');
        progressCard.querySelector('span').textContent = measured ? Math.round(percent)+'%' : '';
        const label = progressCard.querySelector('.job-progress-stage');
        if (label.textContent !== stage) label.textContent = stage;
    }
    async function uploadOriginal(identifier, file, current) {
        if (!local) throw new Error('La carga requiere el servicio local.');
        const activeUser = firebase.auth().currentUser;
        if (!activeUser) throw new Error('Inicia sesión para acceder al audio.');
        const token = await activeUser.getIdToken();
        return new Promise((resolve,reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', endpoint+'/songs/'+encodeURIComponent(identifier)+'/audio');
            xhr.setRequestHeader('Authorization','Bearer '+token);
            xhr.setRequestHeader('Content-Type',/\.wav$/i.test(file.name)?'audio/wav':'audio/mpeg');
            xhr.upload.onprogress = event => {
                if (current === generation && uploading && event.lengthComputable) {
                    uploadPercent = Math.round(event.loaded/event.total*100); paintProgress();
                }
            };
            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) return resolve();
                let detail; try { detail = JSON.parse(xhr.responseText).detail; } catch (_) {}
                const error = new Error(typeof detail==='string'?detail:'No se pudo subir el audio.');
                error.httpStatus = xhr.status; reject(error);
            };
            xhr.onerror = () => reject(new Error('Inicia el servicio de audio en tu Mac y pulsa Actualizar.'));
            xhr.onabort = () => reject(new Error('Carga cancelada.'));
            xhr.send(file);
        });
    }
    function paint() {
        paintProgress();
        const busy = loading || ['pendiente', 'procesando'].includes(status?.state);
        el('rehearsalUpload').hidden = !admin();
        el('rehearsalUpload').disabled = busy || !local;
        el('rehearsalUpload').textContent = uploading ? 'Subiendo canción…' : ['pendiente', 'procesando'].includes(status?.state) ? 'Separando instrumentos…' : status?.ready ? 'Reemplazar audio' : 'Subir y separar';
        el('rehearsalEntry').setAttribute('aria-busy', String(busy));
        el('rehearsalRefresh').disabled = uploading;
        const download=el('rehearsalOfflineDownload');
        if(download){
            download.hidden=!song||!cloudEnabled();
            download.disabled=download.dataset.saved==='true'||download.dataset.downloading==='true';
            if(download.dataset.saved==='true'){
                download.textContent='✓ Pistas descargadas';
                download.setAttribute('aria-label','Pistas guardadas sin conexión');
            }else if(!download.disabled){
                download.textContent='Descargar pistas';
            }
        }
        const transport=el('rehearsalPlay');
        transport.disabled=!status?.ready;
        transport.setAttribute('aria-label',engine?.playing?'Pausar':loading?'Preparando pistas':'Reproducir');
        transport.title=engine?.playing?'Pausar':loading?'Preparando pistas':'Reproducir';
        transport.innerHTML=engine?.playing
            ? '<i class="fas fa-pause" aria-hidden="true"></i>'
            : '<i class="fas fa-play" aria-hidden="true"></i>';
        transport.setAttribute('aria-busy',String(loading));
        el('rehearsalChannels').disabled = !engine || loading;
        el('rehearsalTimeline').disabled = !engine || loading;
        el('rehearsalBack').disabled = !engine || loading;
        el('rehearsalForward').disabled = !engine || loading;
        el('rehearsalPreset').disabled = !engine || loading;
        el('rehearsalReset').disabled = !engine || loading;
        el('rehearsalPublish').hidden = !local || !admin() || !status?.ready || status?.cloud || !['error','sin_configurar'].includes(status?.cloudState);
        const cloudLabels = {pendiente:'Preparando subida automática…',subiendo:'Subiendo a la nube…',publicado:'Disponible para el grupo',error:'Audio local listo · subida pendiente'};
        el('rehearsalLocation').textContent = status?.localOffline ? 'Descargado · sin conexión' : status?.cloud ? 'Audio compartido · nube' : status?.cloudState ? (cloudLabels[status.cloudState] || 'Audio pendiente') : cloudEnabled() && !local ? 'Audio privado · esperando conexión' : 'Prueba local · este Mac';
        names.forEach(([name]) => { el('mix-channel-' + name).hidden = Boolean(status?.ready && !available().includes(name)); });
        Array.from(el('rehearsalPreset').options).forEach(option => {
            const instrument = option.value.split(':')[1];
            option.disabled = Boolean(instrument && !available().includes(instrument));
        });
        const labels = { pendiente: 'En espera', procesando: 'Separando instrumentos…', listo: status?.stems?.includes('guitar') ? 'Instrumentos del grupo listos' : 'Audio anterior · cuatro pistas',
            sin_audio: 'Esta canción aún no tiene audio', error: 'No se pudo procesar el audio' };
        el('rehearsalSummary').textContent = uploading ? 'Subiendo canción… No cierres esta página.' : loading ? 'Cargando pistas…' : labels[status?.state] || 'Audio de ensayo';
        el('rehearsalSummary').dataset.busy = String(busy);
    }
    async function refresh() {
        clearTimeout(timer);
        const current = generation;
        if (!song || uploading) return;
        try {
            const next = await readStatus(song.id);
            if (current !== generation || uploading) return;
            if (status?.version && next.version !== status.version) releaseAudio();
            status = next;
            const downloaded=await window.AlabanzaAudioOffline?.getSong(firebase.auth().currentUser?.uid,song.id);
            if(current!==generation)return;
            const download=el('rehearsalOfflineDownload');
            if(download)download.dataset.saved=String(Boolean(downloaded));
            if (next.error) message(next.error, true);
            else if (next.state === 'procesando' || next.state === 'pendiente') message('Puedes seguir leyendo. El audio se guarda cuando finalice la separación.');
            else if (!loading) message(next.ready
                ? 'Prepara tu mezcla y ensaya con la letra a la vista.'
                : admin() ? 'Sube el audio original. Separaremos voz, guitarra, bajo, teclado y batería.'
                    : 'Un administrador puede añadir el audio de esta canción.');
            paint();
            if (next.localOffline && !engine && !loading && !preparePromise)void prepareAudio().catch(()=>{});
            if (['pendiente', 'procesando'].includes(next.state) || ['pendiente','subiendo'].includes(next.cloudState)) timer = setTimeout(refresh, 2500);
        } catch (error) {
            if (current !== generation || uploading) return;
            message(!navigator.onLine?'Sin conexión':error.message, true);
            paint();
            el('rehearsalSummary').textContent = local ? 'Servicio local sin conectar' : 'No se pudo consultar el audio en la nube';
            if (['pendiente','procesando'].includes(status?.state) || ['pendiente','subiendo'].includes(status?.cloudState)) timer = setTimeout(refresh,2500);
        }
    }
    function releaseAudio() {
        controller?.abort();
        controller = null;
        cancelAnimationFrame(frame);
        frame = null;
        if (engine) engine.dispose().catch(() => {});
        engine = null;
        loading = false;
        el('rehearsalTimeline').value = 0;
        el('rehearsalElapsed').textContent = '0:00';
    }
    let masterVolume = 100;
    try { const saved = localStorage.getItem('alabanza_mix_master'); if (saved !== null && Number.isFinite(Number(saved))) masterVolume = Math.max(0,Math.min(100,Number(saved))); } catch (_) {}
    const masterFader = document.createElement('div');
    masterFader.className = 'audio-master-fader';
    masterFader.innerHTML = '<div><label for="rehearsalMasterVolume"><i class="fas fa-volume-up" aria-hidden="true"></i> Volumen general de mezcla</label><output>100%</output></div><input id="rehearsalMasterVolume" type="range" min="0" max="100" step="1" value="100">';
    (document.querySelector('label[for="rehearsalPreset"]') || el('rehearsalPreset')).before(masterFader);
    const masterInput = masterFader.querySelector('input'), masterOutput = masterFader.querySelector('output');
    function paintMasterVolume() {
        masterInput.value = masterVolume;
        masterOutput.textContent = masterVolume+'%';
        engine?.setMasterVolume(masterVolume);
    }
    masterInput.addEventListener('input', () => {
        masterVolume = Number(masterInput.value);
        try { localStorage.setItem('alabanza_mix_master',String(masterVolume)); } catch (_) {}
        paintMasterVolume();
    });
    paintMasterVolume();
    function mix() {
        paintMasterVolume();
        engine?.mix(settings.filter((_, index) => available().includes(names[index][0])));
        const anySolo = settings.some((channel, index) => channel.solo && available().includes(names[index][0]));
        settings.forEach((channel, index) => {
            const name = names[index][0];
            el('mix-volume-' + name).value = channel.volume;
            el('mix-level-' + name).textContent = channel.volume + '%';
            el('mix-mute-' + name).setAttribute('aria-pressed', String(channel.mute));
            el('mix-solo-' + name).setAttribute('aria-pressed', String(channel.solo));
            el('mix-channel-' + name).dataset.silent = String(channel.mute || (anySolo && !channel.solo));
        });
    }
    function tick() {
        if (!engine) return;
        if (!seeking) {
            el('rehearsalTimeline').value = engine.position;
            el('rehearsalElapsed').textContent = format(engine.position);
        }
        if (engine.playing && engine.position >= engine.duration) { engine.pause(); paint(); }
        frame = requestAnimationFrame(tick);
    }
    let preparePromise=null;
    async function prepareAudio(){
        if(engine)return;
        if(preparePromise)return preparePromise;
        if(!status?.ready||!song)return;
        const current=generation;
        preparePromise=(async()=>{
                if (!status?.ready || loading) return;
                loading = true;
                controller = new AbortController();
                // Prepare decoded buffers without starting playback.
                engine = new window.RehearsalEngine();
                if (current !== generation) return;
                if (status.cloud && status.expiresAt < Date.now()+120000) {
                    const renewed = await cloudStatus(song.id);
                    if (current !== generation) return;
                    if (!renewed.ready) throw new Error('El audio compartido ya no está disponible.');
                    status = renewed;
                }
                const activeEngine = engine;
                const activeSong = song.id, version = status.version;
                const buffers = [];
                paint();
                const activeNames = names.filter(([name]) => available().includes(name));
                for (const [name, label] of activeNames) {
                    message('Cargando ' + label.toLowerCase() + '… ' + (buffers.length + 1) + ' de ' + activeNames.length);
                    let response;
                    if (status.localOffline) {
                        const entry = await window.AlabanzaAudioOffline?.getSong(firebase.auth().currentUser?.uid,activeSong);
                        if (!entry || entry.version !== version || !entry.tracks?.[name]) throw new Error('La pista local no está disponible.');
                        response = new Response(entry.tracks[name]);
                    } else if (status.cloud) {
                        const address = new URL(status.files[name]);
                        if (address.origin !== cloudConfig().url || !address.pathname.startsWith('/storage/v1/object/sign/')) throw new Error('Referencia de audio no válida.');
                        response = await fetch(address.href,{signal:controller.signal,cache:'no-store'});
                        if (!response.ok) throw new Error('No se pudo descargar una pista. Pulsa Actualizar e intenta nuevamente.');
                    } else {
                        response = await request('/songs/' + encodeURIComponent(activeSong) + '/stems/' + name + '?version=' + encodeURIComponent(version), { signal: controller.signal });
                    }
                    const bytes = await response.arrayBuffer();
                    if (current !== generation) return;
                    if (!bytes.byteLength) throw new Error('La descarga de ' + label.toLowerCase() + ' está vacía. Pulsa Actualizar e intenta nuevamente.');
                    const downloadedBytes = bytes.byteLength;
                    let buffer;
                    try {
                        buffer = await activeEngine.context.decodeAudioData(bytes);
                    } catch (decodeError) {
                        // No URLs, Firebase tokens or signed storage credentials in diagnostics.
                        console.warn('No se pudo decodificar la pista de ensayo', {
                            instrument: name, bytes: downloadedBytes,
                            contentType: response.headers.get('Content-Type'),
                            sampleRate: activeEngine.context.sampleRate,
                            source: status.cloud ? 'cloud' : 'local', error: decodeError.name
                        });
                        throw new Error('No se pudo leer el audio de ' + label.toLowerCase() +
                            '. Cierra otras pestañas con audio, recarga la página e intenta nuevamente.');
                    }
                    if (status.cloud) {
                        // AAC decoders can round the final duration differently. Normalize only
                        // the tail: permit at most 1 ms missing or the existing AAC padding limit.
                        // Every channel keeps its start and receives the same exact frame count.
                        const frames = Math.floor(status.frames * buffer.sampleRate / status.sampleRate);
                        if (frames-buffer.length > Math.ceil(buffer.sampleRate/1000) || buffer.length-frames > Math.ceil(2048*buffer.sampleRate/44100)) throw new Error('La pista comprimida no conserva la duración esperada.');
                        if (buffer.length !== frames) {
                            const trimmed = activeEngine.context.createBuffer(buffer.numberOfChannels,frames,buffer.sampleRate);
                            for (let i=0;i<buffer.numberOfChannels;i++) trimmed.copyToChannel(buffer.getChannelData(i).subarray(0,frames),i);
                            buffer = trimmed;
                        }
                    }
                    buffers.push(buffer);
                    if (current !== generation) return;
                }
                engine.setBuffers(buffers);
                loading = false;
                el('rehearsalTimeline').max = engine.duration;
                el('rehearsalDuration').textContent = format(engine.duration);
                mix();
                tick();
                message('Pistas listas para reproducir.');
                paint();

        })().catch(error=>{
            if(current===generation){
                releaseAudio();
                message(error.name==='AbortError'?'Preparación cancelada.':error.message||'No se pudieron preparar las pistas.',true);
                paint();
            }
            throw error;
        }).finally(()=>{preparePromise=null;});
        return preparePromise;
    }
    async function play(){
        const current=generation;
        try{
            if(engine?.playing){engine.pause();paint();return;}
            if(!engine){
                if(!status?.ready)return;
                if(!preparePromise)void prepareAudio();
                if(preparePromise)await preparePromise;
            }
            if(!engine||current!==generation)return;
            await engine.play();
            if(current!==generation)return;
            message('Las pistas se reproducen juntas. Ajusta tu mezcla.');
            paint();
        }catch(error){
            message(error.message||'No se pudo reproducir.',true);
            paint();
        }
    }
    async function upload(file) {
        if (!file || !song || !admin() || loading) return;
        if (!/\.(mp3|wav)$/i.test(file.name) || !file.size || file.size > 100 * 1024 * 1024) {
            message('Selecciona un MP3 o WAV de hasta 100 MiB.', true); openPanel(true); return;
        }
        if (status?.ready && !window.confirm('¿Reemplazar el audio de esta canción? La mezcla actual seguirá disponible hasta terminar.')) return;
        const current = generation, identifier = song.id;
        clearTimeout(timer);
        uploading = true;
        uploadPercent = 0;
        loading = true;
        openPanel(true);
        paint();
        message('Subiendo «' + file.name + '»… Después separaremos los instrumentos y subiremos las pistas a la nube. No cierres esta página.');
        try {
            await uploadOriginal(identifier, file, current);
            if (current !== generation) return;
            uploading = false;
            loading = false;
            status = {...status,state:'pendiente',progress:{stage:'queued',percent:null}};
            paint();
            await refresh();
        } catch (error) {
            if (current !== generation) return;
            uploading = false;
            loading = false;
            if (error.httpStatus === 409 && /ya se está procesando/i.test(error.message)) {
                status = {...status,state:'procesando'};
                message('Esta canción ya está en proceso. Consultando progreso…');
                paint(); await refresh();
            } else { paint(); message(error.message, true); }
        } finally { el('rehearsalFile').value = ''; }
    }
    names.forEach(([name, label, icon], index) => {
        const channel = document.createElement('div');
        channel.className = 'mix-channel'; channel.id = 'mix-channel-' + name;
        channel.innerHTML = `<div class="mix-channel-title"><span><i class="fas ${icon}" aria-hidden="true"></i> ${label}</span><output id="mix-level-${name}">100%</output></div><label class="mix-slider-label" for="mix-volume-${name}">Volumen de ${label.toLowerCase()}</label><input id="mix-volume-${name}" type="range" min="0" max="100" value="100"><div class="mix-channel-actions"><button type="button" id="mix-mute-${name}" aria-pressed="false" aria-label="Silenciar ${label.toLowerCase()}">Silenciar</button><button type="button" id="mix-solo-${name}" aria-pressed="false" aria-label="Escuchar solo ${label.toLowerCase()}">Solo</button></div>`;
        el('rehearsalChannels').append(channel);
        el('mix-volume-' + name).addEventListener('input', event => { settings[index].volume = Number(event.target.value); el('rehearsalPreset').value = 'custom'; mix(); });
        ['mute', 'solo'].forEach(action => el('mix-' + action + '-' + name).addEventListener('click', () => { settings[index][action] = !settings[index][action]; el('rehearsalPreset').value = 'custom'; mix(); }));
    });
    el('rehearsalToggle').addEventListener('click', () => openPanel(!opened));
    el('rehearsalClose').addEventListener('click', () => openPanel(false));
    el('rehearsalRefresh').addEventListener('click', async () => {
        try {
            const currentUser=firebase.auth().currentUser;
            if (currentUser) await currentUser.getIdToken(true);
            await refresh();
        } catch (error) {message('No se pudo actualizar la sesión. Intenta nuevamente.',true);}
    });
    el('rehearsalPublish').addEventListener('click',async () => {
        try { await request('/songs/'+encodeURIComponent(song.id)+'/publish',{method:'POST'}); await refresh(); }
        catch (error) { message(error.message,true); }
    });
    const downloadButton=document.createElement('button');
    downloadButton.type='button';downloadButton.id='rehearsalOfflineDownload';
    downloadButton.textContent='Descargar pistas';
    downloadButton.className='offline-save-button';
    downloadButton.addEventListener('click',async()=>{
        if(!song || !window.AlabanzaAudioOffline)return;
        if(downloadButton.disabled)return;
        downloadButton.dataset.downloading='true';
        downloadButton.disabled=true;
        const id=song.id, current=generation;
        try {
            if(!navigator.onLine)throw new Error('Sin conexión. Conéctate a internet para descargar pistas.');
            message('Preparando descarga de audio…');
            const fresh=await cloudStatus(id);
            if(current!==generation||id!==song?.id)return;
            await window.AlabanzaAudioOffline.downloadSong(song,fresh,cloudConfig(),text=>{
                if(current===generation)message(text);
            });
            if(current===generation){
                downloadButton.dataset.saved='true';
                downloadButton.textContent='✓ Pistas descargadas';
                message('Pistas guardadas. Preparando audio para reproducción rápida…');
                const localEntry=await window.AlabanzaAudioOffline.getSong(firebase.auth().currentUser?.uid,id);
                if(localEntry&&current===generation){
                    if(!engine)status={ready:true,state:'listo',cloud:false,localOffline:true,version:localEntry.version,stems:localEntry.stems,frames:localEntry.frames,sampleRate:localEntry.sampleRate};
                    paint();
                    if(!engine)void prepareAudio().catch(()=>{});
                }
            }
        }catch(error){if(current===generation)message(!navigator.onLine?'Sin conexión. Conéctate a internet para descargar pistas.':error.message||'Error al descargar pistas.',true);}
        finally{delete downloadButton.dataset.downloading;paint();}
    });
    window.addEventListener('alabanza:audio-library-changed',()=>{
        const activeSong=song?.id,activeUid=firebase.auth().currentUser?.uid;
        if(!activeSong||!activeUid)return;
        void window.AlabanzaAudioOffline.getSong(activeUid,activeSong).then(saved=>{
            if(song?.id!==activeSong)return;
            downloadButton.dataset.saved=String(Boolean(saved));
            paint();
        }).catch(()=>{});
    });
    const reference=el('rehearsalRefresh');
    reference?.parentElement?.append(downloadButton);
    el('rehearsalPlay').addEventListener('click', play);
    el('rehearsalUpload').addEventListener('click', () => { openPanel(true); el('rehearsalFile').click(); });
    el('rehearsalFile').addEventListener('change', event => upload(event.target.files[0]));
    el('rehearsalTimeline').addEventListener('input', event => { seeking = true; el('rehearsalElapsed').textContent = format(Number(event.target.value)); });
    el('rehearsalTimeline').addEventListener('change', event => { seeking = false; engine?.seek(Number(event.target.value)).catch(error => message(error.message, true)); });
    el('rehearsalTimeline').addEventListener('pointercancel', () => { seeking = false; });
    el('rehearsalBack').addEventListener('click', () => engine?.seek(engine.position - 10).catch(error => message(error.message, true)));
    el('rehearsalForward').addEventListener('click', () => engine?.seek(engine.position + 10).catch(error => message(error.message, true)));
    function reset() { settings = names.map(() => ({ volume: 100, mute: false, solo: false })); mix(); }
    el('rehearsalReset').addEventListener('click', () => { reset(); el('rehearsalPreset').value = 'full'; });
    el('rehearsalPreset').addEventListener('change', event => {
        reset();
        const [mode, name] = event.target.value.split(':');
        const index = names.findIndex(channel => channel[0] === name);
        if (index >= 0) {
            if (mode === 'without') settings[index].mute = true;
            else settings.forEach((channel, i) => { channel.volume = i === index ? 100 : 35; });
        }
        mix();
    });
    // SELAH Music: same engine, compact transport above the lyrics.
    const compactTransport990=document.createElement('section');
    compactTransport990.className='compactTransport990';compactTransport990.hidden=true;
    compactTransport990.setAttribute('aria-label','Controles rápidos de multitracks');
    compactTransport990.innerHTML='<div class="ctButtons990"><button type="button" data-ct="back" aria-label="Retroceder diez segundos">−10 s</button><button type="button" data-ct="play" aria-label="Reproducir">▶</button><button type="button" data-ct="next" aria-label="Adelantar diez segundos">+10 s</button></div><span data-ct="elapsed">0:00</span><input type="range" min="0" max="1" step="0.01" value="0" data-ct="seek" aria-label="Posición de reproducción"><span data-ct="duration">0:00</span>';
    el('rehearsalEntry').after(compactTransport990);
    const compactStyle990=document.createElement('style');compactStyle990.textContent='.compactTransport990{display:flex;align-items:center;gap:9px;padding:7px 12px;margin:4px 0 8px;background:linear-gradient(115deg,#18355b,#102745);border:1px solid #66adff35;border-radius:10px;color:#bcdcff;font-size:11px;box-sizing:border-box}.compactTransport990[hidden]{display:none!important}.ctButtons990{display:flex;gap:4px;flex:none}.compactTransport990 button{border:1px solid #82bdff33;background:#23456d;color:#e4f2ff;border-radius:6px;min-height:30px;padding:4px 9px;font-weight:700;font-size:11px;cursor:pointer}.compactTransport990 button[data-ct=play]{background:#087cec;min-width:38px;color:white}.compactTransport990 button:disabled{opacity:.45;cursor:default}.compactTransport990 input{flex:1;min-width:30px;width:auto;height:14px;accent-color:#28b6ff;margin:0}.compactTransport990 span{font-variant-numeric:tabular-nums;white-space:nowrap}@media(max-width:520px){.compactTransport990{gap:5px;padding:5px 6px}.compactTransport990 button{padding:4px 5px;font-size:10px}.compactTransport990 button[data-ct=play]{min-width:30px}}';document.head.append(compactStyle990);
    const ct990=k=>compactTransport990.querySelector('[data-ct="'+k+'"]');let ctDrag990=false,ctBusy990=false;
    function paintCompact990(){const available=!!song&&(!!engine||!!status?.ready);compactTransport990.hidden=!available;if(!available)return;const duration=Number(engine?.duration)||0;const position=Number(engine?.position)||0;ct990('play').textContent=engine?.playing?'Ⅱ':'▶';ct990('play').setAttribute('aria-label',engine?.playing?'Pausar':'Reproducir');ct990('play').disabled=ctBusy990;for(const k of ['back','next','seek'])ct990(k).disabled=ctBusy990||!engine||duration<=0;if(!ctDrag990){ct990('seek').max=duration||1;ct990('seek').value=position;ct990('elapsed').textContent=format(position)}ct990('duration').textContent=format(duration)}
    async function compactAction990(action){if(ctBusy990)return;ctBusy990=true;paintCompact990();try{await action()}catch(error){message(error.message||'No se pudo controlar el audio.',true)}finally{ctBusy990=false;paintCompact990()}}
    ct990('play').onclick=()=>compactAction990(()=>play());ct990('back').onclick=()=>compactAction990(()=>engine?.seek(Math.max(0,engine.position-10)));ct990('next').onclick=()=>compactAction990(()=>engine?.seek(Math.min(engine.duration,engine.position+10)));
    ct990('seek').addEventListener('input',()=>{ctDrag990=true;ct990('elapsed').textContent=format(Number(ct990('seek').value))});ct990('seek').addEventListener('change',()=>{const target=Number(ct990('seek').value);ctDrag990=false;compactAction990(()=>engine?.seek(target))});for(const event of ['pointercancel','blur'])ct990('seek').addEventListener(event,()=>{ctDrag990=false});setInterval(paintCompact990,200);paintCompact990();

    const sections101Import=document.createElement('button');sections101Import.type='button';sections101Import.textContent='Importar secciones';sections101Import.title='Importar secciones de SELAH Proyección para esta canción';
    const sections101Status=document.createElement('span');sections101Status.setAttribute('role','status');sections101Status.style.cssText='font-size:12px;color:#8ecbff';
    const sections101Bar=document.createElement('div');sections101Bar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap';sections101Bar.append(sections101Import,sections101Status);compactTransport990.after(sections101Bar);
    let sections101Queue=null,sections101Busy=false,sections101Last=null;
    const sections101Key=()=> 'selah.rehearsal.sections.v1.'+String(song?.id||'');
    function sections101Read(){try{return JSON.parse(localStorage.getItem(sections101Key())||'null')?.sections||[]}catch{return []}}
    function sections101Valid(x){return x?.format==='selah-rehearsal-sections'&&x.version===1&&x.songId===String(song?.id)&&Array.isArray(x.sections)&&x.sections.length>0&&x.sections.length<=1000&&x.sections.every((s,i)=>typeof s.name==='string'&&s.name.trim()&&Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.start>=0&&s.end>s.start&&(!i||s.start>=x.sections[i-1].end))}
    sections101Import.onclick=()=>{const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{try{const f=input.files[0];if(!f)return;if(f.size>500000)throw Error('Archivo demasiado grande');const x=JSON.parse(await f.text());if(!sections101Valid(x))throw Error('Archivo inválido o de otra canción');if(engine?.duration&&x.sections.some(s=>s.end>engine.duration+.05))throw Error('Los tiempos exceden el audio');if(!confirm('¿Importar '+x.sections.length+' secciones de '+x.title+' para ensayar?'))return;localStorage.setItem(sections101Key(),JSON.stringify(x));sections101Queue=null;sections101Status.textContent='Secciones importadas. Selecciona una sección durante el ensayo.'}catch(e){sections101Status.textContent=e.message}};input.click()};
    const sections101Norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
    const sections102Alias=x=>sections101Norm(x).replace(/^(estrofa|verso)([0-9]*)$/,'verso$2').replace(/^(instrumental|interludio)([0-9]*)$/,'instrumental$2').replace(/^coro[0-9]+$/,'coro');
    let sections111Tap=null;
    const sections111Same=(a,b)=>a&&b&&a.start===b.start&&a.end===b.end&&a.name===b.name;
    const sections111Style=document.createElement('style');
    sections111Style.textContent='#songStructure .structure-button{touch-action:manipulation} #songStructure .structure-button.selah111-loop{outline:2px solid #52b5ff!important;outline-offset:-2px} #songStructure .structure-button.selah111-loop::after{content:"↻";display:inline-block;margin-left:6px;color:#8ed4ff;font-size:16px;font-weight:bold} #songContent .line-wrapper.selah111-loop .struct-btn{outline:2px solid #52b5ff;outline-offset:2px}';document.head.append(sections111Style);
    document.addEventListener('click',async e=>{
        const b=e.target.closest?.('#songStructure .structure-button');if(!b||!engine||!song||sections101Busy||engine.transition117)return;
        const list=sections101Read(),name=sections102Alias(b.textContent),buttons=[...document.querySelectorAll('#songStructure .structure-button')].filter(x=>sections102Alias(x.textContent)===name),target=list.filter(s=>sections102Alias(s.name)===name)[buttons.indexOf(b)];
        if(!target){if(list.length)sections101Status.textContent='No hay tiempo asociado a '+b.textContent;return}
        if(target.end>engine.duration+.05){sections101Status.textContent='Revisa la duración de las secciones';return}
        const id=String(song.id),eng=engine,now=performance.now(),old=sections101Queue;
        const double=sections111Tap&&sections111Tap.engine===eng&&sections111Tap.id===id&&sections111Same(sections111Tap.target,target)&&now-sections111Tap.time<=400;
        sections111Tap=double?null:{engine:eng,id,target,time:now};
        if(old?.repeat&&sections111Same(old.target,target)){sections101Queue=null;sections111Tap=null;sections101Status.textContent='Repetición desactivada';return}
        sections101Queue=null;
        if(!eng.playing){try{await eng.seek(target.start);if(engine!==eng||String(song?.id)!==id)return;if(double)sections101Queue={engine:eng,id,target,end:musical117End(target.end,target.start,eng.position),last:eng.position,repeat:true};paint();sections101Status.textContent=double?'Repetición: '+target.name:'Sección: '+target.name}catch(err){sections101Status.textContent=err.message}return}
        const current=list.find(s=>eng.position>=s.start&&eng.position<s.end);
        if(!current){sections101Status.textContent='Reproduce dentro de una sección para programar el salto';return}
        sections101Queue={engine:eng,id,target,end:musical117End(current.end,target.start,eng.position),last:eng.position,repeat:!!double};
        if(!Number.isFinite(sections101Queue.end)){sections101Queue=null;sections101Status.textContent='No hay un límite de fase compatible antes del final';return}sections101Status.textContent=double?'Repetición: '+target.name:'Siguiente: '+target.name;
    });
    setInterval(async()=>{
        sections101Bar.hidden=compactTransport990.hidden;const id=String(song?.id||'');
        if(id!==sections101Last){sections101Last=id;sections101Queue=null;sections111Tap=null;sections101Status.textContent=''}
        const q=sections101Queue;if(!q||sections101Busy)return;if(!Number.isFinite(q.end)){sections101Queue=null;return}
        if(q.engine!==engine||q.id!==id||!sections101Read().some(s=>sections111Same(s,q.target))){sections101Queue=null;return}
        const p=engine.position;if(q.scheduled117){if(!engine.playing){sections101Queue=null;return}if(engine.transition117)return;sections101Queue=null;if(q.repeat){const end=musical117End(q.target.end,q.target.start,p);if(Number.isFinite(end))sections101Queue={...q,end,last:p,scheduled117:false}}paint();sections101Status.textContent=(q.repeat?'Repetición: ':'Sección: ')+q.target.name;return}if(p<q.last-.2||p>q.last+1){sections101Queue=null;sections101Status.textContent='Salto cancelado por cambio de posición';return}q.last=p;
        if(musical116Grid()&&engine.playing&&q.end-p<=.15&&q.end-p>=.025){try{engine.schedule117(q.target.start,q.end,available());q.scheduled117=true;return}catch(e){sections101Queue=null;sections101Status.textContent=e.message;return}}if(musical116Grid()&&p>=q.end){sections101Queue=null;sections101Status.textContent='Salto omitido: sin margen de audio';return}if(p<q.end&&!(q.end>=engine.duration-.05&&p>=engine.duration-.05))return;
        if(!engine.playing&&p<engine.duration-.05)return;
        sections101Queue=null;sections101Busy=true;
        try{await q.engine.seek(q.target.start);if(engine!==q.engine||String(song?.id)!==id)return;if(!engine.playing)await play();if(engine!==q.engine||String(song?.id)!==id)return;if(q.repeat){const end=musical117End(q.target.end,q.target.start,engine.position);if(Number.isFinite(end))sections101Queue={...q,end,last:engine.position};}paint();sections101Status.textContent=(q.repeat?'Repetición: ':'Sección: ')+q.target.name}catch(e){sections101Status.textContent=e.message}finally{sections101Busy=false}
    },30);

    const sections103Cloud=document.createElement('button');sections103Cloud.type='button';sections103Cloud.textContent='Sincronizar secciones';sections101Bar.insertBefore(sections103Cloud,sections101Status);
    let sections103Seen='',sections103Busy=false;
    async function sections103Load(manual=false){if(sections103Busy||!song?.id||!window.db||!firebase.auth().currentUser)return;const id=String(song.id),key=sections101Key(),uid=firebase.auth().currentUser.uid;sections103Busy=true;sections103Cloud.disabled=true;try{const doc=await window.db.collection('secciones_ensayo').doc(id).get({source:'server'});if(String(song?.id)!==id||firebase.auth().currentUser?.uid!==uid)return;if(!doc.exists){if(manual)sections101Status.textContent='No hay secciones publicadas para esta canción.';return}const raw=doc.data().payload,x=JSON.parse(raw);if(!sections101Valid(x)||engine?.duration&&x.sections.some(v=>v.end>engine.duration+.05))throw Error('Secciones incompatibles con esta canción o audio');const old=localStorage.getItem(key);if(old&&JSON.stringify(JSON.parse(old).sections)===JSON.stringify(x.sections)&&JSON.stringify(JSON.parse(old).musical||null)===JSON.stringify(x.musical||null)){if(manual)sections101Status.textContent='Secciones actualizadas.';return}if(old&&!manual){sections101Status.textContent='Hay secciones nuevas en la nube. Pulsa Sincronizar secciones.';return}if(old&&!confirm('¿Reemplazar las secciones locales por las publicadas?'))return;if(engine?.playing){sections101Status.textContent='Pausa el audio y sincroniza las secciones.';return}if(old&&!localStorage.getItem(key+'.pre116'))localStorage.setItem(key+'.pre116',old);localStorage.setItem(key,JSON.stringify(x));sections101Queue=null;sections101Status.textContent='Secciones sincronizadas desde SELAH.'}catch(e){if(manual)sections101Status.textContent='No se pudo sincronizar: '+e.message}finally{sections103Busy=false;sections103Cloud.disabled=false}}
    sections103Cloud.onclick=()=>sections103Load(true);setInterval(()=>{const key=String(firebase.auth().currentUser?.uid||'')+'|'+String(song?.id||'');if(!song?.id||!firebase.auth().currentUser||key===sections103Seen||sections103Busy)return;sections103Seen=key;sections103Load()},1000);

    if(!document.getElementById('selahDesign106')){const st=document.createElement('style');st.id='selahDesign106';st.textContent="\n.selah106-bar{padding:10px 14px!important;gap:8px!important;background:linear-gradient(110deg,#122943,#0d1c30);border-bottom:1px solid #28415e;box-sizing:border-box}\n.selah106-bar[hidden]{display:none!important}\n.selah106-bar button,.selah106-dialog button{appearance:none!important;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:8px 14px!important;border-radius:10px!important;border:1px solid #405c80!important;background:linear-gradient(180deg,#243d5c,#192d47)!important;color:#e2efff!important;font:inherit;font-size:12px!important;font-weight:600!important;cursor:pointer;transition:background .18s,box-shadow .18s,border-color .18s;box-sizing:border-box;line-height:1.3}\n.selah106-bar button.selah106-primary,.selah106-dialog button[data-connect]{background:linear-gradient(135deg,#287cf5,#2256d9)!important;border-color:#579aff!important;color:white!important;box-shadow:0 3px 12px #1659d32b}\n.selah106-bar button:hover,.selah106-dialog button:hover{border-color:#85baff!important;filter:brightness(1.15)}\n.selah106-bar button:focus-visible,.selah106-dialog button:focus-visible{outline:2px solid #82c7ff;outline-offset:3px}\n.selah106-bar button:disabled{opacity:.5;cursor:wait;filter:none}\n.selah106-bar [role=status]{font-size:12px!important;color:#a5c9ef!important;flex:1 1 160px;padding:4px}\n.selah106-dialog{background:linear-gradient(145deg,rgba(24,48,79,.98),rgba(12,25,44,.97))!important;border:1px solid #47678d!important;border-radius:22px!important;padding:24px!important;width:min(460px,calc(100vw - 32px))!important;color:#e7f1ff!important;box-shadow:0 24px 80px #0008;backdrop-filter:blur(18px);font-family:inherit;box-sizing:border-box}\n.selah106-dialog::backdrop{background:#050d1bb8;backdrop-filter:blur(5px)}\n.selah106-dialog h2{font-size:22px;letter-spacing:-.5px;margin:12px 0 8px;color:#f2f7ff}\n.selah106-dialog p{font-size:14px;line-height:1.55;color:#afc5e0;margin:0 0 12px}\n.selah106-dialog input{appearance:none;background:#0b192b!important;border:1px solid #3b5b82!important;border-radius:11px!important;padding:13px!important;color:#eaf3ff!important;font:inherit;font-size:14px!important;outline:none!important;box-shadow:none!important}\n.selah106-dialog input:focus{border-color:#68aaff!important;box-shadow:0 0 0 3px #388cff25!important}\n.selah106-dialog [role=status]{color:#8dc8ff!important;overflow-wrap:anywhere}\n.selah106-dialog [data-stop]{color:#f4b4bd!important;border-color:#785269!important;background:#38283d!important}\n.selah106-dialog [data-close]{background:transparent!important;border-color:#3a5271!important}\n.selah106-dialog .selah106-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}\n.selah106-dialog .selah106-actions button{flex:1 1 auto;min-height:42px}\n.selah106-symbol{width:42px;height:42px;border:1px solid #487fcb;border-radius:12px;background:#1e4782;color:#a6d1ff;display:grid;place-items:center}\n.selah106-bar svg,.selah106-dialog button svg{width:16px;height:16px;flex:none}\n";document.head.append(st);}
    sections101Bar.classList.add('selah106-bar');sections101Import.innerHTML="<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5\"/></svg><span>Importar secciones</span>";sections103Cloud.classList.add('selah106-primary');sections103Cloud.innerHTML="<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M20 7v5h-5M4 17v-5h5M5 9a8 8 0 0 1 13-4l2 2M4 17l2 2a8 8 0 0 0 13-4\"/></svg><span>Sincronizar secciones</span>";

    const selahCompact109=document.createElement('style');selahCompact109.id='selahCompact109';selahCompact109.textContent=`
    .compactTransport990{margin:2px 0!important;padding:3px 8px!important;gap:6px!important;min-height:36px;flex-shrink:0}
    .compactTransport990 button{min-height:30px!important;padding:3px 7px!important}
    .compactTransport990 .sectionMenu109{min-width:34px;display:grid;place-items:center;background:#24476c;border:1px solid #5279a2;border-radius:8px;color:#dcecff;flex:none}
    .sectionMenu109 svg{width:17px;height:17px;pointer-events:none}
    .sectionStatus109{max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#a5c9ef;font-size:11px;flex:0 1 auto}
    .sectionStatus109:empty{display:none}
    #rehearsalEntry:not([hidden]){padding:4px 10px!important;gap:6px!important;min-height:0!important;flex-wrap:nowrap!important}
    #rehearsalEntry .rehearsal-entry-info{gap:6px!important;min-width:0;flex:1}
    #rehearsalEntry .rehearsal-entry-info strong{font-size:12px!important}
    #rehearsalEntry .rehearsal-entry-info span{font-size:10px!important}
    #rehearsalEntry .rehearsal-entry-actions{gap:5px!important;flex-wrap:wrap!important;justify-content:flex-end}
    #rehearsalEntry .rehearsal-entry-actions button{padding:4px 9px!important;min-height:32px!important;font-size:11px!important}
    .reader-toolbar{padding-top:3px!important;padding-bottom:3px!important;gap:5px!important;min-height:0!important}
    .reader-toolbar button,.reader-toolbar select{min-height:32px!important;padding-top:3px!important;padding-bottom:3px!important}
    .sticky-player-header{padding-top:5px!important;padding-bottom:5px!important}
    .selah109-dialog .selah106-bar{display:flex;flex-direction:column;align-items:stretch!important;background:transparent!important;border:0!important;padding:0!important}
    .selah109-dialog .selah106-bar [role=status]{flex:none!important;min-height:20px;overflow-wrap:anywhere}
    .selah109-dialog .selah106-bar button{min-height:44px}
    @media(max-width:900px){.reader-toolbar{gap:4px!important}.reader-toolbar #readerSizeLabel{display:none!important}.sectionStatus109{max-width:90px}}
    @media(max-width:600px){.sectionStatus109{display:none}.compactTransport990{gap:4px!important;padding:3px 5px!important}.compactTransport990 button{padding:3px 5px!important;min-height:34px!important}.compactTransport990 input{min-width:20px!important}.reader-toolbar button,.reader-toolbar select{min-height:36px!important}.reader-toolbar #readerRehearsal span,.reader-toolbar #readerSections span{display:none!important}#rehearsalEntry .rehearsal-entry-info>i{display:none!important}#rehearsalEntry .rehearsal-entry-actions button{min-height:36px!important;padding:4px 6px!important}#rehearsalEntry .rehearsal-entry-info span{overflow-wrap:anywhere}}
    `;document.head.append(selahCompact109);
    const sectionDialog109=document.createElement('dialog');sectionDialog109.className='selah106-dialog selah109-dialog';sectionDialog109.setAttribute('aria-label','Opciones de secciones');
    const heading109=document.createElement('h2');heading109.textContent='Secciones de ensayo';const desc109=document.createElement('p');desc109.textContent='Importa o sincroniza las marcas musicales de esta canción.';
    const close109=document.createElement('button');close109.type='button';close109.textContent='Cerrar';close109.style.cssText='width:100%;margin-top:12px';close109.onclick=()=>sectionDialog109.close();sectionDialog109.append(heading109,desc109,sections101Bar,close109);document.body.append(sectionDialog109);
    const menu109=document.createElement('button');menu109.type='button';menu109.className='sectionMenu109';menu109.title='Opciones de secciones';menu109.setAttribute('aria-label','Opciones de secciones');menu109.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>';menu109.onclick=()=>{if(!sectionDialog109.open)sectionDialog109.showModal()};
    const status109=document.createElement('span');status109.className='sectionStatus109';compactTransport990.append(status109,menu109);const mirror109=()=>{status109.textContent=sections101Status.textContent;status109.title=sections101Status.textContent};new MutationObserver(mirror109).observe(sections101Status,{childList:true,characterData:true,subtree:true});mirror109();
    new MutationObserver(()=>{if(compactTransport990.hidden&&sectionDialog109.open)sectionDialog109.close()}).observe(compactTransport990,{attributes:true,attributeFilter:['hidden']});

    const sections110Style=document.createElement('style');
    sections110Style.textContent=`
    #songStructure .structure-button.selah110-current{background:linear-gradient(135deg,#174b82,#12375e)!important;border-color:#66baff!important;color:#eaf6ff!important;box-shadow:inset 3px 0 #52b5ff,0 0 0 1px #52b5ff55!important}
    #songContent .line-wrapper.selah110-current{background:#237bd21c!important;box-shadow:inset 3px 0 #52b5ff!important;border-radius:6px}
    #songContent .line-wrapper.selah110-current .struct-btn{background:#164b80!important;color:#d5edff!important}
    #songStructure .structure-button.selah110-next{border-color:#f4bb52!important;color:#ffe3a1!important;box-shadow:inset 3px 0 #f4bb52,0 0 0 1px #f4bb5255!important;animation:selah110Pulse 1.6s ease-in-out infinite}
    #songContent .line-wrapper.selah110-next .struct-btn{outline:2px solid #f4bb52;outline-offset:2px;color:#ffe3a1!important}
    #songStructure .structure-button.selah110-next.selah110-current{border-color:#66baff!important;box-shadow:inset 3px 0 #52b5ff,inset -3px 0 #f4bb52!important}
    @keyframes selah110Pulse{50%{filter:brightness(1.22)}}
    @media(prefers-reduced-motion:reduce){#songStructure .structure-button.selah110-next{animation:none}}
    `;document.head.append(sections110Style);
    let sections110Marked=new Map();
    function sections110Paint(){
        const wanted=new Map();
        if(song&&engine&&Number.isFinite(engine.position)&&engine.duration>0){
            const list=sections101Read(),p=engine.position;
            const current=list.find(s=>p>=s.start&&p<s.end);
            const q=sections101Queue;
            const next=q&&q.engine===engine&&q.id===String(song.id)?list.find(s=>s.start===q.target.start&&s.end===q.target.end&&s.name===q.target.name):null;
            const counts=new Map();
            for(const b of document.querySelectorAll('#songStructure .structure-button')){
                const name=sections102Alias(b.textContent),i=counts.get(name)||0;counts.set(name,i+1);
                const target=list.filter(s=>sections102Alias(s.name)===name)[i];
                if(!target)continue;
                const classes=[];if(target===current)classes.push('selah110-current');if(target===next&&!(q?.repeat&&target===current))classes.push('selah110-next');if(q?.repeat&&target===next)classes.push('selah111-loop');
                if(!classes.length)continue;
                wanted.set(b,classes);const line=document.getElementById(b.getAttribute('aria-controls'));if(line)wanted.set(line,classes);
            }
        }
        for(const [node,classes] of sections110Marked){for(const c of classes)if(!wanted.get(node)?.includes(c))node.classList.remove(c)}
        for(const [node,classes] of wanted){for(const c of classes)if(!sections110Marked.get(node)?.includes(c))node.classList.add(c)}
        sections110Marked=wanted;
    }
    setInterval(sections110Paint,120);

    function musical116Grid(){try{const g=JSON.parse(localStorage.getItem(sections101Key())||'null')?.musical;if(!g||!Number.isFinite(g.bpm)||g.bpm<20||g.bpm>400||!Number.isInteger(g.beats)||g.beats<1||g.beats>32||![1,3].includes(g.pulse)||!Number.isFinite(g.offset))return null;return {...g,beat:60/g.bpm,bar:60/g.bpm*g.beats/g.pulse}}catch{return null}}
    function musical117End(end,start,position){const g=musical116Grid();if(!g)return end;const n=Math.round((end-start)/g.bar);let t=start+n*g.bar;while(t<=position+.18)t+=g.bar;return t<=engine.duration-.12?t:NaN}
    const musical116Button=document.createElement('button');musical116Button.type='button';musical116Button.textContent='Clic sincronizado: apagado';sections101Bar.insertBefore(musical116Button,sections101Status);
    let musical116Audio=null,musical116On=false,musical116Last=null,musical116Engine=null,musical116Nodes=new Set();
    musical116Button.onclick=async()=>{try{if(!musical116Grid())throw Error('Sincroniza primero las marcas musicales');musical116On=!musical116On;if(musical116On){musical116Audio=engine?.context;if(!musical116Audio)throw Error('Carga las pistas primero');await musical116Audio.resume()}musical116Last=null;musical116Button.textContent='Clic sincronizado: '+(musical116On?'activo':'apagado')}catch(e){musical116On=false;musical116Button.textContent='Clic sincronizado: apagado';sections101Status.textContent=e.message}};
    function musical116Click(accent,when){const ac=musical116Audio;if(ac?.state!=='running')return;const o=ac.createOscillator(),gain=ac.createGain(),t=Math.max(ac.currentTime,when||0);o.frequency.value=accent?1500:950;gain.gain.setValueAtTime(.16,t);gain.gain.exponentialRampToValueAtTime(.001,t+.055);o.connect(gain).connect(ac.destination);o.start(t);o.stop(t+.06)}
    const musical116Style=document.createElement('style');musical116Style.textContent='#songContent .line-wrapper.selah116-preview .struct-btn{outline:2px solid #f4bb52;outline-offset:3px} #songContent .line-wrapper.selah116-preview{background:#f4bb5215!important}';document.head.append(musical116Style);
    setInterval(()=>{const g=musical116Grid(),p=engine?.position;if(engine!==musical116Engine){musical116Engine=engine;musical116Last=null}if(!g||!engine?.playing||!Number.isFinite(p)){musical116Last=null;for(const n of musical116Nodes)n.classList.remove('selah116-preview');musical116Nodes.clear();return}const beat=Math.ceil((p-g.offset+.015)/g.beat);const delta=g.offset+beat*g.beat-p;if(musical116On&&musical116Audio===engine.context&&delta<.10&&(!Number.isFinite(musical116Last)||Math.abs(engine.context.currentTime+delta-musical116Last)>.12)){musical116Last=engine.context.currentTime+delta;musical116Click((beat*g.pulse)%g.beats===0,musical116Last)}const list=sections101Read(),q=sections101Queue;const target=q&&q.engine===engine&&q.id===String(song.id)?(q.end-p<=2*g.beat&&q.end>=p?q.target:null):list.find(a=>a.start>p&&a.start-p<=2*g.beat);const wanted=new Set();if(target){const name=sections102Alias(target.name),index=list.filter(a=>sections102Alias(a.name)===name).findIndex(a=>sections111Same(a,target));const b=[...document.querySelectorAll('#songStructure .structure-button')].filter(a=>sections102Alias(a.textContent)===name)[index];const line=b&&document.getElementById(b.getAttribute('aria-controls'));if(line)wanted.add(line)}for(const n of musical116Nodes)if(!wanted.has(n))n.classList.remove('selah116-preview');for(const n of wanted)n.classList.add('selah116-preview');musical116Nodes=wanted},20);

    window.EnsayoMusical = {
        selahSnapshot984() { return {songId:String(song?.id||''),title:String(song?.titulo||song?.title||''),position:Math.max(0,Number(engine?.position)||0),playing:!!engine?.playing,duration:Math.max(0,Number(engine?.duration)||0),volume:masterVolume,controls:true}; },
        async selahControl988(c) {
            if(!song||String(song.id)!==c.songId)throw Error('La canción cambió.');
            if(c.action==='play'){if(!engine?.playing)await play();if(!engine?.playing)throw Error('No se pudo reproducir. Inicia el audio de ensayo en Alabanza primero.');}
            else if(c.action==='pause'){engine?.pause();paint();}
            else if(c.action==='seek'){if(!engine||!Number.isFinite(c.value)||c.value<0||c.value>engine.duration)throw Error('Carga el audio de ensayo primero.');await engine.seek(c.value);paint();}
            else if(c.action==='volume'){if(!Number.isFinite(c.value)||c.value<0||c.value>100)throw Error('Volumen inválido.');masterVolume=c.value;try{localStorage.setItem('alabanza_mix_master',String(masterVolume))}catch{}paintMasterVolume();}
            else throw Error('Acción inválida.');
        },
        abrir(nextSong, nextUser) {
            this.cerrar(); song = nextSong; user = nextUser;
            el('rehearsalEntry').hidden = false;
            reset(); el('rehearsalPreset').value = 'full';
            el('rehearsalOfflineDownload').dataset.saved='false';
            el('rehearsalDuration').textContent = '0:00';
            paint(); refresh();
        },
        cerrar() {
            generation++; clearTimeout(timer); uploading = false; uploadPercent = null; releaseAudio(); status = null; song = null; user = null; paintProgress();
            openPanel(false); el('rehearsalEntry').hidden = true;
        }
    };
})();
