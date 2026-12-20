/* ============================================================================
   DE MARKETINGBALIE VAN EEN ZAAK (MARKETING.md par. 1.2).

   Een wachtrij van voorstellen. Een voorstel is een concept met een soort, een
   uitgang, een bron (welke agent, op welke dossierversie) en een gewenst
   moment. De manager keurt goed, past aan of wijst af. NIETS GAAT VANZELF DE
   DEUR UIT (MARKETING.md par. 2, grens 1).

   GEMETEN TEGEN WAT ER AL STOND (LAT.md regel 4). Er zijn twee voorgangers met
   dezelfde vorm: de inkoopvoorstellen van kern/agent.js en de grendel op
   publieke berichten in kern/rtfos/berichten.js. Geen van beide kan de motor
   zijn: agent.js zit vast aan `s.agent` en de groothandel, berichten.js aan een
   stad en een verzoek. Twee regels zijn van berichten.js overgenomen:
     - aanpassen en goedkeuren vragen de exact gelezen tekst; een verouderde
       lezing blijft zonder effect en vraagt opnieuw lezen;
     - een besluit is een eindpunt: een afgehandeld voorstel opnieuw beslissen
       geeft 409, zoals in agent.js.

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

module.exports = ({ db, save, schoon, dossier, uitgangen, journaal, ontvangers }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/balie', bezit: { marketingbalie: 'kaart' } });
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n));
  const uit = uitgangen || {};

  const openVan = (rij) => rij.filter((v) => v.status === 'wacht').length;
  /* Elke stap op de balie een regel in het geketende journaal (./journaal.js). */
  const noteer = (code, v, stap, wie) => journaal && journaal.noteer(code,
    { soort: 'balie', stap, voorstel: v.id, uitgang: v.uitgang, status: v.status, uitgevoerd: !!v.uitgevoerd,
      afhandeling: v.afhandeling || null, concept: journaal.afdruk(v.concept), door: wie });

  function lijst(code) {
    const rij = eigen.kijk('marketingbalie')[code] || [];
    return { ok: true, voorstellen: rij.slice().reverse(), open: openVan(rij), soorten: V.BALIE_SOORTEN, uitgangen: V.MERK_UITGANGEN,
      journaal: journaal ? journaal.stand(code) : null };
  }

  /* `intern` komt alleen uit de motor, nooit uit een verzoek: van een draaiboek
     (./draaiboeken.js) de regel die bij het verzenden wordt geteld, van de
     Repurposer (./hergebruik.js) het stuk waarvan dit voorstel is afgeleid. */
  function voorstel(code, body, door, intern) {
    const b = body || {};
    const d = dossier.huidig(code);
    /* Finance (./finance.js) heeft geen merkdossier nodig en gaat altijd langs
       `facturen`; uit een verzoek kan niemand een financevoorstel maken. */
    const fin = !!(intern && intern.factuur);
    if (!V.BALIE_SOORTEN.includes(b.soort)) return { error: 'Onbekende soort voorstel.', status: 400 };
    if (fin !== V.FINANCE_SOORTEN.includes(b.soort) || fin !== (b.uitgang === V.FINANCE_UITGANG)) {
      return { error: 'Dit soort voorstel maakt alleen de Finance-afdeling.', status: 400 };
    }
    if (!fin && !d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };
    if (!fin && !d.uitgangen.includes(b.uitgang)) return { error: 'Deze uitgang staat niet in het merkdossier van de zaak.', status: 400 };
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
    if (fin) v.factuur = { id: String(intern.factuur), nummer: scho(intern.nummer, 40), boeking: intern.boeking ? String(intern.boeking) : null, bron: intern.financeBron || null };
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
    if ((actie === 'aanpassen' || actie === 'goedkeuren') &&
        (typeof b.gezienConcept !== 'string' || b.gezienConcept !== v.concept)) {
      return { error: 'Dit besluit hoort niet bij de huidige tekst. Lees het voorstel opnieuw.', status: 409 };
    }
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
    /* Marketing gebruikt de actuele kanaalkeuze; Finance heeft een eigen,
       uitsluitend intern aangemaakt factuurvoorstel. Huisregels gelden voor beide. */
    const d = dossier.huidig(code);
    const fin = V.FINANCE_SOORTEN.includes(v.soort) && v.uitgang === V.FINANCE_UITGANG && v.factuur;
    if (!fin && (!d || !d.uitgangen.includes(v.uitgang)))
      return { error: 'Deze uitgang staat niet meer in het merkdossier. Bekijk de kanaalkeuze opnieuw.', status: 409 };
    const treffers = V.toets(v.concept, d, v.soort);
    if (treffers.length) {
      return { error: 'Dit concept gaat tegen een regel in. Pas het aan.', status: 422, treffers };
    }
    const overdracht = typeof uit[v.uitgang] === 'function' ? uit[v.uitgang] : null;
    /* Een kanaal mag zijn eigen invoer vooraf puur controleren. Afwijzing
       behandelt het voorstel niet en voert de overdracht niet uit. */
    if (overdracht && typeof overdracht.controleer === 'function') {
      const nee = overdracht.controleer(code, v, ctx);
      if (nee && nee.error) return { error: nee.error, status: nee.status || 422 };
    }
    v.status = 'goedgekeurd';
    v.besluit = { door: wie, op: datum().toISOString() };
    if (overdracht) {
      /* Een draaiboek telt zijn ontvangers NU, op het moment van goedkeuren:
         wie zich intussen afmeldde, valt eruit (MARKETING.md par. 3.2). */
      const r = overdracht(code, v, v.regel ? { ...(ctx || {}), ontvangers: ontvangers ? ontvangers(code, v.regel) : [] } : ctx) || {};
      v.uitgevoerd = !!r.ok;
      v.afhandeling = r.ok ? (['concept', 'bezorgd', 'geplaatst'].includes(r.afhandeling) ? r.afhandeling : 'onbekend') : null;
      v.uitkomst = r.ok ? (scho(r.uitkomst, 200) || null) : null;
      /* Waar het resultaat te vinden is, voor de Post Analyst (./analyse.js): een
         Salon-post of het aantal bezorgde mails. Nooit een ontvanger. */
      const w = r.ok && r.verwijzing;
      if (w && w.soort === 'salon' && w.id) v.verwijzing = { soort: 'salon', id: scho(String(w.id), 40) };
      if (w && w.soort === 'zaakpost') v.verwijzing = { soort: 'zaakpost', bezorgd: Math.max(0, Number(w.bezorgd) || 0) };
      v.uitgangReden = r.ok ? null : scho(r.error || 'de uitgang weigerde', 200);
    } else {
      v.uitgevoerd = false;
      v.afhandeling = null;
      v.uitgangReden = v.uitgang === 'extern'
        ? 'concept om zelf te plaatsen; RTG koppelt geen extern platform'
        : 'deze uitgang is nog niet aangesloten op de balie';
    }
    noteer(code, v, 'goedgekeurd', wie);
    save();
    return { ok: true, voorstel: v };
  }

  return { lijst, voorstel, beslis };
};
