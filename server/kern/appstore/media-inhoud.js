/* Eigen appfoto’s: iedere bestandsstap heeft eerst een bevestigde verwijzing.
   De huidige rechten worden ook na scan, opslag en lezen opnieuw berekend. */
'use strict';
const GRENS = Object.freeze({ bytes: 4 * 1024 * 1024, perLid: 5, perApp: 20, ontvangsten: 1000 });
const fout = (error, status = 400) => ({ status, error });
const nee = () => fout('Deze media is niet beschikbaar.', 404);
function maakAppMedia({ kern, media, antivirus, toegang, bewerkCollectie, store }) {
  const { app, nu, samen } = kern, actief = new Set();
  const opslag = require('./media-opslag').maakMediaOpslag(kern, bewerkCollectie, store);
  const { bewerk, markeer, fotoRijen: staat } = opslag;
  const vind = (sleutel, id) => app(sleutel) && staat(app(sleutel)).find(m => m.id === id);
  const toon = m => ({ id: m.id, alt: m.alt, mime: m.mime, bytes: m.bytes, width: m.width, height: m.height, stand: m.stand, op: m.op, fout: m.fout || null });
  function mag(key, sleutel) {
    const r = toegang(key, sleutel);
    return key && r?.ok && r.machtigingen.includes('media.eigen') ? null : fout('Open de app met de machtiging voor eigen foto’s.', 403);
  }
  const binding = (key, sleutel) => opslag.binding(kern.S(), key, sleutel);
  function mijn(key, sleutel) { return { status: 200, media: key && app(sleutel) ? staat(app(sleutel)).filter(m => m.key === key).map(toon) : [] }; }
  async function ruimOp(sleutel, id) {
    if (actief.has(id)) return;
    actief.add(id);
    try {
      const m = await bewerk(sleutel, ({ rijen }) => rijen.find(m => m.id === id));
      if (!m || !['wissen', 'gewist'].includes(m.stand)) return;
      try {
        if (m.ref) await media.wisPrive(m.ref);
        await bewerk(sleutel, ({ rijen }) => { const vers = rijen.find(m => m.id === id);
          if (vers && ['wissen', 'gewist'].includes(vers.stand)) Object.assign(vers, { stand: 'gewist', fout: null, laatsteWispoging: nu() }); });
      } catch (e) {
        await bewerk(sleutel, ({ rijen }) => { const vers = rijen.find(m => m.id === id);
          if (vers) Object.assign(vers, { stand: 'wissen', fout: 'Wissen wordt opnieuw geprobeerd; de media is niet meer leesbaar.', laatsteWispoging: nu() }); });
      }
    } finally { actief.delete(id); }
  }
  const kies = require('./media-upload').maakMediaUpload({ media, antivirus, opslag, mag, binding, actief, toon, nee, fout, nu, GRENS, ruimOp });
  function bijlagen(key, sleutel, ids = []) {
    if (!Array.isArray(ids) || ids.length > 1 || ids.some(id => typeof id !== 'string')) return fout('Een bijdrage kan één eigen foto bevatten.');
    const rijen = ids.map(id => vind(sleutel, id));
    if (ids.length && (mag(key, sleutel) || rijen.some(m => !m || m.key !== key || m.stand !== 'klaar'))) return nee();
    return { status: 200, media: rijen.map(toon) };
  }
  function leesbaar(key, sleutel, m, eigenUitgang, beheer) {
    if (!key || !m || m.stand !== 'klaar') return false;
    if (eigenUitgang) return m.key === key;
    if (beheer) return samen.beheer(beheer, sleutel).bijdragen?.some(b => b.stand !== 'gewist' && b.media?.some(x => x.id === m.id));
    if (mag(key, sleutel)) return false;
    if (m.key === key) return true;
    return samen.mediaZichtbaar(key, sleutel, m.id);
  }
  async function lees(key, sleutel, id, eigenUitgang = false, beheer = null) {
    const m = vind(sleutel, id);
    if (!leesbaar(key, sleutel, m, eigenUitgang, beheer)) return nee();
    try {
      const bytes = await media.leesBuf(m.ref), vers = vind(sleutel, id);
      if (!bytes || !leesbaar(key, sleutel, vers, eigenUitgang, beheer)) return nee();
      return { status: 200, media: toon(vers), dataUrl: 'data:' + m.mime + ';base64,' + bytes.toString('base64') };
    } catch (e) { return fout('De foto kan nu niet worden gelezen. Probeer het later opnieuw.', 503); }
  }
  function beschrijf(sleutel, ids) { return (ids || []).map(id => vind(sleutel, id)).filter(Boolean).map(toon); }
  async function wis(key, sleutel, id) {
    if (!key || !app(sleutel)) return nee();
    try {
      const r = await bewerk(sleutel, ({ a, rijen }) => { const m = rijen.find(m => m.id === id);
        if (!key || !m || m.key !== key) return nee(); markeer(m); samen.staat(a).volgnummer++; return null; });
      if (r) return r;
      await ruimOp(sleutel, id); return { status: 200, media: toon(vind(sleutel, id)) };
    } catch (e) { return fout('De wisopdracht is nog niet bevestigd. Controleer de stand en probeer opnieuw.', 503); }
  }
  async function wisLid(key, sleutel) {
    if (!app(sleutel) || !staat(app(sleutel)).some(m => m.key === key)) return null;
    try { await bewerk(sleutel, ({ a, rijen }) => { rijen.filter(m => m.key === key).forEach(markeer); samen.staat(a).volgnummer++; }); return null; }
    catch (e) { return fout('Het wissen van je foto’s is nog niet bevestigd. Probeer opnieuw.', 503); }
  }
  const herstel = require('./media-herstel').maakMediaHerstel({ kern, opslag, actief, ruimOp });
  const timer = media && opslag.gereed ? setInterval(() => herstel().catch(() => {}), 30000) : null;
  timer?.unref();
  return { kies, lees, mijn, wis, wisLid, bijlagen, beschrijf, herstel, stop: () => clearInterval(timer), GRENS };
}
module.exports = { maakAppMedia, GRENS };
