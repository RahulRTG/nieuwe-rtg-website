/* ============================================================================
   DE MARKETINGBALIE VAN EEN ZAAK (MARKETING.md par. 1.2).

   Een wachtrij van voorstellen. Een voorstel is een concept met een soort, een
   uitgang, een bron (welke agent, op welke dossierversie) en een gewenst
   moment. De manager keurt goed, past aan of wijst af. NIETS GAAT VANZELF DE
   DEUR UIT (MARKETING.md par. 2, grens 1).

   Twee regels uit kern/rtfos/berichten.js en kern/agent.js (LAT.md regel 4):
   goedkeuren gaat over DEZE tekst, en een besluit is een eindpunt (409).

   DE UITGANG. Goedkeuren zet het voorstel op `goedgekeurd` en geeft het aan de
   eigenaar van zijn uitgang. Die eigenaren worden aangereikt (`uitgangen`
   hieronder, door injectie, nooit door require: dan zou dit domein een
   onverklaarde rand naar een ander krijgen); de routelaag doet dat in
   routes/supplier/marketing-uitgangen.js. Zegt de uitgang wat hij deed, dan
   staat dat in `uitkomst`; weigert hij, of is er geen, dan is `uitgevoerd`
   false met de reden erbij -- nooit verzwegen. Een `extern`-voorstel is per
   besluit een concept dat de ondernemer zelf plaatst (MARKETING.md par. 3.1).

   De huisregels houden goedkeuren tegen (./vorm.js toets). Opslaan als voorstel
   mag wel, met de treffers erbij: anders kan een agent een fout niet tonen en
   kan de ondernemer hem niet verbeteren. */
'use strict';

const crypto = require('crypto');
const { datum } = require('../../lib/klok');
const V = require('./vorm');
const U = require('./uitkomst');

module.exports = ({ db, save, schoon, dossier, uitgangen, journaal, ontvangers }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/balie', bezit: { marketingbalie: 'kaart' } });
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n));
  const uit = uitgangen || {};

  const openVan = (rij) => rij.filter((v) => v.status === 'wacht').length;
  /* Elke stap op de balie een regel in het geketende journaal (./journaal.js). */
  const noteer = (code, v, stap, wie) => journaal && journaal.noteer(code,
    { soort: 'balie', stap, voorstel: v.id, uitgang: v.uitgang, status: v.status, uitgevoerd: !!v.uitgevoerd, concept: journaal.afdruk(v.concept), door: wie });

  function lijst(code, opties = {}) {
    const bewaard = eigen.kijk('marketingbalie')[code];
    if (opties.overzicht === true && bewaard !== undefined && !Array.isArray(bewaard))
      throw new Error('marketing: ongeldige leesvorm');
    const rij = bewaard || [];
    if (opties.overzicht === true) return { ok: true, voorstellen: rij.slice(-4).reverse()
      .map(v => ({ soort: v.soort, status: v.status, uitgang: v.uitgang })),
      uitleg: 'Uw voorstellen en hun opgeslagen status. Goedkeuring bevestigt geen externe uitvoering.' };
    return { ok: true, voorstellen: rij.slice().reverse(), open: openVan(rij), soorten: V.BALIE_SOORTEN, uitgangen: V.MERK_UITGANGEN,
      journaal: journaal ? journaal.stand(code) : null };
  }

  /* `intern` komt alleen uit de motor, nooit uit een verzoek: van een draaiboek
     (./draaiboeken.js) de regel die bij het verzenden wordt geteld, van de
     Repurposer (./hergebruik.js) het stuk waarvan dit voorstel is afgeleid. */
  function voorstel(code, body, door, intern) {
    const b = body || {};
    const d = dossier.huidig(code);
    /* De afdelingen (finance, support, V.KLANTAFDELINGEN) hebben geen merkdossier
       nodig en een eigen uitgang; zo'n voorstel komt nooit uit een verzoek. */
    const fin = !!(intern && intern.factuur);
    const sup = !!(intern && intern.gastlijn);
    if (!V.BALIE_SOORTEN.includes(b.soort)) return { error: 'Onbekende soort voorstel.', status: 400 };
    if (fin !== V.FINANCE_SOORTEN.includes(b.soort) || fin !== (b.uitgang === V.FINANCE_UITGANG)) {
      return { error: 'Dit soort voorstel maakt alleen de Finance-afdeling.', status: 400 };
    }
    if (sup !== V.SUPPORT_UITGANGEN.includes(b.uitgang) || (sup && b.soort !== 'antwoord')) {
      return { error: 'Een antwoord aan een gast, klant of melder maakt alleen de Support-afdeling.', status: 400 };
    }
    /* Een soort kan bij meer dan een afdeling horen (opvolging: vakofferte of
       Werk OS-kans); uitgang en bron moeten dan bij dezelfde afdeling passen. */
    for (const a of V.KLANTAFDELINGEN) {
      const ja = !!(intern && intern[a.veld]);
      if (ja !== (b.uitgang === a.uitgang) || (ja && !a.soorten.includes(b.soort))) return { error: a.fout, status: 400 };
    }
    const klant = V.KLANTAFDELINGEN.find((a) => intern && intern[a.veld]);
    const klantSoort = V.KLANTAFDELINGEN.find((a) => a.soorten.includes(b.soort));
    if (!klant && klantSoort) return { error: klantSoort.fout, status: 400 };
    const eigenAfdeling = fin || sup || !!klant;
    if (!eigenAfdeling && !d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };
    if (!eigenAfdeling && !d.uitgangen.includes(b.uitgang)) return { error: 'Deze uitgang staat niet in het merkdossier van de zaak.', status: 400 };
    const concept = scho(b.concept, V.GRENZEN.concept);
    if (!concept) return { error: 'Een voorstel heeft een concepttekst.', status: 400 };
    const moment = b.moment && !Number.isNaN(Date.parse(b.moment)) ? new Date(b.moment).toISOString() : null;
    const alles = eigen.bak('marketingbalie');
    const rij = (alles[code] = alles[code] || []);
    if (openVan(rij) >= V.GRENZEN.open) {
      return { error: 'De balie is vol: handel eerst open voorstellen af.', status: 409 };
    }
    const v = {
      id: crypto.randomBytes(6).toString('hex'),
      soort: b.soort, uitgang: b.uitgang, concept, moment,
      bron: { agent: scho(b.agent, 40) || 'handmatig', dossierversie: d ? d.versie : null },
      status: 'wacht', op: datum().toISOString(), door: scho(door, 80) || 'manager',
      treffers: V.toets(concept, d, b.soort), uitgevoerd: false
    };
    if (fin) v.factuur = { id: String(intern.factuur), nummer: scho(intern.nummer, 40), boeking: intern.boeking ? String(intern.boeking) : null };
    if (sup) v.gastlijn = { key: scho(intern.gastlijn, 200), gast: scho(intern.gast, 60), afdeling: scho(intern.afdeling, 60), vraag: scho(intern.vraag, 600), spoed: (intern.spoed || []).slice(0, 5) };
    if (klant) v[klant.veld] = { id: String(intern[klant.veld]), klant: scho(intern.klant, 60), omschrijving: scho(intern.omschrijving, 80) };
    if (intern && intern.regel) v.regel = intern.regel;
    if (intern && intern.afgeleidVan) v.afgeleidVan = String(intern.afgeleidVan);
    rij.push(v);
    noteer(code, v, 'voorstel', v.door);
    save();
    return { ok: true, voorstel: v };
  }

  /* `ctx` gaat ongezien door naar de uitgang (de route geeft de zaak en de
     manager mee); de balie zelf leest er niets uit. */
  function beslis(code, body, door, ctx) {
    const b = body || {};
    const rij = eigen.kijk('marketingbalie')[code] || [];
    const v = rij.find((x) => x.id === String(b.id || ''));
    if (!v) return { error: 'Voorstel niet gevonden.', status: 404 };
    if (v.status !== 'wacht') return { error: 'Dit voorstel is al behandeld.', status: 409 };
    const actie = b.actie;
    const wie = scho(door, 80) || 'manager';
    /* De Graphic Designer (./studio.js): alleen eigen beeld, met naam; leeg haalt het weg. */
    if (b.beeld !== undefined && v.uitgang === 'salon' && actie !== 'afwijzen') v.beeld = V.beeldOf(b.beeld, scho);
    if (actie === 'aanpassen') {
      const concept = scho(b.concept, V.GRENZEN.concept);
      if (!concept) return { error: 'Een voorstel heeft een concepttekst.', status: 400 };
      v.concept = concept;
      v.treffers = V.toets(concept, dossier.huidig(code), v.soort);
      v.aangepast = { door: wie, op: datum().toISOString() };
      noteer(code, v, 'aangepast', wie);
      save();
      return { ok: true, voorstel: v };
    }
    if (actie === 'afwijzen') {
      v.status = 'afgewezen';
      v.besluit = { door: wie, op: datum().toISOString() };
      noteer(code, v, 'afgewezen', wie);
      save();
      return { ok: true, voorstel: v };
    }
    if (actie !== 'goedkeuren') return { error: 'Kies goedkeuren, aanpassen of afwijzen.', status: 400 };
    /* De huisregels opnieuw tegen het concept van NU, met het dossier van nu. */
    const treffers = V.toets(v.concept, dossier.huidig(code), v.soort);
    if (treffers.length) {
      return { error: 'Dit concept gaat tegen een regel in. Pas het aan.', status: 422, treffers };
    }
    /* De Scheduler: een moment bij goedkeuren; leeg laat het staande moment. */
    if (b.moment) {
      const t = Date.parse(b.moment);
      if (!Number.isFinite(t) || t > datum().getTime() + 366 * 86400000) return { error: 'Kies een geldig moment, binnen een jaar.', status: 400 };
      v.moment = new Date(t).toISOString();
    }
    v.status = 'goedgekeurd';
    v.besluit = { door: wie, op: datum().toISOString() };
    const overdracht = typeof uit[v.uitgang] === 'function' ? uit[v.uitgang] : null;
    const klaar = (r) => {
      if (r) U.pasToe(v, r, scho); else U.zonderUitgang(v);
      noteer(code, v, 'goedgekeurd', wie);
      save();
      return { ok: true, voorstel: v };
    };
    if (!overdracht) return klaar(null);
    /* Een draaiboek telt zijn ontvangers NU, op het moment van goedkeuren:
       wie zich intussen afmeldde, valt eruit (MARKETING.md par. 3.2). */
    return U.wacht(overdracht(code, v, v.regel ? { ...(ctx || {}), ontvangers: ontvangers ? ontvangers(code, v.regel) : [] } : ctx), klaar);
  }

  return { lijst, voorstel, beslis };
};
