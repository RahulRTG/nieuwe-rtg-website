'use strict';
// Eenvoudige bediening op de bestaande werkruimte, klanten, kansen, projecten
// en taken. Een intern aanbod is nog geen publiek aanbod of partner-toelating.
const V = require('./praktijk-vorm');
module.exports = sctx => {
  const { app, db, save, crypto, kern, werkPoort, log, rid } = sctx;
  const werk = require('./praktijk-werk')(sctx);
  const deel = require('./praktijk-delen')(sctx);
  const leverancier = require('./praktijk-leverancier')(sctx);
  const betalen = require('./praktijk-betalen')(sctx);
  const hash = s => crypto.createHash('sha256').update(s).digest('hex');
  const stuur = (res, r) => { res.set('Cache-Control', 'no-store'); return res.status(r.status || 200).json(r); };
  function poort(req, res, recht) {
    const g = werkPoort(req, res, recht); if (!g) return null;
    if (g.alleenLezen || g.l.extern || !g.rechten.includes('project') || !g.rechten.includes('klant')) {
      stuur(res, { status: 403, error: 'Deze werktafel vraagt rechten voor klanten en projecten.', recht: 'project+klant' }); return null;
    }
    return g;
  }
  function wijzig(g, soort, b, doe, bewaar = save) {
    // Alleen de interne fysieke collectiecompositie geeft een eigen bewaar-
    // callback mee. Invoer bevat nooit deze functie; gewone callers slaan op.
    if (typeof bewaar !== 'function') throw new TypeError('Praktijkbewaring vereist een interne functie.');
    if (typeof b.idem !== 'string' || !/^[\w-]{16,100}$/.test(b.idem)) return V.fout('Een herhaalsleutel is nodig. Vernieuw het formulier.');
    const sleutel = hash((g.l.id || 'beheer') + '|' + soort + '|' + b.idem);
    const inhoud = { ...b }; delete inhoud.idem; delete inhoud.lidToken; delete inhoud.beheerToken;
    const vinger = hash(JSON.stringify(inhoud));
    const oud = V.pak(g.w.praktijkBonnen, sleutel);
    if (oud) {
      if (oud.vinger !== vinger) return V.fout('Deze herhaalsleutel hoort bij andere gegevens.', 409);
      return ['delen', 'leverancier'].includes(soort) ? V.fout('De handeling is al verwerkt. Vernieuw het overzicht; maak zo nodig een nieuwe link.', 409) : oud.antwoord;
    }
    if (Object.keys(g.w.praktijkBonnen || {}).length >= 20000) return V.fout('Het bewaarlimiet is bereikt. Neem contact op met RTG.', 429);
    const r = doe();
    if (!r.error) {
      (g.w.praktijkBonnen || (g.w.praktijkBonnen = {}))[sleutel] = { vinger,
        antwoord: ['delen', 'leverancier'].includes(soort) ? { ok: true } : JSON.parse(JSON.stringify(r)) };
      bewaar();
    }
    return r;
  }
  const functies = {
    inrichten(g, b) {
      const p = V.profiel(b); if (p.error) return p;
      if (b.versie !== (g.w.praktijkProfiel?.versie || 0)) return V.fout('De inrichting is gewijzigd. Vernieuw eerst.', 409);
      if (g.w.praktijkProfiel && p.valuta !== g.w.praktijkProfiel.valuta && Object.keys(g.w.praktijkAanbod || {}).length)
        return V.fout('De valuta van bestaand aanbod kan niet achteraf veranderen.', 409);
      g.w.praktijkProfiel = { ...p, versie: (g.w.praktijkProfiel?.versie || 0) + 1 };
      log(g.w, g.l, 'praktijk-ingericht', g.w.code); return { ok: true };
    },
    aanbod(g, b) {
      if (!g.w.praktijkProfiel) return V.fout('Richt eerst uw werkplek in.', 409);
      const a = V.aanbod(b); if (a.error) return a;
      const oud = b.aanbodId && V.pak(g.w.praktijkAanbod, b.aanbodId);
      if (b.aanbodId && !oud) return V.fout('Dit aanbod is niet gevonden.', 404);
      if (oud && b.versie !== oud.versie) return V.fout('Dit aanbod is gewijzigd. Vernieuw eerst.', 409);
      if (!oud && Object.keys(g.w.praktijkAanbod || {}).length >= 500) return V.fout('Maximaal 500 onderdelen per werkplek.', 429);
      const id = oud ? oud.id : rid(8);
      (g.w.praktijkAanbod || (g.w.praktijkAanbod = {}))[id] = { ...a, id, versie: (oud?.versie || 0) + 1 };
      log(g.w, g.l, 'praktijk-aanbod', id); return { ok: true, aanbodId: id };
    },
    vraag: (g, b) => werk.vraag(g.w, g.l, b),
    stap: (g, b) => werk.stap(g.w, g.l, b),
    delen: (g, b) => deel.delen(g.w, g.l, b),
    leverancier: leverancier.handeling,
    betaalverzoek: betalen.instellen
  };
  app.post('/api/bedrijf/praktijk/beeld', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const uit = V.beeld(g.w, req.body || {});
    if (uit.error) return stuur(res, uit);
    uit.werk.forEach(x => { x.betaling = betalen.beeld(g.w,V.project(g.w,x.id),x); });
    stuur(res, { ...uit, rechten: g.rechten });
  });
  async function praktijkMutatie(req, res, soort) {
    let r;
    await kern.bijeen(() => {
      const g = poort(req, res, ['inrichten', 'aanbod', 'delen'].includes(soort) ? 'werkruimte' : 'project');
      if (!g) return;
      if (soort === 'stap' && require('./praktijk-aanpassing').STAPPEN.includes(req.body?.stap) &&
          (g.directie || !g.l.id || !['geld', 'geld.goedkeuren'].every(recht => g.rechten.includes(recht)))) {
        r = { ...V.fout('Budget en afspraakwijzigingen vragen een persoonlijk account met financiële goedkeuringsrechten.', 403), recht: 'geld.goedkeuren' }; return;
      }
      if (['leverancier','betaalverzoek'].includes(soort) &&
          !['werkruimte','geld','geld.goedkeuren'].every(recht => g.rechten.includes(recht))) {
        r = V.fout('U heeft ook werkruimtebeheer en financiële goedkeuringsrechten nodig.',403); return;
      }
      // Rechten, versie, idempotentie en mutatie staan samen in de requestcommit.
      const b = (Object.hasOwn(req, 'body') && req.body) || {}; r = wijzig(g, soort, b, () => functies[soort](g, b));
    }, { duurzaam: true });
    if (r) stuur(res, r);
  }
  app.post('/api/bedrijf/praktijk/inrichten', (req, res) => praktijkMutatie(req, res, 'inrichten'));
  app.post('/api/bedrijf/praktijk/aanbod', (req, res) => praktijkMutatie(req, res, 'aanbod'));
  app.post('/api/bedrijf/praktijk/vraag', (req, res) => praktijkMutatie(req, res, 'vraag'));
  app.post('/api/bedrijf/praktijk/stap', (req, res) => praktijkMutatie(req, res, 'stap'));
  app.post('/api/bedrijf/praktijk/delen', (req, res) => praktijkMutatie(req, res, 'delen'));
  app.post('/api/bedrijf/praktijk/leverancier', (req, res) => praktijkMutatie(req, res, 'leverancier'));
  app.post('/api/bedrijf/praktijk/betaalverzoek', (req, res) => praktijkMutatie(req, res, 'betaalverzoek'));
  require('./praktijk-gast')(sctx, deel, stuur, betalen);
  require('./praktijk-leverancier-routes')(sctx, leverancier, stuur);
  require('./praktijk-betalen-routes')(sctx, deel, betalen, stuur);
  return { praktijkBetalen: betalen, praktijk: { beeld: V.beeld, ...functies, wijzig } };
};
