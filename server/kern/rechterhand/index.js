/* Kern-module "rechterhand": de extra premium ROS-apps van de Lifestyle Pass,
   naast De Rechterhand-suite. Vier losse apps op hetzelfde prive-dossier per lid
   (db.data.lifestyle[key]): Reisboek (reisdossiers + draaiboek), Cellier (de
   wijnkelder met drinkvenster), Table (prive-diners en events) en Maison
   (huishouden en staf). Elke deelmodule krijgt dezelfde gedeelde helpers en een
   L(key) die het dossier opzet. Gedeelde context vanuit server.js. */
module.exports = ({ db, save, crypto, liveCodename, anthropic, DATA_DIR, bewerkCollectie }) => {
  const fs = require('fs');
  const path = require('path');
  const nu = () => new Date().toISOString();
  const rid = () => crypto.randomBytes(4).toString('hex');
  const schoon = (t, n) => String(t == null ? '' : t).replace(/[<>]/g, '').trim().slice(0, n || 200);
  const isDatum = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
  const getal = (v, max) => Math.max(0, Math.min(max || 1e11, Math.round(Number(v) || 0)));

  /* Versleuteling-at-rest voor de gevoeligste velden (Nalatenschap): waar iets
     ligt, contactgegevens en persoonlijke wensen. AES-256-GCM met een sleutel die
     apart in de datamap staat (lifestyle.key), buiten de database. Waarden krijgen
     een "enc:"-prefix; oude platte waarden blijven leesbaar (zachte migratie). */
  function laadSleutel() {
    const dir = DATA_DIR || path.join(__dirname, '..', '..', 'data');
    const f = path.join(dir, 'lifestyle.key');
    // lezen, of als eerste publiceren: nooit half, nooit twee sleutels (server/lib/sleutelbestand.js)
    fs.mkdirSync(dir, { recursive: true });
    return require('../../lib/sleutelbestand').uitOmgevingOfBestand(f, 'RTG_LIFESTYLE_KEY');
  }
  const SLEUTEL = laadSleutel();
  function enc(text) {
    if (text == null || text === '') return text;
    try {
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', SLEUTEL, iv);
      const ct = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
      return 'enc:' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
    } catch (e) {
      // Een opslagfout mag de beloofde versleuteling nooit in klaartekst veranderen.
      throw new Error('Het dossier kon niet worden versleuteld; er is niets opgeslagen.');
    }
  }
  function dec(blob) {
    if (typeof blob !== 'string' || !blob.startsWith('enc:')) return blob;
    try {
      const buf = Buffer.from(blob.slice(4), 'base64');
      const d = crypto.createDecipheriv('aes-256-gcm', SLEUTEL, buf.subarray(0, 12));
      d.setAuthTag(buf.subarray(12, 28));
      return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
    } catch (e) { return ''; }
  }

  /* HETZELFDE DOSSIER ALS BUREAU EN LIFESTYLE; wij zorgen alleen dat ONZE
     lijsten bestaan. Die zin stond hier al als commentaar en was de enige
     plek waar de afspraak leefde; server/kern/levensdossier.js maakt er een
     poort van -- veld() weigert een veld dat van een ander domein is. */
  const levens = require('../levensdossier')({ db }).voor('rechterhand');
  function L(key) {
    levens.veld(key, 'reizen');
    levens.veld(key, 'cellier');
    levens.veld(key, 'tables');
    levens.veld(key, 'entourage');
    levens.veld(key, 'maison', (m) => { m.staf = []; m.taken = []; m.logboek = []; });
    levens.veld(key, 'hangar', (h) => { h.toestellen = []; h.vluchten = []; });
    levens.veld(key, 'attenties', (a) => { a.relaties = []; a.giften = []; });
    return levens.lees(key);
  }

  const ctx = { db, save, rid, nu, schoon, isDatum, getal, L, levens, liveCodename, enc, dec };
  const api = Object.assign({},
    require('./reisboek')(ctx),
    require('./cellier')(ctx),
    require('./table')(ctx),
    require('./maison')(ctx),
    require('./garderobe')(ctx),
    require('./mecenaat')(ctx),
    require('./nalatenschap')(ctx),
    require('./logboek')(ctx),
    require('./cercle')(ctx),
    require('./hangar')(ctx),
    require('./entourage')(ctx),
    require('./attenties')(ctx)
  );

  /* Rahul als adviseur binnen elke app (in de u-vorm) staat apart, in ./ai.js;
     die krijgt de opgebouwde api en de helpers mee. */
  api.rechterhandAI = require('./ai')({ api, anthropic, schoon });
  api.reisConceptBewaar = require('./reisconcept')({ bewerkCollectie, rid, nu });
  api.reisboekContext = require('./reisboek-context')(levens);
  api.reisboekSchrijf = require('./reisboek-schrijf')(ctx, bewerkCollectie);
  return api;
};
