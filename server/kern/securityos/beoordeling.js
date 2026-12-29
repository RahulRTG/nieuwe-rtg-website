'use strict';
// Alleen besluitlogica. Cryptografische verificatie en bestandstoegang wonen
// bij de bestaande releasevertrouwensgrens, nooit in de browser.
const eisen = require('./eisen');
const metingen = require('./meetgrenzen');
const { geldigMoment, netteTekst } = require('../../config/external-release-schema');
const hash = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const tijd = v => geldigMoment(v) ? Date.parse(v) : NaN;
function beoordeel(dossier, context = {}) {
  const fouten = [];
  const voeg = (id, reden) => fouten.push({ id, reden });
  const d = dossier || {}, nu = context.nu;
  if (context.omgeving === 'productie') voeg('DOSSIER', 'onafhankelijke-bewijsverificatie-niet-aangesloten');
  if (!Number.isFinite(nu)) voeg('DOSSIER', 'betrouwbare-beoordelingstijd-ontbreekt');
  if (d.formaat !== 'rtg-securityos-rs5-v1' || d.beleid !== eisen.versie) voeg('DOSSIER', 'beleid-of-formaat-ongeldig');
  if (!/^[a-f0-9]{40,64}$/.test(context.commit || '') || d.commit !== context.commit) voeg('DOSSIER', 'verkeerde-commit');
  if (!hash(context.artifactSha256) || d.artifactSha256 !== context.artifactSha256) voeg('DOSSIER', 'verkeerd-artefact');
  if (!hash(context.scopeSha256) || d.scopeSha256 !== context.scopeSha256) voeg('DOSSIER', 'verkeerde-of-lege-scope');
  if (!['productie', 'testwereld'].includes(context.omgeving) || d.omgeving !== context.omgeving) voeg('DOSSIER', 'verkeerde-omgeving');
  if (!Array.isArray(d.eisen)) voeg('DOSSIER', 'eisenregister-ontbreekt');
  const rijen = Array.isArray(d.eisen) ? d.eisen : [];
  for (const rij of rijen) if (!rij || !eisen.ids.includes(rij.id)) voeg('DOSSIER', 'verweesde-eis');
  for (const id of eisen.ids) {
    const gevonden = rijen.filter(r => r && r.id === id);
    if (gevonden.length !== 1) { voeg(id, gevonden.length ? 'dubbele-eis' : 'bewijs-ontbreekt'); continue; }
    const r = gevonden[0];
    if (r.status !== 'bewezen') voeg(id, 'eis-niet-bewezen');
    if (r.omgeving !== context.omgeving || r.scopeSha256 !== context.scopeSha256) voeg(id, 'bewijs-buiten-scope');
    if (r.versie !== eisen.versie) voeg(id, 'verkeerde-beleidsversie');
    if (!(tijd(r.gemetenOp) <= tijd(r.beoordeeldOp) && tijd(r.beoordeeldOp) <= nu && tijd(r.geldigTot) > nu)) voeg(id, 'bewijs-onbekend-of-verlopen');
    if (!netteTekst(r.eigenaar) || !netteTekst(r.beoordelaar) || r.eigenaar === r.beoordelaar ||
        !netteTekst(r.conclusie) || !netteTekst(r.geldigheidsregel)) voeg(id, 'onafhankelijke-beoordeling-ontbreekt');
    if (!r.bewijs || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(r.bewijs.bestand || '') || !hash(r.bewijs.sha256)) voeg(id, 'bewijsreferentie-ongeldig');
    if (!['test', 'ci', 'operationeel', 'onafhankelijk'].includes(r.bronsoort)) voeg(id, 'bron-onbekend');
    if (id === 'M01' && metingen.beschikbaarheid(r.meetresultaat || {}).status !== 'bewezen')
      voeg(id, 'beschikbaarheid-niet-aangetoond');
    if (['M02', 'M03', 'M04'].includes(id) && metingen.tijdgrens(r.meetresultaat || {},
      id === 'M02' ? 30000 : id === 'M03' ? 60000 : 900000).status !== 'bewezen')
      voeg(id, 'tijdgrens-niet-aangetoond');
    if (id === 'M05' && metingen.transacties(r.meetresultaat || {}).status !== 'bewezen')
      voeg(id, 'transactieduurzaamheid-niet-aangetoond');
    if (context.omgeving === 'productie' && (r.simulatie !== false ||
        (eisen.extern.includes(id) && r.bronsoort !== 'onafhankelijk'))) voeg(id, 'praktijkbewijs-ontbreekt');
    if (id.startsWith('T')) {
      const m = r.meetresultaat || {};
      if (r.commit !== context.commit || r.artifactSha256 !== context.artifactSha256 ||
          !Number.isSafeInteger(m.tests) || m.tests < 1 || m.geslaagd !== m.tests ||
          m.gefaald !== 0 || m.overgeslagen !== 0 || m.geannuleerd !== 0 || m.todo !== 0)
        voeg(id, 'verplichte-toetsuitslag-ongeldig');
    }
    if (eisen.groepen.certificaten.includes(id)) {
      const c = r.certificaat || {};
      if (c.status !== 'geldig' || !netteTekst(c.editie) || !netteTekst(c.instelling) ||
          !netteTekst(c.referentie) || !netteTekst(c.bevoegdheidBron) ||
          !['extern-register', 'onafhankelijke-controle'].includes(c.verificatiemethode) ||
          !(tijd(c.geverifieerdOp) <= nu && tijd(c.vervaltOp) > nu && tijd(c.toezichtUiterlijk) > nu) ||
          c.scopeSha256 !== context.scopeSha256 || c.openBlokkades !== 0)
        voeg(id, 'certificering-niet-onafhankelijk-en-actueel');
    }
    if (id === 'NIST-TIER4') {
      const n = r.tier4 || {};
      if (n.risicobestuur !== 'aangetoond' || n.risicobeheer !== 'aangetoond' ||
          !netteTekst(n.verantwoordelijke) || !netteTekst(n.besluitreferentie) ||
          !['Govern', 'Identify', 'Protect', 'Detect', 'Respond', 'Recover'].every(f =>
            n.profielen?.[f]?.actueel && n.profielen[f].doel && n.profielen[f].openVerschillen === 0))
        voeg(id, 'organisatiebeoordeling-onvolledig');
    }
  }
  const blok = selectie => fouten.filter(f => f.id === 'DOSSIER' || selectie.includes(f.id));
  const besluit = selectie => ({ status:blok(selectie).length ? 'geblokkeerd' : 'akkoord', blokkades:blok(selectie) });
  const implementatie = [...eisen.groepen.werkpakketten, ...eisen.groepen.capaciteiten];
  const technisch = [...eisen.groepen.proeven, 'ASVS-L3', 'SLSA-BUILD-L3', 'ZERO-TRUST'];
  const besluiten = {
    implementatie:besluit(implementatie), technisch:besluit(technisch),
    tier4:besluit([...eisen.groepen.bestuur, 'NIST-TIER4']),
    certificering:besluit([...eisen.groepen.certificaten, ...eisen.groepen.basis.filter(id => id !== 'NIST-TIER4')]),
    rs5:besluit(eisen.ids)
  };
  // Een pure uitslag kan nooit machtiging zijn: alleen de onafhankelijke
  // releaseverificateur kan de vereiste handtekeningen en bewijsbytes lezen.
  return { beleid:eisen.versie, omgeving:context.omgeving || 'onbekend', besluiten,
    dossierCompleet:fouten.length === 0, productievrijgave:false, blokkades:fouten };
}
module.exports = { beoordeel };
