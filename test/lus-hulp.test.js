/* DE HULPLUS LOOPT ROND, langs de echte routes: vragen, antwoord krijgen, zelf
   antwoorden, opgelost horen, het er niet mee eens zijn en weer bij een mens
   uitkomen. Voor een lid en voor een zaak. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, kantoorAlsPersoon } = require('./helper');

test('een hulpvraag: antwoord, opgelost en een reactie daarna komen allemaal bij de ander aan', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lushulp-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'RTG-OFFICE' } });
  const post = async (pad, body, token) => {
    const r = await fetch(base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' },
      token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  try {
    const lid = (await post('/api/auth/register', { name: 'Lus Hulp', email: 'lushulp@x.nl', phone: '0612340044',
      password: 'geheim123', geboortedatum: '1990-01-01', pasApp: 'rtg' })).body.token;
    const balie = await kantoorAlsPersoon(base);
    const id = (await post('/api/service/open', { titel: 'Mijn tafel staat er niet bij', tekst: 'Ik zie hem niet.' }, lid)).body.zaak.id;
    const meldingen = async () => (await post('/api/notifications', {}, lid)).body.notifications.filter(n => n.zaak === id);
    const rij = async () => (await post('/api/office/service/wachtrij', {}, balie)).body;

    assert.equal((await post('/api/office/service/bericht', { id, tekst: 'Wij zoeken het uit.' }, balie)).status, 200);
    let m = await meldingen();
    // ZAKT OP: geen link op de melding (melderpost.js)
    assert.equal(m.length, 1);
    assert.equal(m[0].link, '/apps/app.html#hulp=' + id, 'de melding opent het gesprek zelf');
    const gesprek = (await post('/api/service/zaak', { id }, lid)).body.zaak;
    assert.ok(gesprek.tijdlijn.some(r => r.van === 'mens' && r.tekst === 'Wij zoeken het uit.'), 'het lid leest het antwoord');
    assert.equal(gesprek.openReactie, undefined, 'het werkmerk van het kantoor gaat niet mee');

    assert.equal((await post('/api/office/service/stand', { id, naar: 'opgelost', notitie: 'intern: tafel 4' }, balie)).status, 200);
    m = await meldingen();
    // ZAKT OP: stand() zonder bericht aan de melder
    assert.equal(m.length, 2, 'opgelost is een bericht waard');
    assert.match(m[0].body, /opgelost/);
    assert.ok(!m[0].body.includes('tafel 4'), 'de notitie van de medewerker blijft op kantoor');
    assert.equal((await post('/api/office/service/stand', { id, naar: 'opgelost' }, balie)).status, 200);
    assert.equal((await meldingen()).length, 2, 'een tweede tik meldt niet nog eens');
    assert.ok(!(await rij()).zaken.some(z => z.id === id), 'afgerond werk is uit de rij');

    assert.equal((await post('/api/service/bericht', { id, tekst: 'Hij staat er nog steeds niet.' }, lid)).status, 200);
    let w = await rij();
    const z = w.zaken.find(x => x.id === id);
    // ZAKT OP: alleenOpen die alleen naar de stand kijkt
    assert.ok(z, 'een reactie op een opgeloste zaak staat weer in de rij van het kantoor');
    assert.deepEqual([z.openReactie, z.stand, w.tel.openReactie], [true, 'opgelost', 1], 'de stand blijft van de mens die hem zette');

    assert.equal((await post('/api/office/service/bericht', { id, tekst: 'U heeft gelijk, nu wel.' }, balie)).status, 200);
    w = await rij();
    assert.ok(!w.zaken.some(x => x.id === id), 'na een antwoord is het geen openstaand werk meer');
    assert.equal(w.tel.openReactie, 0);
    assert.equal((await meldingen()).length, 3);

    const vreemd = (await post('/api/auth/register', { name: 'Ander Lid', email: 'lushulp2@x.nl', phone: '0612340045',
      password: 'geheim123', geboortedatum: '1990-01-01', pasApp: 'rtg' })).body.token;
    assert.equal((await post('/api/service/bericht', { id, tekst: 'Mag ik meelezen?' }, vreemd)).status, 404);
  } finally {
    await stop(child);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});
