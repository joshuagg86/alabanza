// SELAH Music v2: canonical song content, independent performance order.
// Stable IDs are supplied by the editor and must survive edits and migration.
export function validateSong(song) {
  if (!song || song.schemaVersion !== 2 || !Array.isArray(song.sections) || !Array.isArray(song.order)) throw new Error('Formato de canción inválido');
  const ids = new Set(), lines = new Set(), occurrences = new Set();
  for (const section of song.sections) {
    if (!section.id || ids.has(section.id) || typeof section.label !== 'string' || !Array.isArray(section.lines)) throw new Error('Sección inválida');
    ids.add(section.id);
    for (const line of section.lines) {
      if (!line.id || lines.has(line.id) || typeof line.chordPro !== 'string') throw new Error('Línea inválida');
      lines.add(line.id);
    }
  }
  for (const item of song.order) {
    if (!item.id || occurrences.has(item.id) || !ids.has(item.sectionId)) throw new Error('Orden inválido');
    occurrences.add(item.id);
  }
  return song;
}
export function readingView(song, { layout = 'full', showChords = true, instrument = {}, personal = {} } = {}) {
  validateSong(song);
  if (!['full','compact'].includes(layout)) throw new Error('Vista inválida');
  const sections = new Map(song.sections.map(s => [s.id, s]));
  const seen = new Set();
  const order = song.order.filter(item => {
    if (layout === 'full') return true;
    if (seen.has(item.sectionId)) return false;
    seen.add(item.sectionId); return true;
  });
  return order.map(item => {
    const section = sections.get(item.sectionId);
    return { id:item.id, sectionId:section.id, label:section.label, lines:section.lines.map(line => {
      // Overrides target chord slots, not the lyric. null removes a chord.
      const base = line.chordPro;
      let slot = 0;
      const chordPro = base.replace(/\[([^\]\n]+)\]/g, (_, chord) => {
        const key = line.id + ':' + slot++;
        const has = (map) => Object.prototype.hasOwnProperty.call(map,key);
        const value = has(personal) ? personal[key] : has(instrument) ? instrument[key] : chord;
        if (!showChords || value === null) return '';
        if (typeof value !== 'string' || !value.trim() || /[\[\]\n\r]/.test(value)) throw new Error('Acorde inválido');
        return '[' + value + ']';
      });
      return {id:line.id,chordPro};
    })};
  });
}
export const DEFAULT_INSTRUMENTS = Object.freeze([
  {id:'guitarra',label:'Guitarra',layout:'compact',showChords:true},
  {id:'teclado',label:'Teclado',layout:'compact',showChords:true},
  {id:'bajo',label:'Bajo',layout:'compact',showChords:true},
  {id:'voz',label:'Voz',layout:'full',showChords:false},
  {id:'bateria',label:'Batería',layout:'full',showChords:false}
].map(Object.freeze));
export function can(membership, action) {
  if (membership?.status !== 'active') return false;
  const role = membership.role;
  if (!['owner','editor','musician'].includes(role)) return false;
  if (['read','rehearse','personalize'].includes(action)) return true;
  if (['createSong','editSong','deleteSong','manageServices','manageInstruments'].includes(action)) return role === 'owner' || role === 'editor';
  if (['invite','assignRoles','manageSubscription'].includes(action)) return role === 'owner';
  return false;
}
