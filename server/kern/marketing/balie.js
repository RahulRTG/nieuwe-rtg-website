/* MARKETINGBALIE (MARKETING.md par. 1.2). Alleen een mens beslist over een
   voorstel. Aanpassen en goedkeuren binden aan de exact gelezen tekst; een
   behandeld voorstel is een eindpunt. Huisregels toetsen het antwoord.
   Kanaaleigenaren controleren hun actuele bron voor het besluit. Support
   bevestigt bovendien de echte verzending voor status en journaal wijzigen.
   Finance behoudt zijn eigen broncontrole; externe uitgangen blijven concept.
   Het journaal bevat afdrukken, geen kopie van gastinhoud. */
'use strict';

const crypto = require('crypto');
const { datum } = require('../../lib/klok');
const V = require('./vorm');

module.exports = ({ db, save, schoon, dossier, uitgangen, journaal, ontvangers, support }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/balie', bezit: { marketingbalie: 'kaart' } });
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n));
  const uit = uitgangen || {};
  const isSupport = v => !!v.gastlijn || v.uitgang === V.SUPPORT_UITGANG;
  const projecteer = (code, v) => {
    if (!isSupport(v)) return v;
    const s = support && support();
    return s ? s.projecteer(code, v) : { id: v.id, uitgang: V.SUPPORT_UITGANG, status: v.status, op: v.op, concept: '', geblokkeerd: true };
  };
  const controleerSupport = (code, v, ctx) => typeof uit.gastchat === 'function' && typeof uit.gastchat.controleer === 'function'
    ? uit.gastchat.controleer(code, v, ctx)
    : { status: 409, error: 'De actuele gesprekcontrole is niet beschikbaar.' };

  const openVan = (rij) => rij.filter((v) => v.status === 'wacht').length;
  /* Elke stap op de balie een regel in het geketende journaal (./journaal.js). */
  const noteer = (code, v, stap, wie) => journaal && journaal.noteer(code,
    { soort: 'balie', stap, voorstel: v.id, uitgang: v.uitgang, status: v.status, uitgevoerd: !!v.uitgevoerd,
      afhandeling: v.afhandeling || null, concept: journaal.afdruk(v.concept), door: wie });

  function lijst(code) {
    const rij = eigen.kijk('marketingbalie')[code] || [];
    return { ok: true, voorstellen: rij.slice().reverse().map(v => projecteer(code, v)), open: openVan(rij), soorten: V.BALIE_SOORTEN, uitgangen: V.MERK_UITGANGEN,
      journaal: journaal ? journaal.stand(code) : null };
  }

  /* `intern` komt uitsluitend van de afdelingsmotor, nooit uit een verzoek. */
  function voorstel(code, body, door, intern) {
    const b = body || {};
    const d = dossier.huidig(code);
    /* Finance (./finance.js) en Support (./support.js) hebben geen merkdossier
       nodig en gaan langs hun eigen uitgang; uit een verzoek kan niemand zo'n
       voorstel maken, en zij geen merkvoorstel. */
    const fin = !!(intern && intern.factuur);
    const sup = !!(intern && intern.gastlijn);
    if (!V.BALIE_SOORTEN.includes(b.soort)) return { error: 'Onbekende soort voorstel.', status: 400 };
    if (fin !== V.FINANCE_SOORTEN.includes(b.soort) || fin !== (b.uitgang === V.FINANCE_UITGANG)) {
      return { error: 'Dit soort voorstel maakt alleen de Finance-afdeling.', status: 400 };
    }
    if (sup !== (b.uitgang === V.SUPPORT_UITGANG) || (sup && (b.soort !== 'antwoord' || !intern.supportBron))) {
      return { error: 'Een antwoord op een gastchat maakt alleen de Support-afdeling.', status: 400 };
    }
    const eigenAfdeling = fin || sup;
    if (!eigenAfdeling && !d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };
    if (!eigenAfdeling && !d.uitgangen.includes(b.uitgang)) return { error: 'Deze uitgang staat niet in het merkdossier van de zaak.', status: 400 };
    const concept = scho(b.concept, V.GRENZEN.concept);
    if (!concept) return { error: 'Een voorstel heeft een concepttekst.', status: 400 };
    if (sup) {
      const nee = controleerSupport(code, { concept, gastlijn: { bron: intern.supportBron } });
      if (nee) return nee;
    }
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
    if (sup) v.gastlijn = { key: scho(intern.gastlijn, 200), gast: scho(intern.gast, 60), afdeling: scho(intern.afdeling, 60), vraag: String(intern.vraag || ''), spoed: (intern.spoed || []).slice(0, 5), bron: structuredClone(intern.supportBron) };
    if (intern && intern.regel) v.regel = intern.regel;
    if (intern && intern.afgeleidVan) v.afgeleidVan = String(intern.afgeleidVan);
    rij.push(v);
    noteer(code, v, 'voorstel', v.door);
    save();
    return { ok: true, voorstel: projecteer(code, v) };
  }

  /* De route levert het actuele zaak- en managergezag in `ctx`. */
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
      if (isSupport(v)) {
        const nee = controleerSupport(code, { ...v, concept: b.concept }, ctx);
        if (nee) return nee;
      }
      const concept = scho(b.concept, V.GRENZEN.concept);
      if (!concept) return { error: 'Een voorstel heeft een concepttekst.', status: 400 };
      v.concept = concept;
      v.treffers = V.toets(concept, dossier.huidig(code), v.soort);
      v.aangepast = { door: wie, op: datum().toISOString() };
      noteer(code, v, 'aangepast', wie);
      save();
      return { ok: true, voorstel: projecteer(code, v) };
    }
    if (actie === 'afwijzen') {
      v.status = 'afgewezen';
      v.besluit = { door: wie, op: datum().toISOString() };
      noteer(code, v, 'afgewezen', wie);
      save();
      return { ok: true, voorstel: projecteer(code, v) };
    }
    if (actie !== 'goedkeuren') return { error: 'Kies goedkeuren, aanpassen of afwijzen.', status: 400 };
    /* Afdelingen hebben een eigen broncontrole; huisregels blijven gelden. */
    const d = dossier.huidig(code);
    const fin = V.FINANCE_SOORTEN.includes(v.soort) && v.uitgang === V.FINANCE_UITGANG && v.factuur;
    const sup = isSupport(v);
    if (sup && (v.soort !== 'antwoord' || v.uitgang !== V.SUPPORT_UITGANG || !v.gastlijn?.bron))
      return { status: 409, error: 'Dit voorstel mist een geldige gesprekbron. Bereid opnieuw voor.' };
    if (!fin && !sup && (!d || !d.uitgangen.includes(v.uitgang)))
      return { error: 'Deze uitgang staat niet meer in het merkdossier. Bekijk de kanaalkeuze opnieuw.', status: 409 };
    if (sup) {
      const nee = controleerSupport(code, v, ctx);
      if (nee) return nee;
    }
    const treffers = V.toets(v.concept, d, v.soort);
    if (treffers.length) {
      return { error: 'Dit concept gaat tegen een regel in. Pas het aan.', status: 422, treffers };
    }
    const overdracht = typeof uit[v.uitgang] === 'function' ? uit[v.uitgang] : null;
    /* Een kanaal mag zijn eigen invoer vooraf puur controleren. Afwijzing
       behandelt het voorstel niet en voert de overdracht niet uit. */
    if (!sup && overdracht && typeof overdracht.controleer === 'function') {
      const nee = overdracht.controleer(code, v, ctx);
      if (nee && nee.error) return { error: nee.error, status: nee.status || 422 };
    }
    /* De kanaaleigenaar herleest ook direct voor de schrijfhandeling. Een
       weigering of onbevestigde uitkomst wordt geen goedgekeurd baliebesluit. */
    const verzonden = sup ? overdracht(code, v, ctx) : null;
    if (sup && !verzonden?.ok) return verzonden || { status: 503, onzeker: true, error: 'De verzending is niet bevestigd.' };
    v.status = 'goedgekeurd';
    v.besluit = { door: wie, op: datum().toISOString() };
    if (overdracht) {
      /* Draaiboeken bepalen hun actuele ontvangers bij uitvoering. */
      const r = verzonden || overdracht(code, v, v.regel ? { ...(ctx || {}), ontvangers: ontvangers ? ontvangers(code, v.regel) : [] } : ctx) || {};
      v.uitgevoerd = !!r.ok;
      v.afhandeling = r.ok ? (['concept', 'bezorgd', 'geplaatst'].includes(r.afhandeling) ? r.afhandeling : 'onbekend') : null;
      v.uitkomst = r.ok ? (scho(r.uitkomst, 200) || null) : null;
      /* Analyse krijgt een Salon-id of aantallen, nooit ontvangers. */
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
    return { ok: true, voorstel: projecteer(code, v) };
  }

  return { lijst, voorstel, beslis };
};
