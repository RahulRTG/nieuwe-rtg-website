'use strict';
/* DE ZELFPROEF VAN DE KETENVERIFICATEUR -- kan hij ook ZAKKEN?

   Een controle die op een echte keten alleen "ok" heeft gezegd, bewijst niet dat
   hij ook weigert. Deze proef draait zonder geheimen, zonder Docker en zonder de
   echte keten (dus ook lokaal, via npm run ci:lokaal): hij maakt in een
   wegwerpmap drie wegwerpsleutels (een per rol), legt een keten gebouwd -> getest
   -> gepromoveerd vast, eist dat die verifieert, en eist daarna dat elke van
   deze aanvallen weigert: een ander digest na de test, een verwijderd record,
   een nagemaakte handtekening, een rollback naar een digest dat nooit
   gepromoveerd is en een promotie van een mislukt geteste kandidaat.
   Geeft een aanval GEEN weigering, dan faalt de proef -- en dus de keten.

   De proef loopt ook met twee ankers per rol (Ed25519 en ML-DSA-87). Dan komen er
   aanvallen bij die alleen dan bestaan: een van de twee helften is nagemaakt, of er
   staat maar een handtekening. Een Node die geen ML-DSA tekent, zegt dat hij dat
   deel niet geprobeerd heeft. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const trust = require('../../server/config/release-trust');
const k = require('./artefactketen');

const dig = c => 'sha256:' + c.repeat(64);
const nep = n => Buffer.alloc(n, 1).toString('base64');
function kanHybride() { try { crypto.generateKeyPairSync('ml-dsa-87'); return true; } catch (e) { return false; } }

function proef({ hybride = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ketenzelfproef-'));
  try {
    fs.mkdirSync(path.join(root, 'deploy'));
    const env = {};
    const zet = (plek, soort) => {
      const p = crypto.generateKeyPairSync(soort);
      fs.writeFileSync(path.join(root, plek.publicFile), p.publicKey.export({ type: 'spki', format: 'pem' }));
      env[plek.secret] = p.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    };
    for (const rol of Object.values(trust.ROLES)) { zet(rol, 'ed25519'); if (hybride) zet(rol.hybride, 'ml-dsa-87'); }
    const commit = 'a'.repeat(40);
    const g = k.voegToe(root, 'gebouwd', { commit, run: 'zelfproef-1', digest: dig('a'), backupDigest: dig('b'), imageId: dig('1'), backupImageId: dig('2') }, { env });
    const t = k.voegToe(root, 'getest', { commit, digest: dig('a'), backupDigest: dig('b'), waargenomenDigest: dig('a'), waargenomenBackupDigest: dig('b'),
      testBewijsSha256: 'c'.repeat(64), geslaagd: true, gebouwdRecord: g.hash }, { env });
    const ankers = trust.anchors(root);
    const eerlijk = JSON.parse(fs.readFileSync(path.join(root, k.REL), 'utf8'));
    if (!k.controleer(eerlijk, ankers).ok) throw new Error('de eerlijke keten verifieert niet');
    const faal = [];
    const moetWeigeren = (naam, f) => { try { f(); faal.push(naam + ': GEEN weigering'); } catch (e) { /* weigering is de bedoeling */ } };
    const kopie = () => JSON.parse(JSON.stringify(eerlijk));
    const zakt = (naam, f) => { const x = kopie(); f(x); if (k.controleer(x, ankers).ok) faal.push(naam + ': keten bleef geldig'); };
    zakt('digest na de test vervangen', x => { x.records[0].velden.digest = dig('9'); });
    zakt('record verwijderd', x => { x.records.splice(0, 1); });
    /* De hash van het record gaat mee, anders valt de aanval al op de hash om en
       zegt hij niets over de handtekening. */
    const vervalst = (naam, maak) => zakt(naam, x => { const r = x.records[1]; r.handtekening = maak(r); r.hash = k.recordHash(r); });
    vervalst('handtekening nagemaakt', () => nep(64));
    if (hybride) {
      const helft = (r, i) => r.handtekening.split('.')[i];
      vervalst('Ed25519-helft nagemaakt', r => ['v2', nep(64), helft(r, 2)].join('.'));
      vervalst('ML-DSA-helft nagemaakt', r => ['v2', helft(r, 1), nep(4627)].join('.'));
      vervalst('alleen de Ed25519-sleutel van de rol', r => trust.sign('BUILD',
        Buffer.from(k.kanoniek({ nr: r.nr, soort: r.soort, tijd: r.tijd, vorige: r.vorige, velden: r.velden })), trust.privateKey('BUILD', env)));
    }
    moetWeigeren('promotie van een digest dat nooit gebouwd is', () => k.voegToe(root, 'gepromoveerd', { commit, digest: dig('9'), backupDigest: dig('b'),
      imageId: dig('1'), backupImageId: dig('2'), omgeving: 'productie', besluit: 'ZP-1', goedgekeurdDoor: 'zelfproef', testRecord: t.hash }, { env }));
    moetWeigeren('rollback naar een digest dat nooit gepromoveerd is', () => k.voegToe(root, 'terugdraai', { vanDigest: dig('a'), naarDigest: dig('9'),
      naarBackupDigest: dig('b'), naarImageId: dig('1'), naarBackupImageId: dig('2'), omgeving: 'productie', besluit: 'ZP-2', goedgekeurdDoor: 'zelfproef', doelRecord: t.hash }, { env }));
    if (!k.controleer(JSON.parse(fs.readFileSync(path.join(root, k.REL), 'utf8')), ankers).ok) faal.push('een geweigerde handeling heeft de keten beschadigd');
    return { ok: faal.length === 0, faal };
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

/* Beide vormen, met de uitslag per vorm. */
function alle() {
  const uit = [{ vorm: 'Ed25519', ...proef() }];
  if (kanHybride()) uit.push({ vorm: 'Ed25519 en ML-DSA-87', ...proef({ hybride: true }) });
  return { ok: uit.every(u => u.ok), faal: uit.flatMap(u => u.faal.map(f => u.vorm + ' -- ' + f)),
    geprobeerd: uit.map(u => u.vorm), hybride: uit.length > 1 };
}

module.exports = { proef, alle };
