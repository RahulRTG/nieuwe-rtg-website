/* RTG Pay, deelbestand "verzoeken": geld sturen, de Klompjes (goudklompjes, het
   RTG-eigen betaalverzoek) en het overzicht voor het lid. De tik (vrienden betalen
   elkaar met een aanraking) staat in ./tik.js. EEN knop overal: is er te weinig saldo, dan laadt de
   wallet zelf bij (autolaad in de kern) en betaalt door. Krijgt de gedeelde ctx van
   kern/pay/index.js. */
const { maakSleutel } = require('../../db/economische-identiteit');

module.exports = (ctx) => {
  const { crypto, save, schoon, nu, d, klompjes, klompjesKijk, grootboek, grootboekKijk, rekLid, saldoVan, walletRuimte,
    id, metIdem, boekAsync, betaalMetDekking, seintje, lidNaam, waarde,
    MIN_CENTEN, MAX_CENTEN, walletMax, KASCODE_MS } = ctx;
  // een verzoek draagt vrije tekst, dus een blokkade houdt het tegen
  const blok = require('../sociaal/blokkade')(ctx);

  const stuurAfdruk = (van, aan, centen, soort) => 'stuur|' + van + '|' + schoon(aan, 40) + '|' + Math.round(Number(centen)) + '|' + (soort || 'p2p');
  async function stuur({ van, aanCodenaam, centen, oms, idem, soort }) {
    const getypt = schoon(aanCodenaam, 40), aan = getypt && await lidNaam(getypt);
    if (!getypt || getypt === van || aan === van) return { status: 400, error: 'Kies aan wie je het stuurt.' };
    if (!aan) return { status: 404, error: 'Die codenaam kennen we niet.' };
    // oms blijft buiten de afdruk: vrije tekst mag geen 409 veroorzaken
    const afdruk = stuurAfdruk(van, getypt, centen, soort);
    // podiumtekst schrijft RTG zelf; al het andere kan van de afzender komen
    const tekst = soort === 'podium' ? oms : await blok.geldTekst(van, aan, oms);
    return metIdem(idem ? 'stuur:' + van + ':' + idem : null, afdruk, async () => {
      // eerst boeken, bij een tekort bijladen (./dekking.js)
      const { z, b } = await betaalMetDekking({ codenaam: van, centen, idem,
        boeking: { van: rekLid(van), naar: rekLid(aan), centen, soort: soort || 'p2p', oms: tekst || 'Zomaar' } });
      if (z.error) return z;
      if (b.error) return b;
      seintje(aan);
      return { ok: true, saldo: saldoVan(rekLid(van)), bijgeladen: z.bijgeladen, boeking: b.boeking.id };
    }, { geld: 'betaalt een bedrag aan een ander lid' });
  }
  /* Is precies DIT gestuurd: zelfde sleutel, ontvanger, bedrag en soort? Leest de bewaarde
     ontvangst en boekt niets (zie ontvangstHuis, ./huis.js). */
  function ontvangstStuur({ van, aanCodenaam, centen, idem, soort }) {
    const s = 'stuur:' + van + ':' + idem, r = (d().payIdem || {})[s];
    return r && r.ok === true && (d().payIdemAfdruk || {})[s] === stuurAfdruk(van, aanCodenaam, centen, soort) ? { ...r, herhaald: true } : null;
  }
  // de huisrekening van RTG: geld dat het stelsel verlaat of van buiten komt
  const { huisIn, huisUit, ontvangstHuis } = require('./huis')({ schoon, metIdem, betaalMetDekking, boekAsync, rekLid, seintje,
    lidNaam, d, MIN_CENTEN, MAX_CENTEN });

  /* Een Klompje (goudklompje, het RTG-eigen betaalverzoek): vraag een bedrag aan een of meer vrienden. Met splitsMetMij
     deelt het totaal door de hele groep inclusief jezelf; anders krijgt ieder het hele bedrag. */
  async function verzoekMaak({ van, aan, totaalCenten, perCenten, oms, splitsMetMij, idem }) {
    const getypt = [...new Set((Array.isArray(aan) ? aan : [aan]).map(x => schoon(x, 40)).filter(x => x && x !== van))].slice(0, 10);
    const gevonden = new Set();
    for (const n of getypt) {
      const lid = await lidNaam(n);
      if (!lid || await blok.tussenNamen(van, lid)) return { status: 404, error: 'Codenaam ' + n + ' kennen we niet.' };
      if (lid !== van) gevonden.add(lid);
    }
    const namen = [...gevonden];
    if (!namen.length) return { status: 400, error: 'Kies minstens een vriend.' };
    let per = Math.round(Number(perCenten));
    if (!Number.isFinite(per) || per <= 0) {
      const totaal = Math.round(Number(totaalCenten));
      if (!Number.isFinite(totaal) || totaal <= 0) return { status: 400, error: 'Vul een bedrag in.' };
      per = Math.floor(totaal / (namen.length + (splitsMetMij ? 1 : 0)));
    }
    if (per < MIN_CENTEN || per > MAX_CENTEN) return { status: 400, error: 'Dat bedrag per persoon kan niet.' };
    /* Twee klompjes van hetzelfde bedrag kunnen ALLEBEI worden betaald (TAKEN.md 4.55). De
       afdruk draagt de ontvangers en het bedrag per persoon, niet de
       omschrijving (TAKEN.md 4.57). */
    return metIdem(idem ? 'klompjemaak:' + van + ':' + idem : null,
      'klompjemaak|' + van + '|' + namen.slice().sort().join(',') + '|' + per, () => {
        const groep = id('TG');
        const uit = namen.map(n => ({
          id: id('TK'), groep, van, aan: n, centen: per,
          oms: schoon(oms, 80) || 'Klompje', status: 'open', at: nu()
        }));
        klompjes().unshift(...uit);
        if (klompjes().length > 5000) klompjes().length = 5000;
        save();
        for (const n of namen) seintje(n);
        return { ok: true, verzoeken: uit, perPersoon: per };
      });
  }
  const { verzoekenVoor, overzicht } = require('./verzoeken-beeld')({
    klompjesKijk, grootboekKijk, rekLid, saldoVan, waarde, walletMax, walletRuimte, vrijgavePoort: ctx.vrijgavePoort });
  // EEN knop: het Klompje betalen (met autolaad als het saldo tekortschiet)
  /* WELK VERZOEK ER NU WORDT BETAALD. De stand `open` werd gecontroleerd voordat
     er op zorgSaldo() en de boeking werd gewacht, en pas daarna op `betaald`
     gezet. Twee betalingen van hetzelfde verzoek met elk een eigen sleutel (de
     idem-laag wacht alleen bij DEZELFDE sleutel) kwamen dus allebei door: een
     verzoek van 25 euro kostte er 50. Gevonden door de zoekende tegenstander
     (BEWIJSLUS.md par. 3a); toets: test/verzoekbetaal-race.test.js.

     Het slot staat in het geheugen van dit proces en niet in de database: het
     gaat over een venster van milliseconden, en een blijvend slot dat na een
     crash blijft staan zou het verzoek voor altijd dichtzetten. Wat blijvend is,
     is de stand `betaald`, en die wordt binnen het slot opnieuw gecontroleerd. */
  const inBetaling = new Set();
  async function verzoekBetaal({ codenaam, verzoekId, idem }) {
    const v = klompjesKijk().find(x => x.id === verzoekId && x.aan === codenaam);
    if (!v) return { status: 404, error: 'Dit verzoek staat niet voor jou open.' };
    // `open` toetst het werk: een herhaling krijgt eerst haar eerdere antwoord
    return metIdem(idem ? 'klompje:' + codenaam + ':' + idem : null,
      'klompje|' + codenaam + '|' + v.id + '|' + v.centen, async () => {
      // opnieuw, en zonder await ertussen: dit is het moment dat telt
      if (v.status !== 'open') return { status: 409, error: 'Dit verzoek is al afgehandeld.' };
      if (inBetaling.has(v.id)) return { status: 409, error: 'Dit verzoek wordt op dit moment al betaald.' };
      inBetaling.add(v.id);
      try {
        const { z, b } = await betaalMetDekking({ codenaam, centen: v.centen, idem, boeking: {
          van: rekLid(codenaam), naar: rekLid(v.van), centen: v.centen, soort: 'klompje', oms: v.oms, ref: v.id,
          economischeSleutel: maakSleutel('pay-klompje', [v.id]) } });
        if (z.error) return z;
        /* EEN BETALING PER VERZOEK, ook over instanties heen. Het slot
           hierboven staat in het geheugen van DIT proces; een tweede instantie
           met een eigen sleutel ziet het niet en boekte bij de motor gewoon nog
           een keer. De sleutel hangt daarom aan het VERZOEK: de tweede boeking
           krijgt van het grootboek de eerste terug (`herhaald`), en dan is dit
           verzoek al betaald en wordt het niet nog eens als betaling gemeld. */
        if (b.error) return b;
        if (v.status === 'open') { v.status = 'betaald'; v.betaaldAt = nu(); save(); }
        if (b.herhaald) return { ok: true, alBetaald: true, saldo: saldoVan(rekLid(codenaam)), bijgeladen: z.bijgeladen };
        seintje(v.van);
        return { ok: true, saldo: saldoVan(rekLid(codenaam)), bijgeladen: z.bijgeladen };
      } finally {
        inBetaling.delete(v.id);
      }
    }, { geld: 'voldoet een betaalverzoek van iemand anders' });
  }
  function verzoekIntrek({ codenaam, verzoekId }) {
    const v = klompjesKijk().find(x => x.id === verzoekId && x.van === codenaam);
    if (!v) return { status: 404, error: 'Dit verzoek is niet van jou.' };
    if (v.status !== 'open') return { status: 409, error: 'Dit verzoek is al afgehandeld.' };
    // Dezelfde procesgrendel als betalen: geen intrekbevestiging terwijl de
    // betaalstap al loopt. Bij een mislukte betaling geeft finally hem vrij.
    if (inBetaling.has(v.id)) return { status: 409, error: 'Dit verzoek wordt op dit moment al betaald.' };
    v.status = 'ingetrokken';
    save();
    return { ok: true };
  }

  /* De tik staat in ./tik.js. Dit bestand gaat over VRAGEN -- een verzoek dat
     blijft staan tot iemand betaalt -- en de tik over een moment tussen twee
     mensen die naast elkaar staan. Het betalen zelf loopt bij allebei via
     `stuur`: er is maar een plek waar geld beweegt. */
  const { tikCode, tikIntrek, tikBetaal, tikFeed } = require('./tik')({ crypto, save, nu, d, bewerkCollectie: ctx.bewerkCollectie,
    grootboek, rekLid, KASCODE_MS, stuur });


  return { stuur, ontvangstStuur, huisIn, huisUit, ontvangstHuis, verzoekMaak, verzoekenVoor, verzoekBetaal, verzoekIntrek, tikCode, tikIntrek, tikBetaal, tikFeed, overzicht };
};
