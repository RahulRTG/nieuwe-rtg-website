/* School: een geluids- of video-opname bij een opdracht keuren. Zuiver; hoort
   bij ./bijlage-regels.js.

   1. DE INHOUD BESLIST. Of er beeld in zit, zeggen de sporen in het bestand en
      niet wat de browser erbij schrijft.
   2. WAT ERAAN HANGT, GAAT ERUIT: titel, maker, plaats en bijlagen. Dat gebeurt
      op zijn plek, met lege bytes van dezelfde lengte, zodat de verwijzingen
      naar geluid en beeld blijven kloppen.
   3. WAT WE NIET HELEMAAL KUNNEN LEZEN, KOMT ER NIET IN. Een deel dat wij niet
      begrijpen, kunnen wij ook niet schoonmaken. */
'use strict';

const fout = () => { throw new Error('onleesbaar'); };

/* ---------- WebM (Chrome, Firefox) ---------- */
const DOOR = new Set([0x18538067, 0x1f43b675, 0x1549a966, 0x1654ae6b, 0xae]); // Segment, Cluster, Info, Tracks, TrackEntry
const LEEG = new Set([0x1254c367, 0x1941a469, 0x1043a770, 0x7ba9, 0x4461, 0x73a4, 0x536e, 0xec]); // Tags, Attachments, Chapters, Title, DateUTC, SegmentUID, Name, Void

function vint(buf, p, houdMerk) {
  if (p >= buf.length || !buf[p]) fout();
  const n = Math.clz32(buf[p]) - 23;
  if (p + n > buf.length) fout();
  let w = houdMerk ? buf[p] : buf[p] & (0xff >> n), open = (buf[p] & (0xff >> n)) === (0xff >> n);
  for (let i = 1; i < n; i++) { w = w * 256 + buf[p + i]; if (buf[p + i] !== 255) open = false; }
  return { w, n, open };
}

function webm(bron) {
  const buf = Buffer.from(bron), sporen = new Set();
  let p = 0, eerste = true;
  while (p < buf.length) {
    const id = vint(buf, p, true), maat = vint(buf, p + id.n, false), lijf = p + id.n + maat.n;
    if (eerste && id.w !== 0x1a45dfa3) fout();
    eerste = false;
    // de lengte mag alleen open blijven bij wat de browser al opnemend schrijft
    if (maat.open && id.w !== 0x18538067 && id.w !== 0x1f43b675) fout();
    if (!maat.open && lijf + maat.w > buf.length) fout();
    if (DOOR.has(id.w)) { p = lijf; continue; }
    const eind = lijf + maat.w;
    if (id.w === 0x83 && maat.w === 1) sporen.add({ 1: 'video', 2: 'audio' }[buf[lijf]] || 'anders');
    if (LEEG.has(id.w)) maakLeeg(buf, p, eind);
    p = eind;
  }
  return { buf, sporen };
}
/* Een Void-element van precies deze lengte. */
function maakLeeg(buf, van, tot) {
  const n = tot - van;
  buf.fill(0, van, tot);
  buf[van] = 0xec;
  if (n < 10) buf[van + 1] = 0x80 | (n - 2);
  else { buf[van + 1] = 0x01; buf.writeUIntBE(n - 9, van + 3, 6); }
}

/* ---------- MP4 (Safari, nieuwere Chrome) ---------- */
const KIST = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'mvex', 'moof', 'traf', 'edts', 'dinf']);
const MAG = new Set(['ftyp', 'styp', 'mdat', 'sidx', 'mfra', 'mvhd', 'tkhd', 'mdhd', 'hdlr', 'vmhd', 'smhd', 'dref',
  'stsd', 'stts', 'ctts', 'stsc', 'stsz', 'stz2', 'stco', 'co64', 'stss', 'sgpd', 'sbgp', 'elst', 'mehd', 'trex', 'mfhd', 'tfhd', 'tfdt', 'trun', 'cslg', 'sdtp', 'prft', 'tref']);

function mp4(bron) {
  const buf = Buffer.from(bron), sporen = new Set();
  const loop = (van, tot, diep) => {
    if (diep > 8) fout();
    for (let p = van; p < tot;) {
      if (p + 8 > tot) fout();
      let n = buf.readUInt32BE(p), kop = 8;
      const soort = buf.toString('latin1', p + 4, p + 8);
      if (n === 1) { if (p + 16 > tot || buf.readUInt32BE(p + 8)) fout(); n = buf.readUInt32BE(p + 12); kop = 16; }
      if (n === 0 && !diep) n = tot - p;
      if (n < kop || p + n > tot) fout();
      if (soort === 'hdlr') {
        if (n < 32) fout();
        const wat = buf.toString('latin1', p + 16, p + 20);
        sporen.add({ vide: 'video', soun: 'audio' }[wat] || 'anders');
        buf.fill(0, p + 32, p + n); // de naam van het spoor
      } else if (KIST.has(soort)) loop(p + kop, p + n, diep + 1);
      else if (!MAG.has(soort)) { buf.write('free', p + 4, 'latin1'); buf.fill(0, p + kop, p + n); } // udta, meta, uuid, vrije ruimte en wat wij niet kennen
      p += n;
    }
  };
  loop(0, buf.length, 0);
  return { buf, sporen };
}

const NIET = { error: 'Deze opname kunnen we niet lezen. Neem hem opnieuw op.' };
/* `mag` is 'geluid' of 'video'; bij video mag geluid alleen ook. */
function keurOpname(bron, mag) {
  if (bron.length < 16) return NIET;
  let r, vorm;
  try {
    if (bron.readUInt32BE(0) === 0x1a45dfa3) { vorm = 'webm'; r = webm(bron); }
    else if (bron.toString('latin1', 4, 8) === 'ftyp') { vorm = 'mp4'; r = mp4(bron); }
    else return NIET;
  } catch (e) { return NIET; }
  const beeld = r.sporen.has('video');
  if (r.sporen.has('anders') || !(beeld || r.sporen.has('audio'))) return NIET;
  if (beeld && mag !== 'video') return { error: 'Bij deze opdracht mag alleen geluid, geen beeld.' };
  return { bytes: r.buf, mime: (beeld ? 'video/' : 'audio/') + vorm, soort: beeld ? 'video' : 'geluid' };
}
const isOpname = (mime) => /^(audio|video)\//.test(String(mime || ''));
const OPNAMES = ['geluid', 'video'];

module.exports = { keurOpname, isOpname, OPNAMES };
