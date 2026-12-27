/* Vorm en beleidsvoorwaarden van het externe vrijgavedossier. Deze eigenaar
   leest geen bestanden en accepteert geen handtekening; external-release.js
   verifieert de bytes, sleutels en bewijsrapporten. */
'use strict';
const machine = require('./external-machine-evidence');
const FORMAAT = 'rtg-external-release-v3';
const MAX_DOSSIER_BYTES = 64 * 1024;
const MAX_BEWIJS_BYTES = 32 * 1024 * 1024;
const ALLE_CONTROLES = Object.freeze([
  'tlsDdosRand', 'onafhankelijkePentest', 'juridischeVrijgave',
  'privacyDpia', 'backupHerstel', 'deploymentRollback',
  'observabilityIncident',
  'paymentProvider', 'payoutProvider', 'webhookDelivery',
  'refundPayoutSettlement', 'reconciliation',
  'emailDeliveryRecovery', 'smsDelivery', 'malwareDefinitionsScan',
  'objectStorage', 'imageVulnerabilityScan', 'connectionRealtime',
  'foundationMinderjarigen'
]);
const { GELD_CONTROLES, MACHINE_CONTROLES, RUNNER_CONTROLES } = machine;
const FOUNDATION_CONTROLES = Object.freeze([
  'juridischeVrijgave', 'privacyDpia', 'foundationMinderjarigen'
]);
function fout(reden) { return { ok:false, reden }; }
function netteTekst(waarde, min = 1, max = 512) {
  const tekst = typeof waarde === 'string' ? waarde.trim() : '';
  return tekst.length >= min && tekst.length <= max && !/[\0\r\n]/.test(tekst) &&
    !/VUL-IN|PLACEHOLDER|VOORBEELD/i.test(tekst);
}
function geldigMoment(waarde) {
  if (!netteTekst(waarde, 20, 40)) return false;
  const tijd = Date.parse(waarde);
  return Number.isFinite(tijd) && new Date(tijd).toISOString() === waarde;
}
function veiligeBestandsnaam(waarde) {
  return typeof waarde === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(waarde);
}

/* `opties.domein` komt uit het EVIDENCE-anker van de release en niet uit het
   dossier. Zonder domein is er niets om tegen te houden, en dan is het nee. */
function controleerStructuur(dossier, releaseCommit, vereisteControles, opties = {}) {
  if (!dossier || typeof dossier !== 'object' || Array.isArray(dossier) ||
      dossier.formaat !== FORMAAT || dossier.geslaagd !== true) return fout('dossier-niet-groen');
  if (!opties.domein || dossier.ondertekenDomein !== opties.domein)
    return fout('ondertekendomein-is-niet:' + (opties.domein || 'onbekend'));
  const commit = String(dossier.commit || '').toLowerCase();
  const verwacht = String(releaseCommit || '').toLowerCase();
  if (!/^[a-f0-9]{40,64}$/.test(commit) || !/^[a-f0-9]{40,64}$/.test(verwacht) || commit !== verwacht)
    return fout('releasecommit-wijkt-af');
  if (!netteTekst(dossier.goedgekeurdDoor, 3, 160) || !geldigMoment(dossier.goedgekeurdAt))
    return fout('goedkeuring-ongeldig');
  for (const naam of vereisteControles) {
    const controle = dossier.controles && dossier.controles[naam];
    const buitenRail = GELD_CONTROLES.includes(naam) && controle && controle.status === 'OUT_OF_SCOPE';
    if (!controle || (controle.status !== 'PASS' && !buitenRail))
      return fout('controle-niet-pass:' + naam);
    if (!controle.bewijs || typeof controle.bewijs !== 'object' ||
        !veiligeBestandsnaam(controle.bewijs.bestand) ||
        !/^[a-f0-9]{64}$/i.test(String(controle.bewijs.sha256 || '')))
      return fout('bewijs-ongeldig:' + naam);
  }
  const foundation = dossier.controles && dossier.controles.foundationMinderjarigen;
  if (vereisteControles.includes('foundationMinderjarigen')) {
    const open = foundation && foundation.vrijgave === 'OPEN' &&
      foundation.leeftijdscontrole === 'PASS' && foundation.moderatie === 'PASS';
    const gesloten = foundation && foundation.vrijgave === 'GESLOTEN' &&
      foundation.leeftijdscontrole === 'NIET_VRIJGEGEVEN' &&
      foundation.moderatie === 'NIET_VRIJGEGEVEN';
    if ((!open && !gesloten) || (opties.eisFoundationOpen === true && !open))
      return fout('foundationvoorwaarden-niet-pass');
  }
  return { ok:true, commit };
}

module.exports = { FORMAAT, MAX_DOSSIER_BYTES, MAX_BEWIJS_BYTES, ALLE_CONTROLES,
  GELD_CONTROLES, MACHINE_CONTROLES, RUNNER_CONTROLES, FOUNDATION_CONTROLES,
  fout, netteTekst, geldigMoment, veiligeBestandsnaam, controleerStructuur };
