/* De schrijver: een lokaal model achter de schrijvende agents
   (server/kern/marketing/schrijver.js, MARKETING.md par. 4). Deze toets houdt vast:
     - zonder model, in de AI-vrije stand of bij een fout blijft de opzet staan,
       en het antwoord zegt waarom;
     - de aanroep is ALLEEN LOKAAL, en server/ai.js stuurt hem nooit naar een
       externe aanbieder (en geeft de vlag aan geen enkele aanbieder door);
     - modeltekst die de vorm mist, een huisregel of niet-woord raakt of een
       getal noemt dat de manager niet gaf, vervangt de opzet niet;
     - een goede modeltekst komt als voorstel op de balie, en daar alleen.
   Draai: node --test test/marketing-schrijver.test.js */
'use strict';
// Synthetische unitbronnen zijn expliciet toegestaan; HTTP/intrekkingsproeven behouden hun eigen context.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const maak = require('../server/kern/marketing');
const V = require('../server/kern/marketing/vorm');
const { maakAI } = require('../server/ai');

const DOSSIER = {
  versie: 0,
  voice: { aanspreekvorm: 'u', welWoorden: ['ingetogen'], nietWoorden: ['goedkoop'], voorbeelden: ['Welkom terug.'] },
  regels: ['Geen kortingen noemen.'], publiek: 'Gasten die rust zoeken.', uitgangen: ['website', 'rtmail', 'salon']
};
const DELEN = { onderwerp: 'Het wintermenu', kern: 'Vanaf 12 januari koken wij met de winter.', oproep: 'Reserveer via de site.' };

function nepModel(antwoord) {
  const verzoeken = [];
  return { verzoeken, messages: { async create(p) {
    verzoeken.push(p);
    if (antwoord instanceof Error) throw antwoord;
    if (typeof antwoord === 'function') return antwoord(p);
    return { content: [{ type: 'text', text: antwoord }] };
  } } };
}

function schrijver(model, extra) {
  return require('../server/kern/marketing/schrijver')(Object.assign({ model, toets: V.toets, aiVrij: () => false }, extra));
}

const OPZET = 'Onderwerp: Het wintermenu\n\nBeste gast,\n\nVanaf 12 januari koken wij met de winter.\n\nMet vriendelijke groet,';
const vraag = (agent = 'mail', soort = 'mail') => ({ agent, soort, dossier: DOSSIER, delen: DELEN, opzet: OPZET });

test('1. zonder model en in de AI-vrije stand blijft de opzet staan, met de reden', async () => metBroncontrole(() => true, async () => {
  const geen = await schrijver(null).herschrijf(vraag());
  assert.deepEqual([geen.concept, geen.werkwijze], [OPZET, 'opzet']);
  assert.match(geen.reden, /geen lokaal model/);
  const m = nepModel('Onderwerp: x\n\nTekst.');
  const vrij = await schrijver(m, { aiVrij: () => true }).herschrijf(vraag());
  assert.equal(vrij.werkwijze, 'opzet');
  assert.match(vrij.reden, /AI-vrije stand/);
  assert.equal(m.verzoeken.length, 0, 'in de AI-vrije stand wordt het model niet eens gevraagd');
}));

test('2. een goede modeltekst vervangt de opzet; de vraag is alleen lokaal en draagt het dossier', async () => metBroncontrole(() => true, async () => {
  const tekst = 'Onderwerp: Het wintermenu\n\nBeste gast,\n\nVanaf 12 januari koken wij ingetogen met de winter.\n\nReserveer via de site.';
  const m = nepModel(tekst);
  const r = await schrijver(m).herschrijf(vraag());
  assert.deepEqual([r.concept, r.werkwijze], [tekst, 'lokaal model']);
  const p = m.verzoeken[0];
  assert.equal(p.alleenLokaal, true);
  assert.match(p.system, /Spreek de lezer aan met u\./);
  assert.match(p.system, /Gebruik nooit: goedkoop\./);
  assert.match(p.system, /Geen kortingen noemen\./);
  assert.match(p.system, /Verzin geen feiten/);
  assert.match(p.messages[0].content, /Vanaf 12 januari/);
}));

test('3. een fout, een externe weigering of een te trage server: de opzet blijft', async () => metBroncontrole(() => true, async () => {
  const fout = await schrijver(nepModel(new Error('kapot'))).herschrijf(vraag());
  assert.equal(fout.werkwijze, 'opzet');
  assert.match(fout.reden, /antwoordde niet/);
  const extern = await schrijver(nepModel(Object.assign(new Error('x'), { code: 'ALLEEN_LOKAAL' }))).herschrijf(vraag());
  assert.match(extern.reden, /geen eigen modelserver/);
  const traag = nepModel(() => new Promise(() => {}));
  const t = await schrijver(traag, { wacht: 20 }).herschrijf(vraag());
  assert.equal(t.werkwijze, 'opzet');
  const leeg = await schrijver(nepModel('   ')).herschrijf(vraag());
  assert.match(leeg.reden, /geen tekst/);
  const lang = await schrijver(nepModel('Onderwerp: x\n\n' + 'a'.repeat(3100))).herschrijf(vraag());
  assert.match(lang.reden, /te lang/);
}));

test('4. de vorm: een mail zonder onderwerpregel en een pagina zonder kop worden niet overgenomen', async () => metBroncontrole(() => true, async () => {
  const mail = await schrijver(nepModel('Beste gast, welkom.')).herschrijf(vraag());
  assert.match(mail.reden, /vorm van een mail/);
  const pagina = await schrijver(nepModel('Welkom op onze site.')).herschrijf(vraag('pagina', 'pagina'));
  assert.match(pagina.reden, /vorm van een pagina/);
  const post = await schrijver(nepModel('Welkom terug, het wintermenu staat klaar.')).herschrijf(vraag('post', 'post'));
  assert.equal(post.werkwijze, 'lokaal model', 'een post heeft geen vaste eerste regel');
}));

test('5. een huisregel of een niet-woord in de modeltekst: de opzet blijft, met de regel', async () => metBroncontrole(() => true, async () => {
  const urgent = await schrijver(nepModel('Onderwerp: Het wintermenu\n\nLaatste kans!')).herschrijf(vraag());
  assert.equal(urgent.werkwijze, 'opzet');
  assert.match(urgent.reden, /kunstmatige urgentie/);
  const niet = await schrijver(nepModel('Onderwerp: Het wintermenu\n\nGoedkoop eten.')).herschrijf(vraag());
  assert.match(niet.reden, /niet gebruikt/);
}));

test('6. geen nieuwe getallen: een prijs of korting die de manager niet gaf, gaat niet door', async () => metBroncontrole(() => true, async () => {
  const r = await schrijver(nepModel('Onderwerp: Het wintermenu\n\nVanaf 12 januari, nu met 20% korting, drie gangen voor 45 euro.')).herschrijf(vraag());
  assert.equal(r.werkwijze, 'opzet');
  assert.match(r.reden, /20, 45/);
}));

test('7. door de fabriek: de agent legt de modeltekst op de balie en zegt welke het werd', async () => {
  const tekst = '# Het wintermenu\n\nVanaf 12 januari koken wij met de winter.';
  const m = nepModel(tekst);
  const db = { data: { suppliers: [{ code: 'ZAAK' }], posts: [], rtmail: { berichten: [] } } };
  const gedaan = [];
  const mk = maak({ db, save: () => {}, model: m, uitgangen: { website: () => { gedaan.push(1); return { ok: true }; } } });
  mk.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const r = await mk.agents.schrijf('ZAAK', { agent: 'pagina', ...DELEN }, 'mgr');
  assert.equal(r.werkwijze, 'lokaal model');
  assert.equal(r.voorstel.concept, tekst);
  assert.equal(r.voorstel.status, 'wacht');
  assert.match(r.uitleg, /lokale model/);
  assert.equal(gedaan.length, 0, 'een herschreven voorstel gaat ook niet vanzelf de deur uit');
  const zonder = maak({ db: { data: { suppliers: [{ code: 'ZAAK' }] } }, save: () => {}, uitgangen: {} });
  zonder.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const o = await zonder.agents.schrijf('ZAAK', { agent: 'pagina', ...DELEN }, 'mgr');
  assert.equal(o.werkwijze, 'opzet');
  assert.match(o.uitleg, /zonder model\. Er is geen lokaal model ingesteld\./);
});

function nepServer(antwoord) {
  return new Promise((resolve) => {
    const verzoeken = [];
    const srv = http.createServer((req, res) => {
      const brok = [];
      req.on('data', (c) => brok.push(c));
      req.on('end', () => {
        verzoeken.push(JSON.parse(Buffer.concat(brok).toString() || '{}'));
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(antwoord));
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, verzoeken, base: 'http://127.0.0.1:' + srv.address().port }));
  });
}

test('8. server/ai.js: alleenLokaal gaat nooit naar een externe aanbieder, en de vlag reist niet mee', async () => metBroncontrole(() => true, async () => {
  const claude = await nepServer({ content: [{ type: 'text', text: 'extern' }], usage: {} });
  const local = await nepServer({ choices: [{ message: { content: 'lokaal' }, finish_reason: 'stop' }] });
  try {
    const alleenExtern = maakAI({ anthropicKey: 'sk-a', anthropic: { apiKey: 'sk-a', baseURL: claude.base, maxRetries: 0 } });
    await assert.rejects(() => alleenExtern.messages.create({ alleenLokaal: true, model: 'claude-sonnet-5', max_tokens: 10, messages: [{ role: 'user', content: 'x' }] }),
      (e) => e.code === 'ALLEEN_LOKAAL');
    assert.equal(claude.verzoeken.length, 0, 'de externe aanbieder kreeg niets');
    const beide = maakAI({ localUrl: local.base, anthropicKey: 'sk-a', local: { baseURL: local.base, model: 'rtg-local', maxRetries: 0 },
      anthropic: { apiKey: 'sk-a', baseURL: claude.base, maxRetries: 0 } });
    const r = await beide.messages.create({ alleenLokaal: true, model: 'claude-sonnet-5', max_tokens: 10, messages: [{ role: 'user', content: 'x' }] });
    assert.equal(r.content[0].text, 'lokaal');
    assert.equal(local.verzoeken.length, 1);
    assert.equal('alleenLokaal' in local.verzoeken[0], false, 'de vlag gaat niet mee naar de modelserver');
    assert.equal(claude.verzoeken.length, 0);
  } finally { claude.srv.close(); local.srv.close(); }
}));

for (const fout of [false, true]) test('intrekking tijdens schrijven bewaart geen voorstel, ook bij modelfout: ' + fout, async () => {
  const { inContext } = require('../server/ai-context');
  let geldig = true, begonnen, vrij;
  const start = new Promise(r => { begonnen = r; });
  const wacht = new Promise(r => { vrij = r; });
  const model = nepModel(async () => {
    begonnen(); await wacht;
    if (fout) throw new Error('model niet bereikbaar');
    return { content: [{ type: 'text', text: '# Het wintermenu\n\nVanaf 12 januari koken wij met de winter.' }] };
  });
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const mk = maak({ db, save: () => {}, model, uitgangen: {} });
  mk.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const werk = inContext({ req: { zaakAuthority: () => geldig } }, () =>
    mk.agents.schrijf('ZAAK', { agent: 'pagina', ...DELEN }, 'mgr'));
  await start; geldig = false; vrij();
  await assert.rejects(werk, { code: 'AI_BEVOEGDHEID_INGETROKKEN' });
  assert.equal((mk.balie.lijst('ZAAK').voorstellen || []).length, 0);
});

test('onbekende HTTP-bevoegdheid stuurt ook met een eigen modeladapter geen marketingcontext', async () => {
  const { inContext } = require('../server/ai-context');
  const m = nepModel('Onderwerp: x\n\nTekst.');
  await assert.rejects(inContext({ req: {} }, () => schrijver(m).herschrijf(vraag())),
    { code: 'AI_BEVOEGDHEID_INGETROKKEN' });
  assert.equal(m.verzoeken.length, 0);
});

for (const wijziging of ['vervangen', 'wissen', 'opnieuw']) {
  for (const modelfout of [false, true]) test('een gewijzigd merkdossier stopt wachtende afleiding: ' + wijziging + '/' + modelfout, async () => {
    const { inContext } = require('../server/ai-context');
    let gestart, vrij;
    const begonnen = new Promise(resolve => { gestart = resolve; });
    const pauze = new Promise(resolve => { vrij = resolve; });
    const model = nepModel(async () => {
      gestart(); await pauze;
      if (modelfout) throw Error('model niet bereikbaar');
      return { content: [{ type: 'text', text: '# Het wintermenu\n\nVanaf 12 januari koken wij met de winter.' }] };
    });
    const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
    const mk = maak({ db, save() {}, model, uitgangen: {} });
    mk.dossier.zet('ZAAK', DOSSIER, 'mgr');
    const werk = inContext({ req: { zaakAuthority: () => true } }, () =>
      mk.agents.schrijf('ZAAK', { agent: 'pagina', ...DELEN }, 'mgr'));
    await begonnen;
    if (wijziging === 'vervangen') mk.dossier.zet('ZAAK', { ...DOSSIER, versie: 1, publiek: 'Een ander publiek' }, 'mgr');
    else {
      delete db.data.merkdossiers.ZAAK;
      if (wijziging === 'opnieuw') mk.dossier.zet('ZAAK', DOSSIER, 'mgr');
    }
    vrij();
    await assert.rejects(werk, { code: 'AI_BEVOEGDHEID_INGETROKKEN' });
    assert.equal((mk.balie.lijst('ZAAK').voorstellen || []).length, 0);
  });
}

for (const grens of ['model', 'opslag']) test('afdelingsproza hercontroleert de bron vóór aanpassen: ' + grens, async () => {
  const { inContext } = require('../server/ai-context');
  const db = { data: {} }, mk = maak({ db, save() {}, uitgangen: {} });
  mk.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const rij = []; let aangepast = 0, gestart, vrij, slotnummer = 0;
  const begonnen = new Promise(resolve => { gestart = resolve; });
  const pauze = new Promise(resolve => { vrij = resolve; });
  const proza = require('../server/kern/marketing/proza')({
    dossier: mk.dossier, actief: () => true,
    balie: { lijst: () => ({ voorstellen: rij }), beslis: () => { aangepast++; return { ok: true }; } },
    schrijver: { herschrijf: async () => {
      if (grens === 'model') { gestart(); await pauze; }
      return { concept: 'Nieuwe tekst', werkwijze: 'lokaal model' };
    } },
    inSlot: async werk => {
      if (++slotnummer === 2 && grens === 'opslag') { gestart(); await pauze; }
      return werk();
    }
  });
  const doe = proza.na(() => {
    rij.push({ id: 'h1', soort: 'herinnering', status: 'wacht', versie: 1, concept: 'Oorspronkelijke opzet' });
    return { ok: true };
  });
  const werk = inContext({ req: { zaakAuthority: () => true } }, () => doe('ZAAK'));
  await begonnen;
  mk.dossier.zet('ZAAK', { ...DOSSIER, versie: 1, publiek: 'Een ander publiek' }, 'mgr');
  vrij();
  await assert.rejects(werk, { code: 'AI_BEVOEGDHEID_INGETROKKEN' });
  assert.equal(aangepast, 0);
  assert.equal(rij[0].concept, 'Oorspronkelijke opzet');
});

for (const grens of ['voor', 'antwoord', 'modelfout'])
test('merkdossier wordt vers gelezen buiten de lokale werkkopie: ' + grens, async () => {
  const db = { data: {} };
  let geldig = true, lezingen = 0;
  const dossier = require('../server/kern/marketing/dossier')({ db, save() {},
    inSlot: async werk => {
      lezingen++;
      if (geldig) return werk();
      const oud = db.data.merkdossiers;
      db.data.merkdossiers = {};
      try { return werk(); } finally { db.data.merkdossiers = oud; }
    }
  });
  dossier.zet('ZAAK', DOSSIER, 'mgr');
  const bron = dossier.bewaak('ZAAK', dossier.huidig('ZAAK'));
  const m = nepModel(() => {
    geldig = false;
    if (grens === 'modelfout') throw Error('gewone modelstoring');
    return { content: [{ type: 'text', text: OPZET }] };
  });
  geldig = grens !== 'voor';
  await assert.rejects(metBroncontrole(bron, () => schrijver(m).herschrijf(vraag())),
    { code: 'AI_BEVOEGDHEID_INGETROKKEN' });
  assert.equal(m.verzoeken.length, grens === 'voor' ? 0 : 1);
  assert.ok(lezingen > 0);
  assert.ok(dossier.huidig('ZAAK'), 'de lokale werkkopie bleef bewust achterlopen');
});
