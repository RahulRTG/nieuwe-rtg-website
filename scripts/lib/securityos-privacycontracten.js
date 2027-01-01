'use strict';
// Projectie van FUNCTIES, geen tweede catalogus of runtime-toestemmingslaag.
// Een ingevuld contract is een verklaring, nooit zelfstandig testbewijs.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const tekst = v => typeof v === 'string' && v.trim().length > 0;
const lijst = v => Array.isArray(v) && v.every(tekst) && new Set(v).size === v.length;
const velden = Object.freeze(['gegevenscategorieen', 'doelen', 'bevoegdheden',
  'bewaartermijnen', 'intrekking', 'verwijdering', 'aiGeheugen', 'testbewijs', 'domeineigenaar']);
function bewijsBestand(root, b) {
  if (!b || typeof b.pad !== 'string' || !/^test\/[a-zA-Z0-9_/-]+\.(test|e2e)\.js$/.test(b.pad) ||
      b.pad.split('/').includes('..') || !/^[a-f0-9]{64}$/.test(b.sha256)) return false;
  try {
    const p = path.join(root, b.pad), echt = fs.realpathSync(p);
    if (echt !== path.join(fs.realpathSync(root), b.pad) || !fs.statSync(p).isFile()) return false;
    return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') === b.sha256;
  } catch (_) { return false; } // Ontbrekende/onleesbare bewijscode weigeren.
}
function projecteer(root, functies) {
  return functies.map(f => {
    const c = f.privacyContract;
    const contract = Object.fromEntries(velden.map(k => [k, c?.[k] ?? null]));
    const fouten = [];
    if (!c || c.versie !== 1) fouten.push('versie');
    if (!lijst(c?.paden) || JSON.stringify(c.paden) !== JSON.stringify(f.paden || [])) fouten.push('paden');
    if (!lijst(c?.gegevenscategorieen)) fouten.push('gegevenscategorieen');
    if (!lijst(c?.doelen) || !c.doelen.length) fouten.push('doelen');
    if (!lijst(c?.bevoegdheden)) fouten.push('bevoegdheden');
    if (!Array.isArray(c?.bewaartermijnen) || !lijst(c?.gegevenscategorieen) ||
        c.bewaartermijnen.length !== c.gegevenscategorieen.length ||
        c.gegevenscategorieen.some(cat => c.bewaartermijnen.filter(t => t?.categorie === cat &&
          Number.isSafeInteger(t.seconden) && t.seconden >= 0 && tekst(t.grondslag)).length !== 1))
      fouten.push('bewaartermijnen');
    for (const [veld, sleutels] of [['intrekking', ['grens', 'wachtrijen', 'caches']],
      ['verwijdering', ['bron', 'afleidingen', 'backups']]])
      if (!sleutels.every(k => tekst(c?.[veld]?.[k]))) fouten.push(veld);
    if (!['verboden', 'expliciet'].includes(c?.aiGeheugen?.leren) ||
        !tekst(c?.aiGeheugen?.context) || !tekst(c?.aiGeheugen?.geheugen)) fouten.push('aiGeheugen');
    if (!Array.isArray(c?.testbewijs) || !c.testbewijs.length ||
        !c.testbewijs.every(b => bewijsBestand(root, b))) fouten.push('testbewijs');
    if (!tekst(c?.domeineigenaar)) fouten.push('domeineigenaar');
    return { id:f.id, categorie:f.categorie, bron:'server/functies/register',
      paden:f.paden || [], contract, contractVormGeldig:fouten.length === 0,
      fouten, status:fouten.length ? 'contract onvolledig' : 'onafhankelijk bewijs vereist',
      productievrijgave:false,
      grens:'Contractvorm en bestandsinhoud; geen bewijs van uitvoering, inhoudelijke juistheid of actuele bronautorisatie.' };
  });
}
module.exports = { projecteer, velden };
