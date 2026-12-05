/* Synchronized decoded tracks, one clock and one scheduled transport. */
(function (global) {
    'use strict';
    class RehearsalEngine {
        constructor(context) {
            this.context = context || new (global.AudioContext || global.webkitAudioContext)();
            this.buffers = [];
            this.sources = [];
            this.transition117 = null; this.retired117 = [];
            this.channels = [];
            this.offset = 0;
            this.startedAt = 0;
            this.playing = false;
            this.master = this.context.createGain();
            this.master.gain.value = 0.85;
            this.master.connect(this.context.destination);
        }
        setBuffers(buffers) {
            if (![4, 6].includes(buffers.length) || !buffers[0]?.length || buffers.some(buffer =>
                buffer.length !== buffers[0].length || buffer.sampleRate !== buffers[0].sampleRate)) {
                throw new Error('Las pistas no tienen la misma duración. Vuelve a procesar el audio.');
            }
            this.pause();
            this.channels.forEach(channel => channel.disconnect());
            this.buffers = buffers;
            this.channels = buffers.map(() => {
                const gain = this.context.createGain();
                gain.connect(this.master);
                return gain;
            });
            this.offset = 0;
        }
        get duration() { return this.buffers[0]?.duration || 0; }
        get position() {
            this.commit117();
            return Math.min(this.duration, this.playing
                ? this.offset + Math.max(0, this.context.currentTime - this.startedAt) : this.offset);
        }
        async play() {
            await this.context.resume();
            if (this.playing || !this.buffers.length) return;
            if (this.offset >= this.duration) this.offset = 0;
            const when = this.context.currentTime + 0.06;
            this.sources = this.buffers.map((buffer, index) => {
                const source = this.context.createBufferSource();
                source.buffer = buffer;
                const g=this.context.createGain();source._fade117=g;source.connect(g).connect(this.channels[index]);
                source.start(when, this.offset);
                return source;
            });
            this.startedAt = when;
            this.playing = true;
        }
        pause() {
            this.commit117(); this.cancel117();
            this.offset = this.position;
            this.playing = false;
            this.sources.forEach(source => { try { source.stop(); } catch (_) {} source.disconnect(); source._fade117?.disconnect(); });
            this.sources = [];
        }
        commit117(){
            const q=this.transition117;if(!q||this.context.currentTime<q.when)return;
            this.transition117=null;this.sources=q.next;this.offset=q.target;this.startedAt=q.when;
        }
        cancel117(){
            const q=this.transition117;this.transition117=null;
            if(q)for(const n of q.next){try{n.stop()}catch{}n.disconnect()}
            for(const n of this.retired117){try{n.stop()}catch{}n.disconnect()}this.retired117=[];
        }
        schedule117(target,at,stems){
            this.commit117();if(!this.playing||this.transition117)throw Error('Transición no disponible');
            const ac=this.context,when=this.startedAt+at-this.offset;
            if(when<ac.currentTime+.012||target<0||target>=this.duration)throw Error('No hay margen para programar el salto');
            const old=this.sources.slice(), next=[], fades={drums:.012,bass:.025,guitar:.075,piano:.09,vocals:.035,other:.10};
            // Per-source gains preserve channel mute, solo and mixer settings.
            for(let i=0;i<this.buffers.length;i++){
                const d=fades[stems[i]]||.05, n=ac.createBufferSource(),g=ac.createGain();n.buffer=this.buffers[i];n.connect(g).connect(this.channels[i]);n._fade117=g;
                g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(1,when+d);n.start(when,target);next.push(n);
                const o=old[i];if(o){const og=o._fade117;if(!og)throw Error('Reinicia la reproducción');og.gain.cancelScheduledValues(when);og.gain.setValueAtTime(1,when);og.gain.linearRampToValueAtTime(0,when+d);o.stop(when+d);this.retired117.push(o);o.onended=()=>{o.disconnect();og.disconnect();this.retired117=this.retired117.filter(x=>x!==o)};}
            }
            this.transition117={when,target,next};return when;
        }
        async seek(position) {
            const wasPlaying = this.playing;
            this.pause();
            this.offset = Math.max(0, Math.min(this.duration, position));
            if (wasPlaying && this.offset < this.duration) await this.play();
        }
        setMasterVolume(percent) {
            const gain = this.master.gain, now = this.context.currentTime;
            const value = Math.max(0, Math.min(100, Number(percent))) / 100 * 0.85;
            gain.cancelScheduledValues(now);
            gain.setTargetAtTime(value, now, 0.025);
        }
        mix(settings) {
            const solo = settings.some(channel => channel.solo);
            settings.forEach((channel, index) => {
                const gain = this.channels[index]?.gain;
                if (!gain) return;
                const volume = channel.mute || (solo && !channel.solo) ? 0 : channel.volume / 100;
                gain.cancelScheduledValues(this.context.currentTime);
                gain.setTargetAtTime(volume, this.context.currentTime, 0.015);
            });
        }
        dispose() {
            this.pause();
            this.buffers = [];
            this.channels.forEach(channel => channel.disconnect());
            this.channels = [];
            this.master.disconnect();
            return this.context.close();
        }
    }
    global.RehearsalEngine = RehearsalEngine;
})(typeof window === 'undefined' ? globalThis : window);
