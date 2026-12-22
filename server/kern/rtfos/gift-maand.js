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
   3. GEEN PERIODIEKE GIFT, dus geen aftrek beloven die de ANBI-stand niet draagt.
   4. DE TRANSACTIEKOSTEN GAAN ERAF, en dat staat er (./gift-maand-zinnen.js). */
'use strict';
const regels = require('../machtiging');
const { tekst, fiscaal, gevolgen, letOp } = require('./gift-maand-zinnen');

const MIN_CENTEN = 1000;
/* Zoveel maanden kan een pastermijn dekken; die gaan in een boeking. */
const MEESTE_MAANDEN = 12;
const HUIS = 'De RTFoundation';

module.exports = (ctx, { standVan, betalen }) => {
  const { nu, rid, schoon, S, audit, euro, save, naarCenten, stadVan } = ctx;
  const NIET = regels.nietGeind(HUIS);

  const A = () => {
    const s = S();
    if (!Array.isArray(s.maandgiften)) s.maandgiften = [];
    return s.maandgiften;
  };
  const maxCenten = () => Math.floor(betalen.maxCenten() / MEESTE_MAANDEN / 100) * 100;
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

  // elke termijn loopt als losse gift; die vorm moet open
  const isOpen = g => g.stand === 'open' && (g.vormen || []).includes('eenmalig');

  /* Mag dit bedrag naar deze stad? Voor de voorproef en voor het vastleggen. */
  function eis(b) {
    if (!isOpen(standVan()))
      return { status: 409, error: 'RTG neemt op dit moment geen maandgiften aan.' };
    const centen = naarCenten(b.euro);
    if (!centen || centen < MIN_CENTEN)
      return { status: 400, error: 'Een maandgift is ten minste ' + tekst(MIN_CENTEN) + ' per maand.' };
    if (centen > maxCenten())
      return { status: 400, error: 'Een maandgift is ten hoogste ' + tekst(maxCenten()) + ' per maand. Wil je meer geven, doe dan een losse gift.' };
    const stad = stadVan(b.stad);
    if (!stad || stad.status !== 'actief')
      return { status: 400, error: 'Kies de stad van je lokale foundation; alleen een stad die open is kan een gift ontvangen.' };
    return { ok: true, centen, stad };
  }

  /* LEZEN. Met een bedrag en stad erbij ook de voorproef; niets wordt vastgelegd. */
  function mijn(codenaam, b, { accountId } = {}) {
    b = b || {};
    const ik = schoon(codenaam, 40);
    if (!ik) return { status: 401, error: 'Hiervoor is een eigen RTG-account nodig.' };
    const a = lopend(ik), lid = heeftPas(accountId), weg = lid ? 'pas' : 'machtiging';
    let voorproef = null;
    if (b.euro !== undefined) {
      const e = eis(b);
      if (!e.ok) return e;
      voorproef = { euro: euro(e.centen), stad: e.stad.naam, vervangt: !!a,
        zegt: gevolgen(weg, e.centen, e.stad.naam, NIET, volgende(accountId)).concat(fiscaal(standVan())) };
    }
    return Object.assign({ ok: true, maandgift: beeld(a), weg, letOp: letOp(a, lid), voorproef,
      steden: (S().steden || []).filter(s => s.status === 'actief').map(s => ({ id: s.id, naam: s.naam })),
      open: isOpen(standVan()), minimum: euro(MIN_CENTEN),
      maximum: Number.isFinite(maxCenten()) ? euro(maxCenten()) : null, zegt: fiscaal(standVan()) }, a && a.weg === 'machtiging' ? NIET : {});
  }

  /* Lid is wie een lopende, getekende pas heeft -- niet wat de sessie of het
     verzoek zegt. `accountId` komt van de route, uit de sessie. */
  const heeftPas = id => typeof ctx.lopendePas === 'function' && ctx.lopendePas(id) === true;
  const volgende = id => (typeof ctx.volgendePas === 'function' ? ctx.volgendePas(id) : null);

  /* De herhaalsleutel staat OP de afspraak en niet in een aparte bewaarlaag: die
     zou de naam op de rekening kopieren, en die kopie overleeft vergeet(). */
  const eerder = (ik, veld, sleutel) => (sleutel && A().find(a => a.codenaam === ik && a[veld] === sleutel)) || null;

  function zet(codenaam, b, { accountId, idemSleutel } = {}) {
    b = b || {};
    const ik = schoon(codenaam, 40);
    if (!ik) return { status: 401, error: 'Hiervoor is een eigen RTG-account nodig.' };
    const al = eerder(ik, 'idem', idemSleutel);
    if (al) {
      if (al.centen !== naarCenten(b.euro) || al.stad !== b.stad)
        return { status: 409, error: 'Deze herhaalsleutel hoort bij een andere maandgift.' };
      return Object.assign({ ok: true, herhaald: true, maandgift: beeld(al), vervangen: null },
        al.weg === 'machtiging' ? NIET : {}, { zegt: [al.actief ? 'Deze maandgift stond al vast.' : 'Deze maandgift loopt niet meer.'] });
    }
    const e = eis(b);
    if (!e.ok) return e;
    const { centen, stad } = e;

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
      actief: true, at: nu(), termijnen: [], machtiging, idem: idemSleutel || null };
    A().push(a);
    audit('gever', 'maandgift.gezet', a.id, tekst(centen) + ' per maand, ' + weg + ', ' + stad.naam);
    save();

    const zegt = (machtiging ? ['Getekend onder kenmerk ' + machtiging.kenmerk + '. Daarmee herken je een afschrijving op je rekening.'] : [])
      .concat(gevolgen(weg, centen, stad.naam, NIET, volgende(accountId)));
    return Object.assign({ ok: true, maandgift: beeld(a), vervangen: oud ? oud.id : null },
      weg === 'machtiging' ? NIET : {}, { zegt: zegt.concat(fiscaal(standVan())) });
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
  function stop(codenaam, { idemSleutel } = {}) {
    const ik = schoon(codenaam, 40);
    if (!ik) return { status: 401, error: 'Hiervoor is een eigen RTG-account nodig.' };
    /* Eerst de herhaling: een late tweede keer stopt nooit een nieuwere afspraak. */
    const al = eerder(ik, 'stopIdem', idemSleutel);
    if (al) return { ok: true, herhaald: true, maandgift: beeld(al), zegt: ['Deze maandgift was al gestopt.'] };
    const a = lopend(ik);
    if (!a) return { status: 404, error: 'Je hebt geen lopende maandgift.' };
    stopIntern(a, ik);
    a.stopIdem = idemSleutel || null;
    audit('gever', 'maandgift.gestopt', a.id, tekst(a.centen));
    save();
    return { ok: true, maandgift: beeld(a),
      zegt: ['Je maandgift is gestopt. Vanaf nu gaat er niets meer naar de RTFoundation in ' + a.stadNaam + '.'] };
  }

  /* Wie zijn account laat wissen (../vergeten.js): de afspraak stopt en de naam
     op de rekening gaat eruit. De rij blijft, want het kenmerk telt door. */
  function vergeet(codenaam) {
    const eigen = A().filter(a => codenaam && a.codenaam === codenaam);
    for (const a of eigen) {
      if (a.actief) stopIntern(a, 'gewist');
      a.codenaam = null;
      if (a.gestoptDoor === codenaam) a.gestoptDoor = 'gever';
      if (a.machtiging) {
        Object.assign(a.machtiging, { houder: null, ibanEinde: null });
        if (a.machtiging.ingetrokkenDoor === codenaam) a.machtiging.ingetrokkenDoor = 'gever';
      }
    }
    if (eigen.length) save();
    return { gewist: eigen.length };
  }

  const { naPasbetaling } = require('./gift-maand-termijn')(ctx, { lijst: A, lopend, bevestigVan: betalen.bevestig });

  /* De aankondiging bij een machtiging: KLAARGEZET, niet verstuurd. */
  function maandAankondiging(codenaam) {
    const a = lopend(schoon(codenaam, 40));
    if (!a || a.weg !== 'machtiging') return { ok: true, machtiging: null };
    return Object.assign({ ok: true, kenmerk: a.machtiging.kenmerk, dagenVooraf: regels.AANKONDIGING_DAGEN,
      tekst: 'Over ' + regels.AANKONDIGING_DAGEN + ' dagen zou ' + tekst(a.centen) + ' worden afgeschreven onder kenmerk ' +
        a.machtiging.kenmerk + ', van de rekening die eindigt op ' + a.machtiging.ibanEinde + '.' }, NIET);
  }

  return { mijn, zet, stop, naPasbetaling, vergeet, maandAankondiging, MIN_CENTEN };
};
