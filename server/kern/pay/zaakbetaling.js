/* Zaakbetaling boekt de driehoek lid/RTG/zaak. De bestaande duurzame
   idem-ontvangst bewaart ook het data-only afhandelplan van de lid-eigenaar.
   Een plan voert hier niets uit: lokale bevestiging gebeurt bij lidacties. */
'use strict';

module.exports = (ctx) => {
  const { schoon, rekLid, rekPartner, saldoVan, metIdem, boekAsync, betaalMetDekking, seintje,
    MIN_CENTEN, MAX_CENTEN, d } = ctx;

  const REK_HUIS = 'extern:treasury';

  /* `centen` is wat het LID betaalt, `bijlageCenten` wat RTG erbovenop legt.
     Allebei in centen, want de aanroepers rekenen in euro's en dat omrekenen
     hoort aan de rand te gebeuren -- niet hier, en niet twee keer.
     `bundelCenten` is het totaal als dit een van meer betalingen in hetzelfde
     verzoek is: dat wordt dan vooraf gedekt (./dekking.js). */
  async function betaalZaak({ codenaam, supplierCode, centen, bijlageCenten, bundelCenten, soort, oms, ref, idem }, { registreerBijdrage, afhandeling } = {}) {
    // Interne synchrone opslagregistratie van de aanroepende eigenaar, nooit
    // een veld uit het verzoek. De bestaande metIdem-bundel commit het geheel.
    if (registreerBijdrage !== undefined && typeof registreerBijdrage !== 'function')
      throw new TypeError('De bijdrage vereist een interne opslagregistratie.');
    if (afhandeling !== undefined && (typeof afhandeling !== 'string' || afhandeling.length > 200000))
      throw new TypeError('Het afhandelplan moet begrensde, vooraf berekende data zijn.');
    if (afhandeling !== undefined) JSON.parse(afhandeling);
    const lid = schoon(codenaam, 40);
    const zaak = schoon(supplierCode, 40);
    if (!lid) return { status: 400, error: 'Van wie komt de betaling?' };
    if (!zaak) return { status: 400, error: 'Aan welke zaak?' };
    const c = Math.round(Number(centen));
    const bij = Math.max(0, Math.round(Number(bijlageCenten) || 0));
    if (!Number.isFinite(c) || c < 0) return { status: 400, error: 'Dat bedrag kan niet.' };
    if (c === 0 && bij === 0 && afhandeling === undefined) return { ok: true, betaaldCenten: 0, bijgelegdCenten: 0, bijgeladen: 0 };
    /* HET PLAFOND PER BOEKING IS HIER EEN ECHTE GRENS, en hij verdient een
       eigen zin in plaats van "Dat bedrag kan niet" uit het grootboek. Een
       rekening boven de vijfduizend euro bestaat (een diner voor een groep, een
       charter), en dan hoort er te staan wat er aan de hand is in plaats van
       dat de knop het laat afweten. Dit is een bekende grens en geen bug: zie
       TOKEN.md. */
    if (c > MAX_CENTEN || bij > MAX_CENTEN)
      return { status: 400, code: 'boeking-te-groot',
        error: 'Dit bedrag is te groot voor RTG Pay (maximaal ' + Math.round(MAX_CENTEN / 100) + ' euro per betaling).' };

    return metIdem(idem ? 'zaakbetaling:' + lid + ':' + idem : null,
      'zaakbetaling|' + lid + '|' + zaak + '|' + c + '|' + bij, async () => {
        const naar = rekPartner(zaak);
        let bijgeladen = 0;
        let eerste = null;
        if (c > 0) {
          /* EEN knop: schiet het saldo tekort, dan laadt de wallet zelf bij en
             betaalt door -- exact zoals bij een Klompje of de kassa. */
          const { z, b } = await betaalMetDekking({ codenaam: lid, centen: c, bundelCenten, idem,
            boeking: { van: rekLid(lid), naar, centen: c, soort: soort || 'zaak', oms, ref } });
          if (z.error) return z;
          bijgeladen = z.bijgeladen || 0;
          eerste = b;
          if (eerste.error) return eerste;
        }
        if (bij > 0) {
          const tweede = await boekAsync({ van: REK_HUIS, naar, centen: bij, soort: soort || 'zaak',
            oms: (oms || 'Betaling') + ' (RTG legt bij)', ref });
          if (tweede.error) {
            /* Met de hand terug: er is geen transactie over twee boekingen
               heen. Lukt ook dat niet, dan is dat een storing die luid hoort te
               zijn -- de aanroeper krijgt de oorspronkelijke fout, en het
               grootboek houdt beide regels vast zodat het verschil vindbaar is. */
            if (eerste) await boekAsync({ van: naar, naar: rekLid(lid), centen: c, soort: 'terug',
              oms: 'Betaling teruggedraaid', ref });
            return tweede;
          }
        }
        if (registreerBijdrage) registreerBijdrage();
        seintje(lid);
        return { ok: true, betaaldCenten: c, bijgelegdCenten: bij, bijgeladen,
          boeking: eerste && eerste.boeking ? eerste.boeking.id : null, saldo: saldoVan(rekLid(lid)),
          ...(afhandeling !== undefined ? { afhandeling, zaakRef: ref } : {}) };
      });
  }

  const bewijsFout = () => ({ status: 409, code: 'BETAALBEWIJS_CONFLICT',
    error: 'De bestaande betaalontvangst vereist controle.' });
  function ontvangstZaak({ codenaam, supplierCode, idem, ref }, bron = d()) {
    const lid = schoon(codenaam, 40), zaak = schoon(supplierCode, 40);
    const sleutel = 'zaakbetaling:' + lid + ':' + idem;
    const r = bron.payIdem?.[sleutel], afdruk = bron.payIdemAfdruk?.[sleutel];
    if (!r) return afdruk ? bewijsFout() : null;
    if (r.ok !== true || !Number.isSafeInteger(r.betaaldCenten) || r.betaaldCenten < 0 ||
        !Number.isSafeInteger(r.bijgelegdCenten) || r.bijgelegdCenten < 0 ||
        afdruk !== ['zaakbetaling', lid, zaak, r.betaaldCenten, r.bijgelegdCenten].join('|')) return bewijsFout();
    if (r.afhandeling) {
      if (r.zaakRef !== ref) return bewijsFout();
    } else {
      // Planloze historische ontvangsten vereisen positief grootboekbewijs.
      // Een ontbrekende rij/afdruk is nooit toestemming om opnieuw te innen.
      const boekingen = bron.payBoekingen || [];
      const b = boekingen.find(b => b.id === r.boeking);
      if (!b || b.ref !== ref || b.van !== rekLid(lid) || b.naar !== rekPartner(zaak) ||
          b.centen !== r.betaaldCenten || !(b.centen > 0) || r.bijgelegdCenten !== 0 ||
          boekingen.some(x => x.ref === ref && x.soort === 'terug')) return bewijsFout();
    }
    return { ...r, herhaald: true };
  }
  function openZaakbetaling({ codenaam, supplierCode }) {
    const begin = 'zaakbetaling:' + schoon(codenaam, 40) + ':rekening:';
    const open = [];
    for (const [sleutel, r] of Object.entries(d().payIdem || {})) {
      if (!sleutel.startsWith(begin) || r.lidBevestigd === true) continue;
      if (!r.afhandeling) {
        // Een oude rekening zonder plan is niet veilig te reconstrueren.
        const refs = sleutel.slice(begin.length).split(',');
        const oud = (d().orders || []).filter(o => refs.includes(o.ref) && o.supplierCode === supplierCode);
        if (oud.some(o => !o.paid)) return bewijsFout();
        continue;
      }
      let plan; try { plan = JSON.parse(r.afhandeling); } catch { return bewijsFout(); }
      if (plan.supplierCode === supplierCode) open.push(plan);
    }
    return open.length > 1 ? bewijsFout() : open[0] || null;
  }

  // De terugweg en haar pure ontvangstlezer delen dezelfde Pay-opslag.
  return { betaalZaak, ontvangstZaak, openZaakbetaling,
    ...require('./zaakbetaling-terug')(ctx) };
};
