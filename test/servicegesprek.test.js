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
   - en wat het lid typt en deelt komt alleen aan bij wie opnam, niet bij elke
     collega met een open kantoorstroom. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, kantoorAlsPersoon, kantoorKoppelBody, stroomAdres, elevateTier } = require('./helper');

const post = (base) => async (pad, body, tok) => {
  const r = await fetch(base + pad, {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}),
    body: JSON.stringify(body || {})
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

async function opzet(pas) {
  const srv = await startServer({ env: { SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE' } });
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
  const stromen = {};
  try {
    const collega = async (naam, zetel) => {
      const reg = (await o.p('/api/auth/register', { name: naam, email: naam.toLowerCase() + '@x.nl', phone: '06123450' + naam.length,
        password: 'geheim123', geboortedatum: '1985-05-05', pasApp: 'rtg' })).body;
      const k = await o.p('/api/account/koppel', await kantoorKoppelBody(o.srv.base, reg.token), reg.token);
      assert.equal(k.status, 200, JSON.stringify(k.body).slice(0, 160));
      if (zetel) assert.equal((await o.p('/api/office/balie/zetel', { key: 'user-' + reg.state.user.id }, o.balie)).status, 200);
      return (await o.p('/api/account/start', { rol: 'kantoor' }, reg.token)).body.token;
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
