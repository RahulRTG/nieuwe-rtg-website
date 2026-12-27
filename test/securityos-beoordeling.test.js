'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { beoordeel } = require('../server/kern/securityos/beoordeling');
const eisen = require('../server/kern/securityos/eisen');
const context = { nu:Date.parse('2026-12-16T12:00:00.000Z'), commit:'a'.repeat(40),
  artifactSha256:'b'.repeat(64), scopeSha256:'c'.repeat(64), omgeving:'testwereld' };
function fixture() {
  return { formaat:'rtg-securityos-rs5-v1', beleid:eisen.versie, ...context,
    eisen:eisen.ids.map(id => ({ id, versie:eisen.versie, status:'bewezen', omgeving:'testwereld',
      scopeSha256:context.scopeSha256, commit:context.commit, artifactSha256:context.artifactSha256,
      gemetenOp:'2026-12-15T12:00:00.000Z', beoordeeldOp:'2026-12-15T13:00:00.000Z', geldigTot:'2026-12-17T12:00:00.000Z',
      eigenaar:'fictieve-uitvoerder', beoordelaar:'fictieve-beoordelaar', conclusie:'Uitsluitend synthetische logica-test',
      geldigheidsregel:'Fictieve daggeldigheid', bronsoort:'test', simulatie:true,
      bewijs:{ bestand:'fictief.json', sha256:'d'.repeat(64) },
      meetresultaat:{ tests:1, geslaagd:1, gefaald:0, overgeslagen:0, geannuleerd:0, todo:0,
        ingebruiknameMs:0, nuMs:31536000000, beginMs:0, gemetenMs:31536000000,
        uitvalMs:0, onbekendMs:0, resolutieMs:1, goedgekeurdeResolutieMs:1, onafhankelijkeMeetketen:true,
        duurMs:0, onzekerheidMs:0, bronAanwezig:true, effectGecontroleerd:true,
        bevestigd:[{ id:'fictief', effectSha256:'a'.repeat(64) }],
        hersteld:[{ id:'fictief', effectSha256:'a'.repeat(64) }], onafhankelijkeReferentie:true },
      certificaat:{ status:'geldig', editie:'fictieve-editie', instelling:'fictieve-instelling', referentie:'fictief',
        bevoegdheidBron:'synthetische-controle', verificatiemethode:'onafhankelijke-controle',
        geverifieerdOp:'2026-12-15T12:00:00.000Z', vervaltOp:'2026-12-17T12:00:00.000Z',
        toezichtUiterlijk:'2026-12-17T12:00:00.000Z', scopeSha256:context.scopeSha256, openBlokkades:0 },
      tier4:{ risicobestuur:'aangetoond', risicobeheer:'aangetoond', verantwoordelijke:'fictief', besluitreferentie:'fictief',
        profielen:Object.fromEntries(['Govern', 'Identify', 'Protect', 'Detect', 'Respond', 'Recover'].map(f =>
          [f, { actueel:'fictief', doel:'fictief', openVerschillen:0 }])) }
    })) };
}
test('T27/T53 deel: volledig synthetisch dossier valideert de vorm maar verleent nooit productie', () => {
  const r = beoordeel(fixture(), context);
  assert.equal(r.dossierCompleet, true, JSON.stringify(r.blokkades));
  assert.equal(r.productievrijgave, false);
  assert.equal(beoordeel(fixture(), { ...context, omgeving:'productie' }).dossierCompleet, false);
});
test('T51 deel: elke verplichte eis ontbreekt afzonderlijk; geen lager niveau vervangt haar', () => {
  for (const id of eisen.ids) {
    const f = fixture(); f.eisen = f.eisen.filter(r => r.id !== id);
    const r = beoordeel(f, context);
    assert.equal(r.besluiten.rs5.status, 'geblokkeerd', id);
    assert.ok(r.blokkades.some(b => b.id === id && b.reden === 'bewijs-ontbreekt'));
  }
});
test('T23 deel: bestuursbesluit ontbreekt terwijl technische uitslag zichtbaar blijft', () => {
  const f = fixture(); f.eisen = f.eisen.filter(r => r.id !== 'A1');
  const r = beoordeel(f, context);
  assert.equal(r.besluiten.technisch.status, 'akkoord');
  assert.equal(r.besluiten.tier4.status, 'geblokkeerd');
});
test('T26/T51 deel: verlopen, dubbele, verkeerde, uitgesloten en zelfbeoordeelde eisen blokkeren', () => {
  for (const wijzig of [f => f.eisen.push(f.eisen[0]), f => f.eisen.push({ id:'VREEMD' }),
    f => f.eisen[0].geldigTot = '2026-12-16T12:00:00.000Z', f => f.eisen[0].beoordeeldOp = 'ongeldig',
    f => f.eisen[0].scopeSha256 = 'f'.repeat(64), f => f.eisen[0].status = 'niet van toepassing',
    f => f.eisen[0].beoordelaar = f.eisen[0].eigenaar, f => f.commit = 'e'.repeat(40),
    f => f.artifactSha256 = 'f'.repeat(64), f => f.scopeSha256 = '']) {
    const f = fixture(); wijzig(f);
    assert.equal(beoordeel(f, context).dossierCompleet, false);
  }
});
test('T19/T42 deel: overgeslagen test of ingetrokken certificaat blijft blokkeren', () => {
  for (const wijzig of [f => f.eisen.find(r => r.id === 'T20').meetresultaat.overgeslagen = 1,
    f => f.eisen.find(r => r.id === 'M01').meetresultaat.uitvalMs = 900000,
    f => f.eisen.find(r => r.id === 'M04').meetresultaat.effectGecontroleerd = false,
    f => f.eisen.find(r => r.id === 'M05').meetresultaat.hersteld = [],
    f => f.eisen.find(r => r.id === 'M01').meetresultaat = null,
    f => f.eisen.find(r => r.id === 'M05').meetresultaat = null,
    f => f.eisen.find(r => r.id === 'ISO27701').certificaat.status = 'ingetrokken']) {
    const f = fixture(); wijzig(f);
    assert.equal(beoordeel(f, context).dossierCompleet, false);
  }
});
test('ongeldige invoer en onbereikbare bewijsbron leveren geen positief dossier', () => {
  for (const f of [null, {}, { eisen:[] }, { eisen:[null] }]) assert.equal(beoordeel(f, context).dossierCompleet, false);
  assert.equal(beoordeel(fixture(), { ...context, nu:NaN }).dossierCompleet, false);
});
