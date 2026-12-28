/* De drie rekendoelen voor kerndoel 23, 30 en 31: wiskundetaal, schriftelijk
   rekenen en de rekenmachine (kern/leerstof-data/rekenen-aanpak.js).

   De antwoorden worden hier uit de VRAAG nagerekend en niet uit de generator:
   een rekenfout in lesmateriaal leert een kind iets verkeerds.
   Draai los: node --test test/rekenaanpak.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop } = require('./helper');
const { opgave } = require('../server/kern/leerstof-gen');
const { DOELEN } = require('../server/kern/leerstof');
const { keur, taallast } = require('../server/kern/toetsbouw');

const TAAL = 'rekenen.g6.wiskundetaal', SCHRIFT = 'rekenen.g7.schriftelijk-rekenen', MACHINE = 'rekenen.g7.rekenmachine';
const DRIE = [[TAAL, 'PO Kerndoel 23'], [SCHRIFT, 'PO Kerndoel 30'], [MACHINE, 'PO Kerndoel 31']];
const doe = (a, op, b) => op === '+' ? a + b : op === '-' ? a - b : op === 'x' ? a * b : a / b;
const tiental = (n) => String(Math.floor(n / 10) % 10);

/* [vorm, patroon, antwoord]: de volgorde is die van `vormen` bij het leerdoel. */
const NAREKENEN = {
  [TAAL]: [
    [0, /^Wat is (?:de|het) (som|verschil|product|quotiënt) van (\d+) en (\d+)\?$/, m => String(doe(+m[2], { som: '+', verschil: '-', product: 'x', quotiënt: ':' }[m[1]], +m[3]))],
    [1, /^Welk teken hoort er tussen (\d+) en (\d+)\?$/, m => +m[1] < +m[2] ? '<' : +m[1] > +m[2] ? '>' : '='],
    [2, /^Welk getal is de (teller|noemer) van (\d+)\/(\d+)\?$/, m => m[1] === 'teller' ? m[2] : m[3]],
    [3, /^Welke som hoort hierbij: (\d+) knikkers eerlijk verdelen over (\d+) /, m => m[1] + ' : ' + m[2]],
    [3, /^Welke som hoort hierbij: (\d+) dozen vullen met in elke doos (\d+) /, m => m[2] + ' x ' + m[1]],
    [3, /^Welke som hoort hierbij: (\d+) stickers hebben en er (\d+) weggeven/, m => m[1] + ' - ' + m[2]],
    [3, /^Welke som hoort hierbij: (\d+) mensen in de bus en er stappen er nog (\d+) in/, m => m[1] + ' + ' + m[2]]],
  [SCHRIFT]: [
    [0, /^Reken onder elkaar uit: (\d+) \+ (\d+) =$/, m => String(+m[1] + +m[2])],
    [1, /^Reken onder elkaar uit: (\d+) - (\d+) =$/, m => String(m[1] - m[2])],
    [2, /^Reken onder elkaar uit: (\d+) x (\d+) =$/, m => String(m[1] * m[2])],
    [3, /^Reken uit met een staartdeling: (\d+) : (\d+) =$/, m => String(m[1] / m[2])],
    [0, /^Je rekent (\d+) \+ (\d+) onder elkaar uit\. Welk cijfer komt er bij de tientallen/, m => tiental(+m[1] + +m[2])],
    [1, /^Je rekent (\d+) - (\d+) onder elkaar uit\. Welk cijfer komt er bij de tientallen/, m => tiental(m[1] - m[2])],
    [2, /^Je rekent (\d+) x (\d)(\d) onder elkaar uit, met in de eerste rij \3 x \1\./, m => String(m[1] * m[2] * 10)],
    [3, /^Je rekent (\d+) : (\d+) uit met een staartdeling\. Welk cijfer/, m => String(m[1] / m[2])[0]]],
  [MACHINE]: [
    [0, /kan kloppen bij (\d+) x (\d+)\?$/, m => String(m[1] * m[2])],
    [1, /^Hoeveel busjes voor (\d) kinderen zijn er nodig bij (\d+) .* ([\d.]+) toont\?$/, m => { assert.equal(m[2] / m[1], +m[3]); return String(Math.ceil(m[2] / m[1])); }],
    [1, /^Hoeveel volle dozen van (\d) krijg je uit (\d+) .* ([\d.]+) toont\?$/, m => { assert.equal(m[2] / m[1], +m[3]); return String(Math.floor(m[2] / m[1])); }],
    [2, /^Hoeveel geld is het als de rekenmachine (\d+)\.(\d) toont\?$/, m => m[1] + ' euro en ' + m[2] + '0 cent'],
    [3, /^De rekenmachine geeft (\d+) x (\d+) = (\d+)\./, m => { assert.equal(m[1] * m[2], +m[3]); return m[3] + ' : ' + m[2]; }]]
};

test('elk antwoord klopt als je het uit de vraag narekent, en elke vorm komt langs', () => {
  for (const [id] of DRIE) {
    const gezien = new Set();
    for (let i = 0; i < 1500; i++) {
      const o = opgave(DOELEN[id].gen, i);
      const ix = NAREKENEN[id].findIndex(r => r[1].test(o.v));
      assert.ok(ix >= 0, 'onbekende vraag: ' + o.v);
      const [vorm, patroon, reken] = NAREKENEN[id][ix];
      assert.equal(o.a, reken(o.v.match(patroon)), o.v);
      assert.equal(vorm, i % 4, 'de volgorde is die van `vormen`: ' + o.v);
      gezien.add(ix);
      if (o.opties) assert.equal(new Set(o.opties).size, o.opties.length, 'geen dubbele keuzes: ' + JSON.stringify(o));
      assert.deepEqual(taallast(o.v, 'rekenen'), [], 'de vraag meet rekenen en geen lezen: ' + o.v);
    }
    assert.equal(gezien.size, NAREKENEN[id].length, id + ' laat een soort vraag weg');
    assert.equal(DOELEN[id].vormen.length, 4);
    assert.ok(opgave(DOELEN[id].gen).v, 'ook zonder volgnummer komt er een opgave');
  }
});

test('schriftelijk rekenen vraagt altijd om onthouden of lenen', () => {
  for (let i = 0; i < 400; i++) {
    const [, a, b] = opgave(DOELEN[SCHRIFT].gen, i % 2).v.match(/(\d+) [+-] (\d+)/).map(Number);
    assert.ok(i % 2 ? a % 10 < b % 10 && a > b : a % 10 + b % 10 >= 10, a + ' en ' + b);
  }
});

test('de voorbeelden in de les kloppen', () => {
  const tekst = DRIE.map(([id]) => [DOELEN[id].les].concat(DOELEN[id].uitleg.map(u => u.tekst)).join(' ')).join(' ');
  const sommen = [...tekst.matchAll(/(\d+(?: [+\-x] \d+)+) = (\d+)/g)];
  assert.ok(sommen.length >= 10, 'gevonden: ' + sommen.length);
  for (const [heel, links, rechts] of sommen) {
    const d = links.split(' '); let uit = +d[0];
    for (let i = 1; i < d.length; i += 2) uit = doe(uit, d[i], +d[i + 1]);
    assert.equal(uit, +rechts, heel);
  }
  assert.equal(936 / 4, 234); assert.equal(238 + 680, 34 * 27); assert.equal(478 + 356, 834); assert.equal(523 - 178, 345);
});

test('de keuring zegt welk deel buiten een te korte toets valt', () => {
  const d = DOELEN[SCHRIFT], dekking = (n) => keur([d], n, {}, {}).opmerkingen.filter(x => x.soort === 'dekking').map(x => x.wat);
  assert.match(dekking(3).join(), /buiten deze toets: delen\./);
  assert.deepEqual(dekking(4), []);
});

test('van kerndoel 23, 30 en 31 naar les, oefening, toets, cijfer en leerbewijs', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-aanpak-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const goed = async (pad, body, tok) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) });
    const uit = await r.json().catch(() => ({})); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit)); return uit;
  };
  // het kind rekent echt: het antwoord komt uit de vraag
  const reken = (vraag) => { for (const id of Object.keys(NAREKENEN)) for (const [, p, f] of NAREKENEN[id]) { const m = vraag.match(p); if (m) return f(m); } throw new Error(vraag); };
  try {
    const s = await goed('/api/foundation/school/school/maak', { naam: 'Rekenschool', plaats: 'Breda' });
    const of = (await goed('/api/office/login', { code: 'RTG-OFFICE' })).token;
    await goed('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, of);
    const p = await goed('/api/foundation/school/personeel/aanmeld', { schoolCode: s.schoolCode, naam: 'Juf Noor', rol: 'leraar' });
    await goed('/api/foundation/school/personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: p.personeelId, akkoord: true });
    const g = await goed('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Sem', naam: 'Ouder', pin: '1234' });
    const kindP = (await goed('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Sem', rol: 'kind', groep: 'kind', geboortedatum: '2016-05-05' })).profiel;
    const token = (await goed('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kindP.id })).token;

    for (const [id, code] of DRIE) {
      const groep = DOELEN[id].groep;
      const klas = await goed('/api/foundation/school/leraar/klas/maak', { schoolCode: s.schoolCode, personeelToken: p.personeelToken, naam: 'Groep ' + groep + ' ' + id, trap: 'po', fase: 'po-g' + groep });
      const wie = { klasCode: klas.code, personeelToken: p.personeelToken }, ik = { code: g.code, token, klasCode: klas.code };
      const kl = (pad, body) => goed('/api/foundation/school' + pad, Object.assign({}, body, wie));
      const stand = async () => { const e = (await kl('/leerplan/officieel', { uitgave: 'nl-po-rekenen@slo-2026.7' })).eisen.find(x => x.code === code); return [e.stand, (e.doelen.find(d => d.id === id) || {}).mist]; };
      await goed('/api/foundation/school/koppel', ik);
      assert.deepEqual(await stand(), ['les-ontbreekt', ['les', 'oefening', 'toets']]);

      await kl('/module/maak', { titel: DOELEN[id].naam, zichtbaar: true, stukken: [{ soort: 'doel', ref: id, titel: DOELEN[id].naam }] });
      const les = (await goed('/api/foundation/school/module/mijn', ik)).modules[0].stukken[0];
      assert.equal(les.tekst, DOELEN[id].les); assert.equal(les.uitleg.length, 4, 'het kind krijgt de les met vier uitlegvormen');
      assert.deepEqual(await stand(), ['toets-ontbreekt', ['oefening', 'toets']]);

      await kl('/huiswerk/maak', { titel: 'Oefenen', vak: 'rekenen', doel: id });
      await kl('/opdracht/maak', { titel: 'Laat je werk zien', uitleg: 'Schrijf op hoe je het deed.', doel: id });
      assert.deepEqual(await stand(), ['toets-ontbreekt', ['toets']]);

      const t = (await kl('/toets/maak', { soort: 'so', doelen: [id] })).toets;
      assert.equal(t.vragen, 4, 'zonder eigen keuze komt elke vorm een keer langs');
      assert.deepEqual(await stand(), ['aangeboden', []]);
      let r = await goed('/api/foundation/school/toets/start', Object.assign({ toetsId: t.id }, ik));
      const vormen = [];
      while (r.vraag) { vormen.push(NAREKENEN[id].find(x => x[1].test(r.vraag))[0]);
        r = await goed('/api/foundation/school/toets/antwoord', Object.assign({ toetsId: t.id, antwoord: reken(r.vraag) }, ik)); }
      assert.deepEqual(vormen, [0, 1, 2, 3]);
      const c = (await kl('/toets/cijfer', { toetsId: t.id, leerling: g.code + ':' + kindP.id, cijfer: 8 })).cijfer;
      assert.deepEqual(c.grondslag.ook, [{ uitgave: 'nl-po-rekenen@slo-2026.7', eisen: [code] }]); assert.equal(c.grondslag.koppeling, 'voorstel');
      assert.ok(JSON.stringify(await goed('/api/rtf/leerling/bewijs', { code: g.code, token, doel: id }, token)).includes(code), 'het leerbewijs noemt ' + code);
    }
  } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});
