'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const eisen = require('../../server/kern/securityos/eisen');
const bronnen = {
  S01:['motor/src/sentinel.rs', 'motor/src/sentinel_main.rs', 'scripts/sentinel-beheer.js', 'scripts/imageherkomst.js'],
  S02:['server/kern/schild.js', 'server/opzet/schildwacht.js', 'server/beveiliging.js', 'server/kern/incidentcontrole.js'],
  S03:['server/kern/isolatie/index.js', 'server/kern/command/beleid.js'],
  S04:['server/kluis.js', 'scripts/kluisbeheer.js', 'test/kluis-rotatie.test.js'],
  S05:['server/opzet/inzagespoor.js', 'server/kern/isolatie/herkomst.js', 'DATALEK.md'],
  S06:['server/kern/command/incident.js', 'server/kern/command/tijdlijn.js', 'server/kern/command/alarm.js'],
  S07:['server/kern/command/sensorstilte.js', 'server/kern/command/alarm-aanvullend.js', 'SLO.md'],
  S08:['server/backupstand.js', 'scripts/backupcontainerproef.js', 'scripts/hersteltijd.js', 'server/kern/tenant/herstelproef.js'],
  S09:['server/kern/command/zandbak.js', 'scripts/tafelproef.js', 'scripts/isolatieproef.js'],
  S10:['scripts/lib/crypto-inventaris.js', 'test/crypto-inventaris.test.js'],
  S11:['server/kern/zelfzorg/beschermen.js'], S12:['SECURITY.md'],
  S13:['public/apps/techniek/techniek-03c.js', 'scripts/release-gate.js', 'scripts/controls.js', 'CONTROLS.json']
};
function inventaris(root) {
  const { FUNCTIES } = require('../../server/functies/register');
  const privacycontracten = require('./securityos-privacycontracten').projecteer(root, FUNCTIES);
  const wereld = require('./wereldregister');
  const { CONTRACT } = require('./appcontract');
  const apps = [...new Set(wereld.MAPPEN.flatMap(w => w.items))].sort().map(id => {
    const c = CONTRACT[id];
    return { id, werelden:wereld.MAPPEN.filter(w => w.items.includes(id)).map(w => w.naam),
      bron:'scripts/lib/appcontract.js', bronpaden:c?.bestanden || [], contractAanwezig:!!c,
      status:'niet uitgevoerd', reden:'Appspecifieke RS-5-ketentests en toepasselijkheidsbeoordeling ontbreken.',
      maatregelen:eisen.groepen.capaciteiten, bewijs:[] };
  });
  const vermeldingen = wereld.MAPPEN.flatMap(w => w.items).length;
  const regels = eisen.ids.map(id => ({ id, versie:eisen.versie, bron:'RTG-opdracht 2026-12-16',
    bereik:id.startsWith('A') || id === 'NIST-TIER4' ? 'organisatiebreed' : 'RTG-ecosysteem',
    eigenaar:null, beoordelaar:null, omgeving:'lokale inventarisatie',
    status:id === 'S02' || id === 'S13' ? 'gedeeltelijk' : eisen.extern.includes(id) ? 'extern bewijs vereist' : 'niet uitgevoerd',
    bronpaden:(bronnen[id] || []).map(p => ({ pad:p, aanwezig:fs.existsSync(path.join(root, p)) })),
    aanroepplaats:id === 'S02' ? ['server/routes/techniek/controle.js'] : [],
    implementatie:id === 'S02' ? ['server/kern/incidentcontrole.js'] : [],
    verplichteTests:id === 'S02' ? ['test/incidentcontrole-conflict.test.js', 'test/incidentcontrole-route.test.js'] : [],
    meetresultaat:null, bewijsreferentie:null, geldigheidsduur:null,
    hergebruik:'Bestaande domeineigenaar behouden; volledige uitvoeringsketen nog te verifiëren.',
    openHerstelactie:eisen.extern.includes(id) ? 'Bevoegde eigenaar aanwijzen en onafhankelijk praktijkbewijs aanleveren en beoordelen.' :
      'Volledige aansluiting en acceptatieproef uitvoeren; bronaanwezigheid is geen bewijs.' }));
  const payload = { formaat:'rtg-securityos-inventaris-v1', beleid:eisen.versie,
    bestaandeRegisters:['CONTROLS.json', 'APPWERKT.json', 'EXECUTION_MAP.json', 'BEWIJSMATRIX.json'],
    telling:{ eerder:114, canoniekeApps:apps.length, vermeldingen, dubbeleVermeldingen:vermeldingen - apps.length,
      verschil:apps.length - 114, verklaring:'Canonieke MAPPEN-identificaties, gecontroleerd tegen CONTRACT; geen deduplicatie van verschillende functies op hetzelfde scherm.' },
    scopeHiaten:['LibraryOS en PersonalOS zijn geen afzonderlijke MAPPEN-werelden; aanvullende domeinregistratie en routebereik nog onderzoeken.',
      'Gedeelde diensten, beheer, achtergrondtaken en AI zijn nog niet volledig in de noemer opgenomen.'],
    privacycontracten,
    privacytelling:{ capabilities:FUNCTIES.length,
      contractVormGeldig:privacycontracten.filter(c => c.contractVormGeldig).length,
      productieGekwalificeerd:0 },
    apps, eisen:regels };
  return { ...payload, inventarisSha256:crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex') };
}
module.exports = { inventaris };
