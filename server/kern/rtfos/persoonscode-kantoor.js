/* Kantoorhandelingen voor een persoonscode die precies EEN dossier opent.
   Deelnemers en vrijwilligers delen deze lifecycle. Het domein bepaalt zijn
   deur, scope, auditlabel en taal; de code en binding wijzigen samen onder het
   bestaande collectieslot. Donateurs met gegroepeerde giften horen hier niet.
   De precheck is nooit gezag: na wachten wordt de deur opnieuw getoetst aan
   tx.staat. Geen nieuwe autoriteitslaag en geen zelfstandige opslag. */
'use strict';

module.exports = ({ S, audit, codelevenscyclus, deur, deurIn, rijVan,
  prefix, doel, soort, scope, auditNaam, naamVan, uitgifteMelding, rotatieMelding }) => {
  const opties = b => ({
    geldig_dagen: b && (b.geldig_dagen || b.geldigDagen),
    max_gebruik: b && (b.max_gebruik || b.maxGebruik)
  });
  const invoer = (w, rij, b) => Object.assign({
    prefix, issuer: w.key, doel, scope: Object.values(scope),
    onderwerp: { soort, id: rij.id }
  }, opties(b));

  function codeVoor(req, id, b) {
    const vooraf = deur(req, id);
    if (vooraf.fout) return vooraf.fout;
    if (rijVan(vooraf).persoonscode_id) {
      return { status: 409, error: 'Er is al een uitgegeven code. Gebruik roteren om een nieuwe code uit te geven en de oude direct te sluiten.' };
    }
    return codelevenscyclus.transactie(tx => {
      const staat = tx.staat || S();
      const d = deurIn(req, id, staat);
      if (d.fout) return d.fout;
      const rij = rijVan(d);
      if (rij.persoonscode_id) return { status: 409, error: 'Er is intussen al een code uitgegeven. Roteer die code.' };
      delete rij.code;
      const r = tx.uitgeven(invoer(d.w, rij, b));
      if (!r.ok) return r;
      rij.persoonscode_id = r.toegang.id;
      audit(d.w.key, auditNaam + '.code-uitgegeven', naamVan(rij),
        'rotatie 1; vervalt ' + r.toegang.expires_at, staat);
      return { ok: true, code: r.code, toegang: r.toegang, melding: uitgifteMelding(rij) };
    });
  }

  function codeIntrekken(req, id, reden) {
    const vooraf = deur(req, id);
    if (vooraf.fout) return vooraf.fout;
    return codelevenscyclus.transactie(tx => {
      const staat = tx.staat || S();
      const d = deurIn(req, id, staat);
      if (d.fout) return d.fout;
      const rij = rijVan(d);
      let toegang = null;
      if (rij.persoonscode_id) {
        const r = tx.intrekken(rij.persoonscode_id, d.w.key, reden);
        if (!r.ok) return r;
        toegang = r.toegang;
      }
      delete rij.code;
      audit(d.w.key, auditNaam + '.code-ingetrokken', naamVan(rij), String(reden || 'geen reden'), staat);
      return { ok: true, ingetrokken: true, toegang };
    });
  }

  function codeRoteren(req, id, b) {
    const vooraf = deur(req, id);
    if (vooraf.fout) return vooraf.fout;
    return codelevenscyclus.transactie(tx => {
      const staat = tx.staat || S();
      const d = deurIn(req, id, staat);
      if (d.fout) return d.fout;
      const rij = rijVan(d);
      const r = rij.persoonscode_id
        ? tx.roteer(rij.persoonscode_id, Object.assign({ prefix, issuer: d.w.key,
          reden: b && b.reden }, opties(b)))
        : tx.uitgeven(invoer(d.w, rij, b));
      if (!r.ok) return r;
      delete rij.code;
      rij.persoonscode_id = r.toegang.id;
      audit(d.w.key, auditNaam + '.code-geroteerd', naamVan(rij), 'rotatie ' + r.toegang.rotatie, staat);
      return { ok: true, code: r.code, toegang: r.toegang, melding: rotatieMelding(rij) };
    });
  }

  return { codeVoor, codeIntrekken, codeRoteren };
};
