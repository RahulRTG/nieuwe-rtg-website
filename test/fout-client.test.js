/* ============================================================================
   DE INGANG VOOR BROWSERFOUTEN: POST /api/fout/client

   WAAROM DEZE TOETS BESTAAT.

   Dit is het enige spoor van een storing die alleen op het toestel van een
   gebruiker gebeurt (server/routes/fout.js, gevoed door
   public/shared/foutmelder.js). De route is BEWUST zonder inlog: een fout die
   het inloggen zelf sloopt komt nooit binnen achter een poort die inloggen
   vereist. Precies daarom is dit ook de makkelijkste plek om per ongeluk iets
   weg te geven -- iedereen op internet mag hier tekst naar binnen duwen, en
   alles wat de route logt komt in hetzelfde logboek als de serverfouten
   terecht.

   De route belooft daarom drie dingen, en die drie worden hier nagetrokken op
   wat er ECHT in het logboek verschijnt (de stderr van de kindserver), niet op
   een statuscode:

     1. alleen zeven afgesproken velden gaan mee -- geen token, geen codenaam,
        geen naam, en niets anders wat de melder meestuurt;
     2. alles gaat AFGEKAPT mee (een foutmelding kan zelf bevatten wat iemand
        intypte), en regel/ingelogd worden hard omgezet naar getal en ja/nee;
     3. wat er niet doorheen hoort -- onleesbare JSON, pathologisch diep
        genest -- wordt geweigerd en belandt ook niet in het logboek.

   Een negatieve bewering ("dit is NIET gelogd") kan alleen zakken als je zeker
   weet dat het logboek al bij is. Daarom staat er achter elk negatief geval een
   spoelmelding: pas als DIE regel binnen is, mag "er staat niets" iets
   betekenen. Zonder die spoeling zou deze toets groen blijven op een lek dat
   simpelweg nog onderweg was.

   Draai los: node --test test/fout-client.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, bewaakKind } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-foutclient-'));
let srv, base, stderrTekst = '';

/* De velden die de route mag loggen, en niets erbuiten. Deze lijst is de
   afspraak zelf: komt er een veld bij, dan hoort iemand daar bewust over te
   beslissen in plaats van het per ongeluk mee te laten liften. */
const TOEGESTANE_VELDEN = ['bestand', 'ingelogd', 'melding', 'pad', 'regel', 'soort'];

function meld(lijf, kop) {
  return fetch(base + '/api/fout/client', {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, kop || {}),
    body: typeof lijf === 'string' ? lijf : JSON.stringify(lijf || {})
  });
}

// De regels uit het logboek die van deze route komen, ontleed tot een object.
function logRegels() {
  return stderrTekst.split('\n')
    .filter(r => r.includes('clientfout'))
    .map(r => { try { return JSON.parse(r.slice(r.indexOf('{'))); } catch (e) { return null; } })
    .filter(Boolean);
}

// Wacht tot de logregel met dit merk er is (stderr komt via een pijp, dus niet
// gegarandeerd binnen voordat het antwoord bij ons is).
async function wachtOpLog(merk, ms) {
  const eind = Date.now() + (ms || 5000);
  for (;;) {
    const g = logRegels().find(r => typeof merk === 'number' ? r.regel === merk : JSON.stringify(r).includes(merk));
    if (g || Date.now() > eind) return g || null;
    await new Promise(r => setTimeout(r, 25));
  }
}

// Hetzelfde wachten, maar op ruwe logtekst: niet elke regel die we zoeken is
// een clientfout-regel (een geweigerd lijf logt een uitzondering, geen melding).
async function wachtOpTekst(merk, ms) {
  const eind = Date.now() + (ms || 5000);
  for (;;) {
    if (stderrTekst.includes(merk)) return true;
    if (Date.now() > eind) return false;
    await new Promise(r => setTimeout(r, 25));
  }
}

/* Spoelen: stuur een melding waarvan we WEL weten dat hij gelogd hoort te
   worden, en wacht tot die regel binnen is. Alles wat daarvoor is verstuurd,
   staat er dan ook -- of staat er nooit. */
let spoelnr = 0;
async function spoel() {
  const merk = 10000 + (++spoelnr);
  const r = await meld({ soort: 'fout', melding: 'Error', regel: merk });
  assert.equal(r.status, 204);
  assert.ok(await wachtOpLog(merk), 'de spoelmelding zelf kwam niet in het logboek; zonder die zekerheid zegt "niets gelogd" niets');
}

test.before(async () => {
  // stderr op 'pipe' zodat we het logboek zelf kunnen meelezen; bewaakKind zet
  // de strenge poort er alsnog op (zie de kop van test/helper.js).
  srv = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' }, stderr: 'pipe' });
  base = srv.base;
  srv.child.stderr.on('data', d => { stderrTekst += d; });
  bewaakKind(srv.child);
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. de open foutingang meldt categorie en bronpositie zonder vrije tekst', async () => {
  const r = await meld({ soort: 'fout', melding: 'OPEN1 PRIVE-NAAM', bestand: 'foutmelder.js', regel: 12, pad: '/apps/app.html' });
  assert.equal(r.status, 204);
  assert.equal(await r.text(), '');
  const g = await wachtOpLog(12);
  assert.ok(g);
  assert.equal(g.melding, 'Error');
  assert.equal(g.bestand, 'foutmelder.js');
  assert.equal(g.pad, '/apps/app.html');
  assert.ok(!stderrTekst.includes('PRIVE-NAAM'));
  const dicht = await fetch(base + '/api/techniek/fouten/wis', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
  });
  assert.equal(dicht.status, 401);
});

test('locaties bewaren alleen bekende bronbestanden en schermen, zonder URL-invoer', async () => {
  const gevallen = [
    { bestand: 'https://PRIVE-HOST.test/shared/foutmelder.js?naam=PRIVE-NAAM#PRIVE-FRAGMENT',
      pad: '/apps/app.html?token=PRIVE-TOKEN#PRIVE-NAAM', verwacht: ['foutmelder.js', '/apps/app.html'] },
    { bestand: 'PRIVE-PERSOON.js', pad: '/persoon/PRIVE-PERSOON', verwacht: ['', ''] },
    { bestand: '/uploads/PRIVE-DOSSIER.js', pad: '/uploads/PRIVE-DOSSIER.html', verwacht: ['', ''] }
  ];
  for (const [i, geval] of gevallen.entries()) {
    assert.equal((await meld({ ...geval, soort: 'fout', melding: 'TypeError', regel: 1200 + i })).status, 204);
    const g = await wachtOpLog(1200 + i);
    assert.ok(g);
    assert.deepEqual([g.bestand, g.pad], geval.verwacht);
  }
  assert.ok(!stderrTekst.includes('PRIVE-'));
});

test('2. fouttekst, extra velden en user-agent gaan niet het logboek in', async () => {
  const r = await meld({ soort: 'PRIVE-SOORT', melding: 'PRIVE-NAAM Anna Aardenburg', regel: 3002,
    ingelogd: true, token: 'GEHEIM-TOKEN-abc123', codenaam: 'ARCTURUS',
    email: 'anna@voorbeeld.nl', body: { wachtwoord: 'geheim123' }, stack: 'PRIVE-STACK'
  }, { 'User-Agent': 'PRIVE-USER-AGENT' });
  assert.equal(r.status, 204);
  const g = await wachtOpLog(3002);
  assert.ok(g);
  assert.deepEqual(Object.keys(g).sort(), TOEGESTANE_VELDEN);
  assert.equal(g.soort, 'fout');
  for (const geheim of ['PRIVE-', 'GEHEIM-TOKEN', 'ARCTURUS', 'Aardenburg', 'anna@voorbeeld.nl', 'geheim123']) {
    assert.ok(!stderrTekst.includes(geheim), geheim + ' lekte');
  }
});

test('3. alleen letterlijke foutcategorieen blijven behouden, geen voorvoegsels', async () => {
  for (const [n, melding] of ['TypeError', 'TypeError: PRIVE-INVOER', 'ErrorPRIVE-INVOER'].entries()) {
    assert.equal((await meld({ soort: 'belofte', melding, regel: 3100 + n })).status, 204);
    const g = await wachtOpLog(3100 + n);
    assert.ok(g);
    assert.equal(g.melding, n === 0 ? 'TypeError' : 'Error');
  }
  assert.ok(!stderrTekst.includes('PRIVE-INVOER'));
});

test('4. regel is eindig en ingelogd is uitsluitend een echte boolean', async () => {
  await meld({ soort: 'fout', melding: 'Error', regel: '77', ingelogd: 'ja' });
  const a = await wachtOpLog(77);
  assert.ok(a);
  assert.equal(a.ingelogd, false);
  await meld({ soort: 'fout', melding: 'RangeError', regel: 'Infinity', ingelogd: true });
  const b = await wachtOpLog('RangeError');
  assert.ok(b);
  assert.equal(b.regel, 0);
  assert.equal(b.ingelogd, true);
});

test('5. een melding kan geen logregel of loginhoud injecteren', async () => {
  const nep = 'INJECTIE5\n2026-01-01T00:00:00Z ERROR uitzondering {"serverfout":true} verzonnen';
  assert.equal((await meld({ soort: 'fout', melding: nep, regel: 5005 })).status, 204);
  const g = await wachtOpLog(5005);
  assert.ok(g);
  assert.equal(g.melding, 'Error');
  assert.ok(!stderrTekst.includes('INJECTIE5'));
  assert.ok(!/^\s*2026-01-01T00:00:00Z ERROR/m.test(stderrTekst));
});

test('6. een onleesbaar lijf wordt geweigerd en belandt niet in het logboek', async () => {
  const r = await meld('{"melding":"KAPOT6", dit is geen json');
  assert.equal(r.status, 400, 'onleesbare JSON is een invoerfout, geen 204 en geen 500');
  const uit = await r.json();

  /* De client krijgt EEN vaste, nietszeggende zin. Hier stond eerst een verbod
     op de woorden "JSON", "token" en "position" -- dat is de Engelse tekst van
     de ontleder van V8, en die komt hier nooit langs: dit huis heeft een eigen
     ontleder (server/lib/rtgjson.js) die Nederlands spreekt en dingen zegt als
     "objectsleutel moet een string zijn (positie 21)". Een verbod op "position"
     laat "positie" woordeloos door. Nagetrokken met een mutatie: err.message
     rechtstreeks naar de client sturen liet die oude regel gewoon groen.
     Vandaar de gelijkheid -- elk woord uit welke ontleder dan ook wijkt af. */
  assert.equal(uit.error, 'Er ging iets mis. Probeer het opnieuw.',
    'de client krijgt de vaste zin en geen woord uit de ontleder: ' + uit.error);
  assert.ok(!uit.stack, 'en zeker geen stack');
  const antwoord = JSON.stringify(uit);
  for (const woord of ['objectsleutel', 'positie', 'rtgjson', 'server/']) {
    assert.ok(!antwoord.includes(woord), 'geen "' + woord + '" in het antwoord: ' + antwoord);
  }

  /* Die zin mag alleen zo kaal zijn omdat er een verzoek-id bij zit dat de
     beheerder naar het volledige verhaal in het logboek brengt. Zonder dat id
     is "er ging iets mis" geen nette afhandeling maar een doodlopend spoor,
     dus het id wordt hier ook echt in het logboek teruggezocht. */
  assert.ok(uit.id, 'er hoort een verzoek-id bij, anders is de melding nergens terug te vinden');
  assert.ok(await wachtOpTekst(uit.id), 'het id uit het antwoord staat ook in het logboek: ' + uit.id);

  await spoel();
  assert.ok(!stderrTekst.includes('KAPOT6'), 'van een geweigerd lijf komt niets in het logboek');
});

test('7. pathologisch diep genest lijf: geweigerd door de lijfpoort, en niets gelogd', async () => {
  let diep = 'DIEP7';
  for (let i = 0; i < 60; i++) diep = { n: diep };
  const r = await meld({ soort: 'fout', melding: 'diep', extra: diep });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /diep genest/, 'de lijfpoort noemt de reden');

  await spoel();
  assert.ok(!stderrTekst.includes('DIEP7'), 'een geweigerd lijf komt niet in het logboek');
});

test('8. de melder luistert alleen naar POST', async () => {
  const r = await fetch(base + '/api/fout/client');
  assert.equal(r.status, 404, 'GET hoort hier niets te doen');
  assert.equal((await r.json()).error, 'Onbekend eindpunt.', 'en onder /api is een 404 JSON, geen HTML-pagina');
});

test('9. wat niet als JSON is aangeboden, wordt niet meegelogd', async () => {
  /* De melder in de browser stuurt zijn beacon met type application/json. Komt
     er tekst binnen die zich niet als JSON aandient, dan wordt hij niet ontleed
     -- en dan hoort hij ook nergens in het logboek te staan, want ontleed of
     niet, het is nog steeds tekst die iemand heeft ingetypt. */
  const r = await meld({ melding: 'PLATTETEKST9 met van alles erin' }, { 'Content-Type': 'text/plain' });
  assert.equal(r.status, 204, 'de melder krijgt geen fout terug: een melding die niet aankomt mag geen tweede fout maken');

  await spoel();
  assert.ok(!stderrTekst.includes('PLATTETEKST9'), 'een niet-ontleed lijf lekt niet alsnog het logboek in');
  const leeg = logRegels().filter(g => g.melding === 'Error' && g.soort === 'fout');
  assert.ok(leeg.length >= 1, 'er staat een lege melding in het logboek: het spoor blijft, de inhoud niet');
});
