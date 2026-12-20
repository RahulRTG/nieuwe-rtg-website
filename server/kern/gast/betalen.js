/* Hospitality Guest OS (deelmodule): DE FOOI EN HET AFREKENEN.

   OVER BETALEN, EERLIJK. Een gast kan hier afrekenen langs de rails die ECHT
   bestaan: een cadeaubon, tegoed, en de kamer van het hotel (de folio-laag).
   Kaart en online lopen nog niet vanaf de telefoon van de gast; die geven een
   nette weigering met de reden in plaats van een groen vinkje. Doen alsof er
   betaald is terwijl er geen geld is bewogen, is de ene fout die een
   horecasysteem niet mag maken -- en het is precies de fout die je maakt als je
   een knop bouwt voordat de rail eronder ligt.

   De verdeling (wie betaalt welk deel) staat in ./verdeling.js. */
'use strict';

/* De rails die vandaag echt geld verplaatsen vanaf de gastkant. `kamer` loopt
   via de bestaande folio-laag, `bon` en `tegoed` via kern/horeca.js. */
const GASTRAILS = ['bon', 'tegoed', 'kamer'];

module.exports = ({ save, schoon, horeca, beleid, orderlaag, verdeling }) => {
  const { heleCenten, openstaand, nu, id } = horeca;
  const { audit, zetReis, gastBeeld, herhaling } = orderlaag;
  const { verdeel } = verdeling;
  /* ---------- de fooi ----------
     Nooit voorgevuld, nooit een voorgeselecteerde knop, en altijd zichtbaar
     voordat er betaald wordt. De fooi hangt aan de rekening (zo telt hij mee in
     wat er te betalen is) en wordt bij een bestaande verdeling opnieuw
     verdeeld, want anders klopt de som niet meer. */
  function fooi(zaakcode, rek, deelnemer, bedrag) {
    if (rek.status !== 'open') return { status: 409, error: 'Deze rekening is al ' + rek.status + '.' };
    const was = rek.fooiCenten || 0;
    rek.fooiCenten = heleCenten(bedrag);
    audit(rek, { actor: deelnemer ? deelnemer.handle : 'gast', bron: 'gast', wat: 'fooi',
      van: was, naar: rek.fooiCenten });
    if (rek.verdeling) {
      const opnieuw = verdeel(zaakcode, rek, { wijze: rek.verdeling.wijze,
        delen: rek.verdeling.delen.map(d => ({ nr: d.nr, centen: d.centen })) });
      /* Een opgegeven verdeling per persoon telt na een fooiwijziging niet meer
         op; die vervalt dan liever dan dat hij stil scheef staat. */
      if (opnieuw.error) rek.verdeling = null;
    }
    save();
    return { ok: true, fooi: rek.fooiCenten, verdeling: rek.verdeling || null,
      let: 'Fooi telt niet mee in de omzet en gaat naar het personeel.' };
  }

  /* ---------- afrekenen ---------- */
  async function betaal(zaakcode, rek, deelnemer, { wijze, centen: bedrag, kamer, idem, apparaat, folioBoek }) {
    const gesloten = () => ({ status: 409, error: 'Deze rekening is al ' + rek.status + '.', code: 'gesloten' });
    if (!['open', 'betaald'].includes(rek.status)) return gesloten();

    const w = String(wijze || '');
    // Ook de bestaande keyloze deur bewaart eerst haar lopende opdracht.
    // De interne sleutel is geen client-replaycontract: een volgende keyloze
    // handeling is nieuw, maar mag nooit over een onbesliste betaling heen.
    const opdracht = idem == null || (typeof idem === 'string' && !schoon(idem, 80))
      ? 'gast-intern:' + id(24) : idem;
    const intentie = herhaling.zoek(zaakcode, rek, deelnemer, 'betaal', opdracht,
      { wijze: w, centen: bedrag == null ? null : heleCenten(bedrag),
        kamer: rek.kamer || schoon(kamer, 20) || null, apparaat: apparaat || null });
    if (intentie.fout) return intentie.fout;
    // Een eigen voltooide betaling teruglezen doet geen nieuwe boeking. Dat
    // blijft mogelijk na sluiting of uitschakelen van zelf afrekenen. De
    // bestaande zoeklaag controleert actor, tafelsleutel en exacte inhoud.
    if (intentie.eerder?.ok === true) return intentie.eerder;
    if (rek.status !== 'open') return gesloten();
    const magHet = beleid.magAfrekenen(zaakcode);
    if (!magHet.mag) return { status: 403, error: magHet.uitleg, code: magHet.code };
    if (!GASTRAILS.includes(w)) return { status: 501, code: 'rail-ontbreekt',
      error: 'Vanaf je eigen telefoon kun je hier afrekenen met een cadeaubon, tegoed of op je hotelkamer. ' +
        'Kaart en online lopen nog via de bediening: vraag om de pin.', rails: GASTRAILS };
    if (intentie.eerder) return intentie.eerder;

    const open = openstaand(rek);
    if (open <= 0) return { status: 409, error: 'Er staat niets meer open op deze rekening.', code: 'niets-open' };

    /* Standaard betaalt de gast ZIJN DEEL als er een verdeling ligt, en anders
       het openstaande bedrag. Dat is het verschil tussen een gedeelde tafel en
       een rekening met een persoon erachter. */
    const mijnDeel = rek.verdeling && deelnemer
      ? (rek.verdeling.delen.find(d => d.nr === deelnemer.nr) || {}).centen : null;
    const alBetaaldDoorMij = (rek.betalingen || [])
      .filter(b => deelnemer && b.gastNr === deelnemer.nr).reduce((t, b) => t + b.centen, 0);
    let wil = bedrag != null ? heleCenten(bedrag)
      : (mijnDeel != null ? Math.max(0, mijnDeel - alBetaaldDoorMij) : open);
    if (!wil) return { status: 400, error: 'Jouw deel staat al voldaan.', code: 'deel-voldaan' };
    if (wil > open) return { status: 400, code: 'meer-dan-open',
      error: 'Dat is meer dan er openstaat (€ ' + (open / 100).toFixed(2) + ').' };

    // Leg vóór de asynchrone bonclaim vast dat deze intentie onderweg is.
    // Onbeslist blijft herstelwerk; een tweede verzoek mag niet nogmaals boeken.
    herhaling.begin(intentie);
    if (intentie.sleutel) save();
    const afronden = uit => { herhaling.leg(intentie, uit); save(); return uit; };

    /* BON OF TEGOED: ALLEEN WAT AAN DEZE SESSIE HANGT. Er gaat geen code mee;
       de bon is eerder met de code in de hand gekoppeld (/api/gast/band), en
       de claim vindt hem op de deelnemer en niets anders. Afboeken is atomair
       (kern/horeca/bon.js); veranderde de rekening intussen, dan gaat het
       terug. Een voltooide ontvangst herhaalt dezelfde opdracht; een crash
       tussen bonclaim en rekeningontvangst blijft expliciet herstelwerk. */
    let bonUit = null;
    if (w === 'bon' || w === 'tegoed') {
      if (!deelnemer) return afronden({ status: 409, error: 'Koppel eerst je bon aan deze tafel.', code: 'bon-niet-gekoppeld' });
      const bl = horeca.bonlaag;
      const uit = await bl.boek({ zaak: zaakcode, centen: wil, idem: intentie.railIdem || null,
        bron: 'gast ' + rek.id, vind: bl.opSessie(zaakcode, rek.id, deelnemer.hash) });
      if (uit.error) return afronden({ status: uit.status || 400, error: uit.error, code: uit.code || 'bon' });
      const al = uit.herhaald && (rek.betalingen || []).find(p => p && p.bonRef === uit.ref);
      if (al && al.gastIntentie === intentie.sleutel && al.gastNr === deelnemer.nr &&
          al.door === deelnemer.handle && al.bonId === uit.bon)
        return afronden({ ok: true, herhaald: true, betaald: al.centen, openstaand: openstaand(rek),
          gesloten: rek.status === 'betaald', bonSaldo: uit.saldo, rekening: gastBeeld(rek, deelnemer) });
      if (uit.herhaald) return afronden({ status: 409, code: 'gast-herstel-nodig',
        error: 'Deze bonafboeking moet eerst met de bediening worden afgestemd. Er is niets opnieuw afgeboekt.' });
      if (!uit.herhaald && (rek.status !== 'open' || openstaand(rek) < uit.geboekt)) {
        let hersteld = false;
        try {
          const herstel = await bl.herstel({ zaak: zaakcode, id: uit.bon, ref: uit.ref });
          hersteld = herstel?.ok === true && !herstel.error;
        } catch (_) { /* Een verloren antwoord bewijst geen mislukte of geslaagde terugboeking. */ }
        if (!hersteld) return { status: 409, code: 'bon-herstel-onzeker',
          error: 'De rekening veranderde en de terugboeking is niet bevestigd. Vraag de bediening om deze betaling af te stemmen.' };
        return afronden({ status: 409, error: 'De rekening veranderde terwijl je betaalde; het afgeboekte bedrag is teruggezet op je bon.', code: 'rekening-veranderd' });
      }
      bonUit = uit; wil = uit.geboekt;
    }
    const betaling = { id: id(3), wijze: w, centen: wil, at: nu(),
      door: deelnemer ? deelnemer.handle : 'gast', gastNr: deelnemer ? deelnemer.nr : null,
      gastIntentie: intentie.sleutel || null,
      bonId: bonUit ? bonUit.bon : null, bonRef: bonUit ? bonUit.ref : null, kamer: w === 'kamer' ? (rek.kamer || schoon(kamer, 20)) : null };

    if (w === 'kamer') {
      if (!betaling.kamer) return afronden({ status: 400, error: 'Op welke kamer moet dit geboekt worden?', code: 'kamer-leeg' });
      if (!folioBoek) return afronden({ status: 409, code: 'hotel-uit',
        error: 'De hotellaag staat bij deze zaak niet aan; op de kamer boeken kan hier niet.' });
      const opFolio = folioBoek(zaakcode, betaling.kamer, {
        soort: rek.kanaal === 'roomservice' ? 'roomservice' : 'restaurant',
        omschrijving: (rek.tafel || rek.kanaal) + ' · rekening ' + rek.id, centen: wil,
        door: betaling.door, bron: rek.id });
      if (opFolio.error) return afronden({ status: opFolio.status || 400, error: opFolio.error, code: 'folio' });
      betaling.folioRegel = opFolio.regel.id;
    }

    rek.betalingen.push(betaling);
    audit(rek, { actor: betaling.door, bron: 'gast', apparaat, wat: 'betaling',
      naar: w + ' € ' + (wil / 100).toFixed(2) });
    const rest = openstaand(rek);
    if (rest <= 0) { rek.status = 'betaald'; rek.geslotenAt = nu(); zetReis(rek, 'vertrokken'); }
    const uit = { ok: true, betaald: wil, openstaand: rest, gesloten: rek.status === 'betaald',
      bonSaldo: bonUit ? bonUit.saldo : undefined, rekening: gastBeeld(rek, deelnemer) };
    return afronden(uit);
  }

  return { GASTRAILS, fooi, betaal };
};
