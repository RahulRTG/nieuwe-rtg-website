'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const bron = fs.readFileSync(path.join(__dirname, '../public/apps/app-main/app-main-33a.js'), 'utf8');
const ontvangst = '12345678-1234-1234-1234-123456789abc';
const fout = (id = ontvangst) => ({ status: 503, data: { opslagUitkomst: 'onzeker', wisOntvangst: id } });
function fixture(antwoord = async () => ({ ok: true, herbevestigd: true })) {
  let generatie = 0;
  const calls = [], api = { live: true, token: 'synthetisch-A', sessieVersie: () => generatie,
    async call(url, body) { calls.push({ url, body: JSON.parse(JSON.stringify(body)) }); return antwoord(); } };
  const ctx = vm.createContext({ T: (k,v) => v, esc: v => v, $: () => null,
    localStorage: { setItem() { throw Error('Geen ontvangst in browseropslag'); } } });
  vm.runInContext(bron, ctx);
  const herstel = ctx.maakFluisterWisHerstel(api);
  return { api, calls, herstel, html: () => ctx.fluisterHerstelHtml(herstel.stand()), wissel: () => generatie++ };
}
function start(f) { assert.equal(f.herstel.vang(fout(), f.herstel.binding()), true); }

test('ontvangst blijft afgeschermd; geen automatische oproep', () => {
  const f = fixture(); start(f);
  assert.equal(f.calls.length, 0);
  assert.equal(f.herstel.stand().wacht, true);
  assert.doesNotMatch(JSON.stringify(f.herstel.stand()) + f.html(), new RegExp(ontvangst));
  assert.match(f.html(), /role="status" aria-live="polite"/);
  assert.match(f.html(), /type="button"/);
});
test('expliciet bevestigen herhaalt geen wisopdracht', async () => {
  const f = fixture(); start(f);
  assert.equal(await f.herstel.bevestig(), true);
  assert.deepEqual(f.calls, [{ url: '/api/fluister/vergeet', body: { wat: 'bevestig', wisOntvangst: ontvangst } }]);
  assert.equal(f.herstel.stand().melding, 'bevestigd');
  assert.equal(await f.herstel.bevestig(), false);
  assert.equal(f.calls.length, 1);
});
test('dubbel klikken en sluiten tijdens verzoek leveren geen tweede oproep', async () => {
  let klaar; const f = fixture(() => new Promise(resolve => { klaar = resolve; })); start(f);
  const lopend = f.herstel.bevestig();
  assert.equal(await f.herstel.bevestig(), false);
  f.herstel.sluit();
  assert.equal(f.herstel.stand().bezig, true);
  assert.match(f.html(), /disabled aria-busy="true"/);
  klaar({ ok: true, herbevestigd: true }); await lopend;
  assert.equal(f.calls.length, 1);
});
test('netwerkfout bewaart ontvangst voor uitsluitend expliciete herhaling', async () => {
  const f = fixture(async () => { throw Error('PRIVE-DETAIL'); }); start(f);
  await f.herstel.bevestig();
  assert.equal(f.herstel.stand().wacht, true);
  assert.equal(f.herstel.stand().melding, 'onzeker');
  assert.equal(f.calls.length, 1);
  assert.doesNotMatch(f.html(), /PRIVE-DETAIL/);
  await f.herstel.bevestig();
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].body.wisOntvangst, ontvangst);
});
test('vervallen ontvangst wordt niet automatisch vervangen of opnieuw gewist', async () => {
  const f = fixture(async () => { throw { status: 409 }; }); start(f);
  await f.herstel.bevestig();
  assert.equal(f.herstel.stand().wacht, false);
  assert.equal(f.herstel.stand().melding, 'vervallen');
  assert.equal(await f.herstel.bevestig(), false);
  f.herstel.sluit(); assert.equal(f.html(), ''); assert.equal(f.calls.length, 1);
});
for (const mode of ['token', 'generatie', 'offline']) test('sessiegrens verwerpt ontvangst: ' + mode, async () => {
  const f = fixture(), oud = f.herstel.binding(); start(f);
  if (mode === 'token') f.api.token = 'synthetisch-B';
  if (mode === 'generatie') f.wissel();
  if (mode === 'offline') f.api.live = false;
  assert.equal(await f.herstel.bevestig(), false);
  assert.equal(f.herstel.vang(fout(), oud), false);
  assert.equal(f.html(), ''); assert.equal(f.calls.length, 0);
});
test('laat oud antwoord mag nieuwe sessie niet bevestigen', async () => {
  let klaar; const f = fixture(() => new Promise(resolve => { klaar = resolve; })); start(f);
  const lopend = f.herstel.bevestig();
  f.wissel(); f.herstel.reset(); start(f);
  klaar({ ok: true, herbevestigd: true });
  assert.equal(await lopend, false);
  assert.equal(f.herstel.stand().wacht, true);
  assert.equal(f.herstel.stand().melding, '');
});
test('onvolledig succesantwoord is geen opslagbevestiging', async () => {
  const f = fixture(async () => ({ ok: true })); start(f); await f.herstel.bevestig();
  assert.equal(f.herstel.stand().wacht, true);
  assert.equal(f.herstel.stand().melding, 'onzeker');
});
test('onbruikbare of ontbrekende ontvangst biedt geen herstelactie', () => {
  const f = fixture();
  for (const e of [fout('<script>'), { status: 409 }, Error('netwerk'), { status: 503, data: { opslagUitkomst: 'afgewezen', wisOntvangst: ontvangst } }]) {
    assert.equal(f.herstel.vang(e, f.herstel.binding()), false);
  }
  assert.equal(f.html(), ''); assert.equal(f.calls.length, 0);
});
test('voltooide melding wordt bij sessiewisseling verwijderd', async () => {
  const f = fixture(); start(f); await f.herstel.bevestig(); f.wissel();
  assert.equal(f.html(), '');
});

const deel = (bestand, a, b) => { const s = fs.readFileSync(path.join(__dirname, '../public/apps/app-main', bestand), 'utf8'), i = s.indexOf(a); assert.ok(i >= 0); return s.slice(i, s.indexOf(b, i)); };
test('twee keer opgevraagd: een laat antwoord zet het gewiste niet terug', async () => {
  let weet = [{ tekst: 'SYNTHETISCH-GEHEIM' }], traag = true; const wacht = [];
  const el = { innerHTML: '', querySelectorAll: () => [] };
  const API = { live: true, token: 't', sessieVersie: () => 0, async call(u) {
    if (u === '/api/fluister/profiel') return { weetjes: weet.slice(), wisVersie: 'v', top: [], seintjes: [] };
    if (u === '/api/voorspel' && traag) { traag = false; await new Promise(r => wacht.push(r)); }
    return {}; } };
  const ctx = vm.createContext({ $: s => s === '#fluisterWrap' ? el : null, window: {}, T: (k, v) => v, esc: v => v, sparBlokHtml: () => '', bindSparBlok() {}, toast() {}, API, Date });
  vm.runInContext(bron, ctx);
  vm.runInContext(deel('app-main-33.js', 'let fluisterSyncAt', '/* ---------- de zorgvolle keten'), ctx);
  const oud = ctx.renderFluister(); while (!wacht.length) await new Promise(setImmediate);
  weet = []; await ctx.renderFluister(); assert.doesNotMatch(el.innerHTML, /SYNTHETISCH-GEHEIM/);
  wacht[0](); await oud; assert.doesNotMatch(el.innerHTML, /SYNTHETISCH-GEHEIM/);
});
test('een wissing die niet bevestigd is gaat niet als vraag naar een ander gesprek', async () => {
  for (const [status, door] of [[503, false], [409, false], [429, false], [undefined, true]]) {
    const gestuurd = [], bubbels = []; let ververst = 0;
    const API = { live: true, token: 't', sessieVersie: () => 0, async call() { throw Object.assign(Error('NIET-BEVESTIGD'), fout(), { status }); } };
    const ctx = vm.createContext({ user: { account: true, tier: 'rtg' }, rtgDirect: false, API, $: () => null, T: (k, v) => v, esc: v => v,
      chatSend: q => gestuurd.push(q), bubble: (...a) => bubbels.push(a), window: {}, localStorage: {}, renderFluister: async () => { ververst++; } });
    vm.runInContext(bron, ctx);
    vm.runInContext(deel('app-main-50.js', 'async function ask(qIn)', '/* ---------- doorlopend gesprek'), ctx);
    await ctx.ask('vergeet alles');
    assert.deepEqual([gestuurd.length, bubbels.length, ververst], door ? [1, 0, 0] : [0, 2, status === 503 ? 1 : 0], String(status));
  }
});
