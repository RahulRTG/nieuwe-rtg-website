/* Afzonderlijke vrijgave van Werk OS (/api/bedrijf en zijn gast- en
   leveranciersdeuren) voor productie. Besloten door de eigenaar op 21
   december 2026 (MARKETING.md par. 6.8): Werk OS hoort bij de WorkOS-kern
   waarmee RTG lanceert, en blijft in productie dicht tot het dezelfde soort
   poort haalt als FoundationOS.

   TWEEDE BESLUIT, dezelfde dag: "Ik wil dat alles in productie werkt." Werk OS
   staat daarom in productie OPEN zolang de eigenaar hem niet dichtzet. Met
   RTG_WERKOS_DICHT=1 (of een andere niet-lege waarde dan 0: een verschrijving
   sluit, ze opent nooit) gaat hij dicht. Dicht blijft hij dan tot de vrijgave
   van ./foundation-vrijgave.js slaagt, met een eigen vlag en eigen controles:
   de vlag VRAAGT alleen vrijgave aan; open gaat het pas met een commit-
   gebonden runtimebewijs en een getekend extern dossier waarin deze controles
   groen zijn. Buiten productie staat Werk OS altijd open. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const extern = require('./external-release');
const foundation = require('./foundation-vrijgave');

const ROOT = path.join(__dirname, '..', '..');
const ENV_NAAM = 'RTG_WERKOS_VRIJGEGEVEN';
const DICHT_NAAM = 'RTG_WERKOS_DICHT';
/* Werk OS draagt facturen, personeel en klantgegevens van zaken. Daarom: een
   juridische vrijgave, een DPIA, een onafhankelijke pentest (de rechten- en
   IDOR-gaten in par. 6.8) en een bewezen herstel van een back-up. */
const WERKOS_CONTROLES = Object.freeze([
  'juridischeVrijgave', 'privacyDpia', 'onafhankelijkePentest', 'backupHerstel'
]);

function beoordeel({ env = process.env, root = ROOT } = {}) {
  const vlag = String(env[ENV_NAAM] || '');
  if (!vlag) return { aangevraagd:false, vrijgegeven:false, reden:'standaard-gesloten' };
  if (vlag !== '1') return { aangevraagd:true, vrijgegeven:false, reden:'vlag-ongeldig' };
  const commit = foundation.commitUitBewijs(root);
  if (!commit) return { aangevraagd:true, vrijgegeven:false, reden:'runtimebewijs-ongeldig' };
  const gekozen = foundation.dossierPaden(root).find(bestand => {
    try { return fs.lstatSync(bestand).isFile(); } catch (e) { return false; }
  });
  if (!gekozen) return { aangevraagd:true, vrijgegeven:false, reden:'bewijsbestand-ontbreekt' };
  const controle = extern.controleerBestanden({ ...extern.padenVoorDossier(gekozen, root),
    releaseCommit:commit, vereisteControles:WERKOS_CONTROLES });
  return { aangevraagd:true, vrijgegeven:controle.ok, reden:controle.reden,
    commit:controle.ok ? controle.commit : null };
}

/* Eén besluit per processtart, gedeeld door de requestpoort en de interne
   ingangen (de afdelingsagents, de Experience-broker). Een dossier dat later
   op schijf wordt vervangen geeft een draaiend proces nooit meer bevoegdheid. */
let besluit = null;
function status({ productie, env = process.env, root = ROOT } = {}) {
  const isProductie = productie == null ? env.NODE_ENV === 'production' : productie === true;
  if (!isProductie) return { productie:false, open:true, reden:'niet-productie' };
  const dicht = String(env[DICHT_NAAM] || '');
  if (dicht === '' || dicht === '0') return { productie:true, open:true, reden:'open-zonder-vrijgave' };
  const b = beoordeel({ env, root });
  return { productie:true, open:b.vrijgegeven, reden:b.reden };
}
function open() {
  if (!besluit) besluit = status();
  return besluit.open;
}

module.exports = { ENV_NAAM, DICHT_NAAM, WERKOS_CONTROLES, beoordeel, status, open };
