/* RTG Podium, deelbestand "evenement": EEN KAARTJE MET EEN WEG TERUG (zone 'evenement').

   De maker zet een datum en een prijs, kijkers kopen een kaartje (./toegang.js), en
   gaat het niet door dan gaat het geld terug: van de maker naar de koper, langs
   dezelfde RTG Pay-weg als de aankoop. RTG houdt er niets van vast.

   De teruggave zelf, en wanneer een koper haar zelf kan vragen: ./kaartterug.js.

   Krijgt de gedeelde ctx van kern/podium/index.js. */
'use strict';

const zelf = require('./zelfannuleren');
const UUR = 3600 * 1000;
const NA_BEGIN = 36 * UUR;      // zo lang is een kaartje na de begintijd nog geldig
const VROEG = 12 * UUR;         // eerder dan dit voor de begintijd telt een uitzending niet als het evenement

const tijd = iso => new Date(iso).getTime();
const loopt = (ev) => !!ev && ev.stand === 'gepland' && Date.now() < tijd(ev.start) + NA_BEGIN;
const geldigTot = (k) => new Date((loopt(k.evenement) ? tijd(k.evenement.start) : Date.now()) + NA_BEGIN).toISOString();
/* wat een kijker van het evenement ziet */
const beeld = (k) => (loopt(k.evenement) ? { id: k.evenement.id, titel: k.evenement.titel, start: k.evenement.start,
  terugUur: zelf.van(k.evenement), annuleren: zelf.voorKoop(k.evenement), geweest: !!k.evenement.uitgezonden && !k.live } : null);

module.exports = (ctx) => {
  const { save, schoon, id, nu, kanaalVan, stuurRond, notify, poort } = ctx;
  const { reden, open, geefTerug, terugvragen, mijnKaartjes } = require('./kaartterug')(ctx);
  const verkopen = (k) => (k.kaartVerkoop = k.kaartVerkoop || []);

  const schuldig = (k) => (k.kaartVerkoop || []).filter(v => reden(k, v));

  /* wat de maker ziet: het evenement, hoeveel kaartjes, en wat hij nog terug moet geven */
  function makerBeeld(k) {
    const ev = beeld(k), rest = schuldig(k);
    return { evenement: ev && { ...ev, verkocht: (k.kaartVerkoop || []).filter(v => v.evenementId === ev.id && open(v) && !v.wegAt).length },
      teruggave: { aantal: rest.length, centen: rest.reduce((n, v) => n + v.centen, 0) } };
  }

  /* ---- plannen (alleen de maker) ---- */
  function plan(key, data) {
    const k = kanaalVan(key); if (!k) return { status: 404, error: 'U heeft nog geen kanaal.' };
    if (!poort.geldMag(k, 'kaartje')) return { status: 409, error: 'In deze zone worden geen kaartjes verkocht.' };
    if (k.status !== 'goedgekeurd') return { status: 403, error: 'Uw kanaal wacht nog op goedkeuring door RTG-kantoor.' };
    const terug = zelf.keurUur(data.terugUur); if (terug.error) return terug;
    /* Alleen de regel voor zelf annuleren: dat mag ook als er al kaartjes zijn verkocht.
       Wie al kocht houdt minstens wat hij kocht (./zelfannuleren.js). */
    if (data.alleenAnnuleren === true) {
      if (!loopt(k.evenement)) return { status: 409, error: 'Er is geen evenement om te wijzigen.' };
      k.evenement.terugUur = terug.uur; save();
      return { status: 200, ok: true, kanaal: ctx.eigenBeeld(k) };
    }
    const start = tijd(data.start), centen = Math.round(Number(data.kaartCenten));
    if (!Number.isFinite(start) || start < Date.now() || start > Date.now() + 366 * 24 * UUR)
      return { status: 400, error: 'Kies een datum en tijd in het komende jaar.' };
    if (!(centen > 0) || centen > 50000) return { status: 400, error: 'Kies een kaartprijs tot € 500.' };
    const titel = schoon(data.titel, 80) || k.naam;
    const klaar = !loopt(k.evenement) || (k.evenement.uitgezonden && !k.live); // het vorige is geweest
    if (!klaar && verkopen(k).some(v => v.evenementId === k.evenement.id && open(v)))
      return { status: 409, error: 'Er zijn al kaartjes verkocht. Gaat het niet door, annuleer dan dit evenement; de kopers krijgen hun geld terug.' };
    k.evenement = { id: klaar ? id() : k.evenement.id, titel, start: new Date(start).toISOString(), stand: 'gepland', terugUur: terug.uur };
    k.kaartCenten = centen;
    save();
    return { status: 200, ok: true, kanaal: ctx.eigenBeeld(k) };
  }

  /* Een geslaagde betaling wordt een verkoop. Ging het evenement tijdens het betalen niet
     meer door, dan gaat het geld meteen terug. */
  async function verkocht(k, key, centen, ev, tot, { sleutel, laat } = {}) {
    const weg = ev && (k.evenement !== ev || ev.stand !== 'gepland');
    const v = { id: id(), koper: key, centen, evenementId: ev ? ev.id : null, titel: ev ? ev.titel : k.naam, start: ev ? ev.start : null,
      tot, terugUur: zelf.van(ev), at: nu(), stand: 'betaald', ...(sleutel ? { sleutel } : {}), ...(laat ? { laat, wegAt: nu() } : {}), ...(weg ? { afgelast: true } : {}), ...(k.live && (!ev || ev.uitgezonden) ? { uitgezonden: true } : {}) };
    k.kaartVerkoop = verkopen(k).filter(x => open(x) || tijd(x.at) > Date.now() - 366 * 24 * UUR).concat([v]);
    save();
    if (weg || laat) await geefTerug(k, v);   // lukt dat niet, dan staat het bij Mijn kaartjes en bij de maker
    return { v, weg: !!(weg || laat) };
  }

  /* De maker annuleert, of geeft terug wat nog openstond. */
  async function afgelasten(key) {
    const k = kanaalVan(key); if (!k) return { status: 404, error: 'U heeft nog geen kanaal.' };
    await naloop.vraagNa({ kanaalId: k.id, meteen: true });   // ook wie betaalde zonder antwoord
    const ev = loopt(k.evenement) ? k.evenement : null;
    if (!ev && !schuldig(k).length) return { status: 409, error: 'Er is geen evenement om te annuleren.' };
    if (ev) {
      if (k.live) { stuurRond(k, { kind: 'einde', kanaalId: k.id }); Object.assign(k, { live: null, kijkers: {}, boom: {} }); }
      ev.stand = 'afgelast';                       // geen nieuwe verkoop meer, voordat er geld beweegt
      for (const v of verkopen(k)) if (v.evenementId === ev.id && open(v)) v.afgelast = true;
      save();
    }
    let terug = 0;
    for (const v of schuldig(k)) {
      if (await geefTerug(k, v)) { terug++; continue; }
      if (v.gemeld) continue;
      v.gemeld = nu(); save();
      notify(v.koper, { title: 'RTG Podium', scope: 'podium', link: '/apps/podium.html?zone=evenement',
        body: '"' + v.titel + '" gaat niet door. Uw geld is nog niet terug; bij Mijn kaartjes ziet u de stand en kunt u het zelf terugvragen.' });
    }
    return { status: 200, ok: true, terug, kanaal: ctx.eigenBeeld(k) };
  }

  /* De maker gaat live: dan is het evenement uitgezonden (./kanaal.js). */
  function begonnen(k) {
    if (!loopt(k.evenement) || Date.now() < tijd(k.evenement.start) - VROEG) return;
    k.evenement.uitgezonden = true;
    for (const v of verkopen(k)) if (v.evenementId === k.evenement.id) v.uitgezonden = true;
  }
  const heeftKaartje = (k, key, ev) => (ev ? (k.kaartVerkoop || []).some(v => v.koper === key && v.evenementId === ev.id && open(v) && !v.wegAt) : poort.kaartjeGeldig(k, key));

  const naloop = require('./kaartnaloop')(ctx);
  Object.assign(ctx, { evenement: { naloop, makerBeeld, verkocht, begonnen, heeftKaartje, mijnKaartjes, lopend: k => (loopt(k.evenement) ? k.evenement : null) } });
  return { podiumEvenement: Object.freeze({ zet: plan, afgelasten, kaartjeTerug: terugvragen,
    naloop: () => naloop.vraagNa(), naloopNodig: naloop.nodig,
    // wat hij hoort voor hij zijn account wist (opzet/geldbijwissen.js)
    onzeker: key => naloop.onzeker(key).filter(([, p]) => !naloop.bewijs(p)).map(([, p]) => ({ wat: 'uw kaartje voor ' + p.titel })),
    // wie zijn account wist geeft eerst terug wat hij nog moet leveren (opzet/routes.js, eerstGeldTerug)
    weggaan: async (key) => { await naloop.vraagNa({ koper: key, meteen: true }); return kanaalVan(key) ? afgelasten(key) : null; } }) };
};
Object.assign(module.exports, { beeld, geldigTot });
