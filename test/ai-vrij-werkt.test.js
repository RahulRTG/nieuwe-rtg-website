/*
  AI-VRIJ-WERKT -- een begrensde integratiekwalificatie.

  `npm run ai:vrij:werkt` start deze toets als een zelfstandige kwalificatie.
  De toets zet dezelfde begrenzing ook zelf vóór hij servercode laadt, zodat
  hij in de gewone suite niet ongemerkt in de gewone modelstand terechtkomt.
  Hier bewijzen we echte, geautoriseerde taakpaden en uitwegen; niet alleen
  dat een losse hulpfunctie `null` geeft.

  Reikwijdte: een lid (handmatige assistent, werkblad, Mall en webmaker), een
  leverancier (eigen werkpad) en een Foundation-leerling (leeftijdsgebonden
  toegang en les). Dit is bewust GEEN claim dat iedere route, persona, taal of
  toegankelijkheidsvariant van de hele app al modelvrij gelijkwaardig is.
*/
'use strict';

const MODEL_OMGEVING = [
  'AI_MODEL_KORT', 'AI_VOLGORDE',
  'ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL',
  'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_MODEL',
  'GEMINI_API_KEY', 'GEMINI_BASE_URL', 'GEMINI_MODEL', 'GOOGLE_API_KEY',
  'LOCAL_AI_URL', 'LOCAL_AI_BASE_URL', 'LOCAL_AI_KEY', 'LOCAL_AI_LAN_TOESTAAN',
  'LOCAL_AI_MODEL', 'LOCAL_AI_MODEL_KORT', 'LOCAL_AI_MODEL_TOOLS', 'LOCAL_AI_MODEL_VISION', 'LOCAL_AI_MODEL_SPRAAK',
  'LOCAL_AI_CONTEXT', 'LOCAL_AI_GELIJKTIJDIG', 'LOCAL_AI_REASONING',
  'LOCAL_AI_REASONING_TOOLS', 'LOCAL_AI_REASONING_VISION', 'LOCAL_AI_TIMEOUT_MS',
  'LOCAL_AI_TOOLS', 'LOCAL_AI_WACHT_MS', 'LOCAL_AI_HERSTEL_MS', 'LOCAL_AI_STORINGSGRENS'
];

/* Een gewone `npm test` start ieder testbestand zelfstandig. Deze proef moet
   dan niet afhankelijk zijn van de losse npm-wrapper: de harde stand staat al
   vóór `helper` een kindserver kan starten. De wrapper blijft waardevol als
   expliciete, schoongewassen kwalificatie vanaf de commandline. */
for (const naam of MODEL_OMGEVING) delete process.env[naam];
process.env.RTG_AI_UIT = '1';
process.env.RTG_EXTERNE_AI_UIT = '1';
process.env.RTG_AI_VRIJ_NETWERK_SLOT = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
/* De preload is normaal via NODE_OPTIONS geladen. Direct laden maakt dezelfde
   testgrens ook beschikbaar wanneer de reguliere testloper dit bestand draait. */
require('./ai-vrij-netwerk-slot');
const { startServer, stop, elevateTier, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ai-vrij-werkt-'));
const ROOT = path.join(__dirname, '..');
let srv, base, lid;

function jsBestanden(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const vol = path.join(dir, item.name);
    if (item.isDirectory()) return item.name === 'data' ? [] : jsBestanden(vol);
    return item.isFile() && item.name.endsWith('.js') ? [vol] : [];
  });
}

function zonderCommentaar(bron) {
  return String(bron).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/gm, '$1');
}

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const antwoord = await fetch(base + pad, {
    method: 'POST', headers, body: JSON.stringify(body || {})
  });
  return { status: antwoord.status, body: await antwoord.json().catch(() => ({})) };
}

test('de kwalificatie draait hard zonder model, sleutel of lokale modelserver', () => {
  assert.equal(process.env.RTG_AI_UIT, '1', 'de hoofdschakel moet hard dichtstaan');
  assert.equal(process.env.RTG_EXTERNE_AI_UIT, '1', 'externe uitwijk moet ook dichtstaan');
  assert.equal(process.env.RTG_AI_VRIJ_NETWERK_SLOT, '1', 'de uitgaande-netwerkgrens moet geladen zijn');
  for (const naam of MODEL_OMGEVING) {
    assert.equal(process.env[naam], undefined,
      naam + ' is nog aanwezig; deze proef mag niet op de machineconfiguratie leunen');
  }
  assert.throws(() => net.connect(443, 'model.example.test'),
    { code: 'RTG_AI_VRIJ_NETWERK_GEBLOKKEERD' },
    'ook de korte net.connect(poort, host)-vorm moet de modelgrens raken');
  assert.throws(() => net.connect({ port: 443, host: 'model.example.test' }),
    { code: 'RTG_AI_VRIJ_NETWERK_GEBLOKKEERD' },
    'ook de objectvorm moet de modelgrens raken');
  const { maakAI } = require('../server/ai');
  assert.equal(maakAI(), null, 'de centrale providerketen mag geen client bouwen');
  assert.equal(maakAI({
    localUrl: 'http://127.0.0.1:11434', anthropicKey: 'test', openaiKey: 'test', geminiKey: 'test'
  }), null, 'de harde schakel wint ook van expliciet doorgegeven providerconfiguratie');
});

test('alle modelclients lopen via de ene harde centrale schakel', () => {
  const bouwers = jsBestanden(path.join(ROOT, 'server')).filter((bestand) => {
    const bron = zonderCommentaar(fs.readFileSync(bestand, 'utf8'));
    return /\bnew\s+(?:Anthropic|OpenAI|Gemini|LocalAI)\s*\(/.test(bron);
  }).map((bestand) => path.relative(ROOT, bestand).replace(/\\/g, '/')).sort();
  assert.deepEqual(bouwers, ['server/ai-providerketting.js'],
    'een route mag geen provider buiten server/ai-providerketting.js construeren en zo RTG_AI_UIT omzeilen');

  const providerImporteurs = jsBestanden(path.join(ROOT, 'server')).filter((bestand) => {
    const bron = zonderCommentaar(fs.readFileSync(bestand, 'utf8'));
    return /\brequire\(\s*['"](?:\.\/anthropic|@anthropic-ai\/sdk|openai|@google\/generative-ai|@google\/genai)['"]\s*\)/.test(bron);
  }).map((bestand) => path.relative(ROOT, bestand).replace(/\\/g, '/')).sort();
  assert.deepEqual(providerImporteurs, ['server/ai-providerketting.js'],
    'een route mag een provider ook niet rechtstreeks importeren en buiten de centrale no-modelschakel om bouwen');

  const ketting = require('../server/ai-providerketting');
  assert.deepEqual(ketting.bouwKetting({ uit: true, localUrl: 'http://127.0.0.1:1', anthropicKey: 'fixture' }), [],
    'de enige providerbouwer sluit alle aanbieders bij expliciete uitschakeling');
  const importeurs = jsBestanden(path.join(ROOT, 'server')).filter(bestand =>
    /require\(\s*['"]\.\/ai-providerketting['"]\s*\)/.test(zonderCommentaar(fs.readFileSync(bestand, 'utf8')))
  ).map(bestand => path.relative(ROOT, bestand).replace(/\\/g, '/')).sort();
  assert.deepEqual(importeurs, ['server/ai.js'], 'alle uitvoering blijft via de centrale AI-grens gaan');

  const spraak = fs.readFileSync(path.join(ROOT, 'server/kern/spraaktekst.js'), 'utf8');
  assert.match(spraak, /isAiVrij/, 'spraaktekst moet zijn directe lokale modelpad vóór netwerkgebruik sluiten');
  const opname = fs.readFileSync(path.join(ROOT, 'server/kern/spraaktekst-opname.js'), 'utf8');
  assert.match(opname, /stand\.aiVrij[\s\S]*status:\s*409[\s\S]*handmatig/,
    'opname-transcriptie moet de door spraaktekst vastgestelde AI-vrije stand vóór netwerkgebruik als handmatige route teruggeven');
});

test.before(async () => {
  const netwerkSlot = '--require=' + JSON.stringify(path.join(__dirname, 'ai-vrij-netwerk-slot.js'));
  const nodeOptions = [String(process.env.NODE_OPTIONS || '').trim(), netwerkSlot]
    .filter(Boolean).join(' ');
  srv = await startServer({ env: {
    SMTP_URL: '', RTG_DATA_DIR: TMP,
    RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', RTG_AI_VRIJ_NETWERK_SLOT: '1',
    NODE_OPTIONS: nodeOptions
  } });
  base = srv.base;
  const uniek = Date.now().toString().slice(-8);
  const registratie = await api('/api/auth/register', {
    name: 'AI-vrij lid', email: 'ai-vrij-' + uniek + '@voorbeeld.test', phone: '06' + uniek,
    password: 'geheim123', geboortedatum: '1990-05-05', tier: 'rtg', pasApp: 'rtg'
  });
  assert.equal(registratie.status, 200, JSON.stringify(registratie.body));
  lid = registratie.body.token;
  assert.ok(lid, 'een geautoriseerd lid krijgt een sessie');
  assert.equal((await api('/api/ai', { messages: [{ role: 'user', content: 'Mijn reisplanning' }] }, lid)).status,
    403, 'registratie alleen geeft geen betaald AI-recht, ook niet met tier: rtg');
  assert.equal((await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Nog geen betaald recht' }, lid)).status,
    403, 'de Office-poort blijft dicht voor een gratis registratie');
  // Deze proef kwalificeert de AI-vrije taak; de betaalprotocolproef heeft zijn eigen eigenaar.
  maakBetaaldRtgTestaccount(TMP, 'ai-vrij-' + uniek + '@voorbeeld.test');
});

test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('een lid ziet handmatige werkmodus en krijgt een regelantwoord zonder modelaanroep', async () => {
  const stand = await api('/api/ai/status', {}, lid);
  assert.equal(stand.status, 200, JSON.stringify(stand.body));
  assert.equal(stand.body.beschikbaar, false);
  assert.equal(stand.body.modus, 'handmatig');
  assert.equal(stand.body.verwerking, 'geen-model');
  assert.deepEqual(stand.body.aanbieders, []);
  assert.equal(stand.body.kernprocessen, 'beschikbaar');

  const antwoord = await api('/api/ai', {
    messages: [{ role: 'user', content: 'Wat staat er op mijn reisplanning?' }]
  }, lid);
  assert.equal(antwoord.status, 200, JSON.stringify(antwoord.body));
  assert.equal(antwoord.body.source, 'regels');
  assert.equal(antwoord.body.ai, false);
  assert.equal(antwoord.body.modus, 'handmatig');
  assert.equal(antwoord.body.verwerking, 'geen-model');
  assert.equal(antwoord.body.uitgevoerd.zonderModel, true);
  assert.equal(antwoord.body.uitgevoerd.aanroepen, 0);
});

test('een lid voltooit werk, zoekt en bouwt handmatig; de regeluitweg is eerlijk begrensd', async () => {
  const kaart = await api('/api/member/doe/kaart', {}, lid);
  assert.equal(kaart.status, 200);
  assert.ok(kaart.body.paden.includes('/api/kantoorpakket/maak'), 'de toegestane werkroute staat op de kaart');

  const werkblad = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'AI-vrij reisplan' }, lid);
  assert.equal(werkblad.status, 200, JSON.stringify(werkblad.body));
  const bewaar = await api('/api/kantoorpakket/bewaar', {
    id: werkblad.body.id, titel: 'AI-vrij reisplan', inhoud: { tekst: 'Trein, hotel en museum vergelijken.' }
  }, lid);
  assert.equal(bewaar.status, 200, JSON.stringify(bewaar.body));
  const open = await api('/api/kantoorpakket/open', { id: werkblad.body.id }, lid);
  assert.equal(open.status, 200);
  assert.equal(open.body.inhoud.tekst, 'Trein, hotel en museum vergelijken.');

  const mall = await api('/api/mall/concierge', { vraag: 'scooter huren op Ibiza' }, lid);
  assert.equal(mall.status, 200, JSON.stringify(mall.body));
  assert.equal(mall.body.gebruikteAI, false);
  assert.match(mall.body.hoe, /niet uit een tekstmodel/i);

  const ontwerp = { titel: 'AI-vrij atelier', thema: 'licht', accent: '#7F1634',
    blokken: [{ id: 'welkom', type: 'hero', kop: 'Welkom' }] };
  const regel = await api('/api/site/ai', { design: ontwerp, opdracht: 'Maak het luxer.' }, lid);
  assert.equal(regel.status, 200, JSON.stringify(regel.body));
  assert.equal(regel.body.gedaan, true);
  assert.equal(regel.body.design.thema, 'donker');
  assert.equal(regel.body.design.accent, '#857007');

  const nietVrij = await api('/api/site/ai', { design: ontwerp, opdracht: 'Schrijf een nieuw Spaans merkverhaal.' }, lid);
  assert.equal(nietVrij.status, 200);
  assert.equal(nietVrij.body.gedaan, false);
  assert.equal(nietVrij.body.design, null);
  assert.match(nietVrij.body.antwoord, /lokale regelstand/i);

  const handmatig = await api('/api/site/bewaar', { design: ontwerp }, lid);
  assert.equal(handmatig.status, 200, JSON.stringify(handmatig.body));
  assert.ok(handmatig.body.design.id, 'het handmatige alternatief blijft beschikbaar');
});

test('vrije opdrachten blijven bruikbaar zonder ze als modelopdracht te raden', async () => {
  const spar = await api('/api/fluister', { q: 'Laten we sparren over een rustige Aurora-route.' }, lid);
  assert.equal(spar.status, 200, JSON.stringify(spar.body));
  assert.equal(spar.body.ai, false);
  assert.equal(spar.body.handmatig, true);
  assert.equal(spar.body.bron, 'handmatige-werkkaart');
  assert.equal(spar.body.werkkaart.uitvoering, 'handmatig');
  assert.match(spar.body.antwoord, /Handmatige werkkaart/i);
  assert.doesNotMatch(spar.body.antwoord, /Ik denk mee|kom er .* op terug/i,
    'de sparroute bootst zonder model geen persoonlijke vervolgreactie na');

  const lidKaart = await api('/api/fluister', {
    q: 'Orkestreer de onbeschreven Aurora-route voor mij.'
  }, lid);
  assert.equal(lidKaart.status, 200, JSON.stringify(lidKaart.body));
  assert.equal(lidKaart.body.handmatig, true);
  assert.equal(lidKaart.body.ai, false);
  assert.equal(lidKaart.body.gedaan, false);
  assert.deepEqual(lidKaart.body.stuur, []);
  assert.equal(lidKaart.body.werkkaart.uitvoering, 'handmatig');
  assert.match(lidKaart.body.antwoord, /niets uitgevoerd/i);

  const zaakInlog = await api('/api/supplier/login', { username: 'rahul', password: 'Imran' });
  assert.equal(zaakInlog.status, 200, JSON.stringify(zaakInlog.body));
  const zaakKaart = await api('/api/supplier/ai', {
    q: 'Maak een onbeschreven Aurora-werkvolgorde voor mij.'
  }, zaakInlog.body.token);
  assert.equal(zaakKaart.status, 200, JSON.stringify(zaakKaart.body));
  assert.equal(zaakKaart.body.handmatig, true);
  assert.equal(zaakKaart.body.ai, false);
  assert.equal(zaakKaart.body.did, false);
  assert.deepEqual(zaakKaart.body.stuur, []);
  assert.equal(zaakKaart.body.werkkaart.uitvoering, 'handmatig');
  assert.match(zaakKaart.body.reply, /niets uitgevoerd/i);
});

test('een expliciete leveranciersopdracht levert zonder model een echt bevestigingsvoorstel', async () => {
  const login = await api('/api/supplier/login', { username: 'rahul', password: 'Imran' });
  assert.equal(login.status, 200);
  const r = await api('/api/supplier/ai', { q: 'Meld klus: Controleer de testlamp' }, login.body.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.stuur.length, 1);
  assert.equal(r.body.stuur[0].pad, '/api/supplier/ticket/add');
  assert.equal(r.body.stuur[0].status, 428);
  assert.ok(r.body.stuur[0].goedkeuring.id);
  assert.equal(r.body.did, false, 'een klaarstaand voorstel is geen uitgevoerde klus');
});

test('leverancier en Foundation-gebruiker ronden ieder een eigen toegestaan pad af zonder model', async () => {
  const zaakInlog = await api('/api/supplier/login', { username: 'rahul', password: 'Imran' });
  assert.equal(zaakInlog.status, 200, JSON.stringify(zaakInlog.body));
  assert.ok(zaakInlog.body.token, 'de leverancier is geautoriseerd');
  const zaakWerk = await api('/api/supplier/doe', { pad: '/api/supplier/state', body: {} }, zaakInlog.body.token);
  assert.equal(zaakWerk.status, 200, JSON.stringify(zaakWerk.body));
  assert.equal(zaakWerk.body.ok, true);
  assert.ok(zaakWerk.body.antwoord.state.supplier, 'het eigen werkpad levert echte zaakstaat');

  const gezin = await api('/api/foundation/gezin/maak', {
    gezinsnaam: 'AI-vrij gezin', naam: 'Beheerder', pin: '1234'
  });
  assert.equal(gezin.status, 200, JSON.stringify(gezin.body));
  const profiel = await api('/api/foundation/gezin/profiel/maak', {
    code: gezin.body.code, token: gezin.body.token, naam: 'Mila', rol: 'kind', geboortedatum: '2018-06-01'
  });
  assert.equal(profiel.status, 200, JSON.stringify(profiel.body));
  const gekozen = await api('/api/foundation/gezin/profiel/kies', {
    gezinscode: gezin.body.gezinscode, profielId: profiel.body.profiel.id
  });
  assert.equal(gekozen.status, 200, JSON.stringify(gekozen.body));
  const toegang = await api('/api/rtf/toegang', {
    code: gezin.body.code, token: gekozen.body.token, scherm: 'campus'
  });
  assert.equal(toegang.status, 200, JSON.stringify(toegang.body));
  assert.ok(toegang.body.apps.includes('rtf-school'), 'de leeftijdsgebonden leerlingroute blijft beschikbaar');
  const les = await api('/api/rtf/leerling/les', {
    code: gezin.body.code, token: gekozen.body.token, doel: 'rekenen.g1.tellen-tot-10'
  });
  assert.equal(les.status, 200, JSON.stringify(les.body));
  assert.equal(les.body.doel.id, 'rekenen.g1.tellen-tot-10');

  const coach = await api('/api/foundation/hulp/ai', {
    code: gezin.body.code, token: gekozen.body.token, kind: 'steun',
    messages: [{ role: 'user', content: 'Ik wil een veilige volgende stap kiezen.' }]
  });
  assert.equal(coach.status, 200, JSON.stringify(coach.body));
  assert.equal(coach.body.ai, false);
  assert.equal(coach.body.modus, 'handmatig');
  assert.equal(coach.body.handmatig, true);
  assert.equal(coach.body.persoonlijkAntwoord, false);
  assert.equal(coach.body.werkkaart.uitvoering, 'handmatig');

  const bijles = await api('/api/rtf/leerling/bijles/vraag', {
    code: gezin.body.code, token: gekozen.body.token, tekst: 'Hoe oefen ik rekenen?'
  });
  assert.equal(bijles.status, 200, JSON.stringify(bijles.body));
  assert.equal(bijles.body.ai, false);
  assert.equal(bijles.body.modus, 'handmatig');
  assert.equal(bijles.body.bewaarAlsCoachbeurt, false);
  assert.equal(bijles.body.werkkaart.uitvoering, 'handmatig');
  const bijlesGesprek = await api('/api/rtf/leerling/bijles/gesprek', {
    code: gezin.body.code, token: gekozen.body.token
  });
  assert.deepEqual(bijlesGesprek.body.beurten, [], 'een handmatige kaart wordt geen coachgesprek');

  const live = await api('/api/foundation/les/maak', { vak: 'Rekenen', naam: 'AI-vrij docent' }, lid);
  assert.equal(live.status, 200, JSON.stringify(live.body));
  const schoolBuddy = await api('/api/foundation/ai', {
    code: live.body.lesId, token: live.body.token,
    messages: [{ role: 'user', content: 'Ik oefen breuken.' }]
  });
  assert.equal(schoolBuddy.status, 200, JSON.stringify(schoolBuddy.body));
  assert.equal(schoolBuddy.body.ai, false);
  assert.equal(schoolBuddy.body.modus, 'handmatig');
  assert.equal(schoolBuddy.body.werkkaart.uitvoering, 'handmatig');

  const familieRahul = await api('/api/rtf/rahul', {
    code: gezin.body.code, token: gekozen.body.token, q: 'Hoe oefen ik woordjes?'
  });
  assert.equal(familieRahul.status, 200, JSON.stringify(familieRahul.body));
  assert.equal(familieRahul.body.ai, false);
  assert.equal(familieRahul.body.handmatig, true);
  assert.equal(familieRahul.body.persoonlijkAntwoord, false);
  assert.equal(familieRahul.body.werkkaart.uitvoering, 'handmatig');
  assert.equal(familieRahul.body.demo, undefined);

  const babyInstellen = await api('/api/rtf/baby/instellen', {
    code: gezin.body.code, token: gezin.body.token, kindNaam: 'Mila'
  });
  assert.equal(babyInstellen.status, 200, JSON.stringify(babyInstellen.body));
  const babyKaart = await api('/api/rtf/baby/moment-ai', {
    code: gezin.body.code, token: gezin.body.token
  });
  assert.equal(babyKaart.status, 200, JSON.stringify(babyKaart.body));
  assert.equal(babyKaart.body.ai, false);
  assert.equal(babyKaart.body.handmatig, true);
  assert.equal(babyKaart.body.demo, undefined);
  assert.equal(babyKaart.body.bron, 'handmatige-gezinskaart');
  assert.equal(babyKaart.body.werkkaart.capability, 'baby.gezinsmomenten');
  const babyBoek = await api('/api/rtf/baby/boek', {
    code: gezin.body.code, token: gezin.body.token
  });
  assert.equal(babyBoek.status, 200, JSON.stringify(babyBoek.body));
  assert.equal(babyBoek.body.momenten, null, 'de AI-vrije werkkaart bewaart geen gezinsvoorstel');
});

test('Living Lab, Home Kit en leren bewaren in de strikte stand geen nagebootste persoonlijke inhoud', async () => {
  const verwachtKaart = (r, bron, capability) => {
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.ai, false);
    assert.equal(r.body.handmatig, true);
    assert.equal(r.body.bron, bron);
    assert.equal(r.body.demo, undefined);
    assert.equal(r.body.werkkaart.uitvoering, 'handmatig');
    if (capability) assert.equal(r.body.werkkaart.capability, capability);
  };

  const vasteScene = await api('/api/home/scene/ai', { wens: 'gezellige filmavond' }, lid);
  verwachtKaart(vasteScene, 'vaste-scenes', 'homekit.scene.opstellen');
  assert.equal(vasteScene.body.voorstel.naam, 'Filmavond');
  const vrijeScene = await api('/api/home/scene/ai', { wens: 'maak een onbeschreven droomavond voor mij' }, lid);
  verwachtKaart(vrijeScene, 'handmatige-scene-stappen', 'homekit.scene.opstellen');
  assert.equal(vrijeScene.body.voorstel, undefined, 'een vrije wens wordt niet als persoonlijke scène ingevuld');

  const gezin = await api('/api/foundation/gezin/maak', { gezinsnaam: 'AI-vrij leerkaart', naam: 'Noor', pin: '1234' });
  assert.equal(gezin.status, 200, JSON.stringify(gezin.body));
  const leerContext = { code: gezin.body.code, token: gezin.body.token, groep: 'kind' };
  const schrijven = await api('/api/rtf/leren/schrijf-feedback', Object.assign({
    tekst: 'De hond liep naar het park en zag daar een vogel die heel hard zong in de regen.',
    opdracht: 'Schrijf een kort verhaal.'
  }, leerContext));
  verwachtKaart(schrijven, 'tekstkenmerken-en-schrijfregels', 'leren.schrijven.controleren');
  assert.doesNotMatch(schrijven.body.feedback, /Amber|Fayaz|Robin|Wat goed/i);

  const vasteLijst = await api('/api/rtf/leren/lijst-ai', Object.assign({ onderwerp: 'hoofdsteden van Europa' }, leerContext));
  assert.equal(vasteLijst.status, 200);
  assert.equal(vasteLijst.body.bron, 'gecontroleerde-vaste-lijst');
  assert.equal(vasteLijst.body.ai, false);
  assert.equal(vasteLijst.body.handmatig, false);
  assert.equal(vasteLijst.body.werkkaart, null);
  assert.equal(vasteLijst.body.aangemaakt, true);
  const lijstenVoor = await api('/api/rtf/leren/lijsten', leerContext);
  assert.equal(lijstenVoor.status, 200);
  const vrijeLijst = await api('/api/rtf/leren/lijst-ai', Object.assign({ onderwerp: 'mijn geheime futuristische reiswoorden' }, leerContext));
  verwachtKaart(vrijeLijst, 'handmatige-lijstkaart', 'leren.overhoren.lijst.opstellen');
  assert.equal(vrijeLijst.body.aangemaakt, false);
  const lijstenNa = await api('/api/rtf/leren/lijsten', leerContext);
  assert.equal(lijstenNa.body.lijsten.length, lijstenVoor.body.lijsten.length, 'de werkkaart bewaart geen verzonnen lijst');

  const kantoor = await api('/api/office/login', { code: 'RTG-OFFICE' });
  assert.equal(kantoor.status, 200, JSON.stringify(kantoor.body));
  const lab = await api('/api/lab2/lab/maak', { stad: 'AI-vrij coachstad', naam: 'AI-vrij Living Lab' }, kantoor.body.token);
  assert.equal(lab.status, 200, JSON.stringify(lab.body));
  const studie = await api('/api/lab2/studie/maak', {
    labId: lab.body.lab.id, titel: 'Handmatige onderzoeksvraag', soort: 'cohesie',
    vraagstuk: 'Wat willen bewoners zelf onderzoeken?', doel: 'Een werkbare eerste stap kiezen.'
  }, kantoor.body.token);
  assert.equal(studie.status, 200, JSON.stringify(studie.body));
  const coach = await api('/api/lab2/coach', { id: studie.body.studie.id, vraag: 'Wat is onze volgende stap?' }, kantoor.body.token);
  verwachtKaart(coach, 'onderzoekscyclus-en-dossier', 'livinglab.onderzoek.coach');
  const voor = await api('/api/lab2/studie', { id: studie.body.studie.id }, kantoor.body.token);
  const conclusie = await api('/api/lab2/coach/conclusie', { id: studie.body.studie.id, vraag: 'Wat concluderen wij?' }, kantoor.body.token);
  verwachtKaart(conclusie, 'onderzoekscyclus-en-dossier', 'livinglab.conclusie.opstellen');
  assert.equal(conclusie.body.aangemaakt, false);
  const na = await api('/api/lab2/studie', { id: studie.body.studie.id }, kantoor.body.token);
  assert.equal(na.body.studie.conclusies.length, voor.body.studie.conclusies.length,
    'de handmatige conclusiekaart schrijft niets in het dossier');

  for (const bestand of [
    'server/kern/livinglab/ai.js', 'server/kern/homekit.js',
    'server/kern/leren/schrijven.js', 'server/kern/leren/overhoren/lijsten.js'
  ]) {
    assert.match(fs.readFileSync(path.join(ROOT, bestand), 'utf8'), /isAiVrij\(\)/,
      bestand + ' sluit een geïnjecteerde provider expliciet vóór de modelaanroep');
  }
});

test('agenda, vertaler, kijken, markt en bibliotheken blijven bruikbaar en eerlijk zonder model', async () => {
  const lokaal = await api('/api/agenda/ai', { opdracht: 'Lunch morgen om 13u' }, lid);
  assert.equal(lokaal.status, 200, JSON.stringify(lokaal.body));
  assert.equal(lokaal.body.gedaan, true);
  assert.equal(lokaal.body.ai, false);
  assert.equal(lokaal.body.modus, 'regels');
  assert.equal(lokaal.body.bron, 'lokale-parser');

  const agendaKaart = await api('/api/agenda/ai', {
    opdracht: 'Plan de strategische sessie op het besproken moment'
  }, lid);
  assert.equal(agendaKaart.status, 200, JSON.stringify(agendaKaart.body));
  assert.equal(agendaKaart.body.ai, false);
  assert.equal(agendaKaart.body.handmatig, true);
  assert.equal(agendaKaart.body.werkkaart.uitvoering, 'handmatig');

  const vertaling = await api('/api/vertaal', {
    tekst: 'Aurora glijdt stil door de onbeschreven nevel.', van: 'nl', naar: 'fr'
  }, lid);
  assert.equal(vertaling.status, 200, JSON.stringify(vertaling.body));
  assert.equal(vertaling.body.vertaald, false);
  assert.equal(vertaling.body.ai, false);
  assert.equal(vertaling.body.modus, 'handmatig');
  assert.equal(vertaling.body.bron, 'brontekst');
  assert.equal(vertaling.body.werkkaart.uitvoering, 'handmatig');

  const foto = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const kijken = await api('/api/rahul/kijk', { foto, vraag: 'Wat is dit?' }, lid);
  assert.equal(kijken.status, 200, JSON.stringify(kijken.body));
  assert.equal(kijken.body.ai, false);
  assert.equal(kijken.body.handmatig, true);
  assert.equal(kijken.body.bron, 'handmatige-werkkaart');
  assert.equal(kijken.body.werkkaart.uitvoering, 'handmatig');

  const gezin = await api('/api/foundation/gezin/maak', {
    gezinsnaam: 'AI-vrije catalogus', naam: 'Noor', pin: '1234', groep: 'volw'
  });
  assert.equal(gezin.status, 200, JSON.stringify(gezin.body));
  const context = { code: gezin.body.code, token: gezin.body.token };

  const mallBieb = await api('/api/bieb/ai', { vraag: 'Londen' }, lid);
  assert.equal(mallBieb.status, 200, JSON.stringify(mallBieb.body));
  assert.equal(mallBieb.body.ai, false);
  assert.equal(mallBieb.body.modus, 'catalogusregels');
  assert.equal(mallBieb.body.bron, 'cataloguszoektocht');

  const rtfBieb = await api('/api/rtf/bieb/ai', Object.assign({ vraag: 'rekenen' }, context));
  assert.equal(rtfBieb.status, 200, JSON.stringify(rtfBieb.body));
  assert.equal(rtfBieb.body.ai, false);
  assert.equal(rtfBieb.body.modus, 'catalogusregels');

  const geloofBieb = await api('/api/rtf/geloof/ai', Object.assign({ vraag: 'stilte en aandacht' }, context));
  assert.equal(geloofBieb.status, 200, JSON.stringify(geloofBieb.body));
  assert.equal(geloofBieb.body.ai, false);
  assert.equal(geloofBieb.body.modus, 'catalogusregels');

  const markt = await api('/api/foundation/markt/ai', Object.assign({
    soort: 'beschrijving', titel: 'Houten kinderfiets', staat: 'gebruikt'
  }, context));
  assert.equal(markt.status, 200, JSON.stringify(markt.body));
  assert.equal(markt.body.ai, false);
  assert.equal(markt.body.modus, 'sjabloon');
  assert.equal(markt.body.bron, 'ingevoerde-velden');
  assert.equal(markt.body.handmatig, true);
  assert.equal(markt.body.werkkaart.uitvoering, 'handmatig');
});

test('overheid, sportclub en Privékantoor geven in de strikte stand een bronkaart in plaats van een demo-persoonlijkheid', async () => {
  const inloggenAlsManager = async (code) => {
    const rooster = await api('/api/supplier/roster', { code });
    assert.equal(rooster.status, 200, JSON.stringify(rooster.body));
    const manager = (rooster.body.staff || []).find(x => x.role === 'manager');
    assert.ok(manager, 'manager ontbreekt voor ' + code);
    const login = await api('/api/supplier/login', { code, staffId: manager.id, pin: '1234' });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    return login.body.token;
  };
  const rijk = await inloggenAlsManager('RIJK');
  const club = await inloggenAlsManager('FCRTG');
  const verwachtKaart = (r, bron) => {
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.ai, false);
    assert.equal(r.body.handmatig, true);
    assert.equal(r.body.bron, bron);
    assert.equal(r.body.demo, undefined);
    assert.equal(r.body.werkkaart.uitvoering, 'handmatig');
    assert.match(r.body.antwoord, /Handmatige werkkaart/i);
    assert.doesNotMatch(r.body.antwoord, /mijn advies|tot uw dienst/i,
      'zonder model mag geen persoonlijke demo-reactie worden nagebootst');
  };

  verwachtKaart(await api('/api/overheid/rb/ai', { vraag: 'Wat staat er op de rol?' }, rijk), 'rechtbankcockpit');
  verwachtKaart(await api('/api/overheid/bd/ai', { vraag: 'Wat vraagt aandacht?' }, rijk), 'inspecteurscockpit');
  const pda = await api('/api/overheid/pda/ai', {
    locatie: 'rechtbank', rol: 'bode', vraag: 'Wat doe ik nu?'
  }, rijk);
  verwachtKaart(pda, 'pda-overzicht-en-rolregels');
  assert.equal(pda.body.modus, 'werkprocedure');
  verwachtKaart(await api('/api/sport/ai', { vraag: 'Wat moet de club doen?' }, club), 'clubcockpit');

  const kantoor = await api('/api/office/login', { code: 'RTG-OFFICE' });
  assert.equal(kantoor.status, 200, JSON.stringify(kantoor.body));
  await elevateTier(base, lid, 'lifestyle', kantoor.body.token);
  verwachtKaart(await api('/api/member/bureau/ai', { vraag: 'Regel een tafel voor mij.' }, lid), 'bureau-overzicht-en-mandaat');
  const bureauFeiten = await api('/api/member/bureau/ai', { opdracht: 'statusoverzicht' }, lid);
  assert.equal(bureauFeiten.status, 200);
  assert.equal(bureauFeiten.body.ai, false);
  assert.equal(bureauFeiten.body.handmatig, false);
  assert.equal(bureauFeiten.body.bron, 'bureau-statusoverzicht-v1');
  assert.match(bureauFeiten.body.antwoord, /niets aangevraagd of bevestigd/);
  verwachtKaart(await api('/api/member/lifestyle/ai', { vraag: 'Regel een tafel voor mij.' }, lid), 'lifestyle-overzicht');
});

test('bank, rampbeeld, hulpdiensten, defensie, luchthaven en marechaussee blijven handmatige bronkaarten zonder model', async () => {
  const managerToken = async (code) => {
    const rooster = await api('/api/supplier/roster', { code });
    assert.equal(rooster.status, 200, JSON.stringify(rooster.body));
    const manager = (rooster.body.staff || []).find(x => x.role === 'manager');
    assert.ok(manager, 'manager ontbreekt voor ' + code);
    const login = await api('/api/supplier/login', { code, staffId: manager.id, pin: '1234' });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    return login.body.token;
  };
  const bronkaart = (r, bron) => {
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.ai, false);
    assert.equal(r.body.handmatig, true);
    assert.equal(r.body.bron, bron);
    assert.equal(r.body.demo, undefined);
    assert.equal(r.body.werkkaart.uitvoering, 'handmatig');
    assert.match(r.body.antwoord, /handmatige (werk|co[oö]rdinatie)kaart/i);
    assert.doesNotMatch(r.body.antwoord, /mijn advies|ik raad u|ik adviseer/i,
      'de strikte terugval mag geen persoonlijke demo-nabootsing zijn');
  };
  const lucht = await managerToken('LUCHT');
  const kmar = await managerToken('KMAR');
  const guardia = await managerToken('GUARDIA');
  const garnizoen = await managerToken('GARNIZOEN');

  const kantoor = await api('/api/office/login', { code: 'RTG-OFFICE' });
  assert.equal(kantoor.status, 200, JSON.stringify(kantoor.body));
  const bankLive = await api('/api/office/bank/leden', { aan: true }, kantoor.body.token);
  assert.equal(bankLive.status, 200, JSON.stringify(bankLive.body));
  const akkoord = await api('/api/bank/akkoord', {}, lid);
  assert.equal(akkoord.status, 200, JSON.stringify(akkoord.body));

  bronkaart(await api('/api/bank/advies', { vraag: 'Wat moet ik met mijn saldo doen?' }, lid), 'rekeningstanden-en-spaarregels');
  const rekeningFeiten = await api('/api/bank/advies', { opdracht: 'rekeningoverzicht', codenaam: 'vreemd' }, lid);
  assert.equal(rekeningFeiten.status, 200);
  assert.equal(rekeningFeiten.body.handmatig, false);
  assert.equal(rekeningFeiten.body.ai, false);
  assert.equal(rekeningFeiten.body.bron, 'eigen-rekeningstanden-v1');
  const eigenRekeningen = await api('/api/bank/overzicht', {}, lid);
  assert.deepEqual(rekeningFeiten.body.rekeningen.map(x => x.iban).sort(), eigenRekeningen.body.rekeningen.map(x => x.iban).sort());
  assert.equal(rekeningFeiten.body.totaalCenten, eigenRekeningen.body.rekeningen.reduce((som, r) => som + r.saldoCenten, 0));
  assert.equal((await api('/api/bank/advies', { opdracht: 'rekeningoverzicht', vraag: 'Adviseer mij' }, lid)).status, 422);
  bronkaart(await api('/api/lucht/ai', { vraag: 'Wat pak ik als eerste op?' }, lucht), 'luchthaven-cockpit-en-veiligheidsregels');
  bronkaart(await api('/api/kmar/ai', { vraag: 'Waar begin ik vandaag?' }, kmar), 'brigadecockpit-en-rolregels');
  bronkaart(await api('/api/supplier/hulp/ai', { q: 'Welke eenheid past hierbij?' }, guardia), 'meldkamerbord-en-prioregels');
  const hulpFeiten = await api('/api/supplier/hulp/ai', { opdracht: 'bordoverzicht' }, guardia);
  assert.equal(hulpFeiten.status, 200);
  assert.equal(hulpFeiten.body.ai, false);
  assert.equal(hulpFeiten.body.handmatig, false);
  assert.equal(hulpFeiten.body.bron, 'eigen-korpsbord-v1');
  assert.match(hulpFeiten.body.antwoord, /geen 112-centrale/);
  bronkaart(await api('/api/supplier/def/ai', { q: 'Wat moet ik controleren?' }, garnizoen), 'stafborden-en-logistieke-regels');
  bronkaart(await api('/api/office/rampbeeld/ai', { q: 'Wat is zichtbaar?' }, kantoor.body.token), 'rampbeeld-en-inzetregels');

  const strikteBronnen = [
    'server/kern/bank/advies.js',
    'server/kern/rampbeeld/advies.js',
    'server/kern/hulpdienst/index.js',
    'server/kern/defensie/index.js',
    'server/kern/luchthaven/cockpit.js',
    'server/kern/marechaussee-ai.js'
  ];
  for (const bestand of strikteBronnen) {
    const bron = fs.readFileSync(path.join(ROOT, bestand), 'utf8');
    assert.match(bron, /isAiVrij\(\)/, bestand + ' bewaakt een aanwezige provider niet expliciet');
  }
});
