/* Foundation OS, deel "gift-maand-termijn": wat er na een BEVESTIGDE
   pasbetaling met de maandgift gebeurt (../maandgift-haak.js). Hoort bij
   ./gift-maand.js, dat de afspraak zelf bewaart.

   DRIE REGELS TEGEN DUBBEL GEVEN:
   1. EEN KEER PER PASTERMIJN. De sleutel volgt uit contract en termijn en NIET
      uit de afspraak: wie zijn bedrag wijzigt terwijl een betaling opnieuw wordt
      aangeboden, geeft anders twee keer voor dezelfde termijn.
   2. EEN KEER PER PERIODE. Twee lopende passen, of een overstap halverwege,
      maken van "per maand" niet twee keer per maand. Een gegeven termijn dekt
      zijn periode; van een jaartermijn gaan de al gedekte maanden af.
   3. NA HET WACHTEN OPNIEUW OPZOEKEN. Tijdens de boeking kan de afspraak zijn
      gewijzigd; het resultaat hoort bij de rij zoals hij dan is. */
'use strict';
const regels = require('../machtiging');
const { tekst } = require('./gift-maand-zinnen');

const DAG = 24 * 60 * 60 * 1000;

/* Hoeveel maanden van deze periode zijn al gegeven? Naar boven afgerond. */
function gedekteMaanden(van, tot) {
  const over = Date.parse(tot) - Date.parse(van);
  return over > 0 ? Math.ceil(over / (31 * DAG)) : 0;
}

module.exports = (ctx, { lijst, lopend, bevestigVan, niet }) => {
  const { nu, schoon, audit, save, stadVan } = ctx;

  /* Gooit nooit: de uitkomst staat bij de afspraak. */
  async function naPasbetaling(codenaam, { contractId, termijn, maanden, van, tot } = {}) {
    const ik = schoon(codenaam, 40);
    const a = ik && lopend(ik);
    if (!a || a.weg !== 'pas') return { ok: true, geen: true };
    const sleutel = schoon(contractId, 40) + ':' + Number(termijn);
    const alles = lijst().filter(x => x.codenaam === ik).flatMap(x => x.termijnen || []);
    const gegeven = alles.filter(t => t.status === 'gegeven');
    if (gegeven.some(t => t.sleutel === sleutel)) return { ok: true, herhaald: true };
    const gedektTot = gegeven.map(t => t.tot).filter(Boolean).sort().pop();
    const keer = (maanden === 12 ? 12 : 1) - (van && gedektTot ? gedekteMaanden(van, gedektTot) : 0);
    if (keer < 1) return { ok: true, geen: true, gedekt: true };

    const { id, stad, stadNaam } = a, centen = a.centen * keer;
    let r, fout = null;
    const plek = stadVan(stad);
    if (!plek || plek.status !== 'actief') r = { error: 'De stad van je maandgift neemt op dit moment geen giften aan.' };
    else try {
      r = await bevestigVan({ codenaam: ik, euro: centen / 100, vorm: 'eenmalig', stad,
        idem: 'maandgift-' + sleutel }, { maandgift: true });
    } catch (e) { fout = String((e && e.message) || e).slice(0, 200); r = { error: 'Er ging aan onze kant iets mis.' }; }

    const rij = { sleutel, at: nu(), centen, van: van || null, tot: tot || null,
      status: r && r.ok ? 'gegeven' : 'overgeslagen', bron: (r && r.bron) || null,
      reden: r && r.ok ? null : String((r && r.error) || 'onbekend').slice(0, 200) };
    const nuA = lijst().find(x => x.id === id) || a;
    const eerder = nuA.termijnen.find(t => t.sleutel === sleutel);
    if (eerder) Object.assign(eerder, rij); else nuA.termijnen.push(rij);
    audit('gever', 'maandgift.' + rij.status, id, tekst(centen) + (rij.reden ? ' -- ' + (fout || rij.reden) : ''));
    save();
    // `nieuw`: per termijn krijgt het lid een keer bericht (../maandgift-haak.js)
    return { ok: rij.status === 'gegeven', status: rij.status, reden: rij.reden,
      nieuw: !alles.some(t => t.sleutel === sleutel), bedrag: tekst(centen), stad: stadNaam };
  }

  /* De aankondiging bij een machtiging: KLAARGEZET, niet verstuurd. */
  function maandAankondiging(codenaam) {
    const a = lopend(schoon(codenaam, 40));
    if (!a || a.weg !== 'machtiging') return { ok: true, machtiging: null };
    return Object.assign({ ok: true, kenmerk: a.machtiging.kenmerk, dagenVooraf: regels.AANKONDIGING_DAGEN,
      tekst: 'Over ' + regels.AANKONDIGING_DAGEN + ' dagen zou ' + tekst(a.centen) + ' worden afgeschreven onder kenmerk ' +
        a.machtiging.kenmerk + ', van de rekening die eindigt op ' + a.machtiging.ibanEinde + '.' }, niet);
  }

  return { naPasbetaling, maandAankondiging };
};
