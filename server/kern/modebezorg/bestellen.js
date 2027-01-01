/* Modebezorg (deelmodule van ./winkel.js): EEN BESTELLING OPZETTEN. Wat er vooraf klopt (adres,
   kosten, identiteit, het bevestigde bedrag), de rij zelf, en de weg waarbij het lid zelf kiest. */
'use strict';
const { idVanKey } = require('../../lib/lidsleutel');

module.exports = (ctx) => {
  const { db, save, accounts, id, nu, schoon, lijst, instelKijk, klantBeeld, afronden } = ctx;
  const { legVast, teller, OPEN } = ctx.betaling;

  function accountVerified(key) {
    const id = idVanKey(key);
    if (id == null) return false;
    try { const u = accounts.getUserById(id); return !!(u && u.verified === 'verified'); } catch (e) { return false; }
  }

  /* Het adres, de kosten en het bedrag dat het lid bevestigt. Een pakket per post kan niemand
     aan de deur controleren, dus boven de ID-grens van de winkel gaat alleen een koerier. */
  function toetsAanvraag(key, m, { waarde, wijze, kosten }, opts) {
    const k = kosten != null ? kosten : waarde >= m.gratisVanaf ? 0 : wijze === 'post' ? m.postKosten : m.kosten;
    const adres = schoon((opts && opts.adres) || '', 160);
    if (!adres) return { status: 400, error: 'Vul een bezorgadres in.' };
    const idVereist = waarde >= m.waardegrensId;
    if (idVereist && wijze === 'post') return { status: 409, error: 'Een bestelling vanaf € ' + m.waardegrensId + ' gaat niet per post, omdat iemand aan de deur uw identiteit controleert.' };
    if (idVereist && !accountVerified(key)) return { status: 403, error: 'Voor een bezorging boven € ' + m.waardegrensId + ' is een RTG-geverifieerd account nodig (ID aan de deur).' };
    // Het lid betaalt alleen een bedrag dat hij heeft gezien en bevestigd.
    return teller.toets(waarde + k, opts && opts.totaal) || { kosten: k, adres, idVereist };
  }
  function nieuweBezorging(s, key, codenaam, wat, opts) {
    const punt = v => (v != null && v !== '' ? Number(v) : NaN), lat = punt(opts && opts.lat), lng = punt(opts && opts.lng);
    const b = { ref: id('MODE'), supplierCode: s.code, supplierName: s.name, key, codenaam: codenaam || 'Lid', ...wat, koperPas: (opts && opts.pas) || null,
      loc: (Number.isFinite(lat) && Number.isFinite(lng)) ? { lat, lng } : null, status: OPEN, koerier: null, foto: null, idOk: false, at: nu(), stappen: [], gps: null };
    lijst().unshift(b);
    db.data.modeBezorg = lijst().slice(0, 20000);
    save();
    return b;
  }
  /* ZELF GEKOZEN IN DE WINKEL. De verzendsleutel van het scherm maakt een tweede tik dezelfde
     bestelling. De voorraad gaat eraf op het moment dat het lid het bedrag bevestigt. */
  async function onlineAanvraag(s, key, codenaam, itemsIn, opts, wijze) {
    const sleutel = schoon(opts.sleutel, 100), vraag = JSON.stringify([wijze, itemsIn.map(i => [String(i && i.vsku), Number((i && i.aantal) || 1)])]);
    const eerder = sleutel && lijst().find(b => b.key === key && b.sleutel === sleutel && b.supplierCode === s.code);
    if (eerder) {
      if (eerder.vraag !== vraag) return { status: 409, error: 'Deze verzendsleutel hoort bij een andere bestelling.' };
      if (eerder.status === 'geannuleerd') return { status: 409, error: 'Deze bestelling loopt niet meer. Begin opnieuw.' };
      if (eerder.status === OPEN) return teller.toets(eerder.waarde + eerder.kosten, opts.totaal) || afronden(eerder);
      return { status: 200, ok: true, herhaald: true, bezorging: klantBeeld(eerder) };
    }
    const k = ctx.voorraad.kiesOnline(s, itemsIn);
    if (k.error) return k;
    const waarde = Math.round(k.regels.reduce((n, r) => n + Math.round(r.prijs * 100) * r.aantal, 0)) / 100;
    const t = toetsAanvraag(key, instelKijk(s), { waarde, wijze }, opts);
    if (t.error) return t;
    const b = nieuweBezorging(s, key, codenaam, { items: k.regels, waarde, kosten: t.kosten, adres: t.adres, idVereist: t.idVereist, wijze, online: true, vraag, ...(sleutel ? { sleutel } : {}) }, opts);
    ctx.voorraad.legOnline(s, { key, codenaam: b.codenaam, ref: b.ref, regels: k.regels });
    save();
    return afronden(await legVast(b.ref));
  }

  return { accountVerified, toetsAanvraag, nieuweBezorging, onlineAanvraag };
};
