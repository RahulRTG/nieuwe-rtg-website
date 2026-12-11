/* Integratietest voor de PostgreSQL-accountsspiegel (server/pgaccounts.js).
   Draait alleen met DATABASE_URL; anders overgeslagen. Lokaal:
     DATABASE_URL=postgresql://postgres@127.0.0.1:5433/rtgtest \
       node --test test/pgaccounts.test.js

   Twee maakPgAccounts-instances stellen twee app-processen voor die dezelfde
   database delen. We controleren: globaal-unieke id-blokken (geen botsing),
   upsert/pull-rondgang, gedeelde zichtbaarheid tussen instances, en verwijderen. */
/* LET OP -- deze toets vraagt de database VOOR ZICHZELF. Verschillende
   PG-toetsen maken en droppen dezelfde tabellen (kv, tx_ledger, users), en
   `node --test` draait bestanden standaard PARALLEL: dan trekt de een de tabel
   onder de ander weg en zie je "spookfouten" die niets met de code te maken
   hebben. Draai ze daarom serieel via `npm run test:pg` (of geef elke toets een
   eigen database). */
const test = require('node:test');
const { vereist } = require('./infra');
const assert = require('node:assert/strict');

/* Alleen DATABASE_URL is nodig; de spiegel draait op onze eigen pgwire-client.
   De oude poort wachtte ook op het NPM-pakket 'pg' en liet deze test daardoor
   altijd overslaan. */
const URL = process.env.DATABASE_URL || process.env.PG_URL;

if (!URL) {
  test('pg-accountsspiegel (overgeslagen: geen DATABASE_URL)', { skip: vereist('pg', false, 'geen DATABASE_URL') }, () => {});
} else {
  const { maakPgAccounts } = require('../server/pgaccounts');
  const nieuw = () => maakPgAccounts({ url: URL, log: { warn() {} } });

  async function leeg(a) {
    await a.pool.query('DROP TABLE IF EXISTS users');
    await a.pool.query('DROP TABLE IF EXISTS supplier_staff');
    await a.pool.query('DROP SEQUENCE IF EXISTS rtg_id_seq');
    await a.schema();
  }

  function userRow(id, over) {
    return Object.assign({
      id, email_hash: 'h' + id, username: 'u' + id, password_hash: 'p', tier: 'rtg',
      codename: 'Codenaam ' + id, enc_name: null, enc_email: null, enc_phone: null, phone_hash: null,
      created_at: new Date().toISOString(), verified: 'unverified', id_doc: null,
      member_state: null, email_verified: 0, reset_hash: null, reset_expires: null
    }, over || {});
  }

  test('pg-accounts: intrekking behoudt de langste termijn over twee schrijvers', async () => {
    const a = nieuw(), b = nieuw();
    try {
      await a.schema();
      const lang = Date.now() + 120000;
      const rij = { sleutel: 'sessie:termijnproef', soort: 'sessie', waarde: 'termijnproef', verloopt: lang };
      await a.intrekkingen.bewaar(rij);
      await b.intrekkingen.bewaar({ ...rij, verloopt: lang - 60000 });
      const rijen = await a.intrekkingen.lijst(lang - 30000, [rij.sleutel]);
      assert.equal(rijen.length, 1);
      assert.equal(rijen[0].verloopt, lang);
      await a.intrekkingen.voltooi([rij.sleutel]);
    } finally { await a.sluit(); await b.sluit(); }
  });

  test('pg-accounts: id-blokken van twee instances botsen niet', async () => {
    const a = nieuw(); await leeg(a);
    const b = nieuw();
    const blokA = await a.reserveerBlok();
    const blokB = await b.reserveerBlok();
    // geen overlap tussen [volgende..eind] van A en B
    const overlap = blokA.volgende <= blokB.eind && blokB.volgende <= blokA.eind;
    assert.equal(overlap, false, `blokken overlappen: ${JSON.stringify(blokA)} vs ${JSON.stringify(blokB)}`);
    await a.sluit(); await b.sluit();
  });

  test('pg-accounts: upsert op instance A is zichtbaar op instance B', async () => {
    const a = nieuw(); await leeg(a);
    await a.upsertUser(userRow(1000001, { username: 'gedeeld' }));
    const b = nieuw();
    const { users } = await b.pullAlles();
    const found = users.find(u => Number(u.id) === 1000001);
    assert.ok(found, 'B ziet de door A geschreven gebruiker');
    assert.equal(found.username, 'gedeeld');
    await a.sluit(); await b.sluit();
  });

  test('pg-accounts: upsert overschrijft dezelfde id (geen duplicaat)', async () => {
    const a = nieuw(); await leeg(a);
    await a.upsertUser(userRow(7, { verified: 'unverified' }));
    await a.upsertUser(userRow(7, { verified: 'verified' }));
    const { rows } = await a.pool.query('SELECT COUNT(*) AS c, MAX(verified) AS v FROM users WHERE id = 7');
    assert.equal(Number(rows[0].c), 1, 'precies één rij voor id 7');
    assert.equal(rows[0].v, 'verified', 'de laatste schrijver wint');
    await a.sluit();
  });

  test('pg-accounts: staff-upsert en verwijderen van een gebruiker', async () => {
    const a = nieuw(); await leeg(a);
    await a.upsertStaff({ id: 5000001, supplier_code: 'SAKURA', name: 'Marc', pin_hash: 'x', role: 'manager', active: 1, created_at: new Date().toISOString(), func: 'Beheer', member_id: 1000001, member_tier: 'business' });
    let s = await a.pool.query('SELECT * FROM supplier_staff WHERE id = 5000001');
    assert.equal(s.rows.length, 1);
    assert.equal(s.rows[0].supplier_code, 'SAKURA');
    assert.equal(Number(s.rows[0].member_id), 1000001, 'de RTG-identiteit reist mee tussen instances');
    assert.equal(s.rows[0].member_tier, 'business');

    await a.upsertUser(userRow(1000002));
    await a.deleteUser(1000002);
    const { users } = await a.pullAlles();
    assert.ok(!users.find(u => Number(u.id) === 1000002), 'verwijderde gebruiker is weg');
    await a.sluit();
  });

  test('pg-accounts: de database weigert twee actieve staffkoppelingen voor hetzelfde lid en zaak', async () => {
    const a = nieuw(); await leeg(a);
    const basis = { supplier_code: 'SAKURA', pin_hash: 'x', role: 'staff', active: 1,
      created_at: new Date().toISOString(), func: 'Team', member_id: 1234, member_tier: 'rtg' };
    await a.upsertStaff(Object.assign({ id: 6000001, name: 'Eerste' }, basis));
    await assert.rejects(
      a.upsertStaff(Object.assign({ id: 6000002, name: 'Tweede' }, basis)),
      /unique|duplicate|idx_staff_actief_lid/i);
    await a.upsertStaff(Object.assign({}, basis, { id: 6000001, name: 'Eerste', active: 0 }));
    await assert.doesNotReject(
      a.upsertStaff(Object.assign({ id: 6000002, name: 'Opnieuw' }, basis)));
    await a.sluit();
  });

  test('pg-accounts: een committed wijziging verliest zijn melding niet bij wegvallen van de schrijver', async t => {
    for (const soort of ['user', 'staff', 'delete']) await t.test(soort, async () => {
      const a = nieuw(), b = nieuw();
      try {
        await leeg(a);
        if (soort === 'delete') await a.upsertUser(userRow(42));
        const meldingen = [];
        await b.luister(payload => meldingen.push(payload));
        const query = a.pool.query.bind(a.pool);
        a.pool.query = async (sql, params) => {
          const resultaat = await query(sql, params);
          // De echte PostgreSQL-ronde is klaar. Een proces kan hier verdwijnen
          // voordat JavaScript nog een query verstuurt. Geen databasefout of
          // nagebootste NOTIFY: de ontvanger blijft een echte tweede verbinding.
          if (/\b(?:INSERT INTO|DELETE FROM)\b/.test(sql))
            throw new Error('proef: schrijver weg na databaseantwoord');
          return resultaat;
        };
        const schrijf = soort === 'staff'
          ? () => a.upsertStaff({ id: 42, supplier_code: 'PROEF', name: 'Test', pin_hash: 'test',
            role: 'staff', active: 1, created_at: new Date().toISOString() })
          : soort === 'delete' ? () => a.deleteUser(42)
            : () => a.upsertUser(userRow(42, { sessies_vanaf: 12345 }));
        await assert.rejects(schrijf, /schrijver weg/);
        const tabel = soort === 'staff' ? 'supplier_staff' : 'users';
        const { rows } = await b.pool.query('SELECT * FROM ' + tabel + ' WHERE id=42');
        assert.equal(rows.length, soort === 'delete' ? 0 : 1, 'de verandering is echt committed');
        if (soort === 'user') assert.equal(Number(rows[0].sessies_vanaf), 12345);
        const verwacht = (soort === 'staff' ? 'staff' : 'user') + ':42:';
        for (let i = 0; i < 100 && !meldingen.some(m => m.startsWith(verwacht)); i++)
          await new Promise(resolve => setTimeout(resolve, 10));
        assert.equal(meldingen.some(m => m.startsWith(verwacht)), true,
          'iedere committed wijziging meldt zichzelf, ook zonder volgende JavaScript-stap');
      } finally { await a.sluit(); await b.sluit(); }
    });
  });
}
