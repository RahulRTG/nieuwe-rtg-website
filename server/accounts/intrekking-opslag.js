'use strict';
// De lokale intrekking en herstel-outbox vormen één SQLite-transactie.
const S = require('./state');
const klok = require('../lib/klok');

module.exports = function schrijfIntrekking(soort, waarde, hash, exp) {
    const doe = () => {
      S.zin('DELETE FROM ingetrokken_tokens WHERE verloopt < ?').run(klok.nu());
      S.zin('DELETE FROM intrekking_outbox WHERE verloopt < ?').run(klok.nu());
      S.zin('INSERT INTO ingetrokken_tokens (hash, verloopt) VALUES (?, ?) ON CONFLICT(hash) DO UPDATE SET verloopt=MAX(verloopt,excluded.verloopt)').run(hash, exp);
      S.zin('INSERT INTO intrekking_outbox (sleutel, soort, waarde, verloopt) VALUES (?, ?, ?, ?) ON CONFLICT(sleutel) DO UPDATE SET verloopt=MAX(verloopt,excluded.verloopt)')
        .run(soort + ':' + waarde, soort, waarde, exp);
    };
    require('./intrekblik').wis(); // geen onthouden antwoord over deze schrijf heen
    const doelDb = S.huidigeDb();
    if (!doelDb || typeof doelDb.exec !== 'function') return doe();
    /* Een accountrequest heeft al een geïsoleerde lokale transactie. Daar nog
       een BEGIN omheen zetten faalt, en op S.db beginnen terwijl S.zin naar de
       werkkopie wijst zou zelfs twee verschillende transacties veinzen. */
    if (doelDb !== S.db) return doe();
    // liever 503 dan een schijnuitlog (./transactie.js)
    require('./transactie').eisVrij('tokenintrekking');
    doelDb.exec('BEGIN IMMEDIATE');
    try { doe(); doelDb.exec('COMMIT'); }
    catch (e) { try { doelDb.exec('ROLLBACK'); } catch (e2) {} throw e; }
    finally { require('./intrekblik').wis(); }
  };
