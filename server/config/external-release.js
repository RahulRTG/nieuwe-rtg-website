'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const trust = require('./release-trust');
const machine = require('./external-machine-evidence');
const { FORMAAT, MAX_DOSSIER_BYTES, MAX_BEWIJS_BYTES, ALLE_CONTROLES,
  GELD_CONTROLES, MACHINE_CONTROLES, RUNNER_CONTROLES, FOUNDATION_CONTROLES,
  fout, netteTekst, geldigMoment, veiligeBestandsnaam, controleerStructuur } = require('./external-release-schema');

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
/* Waarom een handtekening niet telt. Een Node die ML-DSA-87 niet kan nakijken heeft
   geen valse handtekening gezien, maar goedgekeurd heeft hij evenmin iets. */
const NIET_NA_TE_KIJKEN = 'runtime-kan-ml-dsa-87-niet-nakijken:node-24.7-of-nieuwer';
const TELT_NIET = Object.freeze({ HYBRIDE_RUNTIME:NIET_NA_TE_KIJKEN, ALLEEN_ED25519:'handtekening-mist-ml-dsa-87' });

function leesRegulier(bestand, maximum) {
  const vlaggen = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0);
  let fd;
  try {
    const voor = fs.lstatSync(bestand);
    if (!voor.isFile() || voor.isSymbolicLink() || voor.size < 1 || voor.size > maximum)
      throw new Error('geen begrensd regulier bestand');
    fd = fs.openSync(bestand, vlaggen);
    const tijdens = fs.fstatSync(fd);
    if (!tijdens.isFile() || tijdens.size !== voor.size) throw new Error('bestand veranderde tijdens openen');
    const bytes = fs.readFileSync(fd);
    const na = fs.fstatSync(fd);
    if (na.size !== tijdens.size || bytes.length !== tijdens.size)
      throw new Error('bestand veranderde tijdens lezen');
    return bytes;
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}

function controleerBestanden({ dossierPad, handtekeningPad, bewijsRoot, sleutelPad, trustRoot,
  releaseCommit, vereisteControles = ALLE_CONTROLES, eisFoundationOpen = false } = {}) {
  try {
    const dossierBytes = leesRegulier(dossierPad, MAX_DOSSIER_BYTES);
    let dossier;
    try { dossier = JSON.parse(dossierBytes.toString('utf8')); }
    catch (e) { return fout('dossier-onleesbaar'); }
    if (!trustRoot || path.resolve(sleutelPad) !== path.resolve(trustRoot, trust.ROLES.EVIDENCE.publicFile))
      return fout('verkeerd-evidence-vertrouwensanker');
    let ankers;
    try { ankers = trust.anchors(trustRoot); } catch (e) { return fout('vertrouwensanker-ontbreekt'); }
    const anker = ankers.EVIDENCE;
    const structuur = controleerStructuur(dossier, releaseCommit, vereisteControles,
      { eisFoundationOpen, domein:anker.domein });
    if (!structuur.ok) return structuur;
    const handtekeningTekst = leesRegulier(handtekeningPad, trust.MAX_HANDTEKENING).toString('ascii').trim();
    const getekend = trust.beoordeel('EVIDENCE', dossierBytes, handtekeningTekst, anker);
    if (!getekend.ok) return fout(TELT_NIET[getekend.code] || 'handtekening-klopt-niet');

    const bewijsMapStat = fs.lstatSync(bewijsRoot);
    if (!bewijsMapStat.isDirectory() || bewijsMapStat.isSymbolicLink())
      return fout('bewijsmap-onbruikbaar');
    const bestanden = [], rapporten = new Map();
    for (const naam of vereisteControles) {
      const dossierControle = dossier.controles[naam];
      const bewijs = dossierControle.bewijs;
      const bytes = leesRegulier(path.join(bewijsRoot, bewijs.bestand), MAX_BEWIJS_BYTES);
      const echt = sha256(bytes);
      if (echt !== String(bewijs.sha256).toLowerCase()) return fout('bewijsbytes-wijken-af:' + naam);
      if (MACHINE_CONTROLES.includes(naam))
        rapporten.set(naam, machine.machineRapport(bytes, naam, structuur.commit, dossierControle.status,
          { trustRoot, buildAnchor:ankers.BUILD }));
      bestanden.push({ controle:naam, bestand:bewijs.bestand, sha256:echt, bytes:bytes.length });
    }
    const moneyMode = GELD_CONTROLES.every(naam => rapporten.has(naam)) ? machine.geldKeten(rapporten) : null;
    const foundation = dossier.controles && dossier.controles.foundationMinderjarigen;
    return { ok:true, reden:'ondertekend-bewijs-geldig', commit:structuur.commit,
      dossierSha256:sha256(dossierBytes), handtekeningSha256:sha256(Buffer.from(handtekeningTekst, 'ascii')),
      sleutelSha256:anker.sha256, bewijsBestanden:bestanden, moneyMode,
      foundation:foundation ? { vrijgave:foundation.vrijgave,
        leeftijdscontrole:foundation.leeftijdscontrole, moderatie:foundation.moderatie } : null };
  } catch (e) {
    if (e && ['ENOENT', 'ENOTDIR'].includes(e.code)) return fout('bewijsbestand-ontbreekt');
    if (trust.isRuntimeFout(e)) return fout(NIET_NA_TE_KIJKEN);
    if (e && /^(?:machine-|runner-|image-|rail-|geldketen-|lokaal-)/.test(String(e.message || '')))
      return fout(e.message);
    return fout('bewijsbestand-onbruikbaar');
  }
}

function padenVoorDossier(dossierPad, root) {
  const basis = path.dirname(dossierPad);
  return { dossierPad, handtekeningPad:path.join(basis, 'external-release.sig'),
    bewijsRoot:path.join(basis, 'external-evidence'),
    sleutelPad:path.join(root, trust.ROLES.EVIDENCE.publicFile), trustRoot:root };
}

function controleerReleaseRoot(root, releaseCommit) {
  const dossierPad = path.join(root, '.release', 'external-release.json');
  return controleerBestanden({ ...padenVoorDossier(dossierPad, root), releaseCommit,
    vereisteControles:ALLE_CONTROLES });
}

function samenvatting(controle) {
  if (!controle || !controle.ok) return { ok:false, reden:(controle && controle.reden) || 'controle-ontbreekt' };
  return { ok:true, reden:controle.reden, commit:controle.commit,
    dossierSha256:controle.dossierSha256, handtekeningSha256:controle.handtekeningSha256,
    sleutelSha256:controle.sleutelSha256, bewijsBestanden:controle.bewijsBestanden,
    moneyMode:controle.moneyMode,
    foundation:controle.foundation };
}

function foundationReleaseBlokkades(controle, runtime) {
  const uit = [];
  const f = controle && controle.foundation || {};
  const open = f.vrijgave === 'OPEN' && f.leeftijdscontrole === 'PASS' && f.moderatie === 'PASS';
  const gesloten = f.vrijgave === 'GESLOTEN' && f.leeftijdscontrole === 'NIET_VRIJGEGEVEN' &&
    f.moderatie === 'NIET_VRIJGEGEVEN';
  if (!open && !gesloten)
    uit.push('Het externe dossier legt de Foundation-minderjarigenstand niet geldig vast.');
  if (!runtime || typeof runtime.aangevraagd !== 'boolean' ||
      typeof runtime.vrijgegeven !== 'boolean') {
    uit.push('Go-livebewijs mist de server-side Foundation-minderjarigenstand.');
    return uit;
  }
  if (runtime.aangevraagd && (!runtime.vrijgegeven || !open))
    uit.push('Beschermde Foundation-functies zijn aangevraagd zonder volledige externe vrijgave.');
  if (!runtime.aangevraagd && runtime.vrijgegeven)
    uit.push('Foundation meldt vrijgave zonder dat de server-side featuregate is aangevraagd.');
  return uit;
}

module.exports = { FORMAAT, MAX_DOSSIER_BYTES, MAX_BEWIJS_BYTES, ALLE_CONTROLES,
  GELD_CONTROLES, MACHINE_CONTROLES, RUNNER_CONTROLES,
  FOUNDATION_CONTROLES, sha256, netteTekst, geldigMoment, veiligeBestandsnaam,
  leesRegulier, controleerStructuur, controleerBestanden, padenVoorDossier,
  controleerReleaseRoot, samenvatting, foundationReleaseBlokkades };
