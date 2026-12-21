/* Het lokale model door de echte server heen (MARKETING.md par. 4 en 6.6b).
   Een nagemaakte eigen modelserver op de loopback (OpenAI-vorm, zoals
   server/local-ai.js die spreekt), en de RTG-server met LOCAL_AI_URL erop en
   externe modellen hard uit. Deze toets houdt vast:
     - een agent krijgt zijn tekst van het lokale model, en zegt dat;
     - een Support-antwoord op een echte gastchat wordt door het model
       herschreven als aanpassing "door lokaal model", en het model zag alleen
       het bericht van de gast waarop geantwoord wordt;
     - de vlag alleenLokaal reist niet mee naar de modelserver.
   Draai: node --test test/marketing-lokaalmodel-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { startServer } = require('./helper');

let BASE, child, manager, model;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lokaalmodel-'));

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}

function nepModelserver() {
  return new Promise((resolve) => {
    const verzoeken = [];
    const srv = http.createServer((req, res) => {
      const brok = [];
      req.on('data', (c) => brok.push(c));
      req.on('end', () => {
        let body = {}; try { body = JSON.parse(Buffer.concat(brok).toString() || '{}'); } catch (e) {}
        verzoeken.push(body);
        const alles = JSON.stringify(body.messages || []);
        const tekst = /eigen website/.test(alles) ? '# Het wintermenu\n\nWij koken met de winter, rustig en ingetogen.'
          : /antwoord aan een gast/.test(alles) ? 'Dank voor uw bericht over de noten. Wij komen er vandaag bij u op terug.'
          : /Salon-post/.test(alles) ? 'Dank voor uw reactie over de schaaldieren. Wij koken op verzoek zonder.'
          : 'Dank u.';
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: tekst }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 10, completion_tokens: 10 } }));
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, verzoeken, base: 'http://127.0.0.1:' + srv.address().port }));
  });
}

test.before(async () => {
  model = await nepModelserver();
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '', RTG_AI_UIT: '',
    LOCAL_AI_URL: model.base, LOCAL_AI_MODEL: 'rtg-local', RTG_EXTERNE_AI_UIT: '1',
    ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', GOOGLE_API_KEY: '' } }));
  const roster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const man = roster.staff.find((x) => x.role === 'manager');
  manager = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).body.token;
});
test.after(() => {
  if (child) try { child.kill('SIGKILL'); } catch (e) {}
  if (model) model.srv.close();
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

const wat = (p) => JSON.stringify(p.messages || []);

test('1. de Page Updater krijgt zijn tekst van het lokale model, en zegt dat', async () => {
  const d = await api('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['website'] }, manager);
  assert.equal(d.status, 200, d.body.error || '');
  const r = await api('/api/supplier/marketing/agent', { agent: 'pagina', onderwerp: 'Het wintermenu', kern: 'Wij koken met de winter.' }, manager);
  assert.equal(r.status, 200, r.body.error || '');
  assert.equal(r.body.werkwijze, 'lokaal model', r.body.uitleg);
  assert.equal(r.body.voorstel.concept, '# Het wintermenu\n\nWij koken met de winter, rustig en ingetogen.');
  assert.equal(r.body.voorstel.status, 'wacht');
  const p = model.verzoeken.find((x) => /eigen website/.test(wat(x)));
  assert.ok(p, 'de modelserver kreeg de vraag');
  assert.equal('alleenLokaal' in p, false, 'de vlag reist niet mee');
});

test('2. Support: het lokale model herschrijft het antwoord op een echte gastchat, en ziet alleen dat bericht', async () => {
  const lid = (await api('/api/login', { tier: 'rtg', pasApp: 'rtg' })).body.token;
  const eerst = await api('/api/partner/chat/send', { supplierCode: 'KIKUNOI', dept: 'Team', text: 'Eerder bericht over parkeren.' }, lid);
  assert.equal(eerst.status, 200, eerst.body.error || '');
  const vraag = await api('/api/partner/chat/send', { supplierCode: 'KIKUNOI', dept: 'Team', text: 'Mijn zoon is allergisch voor noten. Kan de keuken daar rekening mee houden?' }, lid);
  assert.equal(vraag.status, 200, vraag.body.error || '');
  const r = await api('/api/supplier/marketing/support/antwoorden', {}, manager);
  assert.equal(r.status, 200, r.body.error || '');
  assert.ok(r.body.gemaakt >= 1);
  assert.ok(r.body.model && r.body.model.herschreven >= 1, JSON.stringify(r.body.model));
  const v = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen
    .find((x) => x.uitgang === 'gastchat' && /allergisch voor noten/.test(x.gastlijn.vraag));
  assert.equal(v.concept, 'Dank voor uw bericht over de noten. Wij komen er vandaag bij u op terug.');
  assert.equal(v.aangepast.door, 'lokaal model');
  assert.equal(v.status, 'wacht', 'het model keurt niets goed');
  const p = model.verzoeken.find((x) => /antwoord aan een gast/.test(wat(x)));
  assert.match(wat(p), /allergisch voor noten/);
  assert.doesNotMatch(wat(p), /parkeren/, 'alleen het bericht waarop geantwoord wordt, niet de geschiedenis');
});

test('3. Comment & DM (besluit van 21 december): het lokale model ziet de reactie en de eigen post, geen andere reacties', async () => {
  const zakelijk = (await api('/api/login', { tier: 'business' })).body.token;
  const post = await api('/api/supplier/salon/post', { text: 'Het wintermenu staat klaar.' }, manager);
  assert.equal(post.status, 200, JSON.stringify(post.body));
  const eerder = await api('/api/salon/reageer', { id: post.body.postId, tekst: 'Mooi seizoen, mooie kaart.' }, zakelijk);
  assert.equal(eerder.status, 200, JSON.stringify(eerder.body));
  const ander = await api('/api/salon/reageer', { id: post.body.postId, tekst: 'Is er ook een vegetarische gang?' }, zakelijk);
  assert.equal(ander.status, 200, JSON.stringify(ander.body));
  const r = await api('/api/supplier/marketing/salon/reacties', {}, manager);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.model && r.body.model.herschreven >= 1, JSON.stringify(r.body.model));
  const v = (await api('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.find((x) => x.soort === 'reactie');
  assert.equal(v.aangepast.door, 'lokaal model');
  assert.equal(v.status, 'wacht', 'het model keurt niets goed');
  const p = model.verzoeken.find((x) => /Salon-post/.test(wat(x)) && /Mooi seizoen/.test(wat(x)));
  assert.ok(p, 'het model kreeg de reactie');
  assert.match(wat(p), /De post van de zaak waaronder gereageerd werd:\\nHet wintermenu staat klaar/, 'de post gaat mee');
  assert.doesNotMatch(wat(p), /vegetarische/, 'een andere reactie gaat niet mee');
});
