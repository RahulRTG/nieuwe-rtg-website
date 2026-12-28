/* BELLEN NAAR RTG, BINNEN DE APP.

   Geen telefoonnet: geen provider, geen nummer, en geen telefoonnummer dat de
   identiteitskluis verlaat. De belstack tussen leden bestond al; wat ontbrak was
   een kant waar RTG de telefoon OPNEEMT.

   DE GRENS DIE HIER NIET MAG SNEUVELEN, en dat is de belangrijkste toets van dit
   bestand: bellen is een dienst van de Lifestyle- en Business Pass, maar EEN
   MENS IS DAT NIET. Elk lid met een account kan zelfstandig een mens vragen --
   dat is een ondergrens (kern/service/mens.js). Wat premium is, is de STEM. Wie
   die twee door elkaar haalt, verkoopt toegang tot hulp, en dat is iets anders
   dan een kanaal.

   Verder:
   - een gesprek hoort ALTIJD bij een zaak, anders is het een half uur werk waar
     niets van terugkomt;
   - twee keer op bellen drukken geeft geen twee rinkels in het kantoor;
   - een gemiste oproep laat de melder niet met lege handen achter;
   - een derde die een gespreksnummer raadt, komt er niet tussen;
   - wat het lid typt en deelt komt alleen aan bij wie opnam, niet bij elke
     collega met een open kantoorstroom;
   - en dat alles klopt ook als lid en medewerker op een ander proces zitten. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, kantoorAlsPersoon, kantoorKoppelBody, stroomAdres, elevateTier } = require('./helper');

const post = (base) => async (pad, body, tok) => {
  const r = await fetch(base + pad, {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}),
    body: JSON.stringify(body || {})
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

async function opzet(pas, env = {}) {
  const srv = await startServer({ env: { SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE', ...env } });
  const p = post(srv.base);
  const mail = 'bel' + pas + '@x.nl';
  const reg = await p('/api/auth/register', { name: 'Bel Lid', email: mail, phone: '06123457' + pas.length,
    password: 'geheim123', geboortedatum: '1990-01-01', pasApp: 'rtg' });
  let token = reg.body.token;
  if (pas !== 'rtg') {
    await elevateTier(srv.base, token, pas);
    const her = await p('/api/auth/login', { login: mail, password: 'geheim123', pasApp: pas });
    token = her.body.token || token;
  }
  return { srv, p, token, balie: await kantoorAlsPersoon(srv.base) };
}

test('een RTG-lid kan niet bellen, maar krijgt WEL een mens', async () => {
  const o = await opzet('rtg');
  try {
    const r = await o.p('/api/service/bel', {}, o.token);
    assert.equal(r.status, 403, JSON.stringify(r.body).slice(0, 200));
    assert.match(r.body.error, /Lifestyle|Business/, 'de weigering zegt niet waar bellen bij hoort');
    /* DE KERN VAN DEZE TOETS. De weigering wijst naar de weg die WEL openstaat;
       zonder die zin wordt "u mag niet bellen" gelezen als "u krijgt geen hulp". */
    assert.match(r.body.wel, /mens/i, 'de weigering noemt niet dat er wel een mens is');

    /* En die weg werkt ook echt -- de ondergrens is niet stilletjes premium
       geworden nu er een belknop naast staat. */
    const z = (await o.p('/api/service/open', { onderwerp: 'app', titel: 'Iets werkt niet' }, o.token)).body.zaak;
    const m = await o.p('/api/service/mens', { id: z.id }, o.token);
    assert.equal(m.body.ok, true, 'een RTG-lid kan geen mens meer vragen: ' + JSON.stringify(m.body).slice(0, 160));
    assert.equal(m.body.zaak.stand, 'wachtOpMens');
  } finally { await stop(o.srv); }
});

test('een Lifestyle-lid belt, en het gesprek krijgt een zaak', async () => {
  const o = await opzet('lifestyle');
  try {
    const r = await o.p('/api/service/bel', { titel: 'Vraag over mijn boeking' }, o.token);
    assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
    assert.equal(r.body.gesprek.status, 'rinkelt');
    assert.ok(r.body.zaak, 'er is geen zaak bij het gesprek gemaakt');
    /* Er wordt geen wachttijd beloofd -- die wordt niet gemeten. */
    assert.doesNotMatch(r.body.let, /minuut|minuten|wachttijd|nummer \d/i,
      'er wordt een wachttijd beloofd die niemand meet: ' + r.body.let);

    /* Het gesprek staat in de tijdlijn van de zaak. Anders is een half uur
       bellen werk waar later niets van terug te vinden is. */
    const d = await o.p('/api/service/zaak', { id: r.body.zaak }, o.token);
    assert.ok(d.body.zaak.tijdlijn.some(x => x.wat === 'gesprek' && x.naar === 'rinkelt'),
      'het gesprek staat niet in de tijdlijn');
  } finally { await stop(o.srv); }
});

test('twee keer bellen geeft geen twee rinkels', async () => {
  const o = await opzet('business');
  try {
    const a = await o.p('/api/service/bel', {}, o.token);
    const b = await o.p('/api/service/bel', {}, o.token);
    assert.equal(b.body.gesprek.id, a.body.gesprek.id, 'de tweede druk maakte een tweede oproep');
    const rij = await o.p('/api/office/service/gesprekken', {}, o.balie);
    assert.equal(rij.body.gesprekken.length, 1, 'er rinkelen twee oproepen in het kantoor');
    /* EN GEEN TWEEDE ZAAK. Hier stond alleen de regel hierboven, en die keek naar
       het GESPREK; de tweede druk maakte intussen netjes een lege tweede zaak
       aan voordat hij het bestaande gesprek teruggaf. Gevonden met de kale
       meetronde, niet met deze toets -- vandaar dat hij er nu ook op let. */
    const zaken = await o.p('/api/office/service/wachtrij', {}, o.balie);
    assert.equal(zaken.body.zaken.length, 1,
      'de tweede druk maakte een tweede zaak: ' + JSON.stringify(zaken.body.zaken.map(z => z.id)));
    assert.equal(b.body.zaak, a.body.zaak, 'de tweede druk wijst naar een andere zaak');
  } finally { await stop(o.srv); }
});

test('het kantoor neemt op, en de zaak beweegt mee', async () => {
  const o = await opzet('lifestyle');
  try {
    const g = (await o.p('/api/service/bel', {}, o.token)).body.gesprek;
    const n = await o.p('/api/office/service/gesprek/neem', { gesprek: g.id }, o.balie);
    assert.equal(n.status, 200, JSON.stringify(n.body).slice(0, 200));
    assert.equal(n.body.gesprek.status, 'bezig');
    assert.ok(n.body.gesprek.mens, 'er staat geen naam onder het gesprek');

    const rij = await o.p('/api/office/service/wachtrij', {}, o.balie);
    assert.equal(rij.body.zaken[0].stand, 'inBehandeling',
      'de zaak wacht nog op een mens terwijl er iemand aan de lijn zit');

    const e = await o.p('/api/office/service/gesprek/eind', { gesprek: g.id }, o.balie);
    assert.equal(e.body.gesprek.status, 'beeindigd');
    assert.equal(typeof e.body.gesprek.seconden, 'number', 'de duur is niet vastgelegd');
  } finally { await stop(o.srv); }
});

test('een derde die een gespreksnummer raadt komt er niet tussen', async () => {
  const o = await opzet('lifestyle');
  try {
    const g = (await o.p('/api/service/bel', {}, o.token)).body.gesprek;
    const indringer = await o.p('/api/auth/register', { name: 'Indringer', email: 'indringer@x.nl',
      phone: '0612345701', password: 'geheim123', geboortedatum: '1990-01-01', pasApp: 'rtg' });
    const r = await o.p('/api/service/bel/signaal',
      { gesprek: g.id, kind: 'offer', payload: { sdp: 'x' } }, indringer.body.token);
    assert.equal(r.status, 403, 'een vreemde kon in het gesprek signaleren');

    /* En het kantoor kan niet signaleren in een gesprek dat het niet aannam. */
    const kantoor = await o.p('/api/office/service/gesprek/signaal',
      { gesprek: g.id, kind: 'answer' }, o.balie);
    assert.equal(kantoor.status, 403, 'een medewerker signaleerde zonder te hebben opgenomen');
  } finally { await stop(o.srv); }
});

test('een gemiste oproep laat de beller niet met lege handen achter', async () => {
  const o = await opzet('lifestyle');
  try {
    const r = await o.p('/api/service/bel', {}, o.token);
    /* Ophangen terwijl er nog niemand had opgenomen. */
    await o.p('/api/service/bel/eind', { gesprek: r.body.gesprek.id }, o.token);

    const d = await o.p('/api/service/zaak', { id: r.body.zaak }, o.token);
    const gemist = d.body.zaak.tijdlijn.filter(x => x.wat === 'gesprek' && x.naar === 'gemist');
    assert.equal(gemist.length, 1, 'de gemiste oproep staat niet in de tijdlijn');
    /* EEN GEMIST GESPREK IS GEEN NUL SECONDEN. Wie hier 0 wegschrijft, telt
       gemiste oproepen mee in een gemiddelde gespreksduur -- en dat gemiddelde
       wordt dan beter naarmate er minder mensen worden geholpen. */
    assert.equal(gemist[0].seconden, null, 'een gemiste oproep kreeg een duur van nul');
    assert.match(JSON.stringify(d.body.zaak.tijdlijn), /niet opgenomen/,
      'de beller hoort niet dat wij niet opnamen en dat zijn melding blijft staan');
  } finally { await stop(o.srv); }
});

/* Een open stroom als bak: de berichten staan er in volgorde in, elk met zijn
   kop (`id:`) erbij. `tot` wacht op iets dat wel komt; dat iets NIET kwam, lees
   je pas af nadat een later bericht op dezelfde verbinding binnen is. */
async function luister(base, pad, tok, opties) {
  const ac = new AbortController();
  const r = await fetch(await stroomAdres(base, pad, tok, opties), { signal: ac.signal });
  assert.equal(r.status, 200, 'de stroom ' + pad + ' gaat niet open');
  const lezer = r.body.getReader();
  const bak = { tekst: '', stop: () => ac.abort() };
  (async () => {
    try { for (;;) { const { value, done } = await lezer.read(); if (done) return; bak.tekst += Buffer.from(value).toString(); } }
    catch (e) { /* afgebroken */ }
  })();
  bak.tot = async (patroon) => {
    const eind = Date.now() + 15000;
    while (!patroon.test(bak.tekst)) {
      if (Date.now() > eind) throw new Error('de stroom gaf geen ' + patroon + ': ' + bak.tekst.slice(0, 400));
      await new Promise(z => setImmediate(z));
    }
  };
  bak.soorten = () => [...bak.tekst.matchAll(/event: servicebel\ndata: (.*)/g)].map(m => JSON.parse(m[1]).kind);
  /* `retry:` is het eerste dat een stroom schrijft; daarna staat hij in de lijst
     zodra de server dit verzoek heeft afgerond. */
  await bak.tot(/retry:/);
  return bak;
}

test('wat het lid typt en deelt, komt alleen aan bij wie opnam', async () => {
  const o = await opzet('rtg');
  const stromen = {}, mens = {};
  try {
    const zetel = (naam, weg) => o.p('/api/office/balie/zetel', { key: mens[naam].key, weg }, o.balie);
    const kantoorsessie = async (naam) => (await o.p('/api/account/start', { rol: 'kantoor' }, mens[naam].lid)).body.token;
    const collega = async (naam, metZetel) => {
      const reg = (await o.p('/api/auth/register', { name: naam, email: naam.toLowerCase() + '@x.nl', phone: '06123450' + naam.length,
        password: 'geheim123', geboortedatum: '1985-05-05', pasApp: 'rtg' })).body;
      const k = await o.p('/api/account/koppel', await kantoorKoppelBody(o.srv.base, reg.token), reg.token);
      assert.equal(k.status, 200, JSON.stringify(k.body).slice(0, 160));
      mens[naam] = { key: 'user-' + reg.state.user.id, lid: reg.token };
      if (metZetel) assert.equal((await zetel(naam)).status, 200);
      return kantoorsessie(naam);
    };
    const wie = { opnemer: o.balie, balie: await collega('Baliecollega', true), kantoor: await collega('Kantoorcollega', false),
      code: (await o.p('/api/office/login', { code: 'RTG-OFFICE' })).body.token };
    for (const [naam, tok] of Object.entries(wie)) stromen[naam] = await luister(o.srv.base, '/api/office/stream', tok, { stroom: 'kantoor' });
    /* DE GRENS WAAR HET OM GAAT: wie deze routes niet mag aanroepen, hoort er ook
       niets van. Zonder deze regels bewijst de toets niets over de zetel. */
    assert.equal((await o.p('/api/office/service/gesprekken', {}, wie.balie)).status, 200);
    assert.equal((await o.p('/api/office/service/gesprekken', {}, wie.kantoor)).status, 403);
    assert.equal((await o.p('/api/office/service/gesprekken', {}, wie.code)).status, 403);

    const z = (await o.p('/api/service/open', { titel: 'Kijk even mee', tekst: 'Het lukt niet' }, o.token)).body.zaak;
    const g = (await o.p('/api/service/bel', { id: z.id, ondersteuning: true }, o.token)).body.gesprek;
    const signaal = (kind, payload) => o.p('/api/service/bel/signaal', { gesprek: g.id, kind, payload }, o.token);
    /* Terwijl het nog rinkelt is er niemand voor wie een regel bestemd is. */
    const vroeg = await signaal('tekst', { r: 'GEHEIM-VOOR-OPNEMEN' });
    assert.match(vroeg.body.let, /niemand opgenomen/, 'het antwoord doet alsof de regel is aangekomen');

    assert.equal((await o.p('/api/office/service/gesprek/neem', { gesprek: g.id }, wie.opnemer)).status, 200);
    await signaal('offer', { type: 'offer', sdp: 'GEHEIM-SDP c=IN IP4 203.0.113.7' });
    await signaal('ice', { candidate: 'GEHEIM-ICE 192.168.1.23' });
    await signaal('tekst', { r: 'GEHEIM-IN-GESPREK' });

    /* HET BAKEN: een kantoorbreed signaal van later. Wie dat heeft, heeft alles
       gehad wat er daarvoor voor hem was. */
    assert.equal((await o.p('/api/live/start', {}, o.token)).status, 200);
    for (const s of Object.values(stromen)) await s.tot(/"scope":"live"/);

    assert.deepEqual(stromen.opnemer.soorten(), ['rinkelt', 'offer', 'ice', 'tekst'], 'wie opnam mist een signaal');
    assert.match(stromen.opnemer.tekst, /GEHEIM-IN-GESPREK/);
    assert.deepEqual(stromen.balie.soorten(), ['rinkelt'], 'een baliecollega hoort de oproep, en niet het gesprek');
    assert.deepEqual(stromen.kantoor.soorten(), [], 'een kantoorsessie zonder zetel kreeg signalen');
    assert.deepEqual(stromen.code.soorten(), [], 'de gedeelde kantoorcode kreeg signalen');
    for (const naam of ['balie', 'kantoor', 'code']) {
      assert.doesNotMatch(stromen[naam].tekst, /GEHEIM/, naam + ' kreeg iets uit het gesprek van een ander');
    }
    assert.doesNotMatch(stromen.opnemer.tekst, /GEHEIM-VOOR-OPNEMEN/, 'een regel van voor het opnemen kwam alsnog aan');

    /* DE ZETEL GELDT PER BERICHT en niet per verbinding: wie hem nu krijgt, hoort
       de volgende rinkel op de stroom die al openstond. */
    assert.equal((await o.p('/api/office/service/gesprek/eind', { gesprek: g.id }, wie.opnemer)).status, 200);
    assert.equal((await zetel('Kantoorcollega')).status, 200);
    const g2 = (await o.p('/api/service/bel', { id: z.id, ondersteuning: true }, o.token)).body.gesprek;
    await stromen.kantoor.tot(/"kind":"rinkelt"/);
    /* En wie hem kwijtraakt terwijl hij in gesprek is, hoort het gesprek niet
       meer, ook niet op een verse sessie van dezelfde mens. */
    assert.equal((await o.p('/api/office/service/gesprek/neem', { gesprek: g2.id }, wie.kantoor)).status, 200);
    assert.equal((await zetel('Kantoorcollega', true)).status, 200);
    stromen.vers = await luister(o.srv.base, '/api/office/stream', await kantoorsessie('Kantoorcollega'), { stroom: 'kantoor' });
    await o.p('/api/service/bel/signaal', { gesprek: g2.id, kind: 'tekst', payload: { r: 'GEHEIM-NA-ZETEL' } }, o.token);
    assert.equal((await o.p('/api/live/start', {}, o.token)).status, 200);
    await stromen.vers.tot(/"scope":"live"/);
    assert.deepEqual(stromen.vers.soorten(), [], 'wie zijn zetel kwijt is, hoort het gesprek nog');
  } finally { for (const s of Object.values(stromen)) s.stop(); await stop(o.srv); }
});

test('een gericht kantoorsignaal gaat bij twijfel naar niemand', () => {
  const { maakSse } = require('../server/kern/sse');
  let lever = null;
  const sse = maakSse({ bus: { subscribe: (_k, f) => { lever = f; } } });
  const kreeg = {};
  const hang = (naam, extra) => { kreeg[naam] = 0;
    sse.sseClients.push({ office: true, res: { write: () => { kreeg[naam] += 1; return true; }, end() {} }, ...extra }); };
  hang('kaal', {});
  hang('stuk', { mens: 'user-1', balie: () => { throw new Error('bron weg'); } });
  hang('zonderZetel', { mens: 'user-1', balie: () => false });
  hang('zetel', { mens: 'user-1', balie: () => true });
  hang('collega', { mens: 'user-2', balie: () => true });
  const naar = (alleenVoor) => {
    for (const k of Object.keys(kreeg)) kreeg[k] = 0;
    lever({ doel: 'office', event: 'servicebel', data: {}, ...(alleenVoor ? { alleenVoor } : {}) });
    return Object.keys(kreeg).filter(k => kreeg[k]);
  };
  assert.deepEqual(naar(null), ['kaal', 'stuk', 'zonderZetel', 'zetel', 'collega'], 'een gewoon kantoorsignaal verandert niet');
  assert.deepEqual(naar({ balie: true }), ['zetel', 'collega']);
  assert.deepEqual(naar({ mens: 'user-1', balie: true }), ['zetel']);
  assert.deepEqual(naar({ mens: null, balie: true, iets: 1 }), [], 'een beperking die deze laag niet kent, opende de deur');
  assert.deepEqual(naar({}), [], 'een lege beperking opende de deur');
});

/* TWEE PROCESSEN OP EEN OPSLAG, en de pollronde staat stil: wat het ene schrijft,
   ziet het andere alleen als het zelf gaat kijken. Dan is "te laat" een uitkomst
   en geen kans. Dezelfde opstelling als test/kleef-readyourwrites.test.js. */
test('zitten lid en medewerker op een ander proces, dan komt het gesprek ook tot stand', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gesprek-'));
  const env = { RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '', REDIS_URL: '', SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE',
    RTG_DATA_DIR: TMP, RTG_POLL_MS: '600000' };
  let o = null, ander = null, stroom = null;
  try {
    o = await opzet('rtg', env);
    ander = await startServer({ env });
    const daar = post(ander.base);
    const z = (await o.p('/api/service/open', { titel: 'Kijk even mee', tekst: 'Het lukt niet' }, o.token)).body.zaak;
    const mijn = await daar('/api/service/mijn', {}, o.token);
    assert.equal(mijn.status, 200, 'de sessie van het lid geldt niet op het andere proces');
    assert.ok(!JSON.stringify(mijn.body).includes(z.id), 'de processen lopen niet uiteen, dus deze toets bewijst niets');

    const bel = async () => (await o.p('/api/service/bel', { id: z.id, ondersteuning: true }, o.token)).body.gesprek.id;
    const kantoor = (p, pad, gesprek) => p('/api/office/service/' + pad, { gesprek }, o.balie);
    /* In deze opstelling is er geen gedeelde bus. De stroom van de medewerker
       hangt daarom aan het proces van het lid, zoals hij met Redis overal is. */
    stroom = await luister(o.srv.base, '/api/office/stream', o.balie, { stroom: 'kantoor' });

    const een = await bel();
    assert.deepEqual((await kantoor(daar, 'gesprekken')).body.gesprekken.map(g => [g.id, g.status]), [[een, 'rinkelt']],
      'de oproep rinkelt, maar staat bij de medewerker niet in de rij');
    assert.equal((await kantoor(daar, 'gesprek/neem', een)).status, 200);
    const aanbod = await o.p('/api/service/bel/signaal', { gesprek: een, kind: 'offer', payload: { type: 'offer', sdp: 'x' } }, o.token);
    assert.equal(aanbod.body.let, undefined, 'het aanbod van het lid is weggegooid terwijl er wel is opgenomen');
    await stroom.tot(/"kind":"offer"/);
    assert.equal((await o.p('/api/service/bel/eind', { gesprek: een }, o.token)).status, 200);

    const twee = await bel();
    assert.equal((await kantoor(daar, 'gesprek/neem', twee)).status, 200);
    const dubbel = await kantoor(o.p, 'gesprek/neem', twee);
    assert.match(String(dubbel.body.error), /bezig/, 'twee collega\'s namen dezelfde oproep op');
    assert.equal((await kantoor(daar, 'gesprek/eind', twee)).status, 200);

    /* Meteen ophangen na het opnemen is een kort gesprek en geen gemiste oproep. */
    const drie = await bel();
    assert.equal((await kantoor(daar, 'gesprek/neem', drie)).status, 200);
    const uit = await o.p('/api/service/bel/eind', { gesprek: drie }, o.token);
    assert.equal(uit.body.gesprek.status, 'beeindigd');
    assert.equal(typeof uit.body.gesprek.seconden, 'number', 'een aangenomen gesprek heeft geen duur');
    const d = await o.p('/api/service/zaak', { id: z.id }, o.token);
    assert.equal(d.body.zaak.tijdlijn.filter(x => x.gesprek === drie).at(-1).naar, 'beeindigd',
      'een aangenomen gesprek staat als gemist in de tijdlijn');
  } finally {
    if (stroom) stroom.stop();
    if (o) await stop(o.srv);
    if (ander) await stop(ander);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});

/* De kern zonder server, met een klok die wij zetten: twee minuten wachten of
   vijfduizend gesprekken voeren hoort niet in een toets. */
function kern(data = {}) {
  const teller = { vers: 0 }, zaken = new Map(), regels = [], post = [], kantoor = [], lid = [];
  const db = { data, verversVerzoekCollectie: async () => { teller.vers += 1; } };
  let n = 0;
  const maak = { vind: id => zaken.get(id) || null,
    open: ({ melder }) => { const z = { id: 'SUP-' + (++n), melder }; zaken.set(z.id, z); return { zaak: z }; } };
  const g = require('../server/kern/service/gesprek')({ db, save() {}, crypto: require('node:crypto'), zaken: maak,
    loop: { noteer: (z, r) => regels.push(r), zetStand() {}, bericht: (id, b) => post.push(b) },
    sseToCustomer: (m, _s, b) => lid.push(b.kind), sseToOffice: (_s, b, voor) => kantoor.push([b.kind, voor]) });
  return { g, db, teller, regels, post, kantoor, lid };
}
const minuten = m => new Date(Date.now() - m * 60000).toISOString();

test('kijken naar gesprekken legt op een lege database niets aan', async () => {
  const k = kern();
  assert.deepEqual(await k.g.rij(), []);
  assert.deepEqual(await k.g.mijne('user-1'), []);
  assert.equal((await k.g.eind('GSP-X', {})).status, 404);
  assert.deepEqual(Object.keys(k.db.data), [], 'een lezing maakte de lijst aan; PostgreSQL weigert dat zonder save');
  await k.g.bel({ melder: 'user-1', tier: 'business' });
  assert.equal(k.db.data.serviceGesprekken.length, 1);
});

test('een verlopen oproep is gemist, ook als het lid daarna pas ophangt', async () => {
  const k = kern();
  const { gesprek } = await k.g.bel({ melder: 'user-1', tier: 'business' });
  k.db.data.serviceGesprekken[0].at = minuten(3);
  assert.equal((await k.g.eind(gesprek.id, { melder: 'user-2' })).status, 404, 'een ander hing dit gesprek op');
  assert.equal((await k.g.eind(gesprek.id, { melder: 'user-1' })).status, undefined);
  assert.equal(k.regels.at(-1).naar, 'gemist');
  assert.match(k.post[0].tekst, /niet opgenomen/);
});

test('bij een volle lijst gaat het oudste afgelopen gesprek weg, nooit een lopend', async () => {
  const oud = Array.from({ length: 5000 }, (_, i) => ({ id: 'GSP-' + i, melder: 'user-' + i, status: 'beeindigd', at: minuten(9000 - i) }));
  const lopend = { id: 'GSP-LOPEND', melder: 'user-L', status: 'bezig', mens: 'user-9', at: minuten(9999) };
  const k = kern({ serviceGesprekken: [...oud.slice(1), lopend] });
  k.db.data.serviceGesprekken.splice(40, 0, { ...oud[0], at: minuten(9500) });
  k.db.data.serviceGesprekken.splice(50, 1);
  await k.g.bel({ melder: 'user-nieuw', tier: 'business' });
  const over = k.db.data.serviceGesprekken;
  assert.equal(over.length, 5000);
  assert.ok(over.some(g => g.id === 'GSP-LOPEND'), 'het lopende gesprek viel uit de lijst');
  assert.ok(!over.some(g => g.id === 'GSP-0'), 'het oudste afgelopen gesprek bleef staan');
  assert.equal((await k.g.rij())[0].melder, 'user-nieuw', 'de nieuwste oproep staat niet vooraan');
});

test('wie zijn kantoortoegang verliest, blijft niet aan de lijn', async () => {
  const k = kern();
  const a = (await k.g.bel({ melder: 'user-1', tier: 'business' })).gesprek.id;
  const b = (await k.g.bel({ melder: 'user-2', tier: 'business' })).gesprek.id;
  await k.g.neem(a, { mens: 'user-8' }); await k.g.neem(b, { mens: 'user-9' });
  const volgorde = [];
  const sluit = dienst => require('../server/kern/kantoor/intrekking')({ sessions: new Map([['t', { role: 'office', lidKey: 'user-8', sid: 's1' }]]),
    accounts: { trekInSessie: async () => { volgorde.push('sessie'); } }, sseClients: [], gesprekken: () => dienst }).sluitKantoorVan('user-8');
  await sluit({ eindVanMens: async m => { volgorde.push('gesprek'); return k.g.eindVanMens(m); } });
  assert.deepEqual(volgorde, ['gesprek', 'sessie']);
  assert.deepEqual(k.db.data.serviceGesprekken.map(g => g.status).sort(), ['beeindigd', 'bezig'], 'ook het gesprek van een collega stopte');
  assert.deepEqual(k.lid, ['hangup']);
  assert.deepEqual(k.kantoor.at(-1), ['hangup', { mens: 'user-8', balie: true }]);
  volgorde.length = 0;
  assert.equal((await sluit({ eindVanMens: async () => { throw new Error('stuk'); } })).sessies, 1);
  assert.deepEqual(volgorde, ['sessie'], 'een fout bij het gesprek hield het intrekken tegen');
});

test('verversen leest op SQLite alleen het nieuws en geeft een fout door', async () => {
  const maak = require('../server/db/verzoekbron');
  const kreeg = [];
  await maak({ store: 'sqlite', sqlite: { pollSqlite: o => kreeg.push(o) } })('serviceGesprekken');
  assert.deepEqual(kreeg, [{ streng: true }]);
  const poll = require('../server/db/sqlite-poll')({ lees() { throw new Error('schijf weg'); } });
  assert.throws(() => poll({ streng: true }), /schijf weg/);
  assert.doesNotThrow(() => poll(), 'de achtergrondronde hoort door te lopen');
});
