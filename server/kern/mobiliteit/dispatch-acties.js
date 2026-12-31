/* Mobility OS (deelmodule): de HANDELINGEN van de dispatcher. Toewijzen,
   overboeken naar een partner, een boeking voor iemand zonder app, en het
   auditspoor. Het live beeld en het voorstel van de matcher staan in
   ./dispatch, die deze module met dezelfde context meekrijgt.

   Afgesplitst omdat het geheel over de 10 kB-grens liep. De naad valt waar hij
   hoort: hierboven wordt er GEKEKEN, hier wordt er iets veranderd. */
module.exports = (ctx) => {
  const { db, save, nu, schoon, assetMet, matchRangschik, poolVan,
    opdrachtMet, opdrachtBeeld, opdrachtMaak, opdrachtNaar, logActivity, sseToOffice, opslag } = ctx;

  /* Toewijzen. Met de hand of automatisch -- het is dezelfde functie, want
     het resultaat hoort identiek te zijn. Automatisch kiest alleen de bovenste
     kandidaat; er is geen tweede codepad dat het net even anders doet. */
  function dispatchWijsToe(vervoerder, actor, body = {}) {
    const o = opdrachtMet(schoon(body.ref, 30));
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    if (o.vervoerder && o.vervoerder !== vervoerder) return { status: 403, error: 'Deze opdracht hoort bij een andere vervoerder.' };
    if (ctx.ritVerlopen(o)) return { status: 409, error: 'Deze aanvraag is verlopen. De reiziger krijgt daar bericht van.' };
    if (o.boeking !== 'direct' && !body.bevestigd)
      return { status: 409, error: 'Dit vervoer gaat op aanvraag: bevestig eerst met de exploitant.', bevestigingNodig: true };

    let assetId = schoon(body.assetId, 40);
    let uitleg = null;
    if (!assetId) {
      const v = matchRangschik(Object.assign({}, o, { vervoerder }), poolVan(vervoerder), { vervoerder });
      if (!v.kandidaten.length)
        return { status: 409, error: 'Geen inzetbaar voertuig voor deze opdracht.', afgewezen: v.afgewezen };
      assetId = v.kandidaten[0].assetId;
      uitleg = v.kandidaten[0];
    }
    const a = assetMet(vervoerder, assetId);
    if (!a) return { status: 404, error: 'Voertuig niet gevonden bij deze vervoerder.' };

    /* Het pad naar 'geaccepteerd', per beginstatus uitgeschreven. De keten wordt
       GELOPEN en niet overgeslagen -- anders mist de reiziger de meldingen dat
       zijn prijs vaststaat en dat er een wagen wordt gezocht.

       Waarom een tabel en geen paar if-jes: hier stond eerst een reeks
       vergelijkingen op `o.status` die er tussendoor van uitging dat het
       opdrachtobject onderweg door opdrachtNaar werd bijgewerkt. Dat werkte
       toevallig voor een verse aanvraag en NERGENS anders: een rit die al op
       'geprijsd' stond was niet meer toe te wijzen, en na een pech-melding
       ('vervangend-voertuig') was er geen enkele weg terug naar een wagen -- de
       ene status waarin je een vervanger het hardst nodig hebt. */
    const PAD = {
      aangevraagd: ['geprijsd', 'aangeboden', 'geaccepteerd'],
      geprijsd: ['aangeboden', 'geaccepteerd'],
      aangeboden: ['geaccepteerd'],
      'vervangend-voertuig': ['geaccepteerd']
    };
    const pad = PAD[o.status];
    if (!pad) return { status: 409, error: 'Een opdracht met status "' + o.status + '" is niet toe te wijzen.' };

    for (const stap of pad) {
      const r = opdrachtNaar(o.ref, stap, actor, { voertuig: a.id, chauffeur: a.bestuurder || null });
      if (r.error) return r;
    }
    /* Pas NU de vervoerder erop. Stond dit boven de lus, dan hield een
       vervoerder een rit vast die hij niet kreeg: een weigering halverwege
       (de keten, of een rit die op akkoord van de werkgever wacht) liet zijn
       code achter op andermans opdracht, en daarna zag geen enkele andere
       planner die rit nog op de markt. */
    if (!o.vervoerder) ctx.ritAfspraakNaar(o, vervoerder);
    o.vervoerder = vervoerder;
    save();
    logActivity(vervoerder, actor, 'wees ' + o.ref + ' toe aan ' + (a.naam || a.id));
    sseToOffice('sync', { scope: 'mobiliteit' });
    /* Met de hand toegewezen aan een voertuig waarvan de bestuurder afwezig
       staat: dat mag (een mens beslist), maar hij krijgt het te horen. */
    const waarschuw = ctx.bestuurderAfwezig && ctx.bestuurderAfwezig(a)
      ? { afwezigWaarschuwing: (a.bestuurder || 'De bestuurder') + ' staat vandaag als afwezig gemeld. De rit is toegewezen; wijs hem anders toe als dat nodig is.' } : {};
    return { ok: true, opdracht: opdrachtBeeld(opdrachtMet(o.ref), true), gekozen: uitleg, automatisch: !body.assetId, ...waarschuw };
  }

  /* Overboeken naar een partnervervoerder. De opdracht blijft dezelfde
     opdracht -- zelfde ref, zelfde reiziger, zelfde prijsafspraak. Een kopie
     maken zou twee ritten opleveren waarvan er een stil blijft hangen. */
  function dispatchOverboek(vervoerder, actor, body = {}) {
    const o = opdrachtMet(schoon(body.ref, 30));
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    if (o.vervoerder !== vervoerder) return { status: 403, error: 'Deze opdracht hoort bij een andere vervoerder.' };
    const naar = schoon(body.naar, 20);
    const partner = (opslag.vreemd.leveranciers() || []).find(s => s.code === naar);
    if (!partner) return { status: 404, error: 'Onbekende partnervervoerder.' };
    if (['voltooid', 'afgerekend', 'geannuleerd', 'no-show'].includes(o.status))
      return { status: 409, error: 'Een afgeronde rit boek je niet meer over.' };
    if (naar === vervoerder) return { status: 409, error: 'Deze rit staat al bij uw zaak.' };
    const wasToegezegd = ['geaccepteerd', 'onderweg', 'aangekomen'].includes(o.status);
    o.overgeboekt = (o.overgeboekt || []).concat([{ van: vervoerder, naar, at: nu(), door: actor }]);
    ctx.ritAfspraakNaar(o, naar);
    o.vervoerder = naar; o.voertuig = null; o.chauffeur = null;
    // de tijden van de vorige vervoerder zeggen niets over de nieuwe: op die tijden rusten kosten (./ritafspraak.js)
    for (const veld of ['geaccepteerdAt', 'onderwegAt', 'aangekomenAt', 'positie']) delete o[veld];
    o.gebeurtenissen = (o.gebeurtenissen || []).concat([{ soort: 'ride.transferred', at: nu(), door: actor, naar }]);
    if (wasToegezegd) o.status = 'aangeboden';
    save();
    ctx.vervoerderHoort(naar, 'Rit naar u overgeboekt', o.ref + ': ' + ctx.ritRoute(o) + '. Hij staat open op uw bord.');
    if (wasToegezegd) ctx.reizigerHoort(o, 'aangeboden', 'Uw rit gaat over naar een andere vervoerder. U hoort het zodra die een chauffeur bevestigt.');
    logActivity(vervoerder, actor, 'boekte ' + o.ref + ' over naar ' + partner.name);
    sseToOffice('sync', { scope: 'mobiliteit' });
    return { ok: true, opdracht: opdrachtBeeld(o, true) };
  }

  /* Een boeking voor iemand zonder app. De dispatcher is de actor, de beller
     is de reiziger. Er is geen sessie, dus 'hier' en een favoriete plek
     werken niet -- de dispatcher tikt een zaak, een halte of een punt in. */
  function dispatchTelefoonboeking(vervoerder, actor, body = {}) {
    const naam = schoon(body.naamOpDeRit, 40);
    if (!naam) return { status: 400, error: 'Noteer de naam waaronder de rit staat.' };
    const r = opdrachtMaak({ soort: 'dispatcher', key: null, session: null, stad: body.stad, org: null },
      Object.assign({}, body, { vervoerder, naamOpDeRit: naam }));
    if (r.error) return r;
    const o = opdrachtMet(r.opdracht.ref);
    o.vervoerder = vervoerder;
    o.telefoon = schoon(body.telefoon, 30) || null;
    save();
    logActivity(vervoerder, actor, 'nam telefonische boeking ' + o.ref + ' aan');
    return { ok: true, opdracht: opdrachtBeeld(o, true) };
  }

  // het auditspoor van een opdracht: de gebeurtenissen zoals ze zijn geschreven
  function dispatchSpoor(vervoerder, ref) {
    const o = opdrachtMet(schoon(ref, 30));
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    if (o.vervoerder !== vervoerder && !(o.overgeboekt || []).some(x => x.van === vervoerder))
      return { status: 403, error: 'Deze opdracht hoort bij een andere vervoerder.' };
    return { ok: true, ref: o.ref, status: o.status, gebeurtenissen: o.gebeurtenissen || [], overgeboekt: o.overgeboekt || [] };
  }

  /* De vervoerder zegt af. Zonder deze knop bleef een rit die hij niet kan rijden
     op zijn bord staan, met een reiziger die op de stoep wacht. */
  function dispatchZegAf(vervoerder, actor, body = {}) {
    const o = opdrachtMet(schoon(body.ref, 30));
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    if (o.vervoerder !== vervoerder) return { status: 403, error: 'Deze opdracht hoort bij een andere vervoerder.' };
    if (o.status === 'geannuleerd') return { ok: true, herhaald: true, opdracht: opdrachtBeeld(o, true) };
    if (o.uitApp) return { status: 409, error: 'Weiger deze rit bij Ritten in uw zaak-app. Is hij betaald, dan krijgt het lid daar zijn geld terug.' };
    if (!['aangevraagd', 'geprijsd', 'aangeboden', 'geaccepteerd', 'onderweg', 'aangekomen', 'vervangend-voertuig'].includes(o.status))
      return { status: 409, error: 'Een rit die al rijdt of klaar is, zegt u niet meer af.' };
    const reden = schoon(body.reden, 200);
    if (!reden) return { status: 400, error: 'Schrijf op waarom u afzegt. De reiziger leest dit.' };
    const r = opdrachtNaar(o.ref, 'geannuleerd', 'vervoerder', { reden,
      bericht: 'De vervoerder zegt uw rit van ' + ctx.ritRoute(o) + ' af: ' + reden + '. U betaalt niets. U kunt de rit opnieuw aanvragen.' });
    if (r.error) return r;
    logActivity(vervoerder, actor, 'zegde rit ' + o.ref + ' af');
    return r;
  }

  return { dispatchZegAf, dispatchWijsToe, dispatchOverboek, dispatchTelefoonboeking, dispatchSpoor };
};
