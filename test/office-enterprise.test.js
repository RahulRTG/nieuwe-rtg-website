/* De enterprisegrens van RTG Office.

   Bewijst drie dingen die bij echt samenwerken niet stil fout mogen gaan:
   een oud venster overschrijft nooit een nieuwere versie, goedkeuren blijft
   een menselijke eigenaarsbeslissing, en een wijziging aan een goedgekeurd
   document zet het aantoonbaar terug naar concept.

   Draai los:
   node --test test/office-enterprise.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-office-enterprise-'));
let srv, base, eigenaar, schrijver, schrijverCode;

function api(pad, body, token) {
  return fetch(base + pad, { method: 'POST', headers: {
    'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
  }, body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

async function lid(nr) {
  const u = Date.now() + '-' + nr;
  const r = await api('/api/auth/register', { name: 'Office ' + nr, email: 'office-' + u + '@rtg.test',
    phone: '06' + String(Date.now()).slice(-7) + nr, password: 'geheim123', geboortedatum: '1990-05-05', tier: 'rtg' });
  assert.ok(r.body.token);
  maakBetaaldRtgTestaccount(TMP, 'office-' + u + '@rtg.test');
  const s = await api('/api/state', {}, r.body.token);
  return { token: r.body.token, code: s.body.state.user.codename };
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  const a = await lid(1), b = await lid(2);
  eigenaar = a.token; schrijver = b.token; schrijverCode = b.code;
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

/* WACHTEN TOT DE KLOK VERDER IS, en niet 4 ms gokken.

   `gewijzigd` is een tijdstempel op de milliseconde (server/kern/office/basis.js:
   `const nu = () => new Date().toISOString()`), en de optimistische
   vergrendeling vergelijkt precies dat veld. Slaat een toets binnen dezelfde
   milliseconde op als waarin hij opende, dan is de nieuwe `gewijzigd` gelijk aan
   de oude -- en dan geeft de tweede opslag geen 409 en zakt de toets op iets
   dat niet stuk is.

   Hier stond `setTimeout(4)`. Dat is de goede gedachte met het verkeerde middel:
   de eis is niet "vier milliseconden", de eis is "de klok staat verder dan die
   stempel". Dat is een TOESTAND, en die kun je aflezen. Meestal is hij na een
   enkele tik al waar. */
async function naDeStempel(stempel) {
  assert.ok(Number.isFinite(Date.parse(stempel)), 'open levert een geldige versiestempel');
  while (new Date().toISOString() <= String(stempel)) {
    await new Promise(r => setTimeout(r, 1));
  }
}

test('een gelezen herstelkeuze wordt ongeldig na een nieuwe opslag', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Herstelcontract' }, eigenaar);
  const id = m.body.id;
  for (const tekst of ['Eerste', 'Tweede'])
    assert.equal((await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst } }, eigenaar)).status, 200);
  const oud = await api('/api/kantoorpakket/versies', { id }, eigenaar);
  assert.equal((await api('/api/kantoorpakket/terug', { id, nr: 0 }, eigenaar)).status, 428);
  await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: 'Derde' } }, eigenaar);
  const nee = await api('/api/kantoorpakket/terug', { id, nr: 0, herstelVersie: oud.body.herstelVersie }, eigenaar);
  assert.equal(nee.status, 409); assert.equal(nee.body.code, 'VERSIECONFLICT');
  assert.equal((await api('/api/kantoorpakket/open', { id }, eigenaar)).body.inhoud.tekst, 'Derde');
  const vers = await api('/api/kantoorpakket/versies', { id }, eigenaar);
  const ja = await api('/api/kantoorpakket/terug', { id, nr: 1, herstelVersie: vers.body.herstelVersie }, eigenaar);
  assert.equal(ja.status, 200); assert.equal(ja.body.inhoud.tekst, 'Eerste');
  const open = await api('/api/kantoorpakket/open', { id }, eigenaar);
  assert.equal(open.body.werkstroom.fase, 'concept');
  assert.equal(open.body.werkstroomVersie, ja.body.werkstroomVersie);
});

test('een oud Office-venster overschrijft nooit stil een nieuwere versie', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Directiestuk' }, eigenaar);
  assert.equal(m.status, 200, JSON.stringify(m.body));
  assert.ok(m.body.id);
  await api('/api/kantoorpakket/deel', { id: m.body.id, codenaam: schrijverCode, rechten: 'bewerken' }, eigenaar);
  const oud = await api('/api/kantoorpakket/open', { id: m.body.id }, schrijver);
  assert.equal(oud.status, 200, JSON.stringify(oud.body));
  await naDeStempel(oud.body.gewijzigd);
  const nieuw = await api('/api/kantoorpakket/bewaar', { id: m.body.id, verwachtGewijzigd: oud.body.gewijzigd,
    inhoud: { tekst: '<p>Besluit van de eigenaar.</p>' } }, eigenaar);
  assert.equal(nieuw.status, 200);

  const conflict = await api('/api/kantoorpakket/bewaar', { id: m.body.id, verwachtGewijzigd: oud.body.gewijzigd,
    inhoud: { tekst: '<p>Oude tekst uit een tweede venster.</p>' } }, schrijver);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, 'VERSIECONFLICT');
  const open = await api('/api/kantoorpakket/open', { id: m.body.id }, eigenaar);
  assert.match(open.body.inhoud.tekst, /Besluit van de eigenaar/);
});

test('beoordelen en goedkeuren volgen menselijke bevoegdheid', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Bestuursmemo' }, eigenaar);
  await api('/api/kantoorpakket/deel', { id: m.body.id, codenaam: schrijverCode, rechten: 'bewerken' }, eigenaar);

  assert.equal((await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'beoordeling' }, schrijver)).status, 200,
    'een meeschrijver mag beoordeling vragen');
  assert.equal((await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'goedgekeurd', mens: true }, schrijver)).status, 403,
    'een meeschrijver keurt niet goed');
  assert.equal((await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'goedgekeurd' }, eigenaar)).status, 409,
    'zonder menselijke bevestiging geen goedkeuring');
  assert.equal((await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'goedgekeurd', mens: true, bron: 'ai' }, eigenaar)).status, 403,
    'AI bedient deze deur nooit');

  const gezien = await api('/api/kantoorpakket/open', { id: m.body.id }, eigenaar);
  const goed = await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'goedgekeurd', mens: true,
    werkstroomVersie: gezien.body.werkstroomVersie }, eigenaar);
  assert.equal(goed.status, 200);
  assert.equal(goed.body.fase, 'goedgekeurd');
});

test('een oude menselijke beoordeling geldt niet voor opnieuw gewijzigde inhoud', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Versiegebonden besluit' }, eigenaar);
  await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'beoordeling' }, eigenaar);
  const oud = (await api('/api/kantoorpakket/open', { id: m.body.id }, eigenaar)).body;
  await api('/api/kantoorpakket/bewaar', { id: m.body.id, inhoud: { tekst: '<p>Nieuwe verplichting</p>' } }, eigenaar);
  await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'beoordeling' }, eigenaar);
  const nee = await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'goedgekeurd', mens: true,
    werkstroomVersie: oud.werkstroomVersie }, eigenaar);
  assert.equal(nee.status, 409); assert.equal(nee.body.code, 'VERSIECONFLICT');
  const na = (await api('/api/kantoorpakket/open', { id: m.body.id }, eigenaar)).body;
  assert.equal(na.werkstroom.fase, 'beoordeling');
  assert.equal(na.werkstroom.audit.some(a => a.actie === 'goedgekeurd'), false);
});

test('bewerken na goedkeuring heropent het stuk en laat een auditspoor', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Go-livebesluit' }, eigenaar);
  assert.equal(m.status, 200, JSON.stringify(m.body));
  assert.ok(m.body.id);
  const beoordeling = await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'beoordeling' }, eigenaar);
  assert.equal((await api('/api/kantoorpakket/fase', { id: m.body.id, naar: 'goedgekeurd', mens: true,
    werkstroomVersie: beoordeling.body.werkstroomVersie }, eigenaar)).status, 200);
  const voor = await api('/api/kantoorpakket/open', { id: m.body.id }, eigenaar);
  assert.equal(voor.status, 200, JSON.stringify(voor.body));
  await naDeStempel(voor.body.gewijzigd);
  const wijzig = await api('/api/kantoorpakket/bewaar', { id: m.body.id, verwachtGewijzigd: voor.body.gewijzigd,
    inhoud: { tekst: '<p>Een materiële wijziging.</p>' } }, eigenaar);
  assert.equal(wijzig.status, 200);
  assert.equal(wijzig.body.fase, 'concept');

  const na = await api('/api/kantoorpakket/open', { id: m.body.id }, eigenaar);
  assert.equal(na.body.werkstroom.fase, 'concept');
  assert.ok(na.body.werkstroom.audit.some(a => a.actie === 'status-teruggezet' && a.van === 'goedgekeurd'));
  assert.ok(na.body.werkstroom.audit.every(a => !('inhoud' in a)), 'audit bevat nooit documentinhoud');
});

test('opmerkingen zijn echte acties met anker, deadline en bevoegdheden', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'blad', titel: 'Exploitatiemodel' }, eigenaar);
  await api('/api/kantoorpakket/deel', { id: m.body.id, codenaam: schrijverCode, rechten: 'bewerken' }, eigenaar);
  const nieuw = await api('/api/kantoorpakket/opmerking', { id: m.body.id, actie: 'nieuw',
    tekst: 'Controleer de aanname voor het hoogseizoen.', anker: 'Cel B4',
    actiehouder: schrijverCode, voor: '2026-09-01' }, eigenaar);
  assert.equal(nieuw.status, 200);
  assert.equal(nieuw.body.openActies, 1);

  const samen = await api('/api/kantoorpakket/samen', { id: m.body.id }, schrijver);
  assert.equal(samen.status, 200);
  assert.equal(samen.body.opmerkingen[0].anker, 'Cel B4');
  assert.equal(samen.body.opmerkingen[0].voor, '2026-09-01');
  assert.equal(samen.body.opmerkingen[0].magBeheren, true, 'een meeschrijver mag een actie oplossen');
  const klaar = await api('/api/kantoorpakket/opmerking', { id: m.body.id, actie: 'oplos',
    opmerking: samen.body.opmerkingen[0].id }, schrijver);
  assert.equal(klaar.status, 200);
  assert.equal(klaar.body.openActies, 0);

  const open = await api('/api/kantoorpakket/open', { id: m.body.id }, eigenaar);
  assert.ok(open.body.werkstroom.audit.some(a => a.actie === 'opmerking-opgelost'));
  assert.ok(open.body.werkstroom.audit.every(a => !('tekst' in a)), 'opmerkingstekst belandt niet in het auditspoor');
});

test('classificatie en bewaartermijn hebben afdwingbare gevolgen', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Overnamedossier' }, eigenaar);
  const b = await api('/api/kantoorpakket/beheer', { id: m.body.id, classificatie: 'vertrouwelijk',
    bewaartermijn: '7jaar', herzienOp: '2026-12-15', tags: ['bestuur', 'overnames', 'bestuur'] }, eigenaar);
  assert.equal(b.status, 200);
  assert.deepEqual(b.body.beheer.tags, ['bestuur', 'overnames'], 'tags zijn begrensd en uniek');
  assert.equal((await api('/api/kantoorpakket/beheer', { id: m.body.id, classificatie: 'strikt' }, schrijver)).status, 403);

  await api('/api/kantoorpakket/deel', { id: m.body.id, codenaam: schrijverCode, rechten: 'lezen' }, eigenaar);
  assert.equal((await api('/api/kantoorpakket/beheer', { id: m.body.id, classificatie: 'strikt' }, eigenaar)).status, 409,
    'bestaande toegang wordt nooit stil weggehaald');
  await api('/api/kantoorpakket/deel', { id: m.body.id, codenaam: schrijverCode, aan: false }, eigenaar);
  assert.equal((await api('/api/kantoorpakket/beheer', { id: m.body.id, classificatie: 'strikt',
    bewaartermijn: 'permanent' }, eigenaar)).status, 200);
  assert.equal((await api('/api/kantoorpakket/deel', { id: m.body.id, codenaam: schrijverCode, rechten: 'lezen' }, eigenaar)).status, 409,
    'een strikt document kan niet opnieuw worden gedeeld');

  const lijst = await api('/api/kantoorpakket/mijn', {}, eigenaar);
  const kop = lijst.body.docs.find(d => d.id === m.body.id);
  assert.equal(kop.classificatie, 'strikt');
  assert.equal(kop.herzienOp, '2026-12-15');
  assert.deepEqual(kop.tags, ['bestuur', 'overnames']);
});

test('live aanwezigheid toont typen zonder blijvend personeelslogboek', async () => {
  const m = await api('/api/kantoorpakket/maak', { soort: 'presentatie', titel: 'Board update' }, eigenaar);
  await api('/api/kantoorpakket/deel', { id: m.body.id, codenaam: schrijverCode, rechten: 'bewerken' }, eigenaar);
  const a = await api('/api/kantoorpakket/aanwezig', { id: m.body.id, client: 'venster-a', stand: 'typt' }, eigenaar);
  assert.equal(a.status, 200);
  const b = await api('/api/kantoorpakket/aanwezig', { id: m.body.id, client: 'venster-b', stand: 'bekijkt' }, schrijver);
  assert.equal(b.status, 200);
  assert.equal(b.body.aanwezig.length, 2);
  assert.ok(b.body.aanwezig.some(p => p.stand === 'typt'));
  assert.ok(b.body.aanwezig.every(p => !('key' in p) && !('client' in p)), 'interne sleutels verlaten de server niet');
});
