/* Marktplaats, deelbestand "bron": een gemelde advertentie in de wachtrij die het kantoor al
   heeft (../moderatie-media.js).

   Drie meldingen verborgen een advertentie "tot een mens ernaar kijkt" (./openbaar.js), en
   geen scherm toonde hem. De redenen werden bewaard en door niemand gelezen. Nu beslist een
   medewerker op naam, hoort de verkoper het, en kan hij een keer bezwaar maken.

   De verkoper is een lid, een zaak of een gezin. Een gezin heeft geen eigen meldingenlijst;
   het bericht gaat naar het account waar het gezin aan hangt (`gezinKey`). Een zaak krijgt
   het in haar eigen signalen. */
'use strict';
const { advertentieOpenbaar } = require('./openbaar');
const SCHERM = '/apps/foundation/markt.html';

module.exports = ({ kijk, vind, pk, notify, notifySupplier, gezinKey }) => {
  const sleutel = p => (!p ? null : p.soort === 'lid' ? p.id : p.soort === 'rtf' ? gezinKey(String(p.id).split(':')[0]) : null);
  function zeg(ad, title, body) {
    try {
      if (ad.verkoper.soort === 'zaak') { if (notifySupplier) notifySupplier(ad.verkoper.id, { kind: 'markt', text: title + '. ' + body }); return; }
      const k = sleutel(ad.verkoper);
      if (k && notify) notify(k, { icon: 'schild', title, body, link: SCHERM });
    } catch (e) { /* een bericht dat niet aankomt, draait het besluit niet terug */ }
  }
  const bij = new WeakMap();
  const bron = { naam: 'de Marktplaats', scherm: SCHERM,
    rijen: () => kijk().ads.flatMap(ad => (ad.meldRedenen || []).filter(m => m.van).map(m => { bij.set(m, ad.id); return m; })),
    idVan: m => bij.get(m) || '',
    item: id => { const ad = vind(id); return ad ? { key: sleutel(ad.verkoper), codenaam: ad.verkoper.naam,
      tekst: ad.titel + ': ' + ad.beschrijving, verborgen: !advertentieOpenbaar(ad) } : null; },
    haal: id => { const ad = vind(id); ad.verwijderd = true; if (ad.verkoper.soort === 'zaak') zeg(ad, 'Uw advertentie is weggehaald', '"' + ad.titel + '" is na een melding weggehaald. Vraag de Ledenbalie waarom.'); return { id }; },
    zet: weg => { const ad = kijk().ads.find(x => x.id === weg.id); if (!ad) return false; ad.verwijderd = false; ad.beoordeeld = true; return true; },
    wis: weg => { const ad = kijk().ads.find(x => x.id === weg.id); if (ad) Object.assign(ad, { beschrijving: '', fotos: [] }); },
    melderKey: m => { const [soort, ...id] = String(m.van).split('|'); return sleutel({ soort, id: id.join('|') }); },
    klaar: m => { const ad = vind(bij.get(m));
      if (!ad || m.besluit !== 'terugzetten') return;
      const was = !advertentieOpenbaar(ad); ad.beoordeeld = true;
      if (was) zeg(ad, 'Uw advertentie staat er weer', 'Een medewerker heeft "' + ad.titel + '" bekeken en teruggezet.'); } };
  return { bron, verborgen: ad => zeg(ad, 'Uw advertentie staat even niet in de lijst', 'Er zijn meldingen over "' + ad.titel + '". Een medewerker kijkt ernaar en u hoort de uitkomst.') };
};
