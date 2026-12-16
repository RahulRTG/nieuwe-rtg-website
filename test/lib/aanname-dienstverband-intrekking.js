'use strict';
// Laat de echte aanname na activatie wachten; een andere PG-worker verwijdert
// de medewerker voordat de Concern-commit begint. Geen databasepatch als intrekking.
const assert = require('node:assert/strict');
const fs = require('node:fs');

module.exports = async ({ post, ok, staat, besluit, registreer, manager, vlag, base }) => {
  for (const actie of ['verwijderen', 'intrekken']) {
    const wie = await registreer(), naam = 'Herstel ' + actie;
    ok(await post('supplier/apply', { code: 'KIKUNOI', name: naam, func: 'Keuken',
      contact: 'intrekking@fixture.test' }, wie.token));
    const a = (await staat()).applications.find(x => x.name === naam);
    assert.ok(a);
    // Rond de personeelscommit af. Een andere worker kan een nog niet
    // gecommitteerde personeelsplek niet verwijderen.
    fs.writeFileSync(vlag, 'voor');
    const voor = ok(await besluit(a.id, 'aannemen'));
    assert.equal(voor.direct.dienstverband.herstelbaar, true);
    let staff;
    const zichtbaarTot = Date.now() + 10000;
    do {
      staff = ok(await post('supplier/state', {}, manager, base)).state.staff.find(x => x.name === naam);
      if (staff) break;
      assert.ok(Date.now() < zichtbaarTot, 'de opgeslagen personeelsplek moet op de andere worker zichtbaar worden');
      await new Promise(resolve => setTimeout(resolve, 50));
    } while (!staff);
    fs.rmSync(vlag + '.klaar', { force: true });
    fs.writeFileSync(vlag, 'wacht');
    const poging = besluit(a.id, 'aannemen');
    let antwoord;
    try {
      const einde = Date.now() + 15000;
      while (!fs.existsSync(vlag + '.klaar')) {
        assert.ok(Date.now() < einde, 'aanname moet vóór de Concern-commit staan');
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      assert.ok(staff, 'de opgeslagen aanname is op beide workers zichtbaar');
      const id = JSON.parse(fs.readFileSync(vlag + '.klaar', 'utf8')).uitnodiging;
      const weg = actie === 'verwijderen'
        ? ok(await post('supplier/staff/remove', { staffId: staff.id }, manager, base))
        : ok(await post('supplier/staff/invite/intrek', { id }, manager, base));
      assert.ok(weg.ingetrokken, 'de andere worker heeft de personeelsplek verwerkt');
      assert.ok(weg.ingetrokken.uitnodigingen >= 1, 'intrekking is daadwerkelijk opgeslagen');
    } finally {
      fs.writeFileSync(vlag + '.verder', 'vrij');
      antwoord = await poging;
    }
    assert.ok([200, 409, 503].includes(antwoord.status), JSON.stringify(antwoord));
    const werk = ok(await post('concern/mijnwerk', {}, wie.token, base));
    assert.equal(werk.werkplekken.length, 0, 'geen arbeidsrelatie na gelijktijdige intrekking');
    assert.equal(werk.eerder.length, 0, 'ook geen achteraf gesloten arbeidsrelatie');
    if (antwoord.status === 200) {
      assert.equal(antwoord.body.direct.dienstverband.gemaakt, false);
      assert.match(antwoord.body.direct.dienstverband.reden, /claim.*niet meer geldig/);
      assert.equal(antwoord.body.direct.dienstverband.herstelbaar, undefined, 'intrekking is geen tijdelijke storing');
    }
    assert.equal((await besluit(a.id, 'aannemen')).status, 403, 'een volgende poging blijft geweigerd');
    // NODE_ENV=test gebruikt de bestaande asynchrone accountspiegel. Wacht
    // op haar publicatie; dit is geen bewijs voor de productie-accountcommit.
    const uitTot = Date.now() + 10000;
    while ((await staat()).staff.some(x => x.name === naam)) {
      assert.ok(Date.now() < uitTot, 'personeelsplek blijft uit op beide workers');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
};
