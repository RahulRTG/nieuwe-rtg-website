/* Foundation OS, deel "gift-maand": de vrijwillige maandgift aan de lokale
   foundation (PRIJZEN.md par. 10.3 en 10.5, besluit van 22 december 2026).
   TWEE WEGEN; DE WEG VOLGT UIT WIE HET IS, NIET UIT EEN KEUZE IN HET SCHERM:
   - LEDEN geven SAMEN MET HUN PAS. Is een pastermijn bevestigd betaald, dan gaat
     de gift uit het RTG Pay-saldo naar de wallet van de stichting, langs
     ./gift-betalen.js. Er komt geen betaalweg bij: dit bestand roept de
     betaallaag nergens zelf aan. Een jaarpas geeft twaalf maanden in een keer.
   - NIET-LEDEN tekenen een machtiging voor een maandelijkse incasso
     (../machtiging.js). Er wordt NIETS geind: er is geen incasso-rail en nog
     geen incassocontract, en elk antwoord zegt dat met `geindNu: false`.
   VIER GRENDELS:
   1. EEN AFSPRAAK PER MENS. Een nieuwe vervangt de oude, met de machtiging erbij;
      twee lopende maandgiften is hoe iemand twee keer betaalt.
   2. OVERSLAAN IS GEEN SCHULD. Staat er bij een pasbetaling niet genoeg op het
      saldo, dan vervalt die maand met de reden erbij. Er wordt niets ingehaald.
   3. EEN MAANDGIFT IS GEEN PERIODIEKE GIFT. Geen aftrek beloven die de
      ANBI-stand niet draagt; wie aftrek wil, krijgt het vijfjaarsplan aangewezen.
   4. DE TRANSACTIEKOSTEN GAAN ERAF, en dat staat er (GIFT.md besluit 1). */
'use strict';
const regels = require('../machtiging');
const { anbiZin } = require('./gift-vormen');

const MIN_CENTEN = 1000;
const HUIS = 'De RTFoundation';

module.exports = (ctx, { standVan, bevestigVan }) => {
  const { nu, rid, schoon, S, audit, euro, save, naarCenten, stadVan } = ctx;
  const NIET = regels.nietGeind(HUIS);
  const tekst = c => '\u20ac ' + (Math.round(c) / 100).toFixed(2).replace('.', ',');

  const A = () => {
    const s = S();
    if (!Array.isArray(s.maandgiften)) s.maandgiften = [];
    return s.maandgiften;
  };
  const lopend = ik => A().find(a => a.codenaam === ik && a.actief) || null;

  function beeld(a) {
    if (!a) return null;
    return { id: a.id, euro: euro(a.centen), stad: a.stadNaam, weg: a.weg, actief: !!a.actief,
      at: a.at, gestoptAt: a.gestoptAt || null,
      termijnen: (a.termijnen || []).slice(-12).map(t => ({ at: t.at, euro: euro(t.centen),
        status: t.status, reden: t.reden || null })),
      machtiging: a.machtiging ? Object.assign(regels.publiek(a.machtiging), {
        stornoWeken: regels.STORNO_WEKEN, aankondigingDagen: regels.AANKONDIGING_DAGEN }) : null };
  }

  function fiscaal() {
    const g = standVan();
    return [anbiZin(g.anbi, g.rsin, 'los'),
      'Een maandgift is een gewone gift en geen periodieke gift. Aftrek zonder drempel kan alleen met een vastgelegde overeenkomst van ten minste vijf jaar; die kun je als plan voorstellen.',
      'De transactiekosten gaan van de gift af, dus er komt iets minder dan het volle bedrag aan.'];
  }

  function mijn(codenaam) {
    const ik = schoon(codenaam, 40);
    if (!ik) return { status: 401, error: 'Hiervoor is een eigen RTG-account nodig.' };
    const a = lopend(ik);
    return Object.assign({ ok: true, maandgift: beeld(a), minimum: euro(MIN_CENTEN), zegt: fiscaal() },
      a && a.weg === 'machtiging' ? NIET : {});
  }

  /* Lid is wie een lopende, getekende pas heeft -- niet wat de sessie of het
     verzoek zegt. `accountId` komt van de route, uit de sessie. */
  const heeftPas = id => Number.isSafeInteger(id) && ((ctx.db && ctx.db.data && ctx.db.data.contracten) || [])
    .some(c => c.accountId === id && c.automatischAbonnement && ['ACTIEF', 'OPZEGGEND'].includes(c.status));

  function zet(codenaam, b, { accountId } = {}) {
    b = b || {};
    const ik = schoon(codenaam, 40);
    if (!ik) return { status: 401, error: 'Hiervoor is een eigen RTG-account nodig.' };
    if (standVan().stand !== 'open') return { status: 409, error: 'RTG neemt op dit moment geen giften aan.' };
    const centen = naarCenten(b.euro);
    if (!centen || centen < MIN_CENTEN)
      return { status: 400, error: 'Een maandgift is ten minste ' + tekst(MIN_CENTEN) + ' per maand.' };
    const stad = stadVan(b.stad);
    if (!stad || stad.status !== 'actief')
      return { status: 400, error: 'Kies de stad van je lokale foundation; alleen een stad die open is kan een gift ontvangen.' };

    const weg = heeftPas(accountId) ? 'pas' : 'machtiging';
    let machtiging = null;
    if (weg === 'machtiging') {
      const k = regels.keur(b, { frequenties: ['maandelijks'], frequentie: 'maandelijks' });
      if (!k.ok) return { status: k.status, error: k.error };
      if (k.velden.maxCenten < centen)
        return { status: 400, error: 'Het maximum (' + tekst(k.velden.maxCenten) + ') ligt onder je maandbedrag (' +
          tekst(centen) + '). Dan zou elke incasso weigeren.' };
      machtiging = Object.assign({ id: rid(), kenmerk: 'RTF-M-' + String(A().length + 1).padStart(5, '0'),
        actief: true }, k.velden);
      if (!machtiging.getekendOp) machtiging.getekendOp = nu().slice(0, 10);
    }

    /* GRENDEL 1. */
    const oud = lopend(ik);
    if (oud) stopIntern(oud, 'vervangen');
    const a = { id: rid(), codenaam: ik, centen, stad: stad.id, stadNaam: stad.naam, weg,
      actief: true, at: nu(), termijnen: [], machtiging };
    A().push(a);
    audit(ik, 'maandgift.gezet', a.id, tekst(centen) + ' per maand, ' + weg + ', ' + stad.naam);
    save();

    const zegt = weg === 'pas'
      ? ['Elke keer dat je pas is betaald, gaat er ' + tekst(centen) + ' per maand uit je RTG Pay-saldo naar de RTFoundation in ' + stad.naam + '.',
        'Betaal je je pas per jaar, dan gaat de gift van twaalf maanden in een keer.',
        'Staat er niet genoeg op je saldo, dan slaan we die maand over en zeggen we dat. We halen niets later in.']
      : ['Getekend onder kenmerk ' + machtiging.kenmerk + '. Daarmee herken je een afschrijving op je rekening.',
        'Je krijgt elke termijn ' + regels.AANKONDIGING_DAGEN + ' dagen van tevoren bericht met het bedrag en de datum.',
        'Een afschrijving kun je tot ' + regels.STORNO_WEKEN + ' weken terug laten boeken via je bank, zonder opgaaf van reden.',
        'Er wordt nu niets afgeschreven: ' + NIET.uitleg];
    return Object.assign({ ok: true, maandgift: beeld(a), vervangen: oud ? oud.id : null },
      weg === 'machtiging' ? NIET : {}, { zegt: zegt.concat(fiscaal()) });
  }

  function stopIntern(a, door) {
    a.actief = false;
    a.gestoptAt = nu();
    a.gestoptDoor = door;
    if (a.machtiging && a.machtiging.actief) {
      a.machtiging.actief = false;
      a.machtiging.ingetrokkenAt = a.gestoptAt;
      a.machtiging.ingetrokkenDoor = door;
    }
  }

  /* Stoppen kan altijd, zonder reden en per direct (regel 5 van ../machtiging.js). */
  function stop(codenaam) {
    const ik = schoon(codenaam, 40);
    if (!ik) return { status: 401, error: 'Hiervoor is een eigen RTG-account nodig.' };
    const a = lopend(ik);
    if (!a) return { status: 404, error: 'Je hebt geen lopende maandgift.' };
    stopIntern(a, ik);
    audit(ik, 'maandgift.gestopt', a.id, tekst(a.centen));
    save();
    return { ok: true, maandgift: beeld(a),
      zegt: ['Je maandgift is gestopt. Vanaf nu gaat er niets meer naar de RTFoundation in ' + a.stadNaam + '.'] };
  }

  /* Na een BEVESTIGDE pasbetaling (../maandgift-haak.js). Een keer per
     pastermijn: de boekingssleutel volgt uit contract plus termijn, dus een
     herhaalde afwikkeling geeft niet twee keer. Gooit nooit. */
  async function naPasbetaling(codenaam, { contractId, termijn, maanden } = {}) {
    const ik = schoon(codenaam, 40);
    const a = ik && lopend(ik);
    if (!a || a.weg !== 'pas') return { ok: true, geen: true };
    const sleutel = schoon(contractId, 60) + ':' + Number(termijn);
    const eerder = a.termijnen.find(t => t.sleutel === sleutel);
    if (eerder && eerder.status === 'gegeven') return { ok: true, herhaald: true };
    const keer = maanden === 12 ? 12 : 1;
    const centen = a.centen * keer;
    let r;
    try {
      r = await bevestigVan({ codenaam: ik, euro: centen / 100, vorm: 'eenmalig', stad: a.stad,
        idem: 'maandgift-' + a.id + '-' + sleutel }, { maandgift: true });
    } catch (e) { r = { error: String((e && e.message) || e) }; }
    const rij = { sleutel, at: nu(), centen, status: r && r.ok ? 'gegeven' : 'overgeslagen',
      bron: (r && r.bron) || null, reden: r && r.ok ? null : String((r && r.error) || 'onbekend').slice(0, 200) };
    if (eerder) Object.assign(eerder, rij); else a.termijnen.push(rij);
    audit(ik, 'maandgift.' + rij.status, a.id, tekst(centen) + (rij.reden ? ' -- ' + rij.reden : ''));
    save();
    return { ok: rij.status === 'gegeven', status: rij.status, reden: rij.reden };
  }

  /* De aankondiging bij een machtiging: KLAARGEZET, niet verstuurd. */
  function aankondiging(codenaam) {
    const a = lopend(schoon(codenaam, 40));
    if (!a || a.weg !== 'machtiging') return { ok: true, machtiging: null };
    return Object.assign({ ok: true, kenmerk: a.machtiging.kenmerk, dagenVooraf: regels.AANKONDIGING_DAGEN,
      tekst: 'Over ' + regels.AANKONDIGING_DAGEN + ' dagen zou ' + tekst(a.centen) + ' worden afgeschreven onder kenmerk ' +
        a.machtiging.kenmerk + ', van de rekening die eindigt op ' + a.machtiging.ibanEinde + '.' }, NIET);
  }

  return { mijn, zet, stop, naPasbetaling, aankondiging, MIN_CENTEN };
};
