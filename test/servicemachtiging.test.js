/* DE SERVICEMACHTIGING EN DE SUPPORTBEVESTIGING.

   TWEE GRENZEN DIE HIER WORDEN VASTGEZET.

   DE EERSTE is dat alleen een bevoegdheid met een echte lezer actief mag zijn.
   Acht namen stonden in de teamtabel en werden aan leden voorgelegd terwijl
   geen enkele route ze met magNu() uitleesde. Ze zijn nu expliciet niet actief:
   geen aanvraag, machtiging of tweede-handtekeningceremonie mag ze terugbrengen.

   DE TWEEDE is uitvoerbaarheid. kern/ledenbalie.js leidt per lid een vaste
   steuncode af en het scherm zegt "het lid leest die voor uit de app" -- maar
   geen enkele route liet een lid die code zien. Een beveiligde werkstroom die
   niet uitvoerbaar is, is erger dan geen: hij ziet er af uit, en in de praktijk
   vraagt de balie dan maar iets anders. De vervanging is geen zichtbaar vast
   geheim maar een BEVESTIGING: het lid ziet wie er vraagt, waarvoor, en drukt
   zelf. De code die overblijft is de terugval -- vijf minuten, een keer, aan
   deze zaak gebonden. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { startServer, stop, kantoorAlsPersoon } = require('./helper');

function laag(duurzaam = () => ({ duurzaam: true })) {
  const db = { data: {}, writable: true };
  const save = () => {};
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'json', db, save, saveDuurzaam: duurzaam });
  const zaken = require('../server/kern/service/zaak')({ db, save, crypto });
  const machtigingen = require('../server/kern/service/machtiging')({ db, save, crypto, zaken, bewerkCollectie, inzagelog: { noteerVast: async () => ({ ok: true }) } });
  const bevestiging = require('../server/kern/service/bevestiging')({ db, save, crypto, zaken, machtigingen, bewerkCollectie });
  return { db, zaken, machtigingen, bevestiging };
}
const REDEN = 'de operationele werkruimte reageert sinds gisteren niet';

test('een machtiging versmalt alleen, en zegt wat er wegviel', async () => {
  const l = laag();
  const z = l.zaken.open({ melder: 'user-1', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const v = await l.machtigingen.verleen({ zaakId: z.id, mens: 'nadia', reden: REDEN,
    capabilities: ['organisatie.stand', 'betaling.stand', 'verzonnen.recht'], bevestigd: ['organisatie.stand', 'betaling.stand', 'verzonnen.recht'] });
  assert.deepEqual(v.machtiging.capabilities, ['organisatie.stand'],
    'er kwam iets bij dat het team niet nodig heeft: ' + JSON.stringify(v.machtiging.capabilities));
  assert.deepEqual(v.geweigerd.sort(), ['betaling.stand', 'verzonnen.recht'],
    'wat wegviel wordt niet gemeld; dan denkt de medewerker dat het systeem stuk is');
});

test('een machtiging opent niets bij een andere zaak', async () => {
  const l = laag();
  const a = l.zaken.open({ melder: 'user-1', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const b = l.zaken.open({ melder: 'user-1', onderwerp: 'zaak', titel: 'Tweede werkruimtevraag' }).zaak;
  const v = await l.machtigingen.verleen({ zaakId: a.id, mens: 'nadia', reden: REDEN, capabilities: ['organisatie.stand'], bevestigd: ['organisatie.stand'] });
  assert.equal(l.machtigingen.magNu(v.machtiging.id, 'organisatie.stand', { zaakId: a.id, mens: 'nadia' }).mag, true);
  const nee = l.machtigingen.magNu(v.machtiging.id, 'organisatie.stand', { zaakId: b.id, mens: 'nadia' });
  assert.equal(nee.mag, false, 'dezelfde mens opende met een machtiging van zaak A ook zaak B');
  assert.match(nee.waarom, new RegExp(a.id), 'de weigering noemt niet bij welke zaak de machtiging hoort');
});

test('verlopen is een berekende toestand en geen opruimactie', async () => {
  const l = laag();
  const z = l.zaken.open({ melder: 'user-1', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const v = await l.machtigingen.verleen({ zaakId: z.id, mens: 'nadia', reden: REDEN, capabilities: ['organisatie.stand'], bevestigd: ['organisatie.stand'] });
  /* De klok terugzetten in de opslag, niet de stand. Zou er ergens een
     opgeslagen `verlopen: true` staan, dan blijft deze machtiging geldig tot
     een schoonmaker langskomt -- en dan hangt de belofte "hij verloopt vanzelf"
     van een cron af. Dezelfde regel als kern/command/bijstand.js. */
  l.db.data.serviceMachtigingen[0].tot = new Date(Date.now() - 1000).toISOString();
  assert.equal(l.machtigingen.stand(l.db.data.serviceMachtigingen[0]), 'verlopen');
  assert.equal(l.machtigingen.magNu(v.machtiging.id, 'organisatie.stand').mag, false);
});

test('een bevoegdheid zonder lezer krijgt geen machtiging of zware ceremonie', async () => {
  const l = laag();
  const z = l.zaken.open({ melder: 'user-1', onderwerp: 'account', titel: 'Ik kan niet meer inloggen' }).zaak;
  assert.equal(z.team, 'toegang');
  const v = await l.machtigingen.verleen({ zaakId: z.id, mens: 'nadia', capabilities: ['identiteit.openen'], bevestigd: ['identiteit.openen'],
    reden: 'account recovery, het lid meldt zich aan de balie' });
  assert.equal(v.status, 403);
  assert.deepEqual(v.geweigerd, ['identiteit.openen']);
  assert.equal((l.db.data.serviceMachtigingen || []).length, 0,
    'een niet-actieve capability kreeg toch een machtigingsrecord');
  assert.deepEqual(l.machtigingen.ZWAAR, {},
    'een niet-actieve capability bleef als uitvoerbare zware grens staan');
});

test('een bevestiging levert precies de machtiging op die het lid heeft gelezen', async () => {
  const l = laag();
  const z = l.zaken.open({ melder: 'user-7', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  l.bevestiging.vraag({ zaakId: z.id, mens: 'nadia', doel: 'organisatiestand bekijken',
    capabilities: ['organisatie.stand'], reden: REDEN });
  const inApp = l.bevestiging.voorLid('user-7')[0];
  assert.ok(inApp.reden, 'het lid ziet niet waarvoor er wordt gevraagd');
  const r = await l.bevestiging.bevestig(inApp.id, { melder: 'user-7' });
  assert.deepEqual(r.machtiging.capabilities, inApp.capabilities,
    'er ging iets anders open dan wat het lid bevestigde');
});

test('de code staat in de app van het lid en niet op het scherm van de medewerker', async () => {
  const l = laag();
  const z = l.zaken.open({ melder: 'user-7', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const v = l.bevestiging.vraag({ zaakId: z.id, mens: 'nadia', capabilities: ['organisatie.stand'], reden: REDEN });
  assert.equal(v.bevestiging.code, undefined,
    'de medewerker kon de code van zijn eigen scherm aflezen; dan bevestigt de terugval niets');
  assert.equal(l.bevestiging.voorLid('user-7')[0].code, undefined, 'de lijst in de app draagt geen code');
  assert.match(String((await l.bevestiging.toon(v.bevestiging.id, { melder: 'user-7' })).code), /^\d{6}$/);
});

test('de terugvalcode werkt een keer, en alleen voor wie erom vroeg', async () => {
  const l = laag();
  const z = l.zaken.open({ melder: 'user-7', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const v = l.bevestiging.vraag({ zaakId: z.id, mens: 'nadia', capabilities: ['organisatie.stand'], reden: REDEN });
  const code = (await l.bevestiging.toon(v.bevestiging.id, { melder: 'user-7' })).code;
  assert.ok((await l.bevestiging.metCode(code, { mens: 'joris', zaak: z.id })).error,
    'een andere medewerker kon de code van een collega gebruiken');
  assert.equal((await l.bevestiging.metCode(code, { mens: 'nadia', zaak: z.id })).ok, true);
  assert.ok((await l.bevestiging.metCode(code, { mens: 'nadia', zaak: z.id })).error, 'de code werkte een tweede keer');
});

test('een bevestiging staat op naam: een ander lid kan hem niet indrukken', async () => {
  const l = laag();
  const z = l.zaken.open({ melder: 'user-7', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const v = l.bevestiging.vraag({ zaakId: z.id, mens: 'nadia', capabilities: ['organisatie.stand'], reden: REDEN });
  assert.ok((await l.bevestiging.bevestig(v.bevestiging.id, { melder: 'user-9' })).error);
  assert.ok((await l.bevestiging.weiger(v.bevestiging.id, { melder: 'user-9' })).error);
  assert.ok((await l.bevestiging.toon(v.bevestiging.id, { melder: 'user-9' })).error, 'een ander lid kreeg de code');
  assert.equal((await l.bevestiging.weiger(v.bevestiging.id, { melder: 'user-7' })).ok, true,
    'weigeren hoort net zo makkelijk te zijn als bevestigen');
});

test('de hele keten over de echte routes: vragen, bevestigen, openen', async () => {
  const srv = await startServer({ env: { SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE' } });
  const p = async (pad, body, tok) => {
    const r = await fetch(srv.base + pad, { method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}),
      body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  try {
    const lid = (await p('/api/auth/register', { name: 'Bevestig Lid', email: 'bevestiglid@x.nl',
      phone: '0612340007', password: 'geheim123', geboortedatum: '1990-01-01', pasApp: 'rtg' })).body.token;
    const balie = await kantoorAlsPersoon(srv.base);
    const z = (await p('/api/service/open', { onderwerp: 'zaak', titel: 'Mijn werkruimte reageert niet' }, lid)).body.zaak;

    const v = await p('/api/office/service/bevestiging/vraag', { id: z.id, doel: 'organisatiestand bekijken',
      capabilities: ['organisatie.stand'], reden: REDEN }, balie);
    assert.equal(v.status, 200, JSON.stringify(v.body).slice(0, 200));
    assert.equal(JSON.stringify(v.body).includes('"code"'), false, 'de code lekte naar de kantoorkant');

    const wacht = await p('/api/service/bevestigingen', {}, lid);
    assert.equal(wacht.body.verzoeken.length, 1, 'er stond niets klaar in de app van het lid');
    assert.match(wacht.body.let, /nooit per e-mail/i,
      'het lid krijgt geen waarschuwing over waar RTG dit NIET vraagt');

    const ok = await p('/api/service/bevestig', { id: wacht.body.verzoeken[0].id }, lid);
    assert.equal(ok.status, 200, JSON.stringify(ok.body).slice(0, 200));

    const mijne = await p('/api/office/service/machtigingen', {}, balie);
    assert.equal(mijne.body.machtigingen.length, 1);
    assert.equal(mijne.body.tel.permanenteToegang, 0,
      'er is permanente toegang ontstaan; deze laag hoort er nul te houden');
  } finally { await stop(srv); }
});

/* WAT DE ZETEL AL VERLEENT, WORDT HET LID NIET GEVRAAGD.

   `zaak.lezen` stond bij alle zeven teams in de machtigingstabel, en het lid las
   dus bij elk verzoek "opent: zaak.lezen" -- toestemming voor iets dat de
   medewerker al mocht (hij moet de wachtrij zien voordat er iets te bevestigen
   valt). Dat is niet onschuldig: een bevestiging die om iets vraagt wat al is
   verleend, leert mensen doorklikken, en dan is de knop niets meer waard voor de
   gevallen waar hij wel telt.

   Gevonden door te TELLEN, niet door te lezen: scripts/servicecaps.js vroeg per
   bevoegdheid of er ergens een `magNu()` staat, en `zaak.lezen` had er geen --
   die kon er ook geen hebben. */
test('een bevoegdheid die de zetel al geeft, wordt niet aan het lid voorgelegd', async () => {
  const teams = require('../server/kern/service/teams');
  const router = require('../server/kern/service/router');
  const grenzen = require('../server/kern/service/machtiging-grenzen');

  assert.deepEqual(Object.keys(teams.NIET_ACTIEF).sort(), [
    'bank.gegevens', 'betaling.stand', 'gegevens.uitvoer', 'geld.compensatie',
    'identiteit.openen', 'identiteit.uitdaging', 'incident.koppelen', 'lid.dossier'
  ], 'het besluitspoor van de acht verwijderde capabilities is niet compleet');
  assert.deepEqual(grenzen.ZWAAR, {}, 'een verwijderde capability staat nog in de actieve zware grens');

  assert.equal(teams.GROND['zaak.lezen'], 'zetel',
    'zaak.lezen is geen zetelbevoegdheid meer; dan hoort hij een lezer te hebben');
  for (const id of Object.keys(teams.TEAMS)) {
    assert.ok(!router.teVragen(id).includes('zaak.lezen'),
      'team ' + id + ' legt zaak.lezen alsnog aan het lid voor');
  }

  /* En elke bevoegdheid die WEL aan het lid wordt voorgelegd, draagt een grond.
     Een naam zonder grond valt weg in plaats van door: wie er een toevoegt en
     vergeet hem in te delen, krijgt hem niet stilzwijgend voorgelegd. */
  for (const [id, t] of Object.entries(teams.TEAMS)) {
    for (const c of router.teVragen(id)) {
      assert.equal(teams.GROND[c], 'bevestiging', c + ' (team ' + id + ') heeft geen grond');
      assert.ok(!(c in teams.NIET_ACTIEF), c + ' staat tegelijk actief en niet actief');
    }
  }
  assert.deepEqual(Object.keys(teams.TEAMS).flatMap(id => router.teVragen(id)), ['organisatie.stand'],
    'de UI hoort alleen de capability met een echte magNu-lezer aan te bieden');
});

test('een verzoek om een zetelbevoegdheid wordt geweigerd, met wat er wel kan', async () => {
  const crypto = require('crypto');
  const db = { data: {}, writable: true };
  const save = () => {};
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'json', db, save, saveDuurzaam: () => ({ duurzaam: true }) });
  const zaken = require('../server/kern/service/zaak')({ db, save, crypto });
  const mach = require('../server/kern/service/machtiging')({ db, save, crypto, zaken, bewerkCollectie, inzagelog: { noteerVast: async () => ({ ok: true }) } });
  const bev = require('../server/kern/service/bevestiging')({ db, save, crypto, zaken, machtigingen: mach });

  const z = zaken.open({ melder: 'lid-90', doelgroep: 'lid', onderwerp: 'zaak',
    titel: 'Onze werkruimte doet raar' }).zaak;
  const r = bev.vraag({ zaakId: z.id, mens: 'nadia', capabilities: ['zaak.lezen'],
    reden: 'ik wil de zaak van dit lid bekijken' });
  assert.equal(r.status, 403, JSON.stringify(r));
  /* De weigering wijst een weg. Zonder dat lijstje is "dit mag niet" een raadsel
     voor iemand die net op een knop drukte die het scherm hem aanbood. */
  assert.ok(Array.isArray(r.teVragen) && r.teVragen.length, 'de weigering noemt geen alternatief');
  assert.ok(!r.teVragen.includes('zaak.lezen'));
});

/* EERST HET SPOOR, DAN DE TOEGANG (Fase 0, D16). De machtiging stond al in de
   opslag voordat het journaal iets schreef, en een mislukte regel verdween in
   een lege catch. Nu opent er niets als het spoor niet vaststaat. */
function laagMet(journaal) {
  const db = { data: {}, writable: true };
  const save = () => {};
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'json', db, save, saveDuurzaam: () => ({ duurzaam: true }) });
  const zaken = require('../server/kern/service/zaak')({ db, save, crypto });
  const machtigingen = require('../server/kern/service/machtiging')({ db, save, crypto, zaken, bewerkCollectie, inzagelog: journaal });
  const bevestiging = require('../server/kern/service/bevestiging')({ db, save, crypto, zaken, machtigingen, bewerkCollectie });
  return { db, zaken, machtigingen, bevestiging };
}

test('D16. zonder vaststaand spoor geen machtiging: weigering, fout en geen journaal', async () => {
  const gevallen = {
    weigert: { noteerVast: async () => ({ ok: false, status: 503, reden: 'niet-bevestigd' }) },
    gooit: { noteerVast: async () => { throw new Error('schijf vol'); } },
    ontbreekt: undefined,
    alleenOud: { noteer: () => {} }
  };
  for (const [naam, journaal] of Object.entries(gevallen)) {
    const l = laagMet(journaal);
    const z = l.zaken.open({ melder: 'user-1', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
    const v = await l.machtigingen.verleen({ zaakId: z.id, mens: 'nadia', reden: REDEN, capabilities: ['organisatie.stand'], bevestigd: ['organisatie.stand'] });
    assert.equal(v.status, 503, naam + ': ' + JSON.stringify(v));
    assert.equal((l.db.data.serviceMachtigingen || []).length, 0, naam + ': er ontstond toegang zonder spoor');
  }
});

test('D16. het spoor staat vast VOORDAT de machtiging bestaat', async () => {
  let opHetMoment = null;
  const l = laagMet({ noteerVast: async (regel) => {
    opHetMoment = (l.db.data.serviceMachtigingen || []).length;
    assert.match(regel.waarom, /Servicezaak/);
    return { ok: true };
  } });
  const z = l.zaken.open({ melder: 'user-1', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const v = await l.machtigingen.verleen({ zaakId: z.id, mens: 'nadia', reden: REDEN, capabilities: ['organisatie.stand'], bevestigd: ['organisatie.stand'] });
  assert.ok(v.ok, JSON.stringify(v));
  assert.equal(opHetMoment, 0, 'de machtiging stond al in de opslag toen het spoor werd geschreven');
  assert.equal(l.db.data.serviceMachtigingen.length, 1);
});

test('D16. faalt het spoor bij een bevestiging, dan mag het lid het opnieuw proberen', async () => {
  let lukt = false;
  const l = laagMet({ noteerVast: async () => (lukt ? { ok: true } : { ok: false, status: 503, reden: 'niet-bevestigd' }) });
  const z = l.zaken.open({ melder: 'user-9', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const v = l.bevestiging.vraag({ zaakId: z.id, mens: 'nadia', capabilities: ['organisatie.stand'], reden: REDEN });
  const id = v.bevestiging.id;
  const eerst = await l.bevestiging.bevestig(id, { melder: 'user-9' });
  assert.equal(eerst.status, 503, JSON.stringify(eerst));
  assert.equal((l.db.data.serviceMachtigingen || []).length, 0);
  lukt = true;
  const weer = await l.bevestiging.bevestig(id, { melder: 'user-9' });
  assert.ok(weer.ok, 'het lid kon na een mislukt spoor niet opnieuw bevestigen: ' + JSON.stringify(weer));
});


test('de operationele servicelezer weigert een geleende of ongebonden machtiging', async () => {
  const l = laag();
  const z = l.zaken.open({ melder: 'zaak-X', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const v = await l.machtigingen.verleen({ zaakId: z.id, mens: 'nadia', reden: REDEN,
    capabilities: ['organisatie.stand'], bevestigd: ['organisatie.stand'] });
  let gelezen = 0;
  const beeld = require('../server/routes/service-kantoor-zaakbeeld')({
    serviceMachtiging: l.machtigingen,
    findSupplier: () => { gelezen++; return { code: 'X', staff: [{}] }; }
  });
  const profiel = { code: 'X', gevonden: true };
  assert.equal((await beeld.zaakstand(profiel, z.id, v.machtiging.id, 'nadia', () => true)).open, true);
  const gebruik = l.machtigingen.vind(v.machtiging.id).gebruikt.length;
  for (const [zaakId, mens] of [[z.id, 'joris'], [z.id, undefined], [undefined, 'nadia']]) {
    assert.equal((await beeld.zaakstand(profiel, zaakId, v.machtiging.id, mens, () => true)).open, false,
      'ongeldige aanroeper of zaak opende operationele gegevens');
  }
  assert.equal(gelezen, 1, 'een weigering las toch de leverancier');
  assert.equal(l.machtigingen.vind(v.machtiging.id).gebruikt.length, gebruik);
  assert.equal(l.machtigingen.magNu(v.machtiging.id, 'organisatie.stand', { zaakId: z.id }).mag, false);
});

test('onbekende en ongeldige machtigingstijden verlenen geen toegang', async () => {
  const l = laag();
  const z = l.zaken.open({ melder: 'zaak-X', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const v = await l.machtigingen.verleen({ zaakId: z.id, mens: 'nadia', reden: REDEN,
    capabilities: ['organisatie.stand'], bevestigd: ['organisatie.stand'] });
  let m = l.machtigingen.vind(v.machtiging.id);
  const origineel = { ...m };
  const mag = () => l.machtigingen.magNu(m.id, 'organisatie.stand', { zaakId: z.id, mens: 'nadia' }).mag;
  assert.equal(mag(), true);
  for (const fout of [{ tot: undefined }, { tot: 'onleesbaar' }, { at: undefined },
    { at: new Date(Date.now() + 60000).toISOString() }, { ingetrokken: undefined },
    { tot: new Date(Date.parse(m.at) + 61 * 60000).toISOString() }]) {
    m = l.machtigingen.vind(v.machtiging.id);
    Object.assign(m, origineel, fout);
    for (const [veld, waarde] of Object.entries(fout)) if (waarde === undefined) delete m[veld];
    assert.equal(mag(), false, JSON.stringify(fout));
  }
  m = l.machtigingen.vind(v.machtiging.id);
  Object.assign(m, origineel);
  assert.equal(mag(), true);
});


test('intrekking van de kantoorsessie tijdens de opslagwacht stopt de leverancierlezing', async () => {
  let geldig = true, vrij, gelezen = 0;
  const beeld = require('../server/routes/service-kantoor-zaakbeeld')({
    serviceMachtiging: { magNu: () => new Promise(resolve => { vrij = resolve; }) },
    findSupplier: () => { gelezen++; return { code: 'X' }; }
  });
  const antwoord = beeld.zaakstand({ code: 'X', gevonden: true }, 'SUP-X', 'MCH-X', 'nadia', () => geldig);
  geldig = false; vrij({ mag: true });
  assert.equal((await antwoord).open, false);
  assert.equal(gelezen, 0);
  assert.equal((await beeld.zaakstand({ code: 'X', gevonden: true }, 'SUP-X', 'MCH-X', 'nadia')).open, false);
});


test('mislukte machtigingscommits geven geen uitgifte, toegang of intrekking terug', async () => {
  let stuk = true;
  const l = laag(() => { if (stuk) throw Error('synthetische commitfout'); return { duurzaam: true }; });
  const z = l.zaken.open({ melder: 'zaak-X', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
  const vraag = () => l.machtigingen.verleen({ zaakId: z.id, mens: 'nadia', reden: REDEN,
    capabilities: ['organisatie.stand'], bevestigd: ['organisatie.stand'] });
  await assert.rejects(vraag(), /synthetische commitfout/);
  assert.equal((l.db.data.serviceMachtigingen || []).length, 0);
  stuk = false;
  const m = (await vraag()).machtiging;
  stuk = true;
  assert.throws(() => l.machtigingen.magNu(m.id, 'organisatie.stand', { zaakId: z.id, mens: 'nadia' }), /synthetische commitfout/);
  assert.throws(() => l.machtigingen.trekIn(m.id, { door: 'nadia' }), /synthetische commitfout/);
  assert.equal(l.machtigingen.vind(m.id).ingetrokken, false);
  assert.equal(l.machtigingen.vind(m.id).gebruikt.length, 0);
});
