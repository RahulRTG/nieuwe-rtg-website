/* WAT BIJ EEN NEE HOORT, BLIJFT STAAN: per plek een proef, met de echte module op de verzoekgrens van PostgreSQL.
   Een geweigerd verzoek (4xx, 5xx) bewaart daar niets, behalve wat een module er uitdrukkelijk bij laat horen: een
   alarm, een tel, een gebruikte uitdaging, een spoorregel (server/db/blijvend.js). In de zestien bestanden hieronder
   kon die verklaring weg zonder dat er een toets zakte. Nu zakt de proef van precies die plek.
   Er wordt gekeken naar wat is VASTGELEGD en niet naar de werkkopie van het verzoek. Het bouwsteentje zelf staat
   in test/blijvend.test.js, de andere tellingen en bonnen in test/weigering-telt.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state } = require('./lib/verzoekdeur');

/* De verzoekgrens, en `vast(sleutel)`: de collectie zoals zij in de database staat. Wat alleen in het gedeelde
   geheugen van de server staat, telt niet: dat is na een herstart weg. */
async function grens(t, routes) {
  const { post, bewaard } = await opzet(t, {}, routes);
  function vast(sleutel) {
    const v = bewaard(sleutel);
    assert.notEqual(v, undefined, sleutel + ' is niet vastgelegd');
    return v;
  }
  return { post, vast };
}

/* Een echte module achter een route; `maak` krijgt de database en de collectiepoort. `roep(antwoord, naam, ...met)`
   roept een functie van die module aan. `antwoord`
   is wat de route daarna zegt, want dat beslist of er iets blijft; bij 0 telt wat de module zelf antwoordt, en een
   fout zonder status is een 400, zoals in de routes. */
async function deur(t, maak) {
  let m;
  const { post, vast } = await grens(t, (app, stap) => {
    m = maak(state.db, stap);
    app.post('/api/doe', async (q, r) => {
      const uit = await m[q.body.naam](...q.body.met);
      r.status(q.body.antwoord || (uit && (uit.status || (uit.error && 400))) || 200).json({ uit });
    });
  });
  async function roep(antwoord, naam, ...met) {
    const r = await post('/api/doe', { antwoord, naam, met });
    if (antwoord) assert.equal(r.status, antwoord, naam + ': ' + JSON.stringify(r.body));
    return { status: r.status, uit: r.body && r.body.uit };
  }
  return { roep, vast };
}

/* ---------- het veiligheidsbord (server/beveiliging.js) ---------- */

test('veiligheidsbord: het alarm van een geweigerde inlog staat er, en de eigenaar krijgt een bericht', async t => {
  const berichten = [];
  const k = await deur(t, db => require('../server/beveiliging')({ db, save, notifyOwner: b => berichten.push(b.body) }));
  const meld = antwoord => k.roep(antwoord, 'meld', 'tech-login', 'kritiek', 'Mislukte login op de technische pagina.', { bron: 'deur-1' });
  const bord = () => k.vast('techniek').beveiliging.map(r => [r.type, r.ernst, r.aantal, r.meta.bron]);
  await meld(401);
  assert.deepEqual(bord(), [['tech-login', 'kritiek', 1, 'deur-1']]);
  assert.deepEqual(berichten, ['Mislukte login op de technische pagina.'], 'het bericht gaat een keer de deur uit');
  await meld(200);
  assert.deepEqual(bord(), [['tech-login', 'kritiek', 2, 'deur-1']], 'een verzoek dat slaagt telt een keer mee, niet twee keer');
});

test('noodrem: drie aanvallers die alle drie een nee krijgen halen de registratie eruit en gaan in quarantaine', async t => {
  const k = await deur(t, db => {
    const bord = require('../server/beveiliging')({ db, save, notifyOwner() {} });
    const wacht = require('../server/kern/wacht')({ db, save, beveilig: bord });
    bord.zetIsoleer((bron, reden) => wacht.isoleer(bron, reden)); // zoals server/opzet/diensten2.js
    return bord;
  });
  const val = adres => k.roep(429, 'meld', 'brute-force', 'kritiek', 'Te veel foute inlogs.', { bron: 'auth:' + adres, aanvaller: adres });
  await val('192.0.2.1');
  await val('192.0.2.2');
  assert.equal(k.vast('techniek').zekeringen, undefined, 'twee is nog geen brede aanval');
  await val('192.0.2.3');
  const { registratie, inlogpauze } = k.vast('techniek').zekeringen;
  assert.deepEqual([registratie.aan, inlogpauze.aan], [false, true]);
  assert.match(registratie.reden, /vanaf 3 bronnen/);
  assert.ok(registratie.tot > Date.now(), 'en hij dooft vanzelf');
  assert.equal(k.vast('techniek').beveiliging.filter(r => r.type === 'auto-reactie').length, 1, 'het bord zegt het erbij');
  assert.deepEqual(Object.keys(k.vast('wacht').quarantaine).sort(), ['192.0.2.1', '192.0.2.2', '192.0.2.3']);
});

/* ---------- het eigenaarsherstel (server/kern/eigenaarherstel.js) ---------- */

const herstel = t => deur(t, (db, bewerkCollectie) => require('../server/kern/eigenaarherstel')({ db, save, bewerkCollectie, log: null,
  beveiligVan: () => null, mailVan: () => null }));
const vreemdPaar = () => require('../server/kern/herstelquorum').munt().delen.slice(0, 2); // echte delen, van een ander quorum
const mislukt = async k => (await k.roep(200, 'stand')).uit.log.filter(r => r.code === 'eigenaarherstel-mislukt').reduce((n, r) => n + (r.aantal || 1), 0);

test('eigenaarsherstel starten: een fout paar staat in het journaal en telt, tot het slot dichtvalt', async t => {
  const k = await herstel(t);
  const [a, b] = (await k.roep(200, 'richtIn')).uit.delen;
  const gok = async () => assert.equal((await k.roep(0, 'start', ...vreemdPaar())).status, 401);
  // Het journaal zoals de eigenaar het leest. De tel staat op geen enkel beeld en komt dus uit de opslag.
  const stand = async () => [k.vast('eigenaarHerstel').pogingen, await mislukt(k)];
  await gok();
  assert.deepEqual(await stand(), [1, 1]);
  await gok();
  assert.deepEqual(await stand(), [2, 2], 'de vorige gok telt mee');
  await k.roep(200, 'start', a, b);
  assert.deepEqual(await stand(), [0, 2], 'een goed paar wist de tel en niet het journaal');
  for (let i = 0; i < 5; i++) await gok();
  assert.ok(k.vast('eigenaarHerstel').slotTot > Date.now(), 'vijf gokken achter elkaar doen het slot dicht');
});

test('eigenaarsherstel voltooien: een fout paar staat in het journaal, en het lopende herstel blijft staan', async t => {
  const k = await herstel(t);
  const [a, b] = (await k.roep(200, 'richtIn')).uit.delen;
  await k.roep(200, 'start', a, b);
  assert.equal((await k.roep(0, 'voltooi', ...vreemdPaar())).status, 401);
  assert.equal(await mislukt(k), 1);
  assert.ok((await k.roep(200, 'stand')).uit.lopend, 'een gok van een ander breekt het herstel niet af');
});

/* ---------- de tweede handtekening (server/kern/kantoor/tweedehandtekening.js) ---------- */

/* `tekenElders` is dezelfde aanvraag na een uitrol waarin de handeling niet meer bestaat. */
const tweede = (t, voerUit) => deur(t, (db, bewerkCollectie) => {
  const nieuw = () => require('../server/kern/kantoor/tweedehandtekening')({ db, save, bewerkCollectie });
  const hier = nieuw(), elders = nieuw();
  hier.registreer('proef', { wat: 'een proef', voerUit });
  return { vraag: () => hier.vraag({ actie: 'proef', lijf: {}, door: 'user-1' }), open: hier.open,
    teken: id => hier.bevestig({ id, door: 'user-2' }), tekenElders: id => elders.bevestig({ id, door: 'user-2' }) };
});
const open = async k => (await k.roep(200, 'open')).uit.aanvragen.map(a => a.id);
const nee = { status: 422, error: 'de bank zegt nee' };

test('tweede handtekening: gaat de uitvoering mis, dan is hij op en tekent niemand hem nog eens', async t => {
  let keer = 0;
  const k = await tweede(t, () => { keer++; return nee; });
  const { id } = (await k.roep(200, 'vraag')).uit.aanvraag;
  assert.deepEqual(await open(k), [id]);
  assert.equal((await k.roep(0, 'teken', id)).status, 422);
  assert.deepEqual(await open(k), []);
  assert.equal((await k.roep(0, 'teken', id)).status, 404);
  assert.equal(keer, 1, 'een nee wordt geen ja door het nog eens te vragen');
});

test('tweede handtekening: het spoor dat de mislukte handeling zelf naliet, staat er ook', async t => {
  const k = await tweede(t, () => { state.db.data.proefSpoor = ['gestaakt']; save(); return nee; });
  const { id } = (await k.roep(200, 'vraag')).uit.aanvraag;
  assert.equal((await k.roep(0, 'teken', id)).status, 422);
  assert.deepEqual(k.vast('proefSpoor'), ['gestaakt']);
});

test('tweede handtekening: bestaat de handeling niet meer, dan is hij ook op', async t => {
  let keer = 0;
  const k = await tweede(t, () => { keer++; return { ok: true }; });
  const { id } = (await k.roep(200, 'vraag')).uit.aanvraag;
  assert.equal((await k.roep(0, 'tekenElders', id)).status, 409);
  assert.deepEqual(await open(k), []);
  assert.deepEqual([(await k.roep(0, 'teken', id)).status, keer], [404, 0]);
});

/* ---------- de Ontsmetter (server/kern/antivirus/melden.js) ---------- */

test('Ontsmetter: een besmette upload die wordt geweigerd staat bij de treffers', async t => {
  const k = await deur(t, db => {
    const av = require('../server/kern/antivirus')({ db, save });
    return { upload: naam => av.verwerk(Buffer.from('proef'), { naam, mime: 'application/octet-stream', bron: '192.0.2.7' }) };
  });
  const stand = () => { const s = k.vast('av'); return [s.totaal, s.besmet, s.laatste.map(r => [r.naam, r.verdict, r.bron])]; };
  const treffer = ['foto.jpg.exe', 'besmet', '192.0.2.7'];
  assert.equal((await k.roep(422, 'upload', 'foto.jpg.exe')).uit.verdict, 'besmet');
  assert.deepEqual(stand(), [1, 1, [treffer]]);
  await k.roep(200, 'upload', 'foto.jpg.exe');
  assert.deepEqual(stand(), [2, 2, [treffer, treffer]], 'een verzoek dat slaagt telt een keer mee');
});

/* ---------- een toestel bewijst zich (server/kern/identiteit/) ---------- */

function toestel() {
  const paar = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { kty, crv, x, y } = paar.publicKey.export({ format: 'jwk' });
  return { jwk: { kty, crv, x, y }, teken: tekst =>
    crypto.sign('sha256', Buffer.from(tekst), { key: paar.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url') };
}

test('toestel koppelen: een foute handtekening verbruikt de uitdaging, en de goede komt er dan niet meer door', async t => {
  const k = await deur(t, (db, bewerkCollectie) => require('../server/kern/identiteit/toestellen').maakToestellen({ db, save, bewerkCollectie }));
  const { jwk, teken } = toestel();
  const uitdaging = async () => (await k.roep(200, 'uitdaging', 'user-1')).uit.nonce;
  const koppel = tekst => k.roep(0, 'bind', 'user-1', jwk, teken(tekst), 'Telefoon');
  const eerste = await uitdaging();
  const mis = await koppel('iets anders');
  assert.deepEqual([mis.status, mis.uit.error], [400, 'De handtekening klopt niet bij deze sleutel.']);
  const weer = await koppel(eerste);
  assert.equal(weer.status, 400);
  assert.match(weer.uit.error, /uitdaging is verlopen/);
  // Met een verse uitdaging lukt het wel: het lag aan de gebruikte, en niet aan dit toestel.
  assert.equal((await koppel(await uitdaging())).status, 200);
  assert.equal((await k.roep(200, 'lijst', 'user-1')).uit.length, 1);
});

test('bezitsbewijs: een bewijs dat bij een geweigerde betaling is gebruikt, opent daarna niets meer', async t => {
  const { jwk, teken } = toestel();
  const k = await deur(t, (db, bewerkCollectie) => {
    const b = require('../server/kern/identiteit/bezitsbewijs').maakBezitsbewijs({ db, bewerkCollectie, toestellen: { publiekeSleutelVan: () => jwk } });
    const sess = { key: 'user-1', sessieContext: { sleutelbinding: { keyRef: 'a'.repeat(32) } } };
    return { controleer: kop => b.controleer({ sess, methode: 'POST', pad: '/api/pay/tik', kop, stand: 'aanbevolen' }) };
  });
  const bewijs = jti => {
    const kop = Buffer.from(JSON.stringify({ jti, tijd: Date.now(), methode: 'POST', pad: '/api/pay/tik' })).toString('base64url');
    return kop + '.' + teken(kop);
  };
  const eerste = bewijs('eerste-bewijs-0001'), tweede = bewijs('tweede-bewijs-0002');
  assert.equal((await k.roep(402, 'controleer', eerste)).uit.stand, 'bewezen');
  assert.deepEqual(Object.keys(k.vast('bezitsbewijzen')), ['eerste-bewijs-0001']);
  const weer = (await k.roep(401, 'controleer', eerste)).uit;
  assert.deepEqual([weer.stand, weer.reden], ['geweigerd', 'Dit bezitsbewijs is al gebruikt.']);
  assert.equal((await k.roep(200, 'controleer', tweede)).uit.stand, 'bewezen');
  assert.deepEqual(Object.keys(k.vast('bezitsbewijzen')), ['eerste-bewijs-0001', 'tweede-bewijs-0002']);
});

/* ---------- een regel die afdwingt (server/kern/commercie/schaduw.js) ---------- */

test('regel die afdwingt: de weigering die hij zelf geeft telt hij mee, met een voorbeeld erbij', async t => {
  const k = await deur(t, db => require('../server/kern/commercie/schaduw').maakSchaduw({ db, save }));
  const weeg = (antwoord, bezwaar) => k.roep(antwoord, 'weeg', 'abonnement', bezwaar, { wie: 'Z1', wat: '/api/supplier/proef' });
  const stand = () => { const r = k.vast('schaduwregels').abonnement; return [r.waarnemingen, r.zouTegenhouden, r.voorbeelden.map(v => v.reden)]; };
  await k.roep(200, 'stelVrij', 'abonnement', 'pakt aantoonbaar niemand iets af', 'kantoor');
  await k.roep(200, 'zetModus', 'abonnement', 'AFDWINGEN', 'kantoor');
  assert.equal((await weeg(402, 'geen abonnement')).uit.door, false);
  assert.deepEqual(stand(), [1, 1, ['geen abonnement']]);
  await weeg(200, 'geen abonnement');
  assert.deepEqual(stand(), [2, 2, ['geen abonnement', 'geen abonnement']], 'een verzoek dat slaagt telt een keer mee');
  // In de schaduw weigert de regel niemand: strandt het verzoek op iets anders, dan is er niets van hem te bewaren.
  await k.roep(200, 'zetModus', 'abonnement', 'SCHADUW', 'kantoor');
  assert.equal((await weeg(404, 'geen abonnement')).uit.door, true);
  assert.equal(stand()[0], 2);
});

/* ---------- de raadkamer (server/kern/wacht/raadkamer.js) ---------- */

test('raadkamer: het voorstel uit een geweigerde upload ligt er, en de boardroom kan erover beslissen', async t => {
  const k = await deur(t, db => require('../server/kern/wacht')({ db, save }));
  const stelVoor = async (antwoord, bron) => (await k.roep(antwoord, 'voorstel', { soort: 'afweer', titel: 'Uploader afsnijden',
    uitleg: 'besmette inhoud', actie: { soort: 'quarantaine', bron, reden: 'besmette upload' } })).uit.id;
  const raad = () => k.vast('wacht').raad.map(v => [v.id, v.status, v.actie.bron]);
  const id = await stelVoor(422, '192.0.2.7');
  assert.deepEqual(raad(), [[id, 'open', '192.0.2.7']], 'onder het nummer dat de aanroeper terugkreeg');
  const ander = await stelVoor(200, '192.0.2.8');
  assert.deepEqual(raad(), [[ander, 'open', '192.0.2.8'], [id, 'open', '192.0.2.7']], 'een verzoek dat slaagt legt er een neer');
  assert.equal((await k.roep(200, 'beslis', id, 'accepteren', null, 'boardroom')).uit.uitgevoerd, true);
  assert.deepEqual(Object.keys(k.vast('wacht').quarantaine), ['192.0.2.7']);
});

/* ---------- de kantoorkoppeling (server/kern/kantoor/uitnodiging.js) ---------- */

test('kantoorkoppeling: elke geweigerde gedeelde code telt mee in het overzicht van de eigenaar', async t => {
  const k = await deur(t, db => require('../server/kern/kantoor/uitnodiging').maakUitnodiging({ db, save, crypto }));
  await k.roep(403, 'telWeg', 'gedeeldeCodeGeweigerd');
  await k.roep(403, 'telWeg', 'gedeeldeCodeGeweigerd');
  assert.deepEqual(k.vast('kantoorKoppelwegen'), { gedeeldeCodeGeweigerd: 2 });
  await k.roep(200, 'telWeg', 'uitnodiging');
  assert.deepEqual(k.vast('kantoorKoppelwegen'), { gedeeldeCodeGeweigerd: 2, uitnodiging: 1 }, 'een verzoek dat slaagt telt een keer');
  assert.deepEqual((await k.roep(200, 'overzicht')).uit.koppelwegen, { gedeeldeCode: 0, gedeeldeCodeGeweigerd: 2, uitnodiging: 1 });
});

/* ---------- andermans postvak (server/kern/rtmail-recht.js) ---------- */

const EIGENAAR = 'eig@rtmail', ANDER = 'ander@rtmail';
const postvak = t => deur(t, db => require('../server/kern/rtmail-recht')({ db, save, crypto }));
const regels = k => k.vast('rtmailRecht').journaal.map(r => [r.wie, r.wat, r.waarover, r.waarom || null]);

test('andermans postvak: een export zonder reden wordt geweigerd en staat in het journaal', async t => {
  const k = await postvak(t);
  const { uit } = await k.roep(403, 'poort', ANDER, EIGENAAR, 'exporteren');
  assert.deepEqual([uit.ok, /reden nodig/.test(uit.waarom)], [false, true]);
  assert.deepEqual(regels(k), [[ANDER, 'geweigerd: exporteren', EIGENAAR, uit.waarom]]);
});

test('andermans postvak: lezen staat in het journaal, zonder recht en ook met recht', async t => {
  const k = await postvak(t);
  const lees = (antwoord, wie = ANDER) => k.roep(antwoord, 'poort', wie, EIGENAAR, 'lezen');
  const { uit } = await lees(403);
  assert.equal(uit.ok, false);
  const geweigerd = [ANDER, 'geweigerd: lezen', EIGENAAR, uit.waarom], gelezen = [ANDER, 'lezen', EIGENAAR, null];
  assert.deepEqual(regels(k), [geweigerd]);
  const gegeven = [EIGENAAR, 'rechten gegeven', EIGENAAR, null];
  await k.roep(200, 'delegeer', EIGENAAR, { postvak: EIGENAAR, aan: ANDER, rechten: ['lezen'] });
  assert.equal((await lees(404)).uit.ok, true);
  assert.deepEqual(regels(k), [gelezen, gegeven, geweigerd], 'hij mocht het; dat de brief er niet was, doet niets af aan de blik');
  await lees(200);
  assert.deepEqual(regels(k), [gelezen, gelezen, gegeven, geweigerd], 'een verzoek dat slaagt geeft een regel');
  await lees(404, EIGENAAR);
  assert.equal(regels(k).length, 4, 'in het eigen postvak kijken is geen inzage');
});

/* ---------- post van buiten (server/kern/mailinkomend.js) ---------- */

test('post van buiten: van een brief die we weigeren ligt het origineel er, onder het nummer uit het antwoord', async t => {
  const k = await deur(t, db => {
    const mailIn = require('../server/kern/mailinkomend')({ db, save, crypto });
    const rtmail = { normAdres: a => String(a).toLowerCase(), postvak: () => [] }; // niemand heeft hier een postvak
    const { mailAanname } = require('../server/kern/mailaanname')({ rtmail, mailIn });
    return { neemAan: ruw => mailAanname.neemAan({ ruw }), bewaar: ruw => mailIn.bewaarOrigineel(ruw, null) };
  });
  const brief = naar => 'From: a@voorbeeld.test\r\nTo: ' + naar + '\r\nSubject: proef\r\n\r\nHallo\r\n';
  const liggen = () => k.vast('mailIn').originelen.map(o => [o.id, o.ruw]);
  const { uit } = await k.roep(404, 'neemAan', brief('niemand@rtgpass.rtg'));
  assert.equal(uit.error, 'Dit adres bestaat hier niet.');
  assert.deepEqual(liggen(), [[uit.origineel, brief('niemand@rtgpass.rtg')]]);
  const tweede = (await k.roep(200, 'bewaar', brief('iemand@rtgpass.rtg'))).uit;
  assert.deepEqual(liggen().map(o => o[0]), [tweede.id, uit.origineel], 'een verzoek dat slaagt bewaart er een');
});

/* ---------- een naam achter een codenaam (server/kern/metier/bewijs.js, server/kern/afdelingen/inzage.js) ---------- */

test('Métier: een zaak die een naam vraagt zonder toestemming staat in de lijst van dat lid', async t => {
  const k = await deur(t, (db, bewerkCollectie) => {
    const bewijs = require('../server/kern/metier/bewijs')({ db, bewerkCollectie, codenaamVan: () => 'Amberen Vos',
      keyVanCodenaam: async c => ({ key: 'user-7', codename: c, tier: 'rtg' }),
      accounts: { getUserById: id => ({ id }), realNameOf: () => 'Naam uit de kluis' },
      inzagelog: { noteerVast: async () => ({ ok: true }) } });
    return { ...bewijs, naamVoorZaak: (code, naam) => bewijs.naamVoorZaak(code, naam, { authority: () => true }) };
  });
  const vraag = async () => (await k.roep(0, 'naamVoorZaak', 'ZAAK-1', 'Amberen Vos')).status;
  const lijst = () => k.vast('metier').inzagelog['user-7'].map(r => [r.code, r.gelukt]);
  assert.equal(await vraag(), 403);
  assert.deepEqual(lijst(), [['ZAAK-1', false]]);
  await k.roep(200, 'geefVrij', 'user-7', 'ZAAK-1', 'sollicitatie');
  assert.equal(await vraag(), 200);
  assert.deepEqual(lijst(), [['ZAAK-1', true], ['ZAAK-1', false]], 'een gelukte inzage geeft een regel');
});

/* `mag` is het zware recht van kern/command/toegang.js; de rest zijn het echte kantoor en zijn echte auditspoor. */
const kluis = t => deur(t, db => {
  const { afdelingen } = require('../server/kern/afdelingen')({ db, save, crypto, anthropic: null, ledenAantal: () => 0,
    accounts: { getUserById: () => null }, keyVanCodenaam: async () => null });
  return { zoek: mag => {
    const vereist = Object.assign(() => (mag ? null : { status: 403, error: 'geen recht' }),
      { bindAanvraag: () => () => mag === true });
    return afdelingen.naamInzage('boardroom', 'Amberen Vos', 'Kim', vereist,
      { authority: Object.assign(() => true, { ververs: async () => true }) });
  } };
});
const audit = k => k.vast('kantoorAudit').map(r => [r.wie, r.wat]);

test('identiteitskluis: een poging zonder recht staat in het auditspoor', async t => {
  const k = await kluis(t);
  assert.equal((await k.roep(0, 'zoek', false)).status, 403);
  assert.deepEqual(audit(k), [['Kim', 'Identiteitskluis: GEWEIGERD bij codenaam "Amberen Vos" (geen kluis-inzage)']]);
});

test('identiteitskluis: een vraag zonder treffer staat in het auditspoor', async t => {
  const k = await kluis(t);
  const regel = ['Kim', 'Identiteitskluis: naam opgevraagd bij codenaam "Amberen Vos" vanuit Boardroom (geen treffer)'];
  assert.equal((await k.roep(0, 'zoek', true)).status, 404);
  assert.deepEqual(audit(k), [regel]);
  await k.roep(200, 'zoek', true);
  assert.deepEqual(audit(k), [regel, regel], 'een verzoek dat slaagt geeft een regel');
});

/* ---------- de Zaakdoos-vloot (server/routes/doos.js) ---------- */

test('zaakdoos: wie sleutels raadt staat met zijn adres op het bord, en de eigenaar krijgt bericht', async t => {
  const berichten = [];
  const { post, vast } = await grens(t, app => {
    const beveilig = require('../server/beveiliging')({ db: state.db, save, notifyOwner: b => berichten.push(b.body) });
    const wacht = require('../server/routes/doos-wacht')({ crypto, beveilig, noteerAfketser() {}, register: () => ({}) });
    app.post('/api/doos', (q, r) => { if (wacht({ ip: q.body.ip, body: {}, get: () => undefined }, r, 'meting')) r.json({}); });
  });
  for (const ip of ['192.0.2.1', '192.0.2.2']) for (let i = 0; i < 9; i++) assert.equal((await post('/api/doos', { ip })).status, i < 8 ? 403 : 429);
  assert.deepEqual(vast('techniek').beveiliging.map(r => [r.type, r.ernst, r.aantal]), [['doos-sleutel', 'kritiek', 2]], 'twee adressen, een alarm');
  assert.match(vast('techniek').beveiliging[0].tekst, /192\.0\.2\.2/, 'met het laatste adres erbij');
  assert.equal(berichten.length, 1, 'wie vanaf duizend adressen raadt, stuurt de eigenaar geen duizend berichten');
});

test('zaakdoos: een meting met een verkeerde sleutel telt als afketser op het bord', async t => {
  const was = process.env.RTG_DOOS_SLEUTEL;
  process.env.RTG_DOOS_SLEUTEL = 'proefsleutel';
  t.after(() => { if (was === undefined) delete process.env.RTG_DOOS_SLEUTEL; else process.env.RTG_DOOS_SLEUTEL = was; });
  const { post, vast } = await grens(t, app => {
    app.use((q, r, door) => { if (q.body && q.body.sleutel) q.headers['x-doos-sleutel'] = q.body.sleutel; door(); });
    require('../server/routes/doos')({ app, db: state.db, save, crypto, zaakdoos: { actief: false, status: () => ({ doos: false }) },
      doosSleutels: { telWeg() {}, gedeeldeSleutel: () => ({ dicht: false }) } });
  });
  const meting = async sleutel => (await post('/api/doos/meting', { doos: 'keuken-1', sleutel })).status;
  assert.equal(await meting(undefined), 403);
  assert.equal(await meting('geraden'), 403);
  assert.equal(vast('doosAfketsers').length, 2);
  assert.ok(vast('doosAfketsers').every(a => a.at <= Date.now()), 'met het tijdstip waarop het bord telt');
  assert.equal(await meting('proefsleutel'), 200);
  assert.deepEqual([vast('doosAfketsers').length, vast('doosMetingen').length], [2, 1], 'een goede sleutel is geen afketser');
});

/* ---------- handelen namens een ander (server/kern/vertegenwoordiging/handelen.js) ---------- */

test('vertegenwoordiger: wat hij probeerde en niet mocht, staat in het spoor van de cliënt', async t => {
  const namen = { ka: 'Client', kb: 'Agent' };
  const k = await deur(t, db => require('../server/kern/vertegenwoordiging').maakVertegenwoordiging({ db, save, crypto,
    bijeen: async f => f(), inBundel: () => true, volwassen: () => true, codenaamVan: key => namen[key],
    keyVanCodenaam: async c => ({ key: 'ka', codename: c, tier: 'rtg' }) }));
  const tot = new Date(Date.now() + 200 * 86400000).toISOString();
  const { id } = (await k.roep(200, 'voorstel', 'kb', { client: 'Client', hoedanigheid: 'zaakwaarnemer',
    bevoegdheden: ['aanbod.ontvangen'], tot })).uit.machtiging;
  await k.roep(200, 'aanvaard', 'ka', id);
  const spoor = () => k.vast('vertegenwoordigingen')['lid:ka'].log.filter(r => r.soort === 'handeling')
    .map(r => [r.door, r.bevoegdheid, r.gelukt, r.wat]);
  const mis = await k.roep(0, 'handel', 'kb', id, 'contract.lezen', { wat: 'het contract van mei' });
  assert.deepEqual([mis.status, mis.uit.gelogd], [403, true], 'het antwoord belooft de regel');
  assert.deepEqual(spoor(), [['Agent', 'contract.lezen', false, 'het contract van mei']]);
  assert.equal((await k.roep(0, 'handel', 'kb', id, 'aanbod.ontvangen', { wat: 'een aanbod' })).status, 200);
  assert.deepEqual(spoor(), [['Agent', 'aanbod.ontvangen', true, 'een aanbod'], ['Agent', 'contract.lezen', false, 'het contract van mei']]);
});

/* ---------- de eerste betaling met RTG Pay (server/kern/onboarding/paypoort.js) ---------- */

test('RTG Pay: na het nee om het paspoort vraagt de intake er ook naar', async t => {
  const accounts = { getMemberState: () => ({}), realNameOf: () => 'Naam', emailOf: () => 'lid@voorbeeld.test', phoneOf: () => null };
  const k = await deur(t, db => require('../server/kern/onboarding').maakOnboarding({ db, save, crypto, accounts, schoon: String }));
  const lid = (id, verified) => ({ key: 'user-' + id, tier: 'rtg', account: { id, verified } });
  const mist = async sess => {
    const { ontbrekend } = (await k.roep(200, 'status', 'rtg', sess)).uit;
    assert.ok(ontbrekend.length, 'op een lege lijst bewijst "staat er niet tussen" niets');
    return ontbrekend.includes('paspoort');
  };
  assert.equal(await mist(lid(7, null)), false, 'wie nog niet betaalde, hoeft niets te laten zien');
  const poort = await k.roep(0, 'payGate', lid(7, null));
  assert.deepEqual([poort.status, poort.uit.kyc], [403, true]);
  assert.equal(k.vast('onboarding').profielen['user-7'].payGebruikt, true);
  assert.equal(await mist(lid(7, null)), true, 'zonder dit merk weigert de betaling en vraagt niemand ernaar');
  assert.equal((await k.roep(0, 'payGate', lid(8, 'approved'))).status, 200);
  assert.equal(k.vast('onboarding').profielen['user-8'].payGebruikt, true, 'wie al gekeurd is krijgt het merk en geen nee');
});
