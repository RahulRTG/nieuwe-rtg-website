/* De uploadpoort: bevestigde reservering, scan, private bytes en ontvangst.
   Buiten de bestaande collectietransactie ontstaan geen onvindbare bestanden. */
'use strict';
const crypto = require('node:crypto');
const { decodeer } = require('../uploadquarantaine');
const { normaliseer } = require('../../media/beeld');
function maakMediaUpload({ media, antivirus, opslag, mag, binding, actief, toon, nee, fout, nu, GRENS, ruimOp }) {
  const { bewerk, markeer } = opslag;
  async function kies(key, sleutel, args = {}) {
    const weiger = mag(key, sleutel); if (weiger) return weiger;
    if (!opslag.gereed || !media?.schrijfPrive || !antivirus?.keurDataUrl) return fout('De bevestigende mediaopslag is niet aangesloten.', 503);
    if (typeof args.alt !== 'string' || !args.alt.trim() || args.alt.length > 240) return fout('Beschrijf de foto in 1 tot 240 tekens.');
    if (typeof args.verzoekId !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(args.verzoekId)) return fout('Geef een vaste verzoeksleutel.');
    if (typeof args.dataUrl !== 'string' || args.dataUrl.length > Math.ceil(GRENS.bytes / 3) * 4 + 50) return fout('Kies een PNG- of JPEG-foto van maximaal 4 MB.');
    let d;
    try { d = decodeer(args.dataUrl); } catch (e) { return fout('Dit is geen geldige foto.'); }
    if (!['image/png', 'image/jpeg'].includes(d.mime) || d.buf.length > GRENS.bytes) return fout('Kies een PNG- of JPEG-foto van maximaal 4 MB.');
    const digest = crypto.createHash('sha256').update(JSON.stringify([d.mime, d.buf.toString('base64'), args.alt.trim()])).digest('hex');
    const gebonden = binding(key, sleutel), id = crypto.randomBytes(12).toString('hex');
    if (!gebonden) return nee();
    if (actief.size >= 16) return fout('Er worden al te veel foto’s verwerkt.', 429);
    actief.add(id);
    let gereserveerd = false;
    try {
      const begin = await bewerk(sleutel, ({ s, rijen }) => {
        if (opslag.binding(s, key, sleutel) !== gebonden) return nee();
        const oud = rijen.find(m => m.key === key && m.verzoekId === args.verzoekId);
        if (oud) return oud.digest === digest ? { status: 200, media: toon(oud) } : fout('Deze verzoeksleutel hoort bij andere media.', 409);
        const levend = rijen.filter(m => m.stand !== 'gewist');
        if (rijen.length >= GRENS.ontvangsten) return fout('Deze app heeft de grens voor uploadontvangsten bereikt. Vraag RTG om beheer van de mediahistorie.', 429);
        if (levend.length >= GRENS.perApp || levend.filter(m => m.key === key).length >= GRENS.perLid) return fout('De mediaruimte is vol. Wis eerst eigen ongebruikte media.', 429);
        rijen.push({ id, key, verzoekId: args.verzoekId, digest, alt: args.alt.trim(), mime: d.mime, stand: 'controleren', op: nu(), ref: null });
        return null;
      });
      if (begin) return begin;
      gereserveerd = true;
      const scan = await antivirus.keurDataUrl(args.dataUrl, { domein: 'appstore', sleutel });
      if (!scan?.ok) throw new Error('Controle geweigerd.');
      const beeld = normaliseer(d.buf, d.mime), ref = media.reserveerPrive(beeld.mime);
      if (mag(key, sleutel)) throw new Error('Toegang veranderd.');
      await bewerk(sleutel, ({ s, rijen }) => { const m = rijen.find(m => m.id === id);
        if (!m || m.stand !== 'controleren' || opslag.binding(s, key, sleutel) !== gebonden) throw new Error('Toegang veranderd.');
        Object.assign(m, { ref, stand: 'bewaren' }); });
      // Pas NA de bevestigde collectietransactie mogen bytes buiten de DB ontstaan.
      await media.schrijfPrive(ref, beeld.bytes);
      if (mag(key, sleutel)) throw new Error('Toegang veranderd.');
      const resultaat = await bewerk(sleutel, ({ s, rijen }) => { const m = rijen.find(m => m.id === id);
        if (!m || m.stand !== 'bewaren' || opslag.binding(s, key, sleutel) !== gebonden) throw new Error('Toegang veranderd.');
        Object.assign(m, { stand: 'klaar', bytes: beeld.bytes.length, width: beeld.width, height: beeld.height }); return toon(m); });
      return { status: 200, media: resultaat };
    } catch (e) {
      if (gereserveerd) { try { await bewerk(sleutel, ({ rijen }) => { const m = rijen.find(m => m.id === id); if (m) markeer(m); }); } catch (x) {} }
      return fout('De foto is niet bevestigd: controle, formaat, opslag of toegang is veranderd. Controleer Mijn foto’s voordat je opnieuw kiest.', 503);
    } finally {
      actief.delete(id);
      if (gereserveerd) { try { await ruimOp(sleutel, id); } catch (e) {} }
    }
  }
  return kies;
}
module.exports = { maakMediaUpload };
