/* Voorstelvorming van de marketingbalie: afdeling en bron toelaten, tekst
   toetsen en het wachtende voorstel vastleggen. Besluiten en uitvoering blijven
   bij ./balie.js; deze module krijgt alleen diens opslag- en projectiepoorten. */
'use strict';
const crypto = require('crypto');
const { datum } = require('../../lib/klok');
const V = require('./vorm');

module.exports = ({ eigen, save, scho, dossier, openVan, noteer, projecteer, controleerSupport }) => {
  /* `intern` komt uitsluitend van de afdelingsmotor, nooit uit een verzoek. */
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
    if (sup !== V.SUPPORT_UITGANGEN.includes(b.uitgang) || (sup && (b.soort !== 'antwoord' || !intern.supportBron))) {
      return { error: 'Een antwoord op een gastchat maakt alleen de Support-afdeling.', status: 400 };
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
    if (sup) {
      const nee = controleerSupport(code, { concept, uitgang: b.uitgang, gastlijn: { bron: intern.supportBron } });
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
    if (klant) v[klant.veld] = { id: String(intern[klant.veld]), klant: scho(intern.klant, 60), omschrijving: scho(intern.omschrijving, 80) };
    if (intern && intern.regel) v.regel = intern.regel;
    if (intern && intern.afgeleidVan) v.afgeleidVan = String(intern.afgeleidVan);
    rij.push(v);
    noteer(code, v, 'voorstel', v.door);
    save();
    return { ok: true, voorstel: projecteer(code, v) };
  }

  return voorstel;
};
