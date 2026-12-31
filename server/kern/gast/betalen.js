/* Guest OS: fooi en afrekenen via bestaande bon-, tegoed- en kamerrails.
   Kaart en online vanaf de gasttelefoon blijven expliciet onbeschikbaar.
   De bedragafspraak woont in ./verdeling.js; ./betaalselectie.js leest de
   regeltoewijzing en bewaakt de actuele grond vóór en na een bonafboeking. */
'use strict';

// Kamer gebruikt de bestaande folio-laag; bon en tegoed de horecabon.
const GASTRAILS = ['bon', 'tegoed', 'kamer'];

module.exports = ({ save, schoon, horeca, beleid, orderlaag, verdeling, naBetaald }) => {
  const { heleCenten, openstaand, nu, id } = horeca;
  const { audit, zetReis, gastBeeld, herhaling } = orderlaag;
  const { verdeel } = verdeling;
  const regelbetaling = require('./betaalselectie')({ horeca, beleid });
  /* Fooi blijft vrijwillig, nooit voorgevuld en zichtbaar vóór betaling.
     Een gewijzigde fooi maakt ook de bestaande bedragverdeling actueel. */
  function fooi(zaakcode, rek, deelnemer, bedrag) {
    if (rek.status !== 'open') return { status: 409, error: 'Deze rekening is al ' + rek.status + '.' };
    const was = rek.fooiCenten || 0;
    rek.fooiCenten = heleCenten(bedrag);
    audit(rek, { actor: deelnemer ? deelnemer.handle : 'gast', bron: 'gast', wat: 'fooi',
      van: was, naar: rek.fooiCenten });
    if (rek.verdeling) {
      const opnieuw = verdeel(zaakcode, rek, { wijze: rek.verdeling.wijze,
        delen: rek.verdeling.delen.map(d => ({ nr: d.nr, centen: d.centen })) });
      // Een niet meer optellende persoonlijke afspraak vervalt expliciet.
      if (opnieuw.error) rek.verdeling = null;
    }
    save();
    return { ok: true, fooi: rek.fooiCenten, verdeling: rek.verdeling || null,
      let: 'Fooi telt niet mee in de omzet en gaat naar het personeel.' };
  }

  async function betaal(zaakcode, rek, deelnemer, { wijze, centen: bedrag, kamer, idem, apparaat, folioBoek, regelId, toegang }) {
    const gekozen = regelId !== undefined;
    const diner = deelnemer?.gastToegang === 'diner-tafel' && !deelnemer.account;
    const bewaking = regelbetaling.bewaak(zaakcode, rek, deelnemer, toegang, gekozen || diner);
    const { toegankelijk, geenToegang } = bewaking;
    if (!toegankelijk()) return geenToegang();
    if (gekozen && regelbetaling.idFout(regelId)) return regelbetaling.idFout(regelId);
    const gesloten = () => ({ status: 409, error: 'Deze rekening is al ' + rek.status + '.', code: 'gesloten' });
    if (!['open', 'betaald'].includes(rek.status)) return gesloten();

    const w = String(wijze || '');
    if (diner && w === 'kamer') return { status: 403, code: 'gast-scope',
      error: 'Accountloos Diner geeft geen recht om op een hotelkamer te boeken.' };
    // Keyloos blijft een interne intentie tegen dubbele debit, geen replayrecht.
    const opdracht = idem == null || (typeof idem === 'string' && !schoon(idem, 80))
      ? 'gast-intern:' + id(24) : idem;
    const intentie = herhaling.zoek(zaakcode, rek, deelnemer, 'betaal', opdracht,
      { wijze: w, centen: bedrag == null ? null : heleCenten(bedrag),
        kamer: rek.kamer || schoon(kamer, 20) || null, apparaat: apparaat || null,
        ...(gekozen ? { regelId, centen: bedrag == null ? null : bedrag } : {}) });
    if (intentie.fout) return intentie.fout;
    // Eigen bewijs blijft achter de actuele toegang, ook na betaling.
    if (intentie.eerder?.ok === true) return intentie.eerder;
    if (rek.status !== 'open') return gesloten();
    const magHet = beleid.magAfrekenen(zaakcode);
    if (!magHet.mag) return { status: 403, error: magHet.uitleg, code: magHet.code };
    if (!GASTRAILS.includes(w)) return { status: 501, code: 'rail-ontbreekt',
      error: 'Deze betaalwijze is hier niet beschikbaar. Vraag de bediening om de pin.',
      rails: diner ? ['bon', 'tegoed'] : GASTRAILS };
    if (intentie.eerder) return intentie.eerder;

    const selectie = gekozen ? regelbetaling.lees(rek, regelId, bedrag) : null;
    if (selectie?.error) return selectie;

    const open = openstaand(rek);
    if (open <= 0) return { status: 409, error: 'Er staat niets meer open op deze rekening.', code: 'niets-open' };

    // Zonder regelkeuze blijft het eigen afgesproken deel of de rekeningrest.
    const mijnDeel = rek.verdeling && deelnemer
      ? (rek.verdeling.delen.find(d => d.nr === deelnemer.nr) || {}).centen : null;
    const alBetaaldDoorMij = (rek.betalingen || [])
      .filter(b => deelnemer && b.gastNr === deelnemer.nr).reduce((t, b) => t + b.centen, 0);
    let wil = selectie ? selectie.centen : bedrag != null ? heleCenten(bedrag)
      : (mijnDeel != null ? Math.max(0, mijnDeel - alBetaaldDoorMij) : open);
    if (!wil) return { status: 400, error: 'Jouw deel staat al voldaan.', code: 'deel-voldaan' };
    if (wil > open) return { status: 400, code: 'meer-dan-open',
      error: 'Dat is meer dan er openstaat (€ ' + (open / 100).toFixed(2) + ').' };

    // Na opslagwacht én vóór ontvangst blijft de oorspronkelijke opdracht gelden.
    const controle = centen => bewaking.controle({ selectie, regelId, bedrag, centen });

    // De onbesliste intentie staat vóór de asynchrone bonclaim.
    herhaling.begin(intentie);
    if (intentie.sleutel) save();
    const afronden = uit => { herhaling.leg(intentie, uit); save(); return uit; };

    // Alleen de gekoppelde bon; veranderde grond vraagt bevestigd herstel.
    let bonUit = null;
    if (w === 'bon' || w === 'tegoed') {
      if (!deelnemer) return afronden({ status: 409, error: 'Koppel eerst je bon aan deze tafel.', code: 'bon-niet-gekoppeld' });
      const bl = horeca.bonlaag;
      const opSessie = bl.opSessie(zaakcode, rek.id, deelnemer.hash);
      const vind = bron => {
        const r = opSessie(bron);
        return diner && r.bon && (r.bon.band || !['cadeaubon', 'tegoed'].includes(r.bon.soort))
          ? { status: 403, code: 'gast-scope', error: 'Deze bon hoort niet bij accountloos Diner.' } : r;
      };
      const uit = await bl.boek({ zaak: zaakcode, centen: wil, idem: intentie.railIdem || null,
        bron: 'gast ' + rek.id, vind: bron => controle(wil) || vind(bron) });
      if (uit.error) return afronden({ status: uit.status || 400, error: uit.error, code: uit.code || 'bon' });
      const al = uit.herhaald && (rek.betalingen || []).find(p => p && p.bonRef === uit.ref);
      if (uit.herhaald && !toegankelijk()) return afronden(geenToegang());
      if (al && al.gastIntentie === intentie.sleutel && al.gastNr === deelnemer.nr &&
          al.door === deelnemer.handle && al.bonId === uit.bon &&
          (!selectie || (al.regelId === regelId && regelbetaling.zelfdeBasis(al.selectieBasis, selectie.basis))))
        return afronden({ ok: true, herhaald: true, betaald: al.centen, openstaand: openstaand(rek),
          gesloten: rek.status === 'betaald', bonSaldo: uit.saldo, rekening: gastBeeld(rek, deelnemer) });
      if (uit.herhaald) return afronden({ status: 409, code: 'gast-herstel-nodig',
        error: 'Deze bonafboeking moet eerst met de bediening worden afgestemd. Er is niets opnieuw afgeboekt.' });
      const veranderd = controle(uit.geboekt);
      if (veranderd) {
        let hersteld = false;
        try {
          const herstel = await bl.herstel({ zaak: zaakcode, id: uit.bon, ref: uit.ref });
          hersteld = herstel?.ok === true && !herstel.error;
        } catch (_) { /* Een verloren antwoord bewijst geen mislukte of geslaagde terugboeking. */ }
        if (!hersteld) return { status: 409, code: 'bon-herstel-onzeker',
          error: 'De rekening veranderde en de terugboeking is niet bevestigd. Vraag de bediening om deze betaling af te stemmen.' };
        return afronden({ status: veranderd.code === 'gast-toegang-veranderd' ? 403 : 409,
          error: 'De betaling is niet vastgelegd; het afgeboekte bedrag is teruggezet op je bon.',
          code: veranderd.code === 'gast-toegang-veranderd' ? veranderd.code : 'rekening-veranderd' });
      }
      bonUit = uit; wil = uit.geboekt;
    }
    const betaling = { id: id(3), wijze: w, centen: wil, at: nu(),
      door: deelnemer ? deelnemer.handle : 'gast', gastNr: deelnemer ? deelnemer.nr : null,
      gastIntentie: intentie.sleutel || null,
      ...(selectie ? { regelId, regelTotaal: selectie.totaal, selectieBasis: selectie.basis } : {}),
      bonId: bonUit ? bonUit.bon : null, bonRef: bonUit ? bonUit.ref : null, kamer: w === 'kamer' ? (rek.kamer || schoon(kamer, 20)) : null };

    if (w === 'kamer') {
      const veranderd = controle(wil);
      if (veranderd) return afronden(veranderd);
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
    if (rest <= 0) { rek.status = 'betaald'; rek.geslotenAt = nu(); zetReis(rek, 'vertrokken');
      if (naBetaald) naBetaald(zaakcode, rek); } // de voorraad, zoals aan de kassa
    const uit = { ok: true, betaald: wil, openstaand: rest, gesloten: rek.status === 'betaald',
      ...(selectie ? { selectie: { regelId, betaald: wil, openstaand: selectie.centen - wil } } : {}),
      bonSaldo: bonUit ? bonUit.saldo : undefined, rekening: gastBeeld(rek, deelnemer) };
    return afronden(uit);
  }

  return { GASTRAILS, fooi, betaal };
};
