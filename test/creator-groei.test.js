'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakCreator } = require('../server/kern/creator');
const { evalueer } = require('../server/kern/creator-groei-contract');
const manager = { manager: true, staffId: 'beheer-1' };
const begin = Date.parse('2026-12-11T09:00:00.000Z');
const iso = t => new Date(t).toISOString();
const idem = () => crypto.randomUUID();
function fixture() {
  let tijd = begin, saves = 0, commits = 0, storing = false;
  const s = { code: 'MAKER', caps: ['creator'] }, ander = { code: 'ANDER', caps: ['creator'] };
  const deps = { db: { capsVan: x => x.caps || [] }, crypto, klok: () => tijd,
    save: () => saves++, inBundel: () => false,
    bijeen: async (fn, opties) => { assert.equal(opties.duurzaam, true); const r = await fn(); if (storing) throw new Error('proefopslag'); commits++; return r; } };
  const kern = maakCreator(deps);
  const doelBody = () => ({ idem: idem(), titel: 'Minder revisiewerk', uitgangssituatie: 'Nu 6 uur per oplevering.',
    meeteenheid: 'uren', uitgangswaarde: 6, uitgangsbronref: 'eigen urenstaat A', uitgangsdatum: iso(begin-86400000),
    richting: 'hoogstens', streefwaarde: 4, capaciteitUren: 8 });
  const doel = async body => (await kern.zetDoel(s, body || doelBody(), manager)).ontvangst;
  const proef = async doelRef => (await kern.zetProef(s, { idem: idem(), doelId: doelRef.id, doelVersie: doelRef.versie,
    hypothese: 'Een vooraf besproken schets kan revisiewerk beperken.', aanpak: 'Eerst een schets bespreken.',
    start: iso(begin), einde: iso(begin+3600000), maxUren: 8, minimumWaarnemingen: 2,
    stopregel: 'Stop als de opdrachtgever de proef niet wil.' }, manager)).ontvangst;
  const meet = async (p, body = {}) => kern.zetWaarneming(s, { idem: idem(), proefId: p.id, waarde: 4,
    bestedeUren: 3, bronref: 'eigen urenstaat B', waargenomenOp: iso(tijd), ...body }, manager);
  return { kern, deps, s, ander, doel, proef, meet, doelBody, klok: t => { tijd=t; }, storing: v => { storing=v; },
    tellers: () => ({ saves, commits }) };
}

test('doel -> begrensde proef -> zelfverklaarde standen -> reproduceerbare vergelijking', async () => {
  const f=fixture(), d=await f.doel(), p=await f.proef(d);
  await f.meet(p, { waarde: 6, bestedeUren: 1 });
  let r=await f.kern.zetEvaluatie(f.s,{idem:idem(),proefId:p.id},manager);
  assert.ok(r.ok);
  assert.equal(f.kern.groeiOverzicht(f.s,manager).evaluaties.at(-1).uitslag,'onvoldoende_bewijs');
  f.klok(begin+3600000);
  await f.meet(p);
  r=await f.kern.zetEvaluatie(f.s,{idem:idem(),proefId:p.id},manager);
  const g=f.s.creator.groei, e=g.evaluaties.at(-1);
  assert.equal(e.uitslag,'streefwaarde_gehaald');
  assert.equal(e.verschil,-2);
  assert.equal(e.bron,'zelf_verklaard');
  assert.match(e.grens,/geen onafhankelijk bewijs, causaliteitsclaim/);
  assert.equal(e.bronnen.waarnemingen.length,2);
  const { id, versie, eigenaar, at, door, proefId, ...berekend }=e;
  assert.deepEqual(evalueer({...g,versie:e.bronVersie},g.proeven[0],begin+3600000),berekend);
  assert.ok(f.tellers().commits>=5);
});

test('doelrevisies en waarnemingscorrecties behouden bronhistorie en eerdere evaluaties', async () => {
  const f=fixture(), d=await f.doel(), p=await f.proef(d);
  await f.meet(p); f.klok(begin+3600000); const w=await f.meet(p);
  await f.kern.zetEvaluatie(f.s,{idem:idem(),proefId:p.id},manager);
  const origineel=structuredClone(f.s.creator.groei.evaluaties[0]);
  const revised=await f.kern.zetDoel(f.s,{...f.doelBody(),id:d.id,verwachteVersie:1,reden:'Nieuw doel voor volgende proef',streefwaarde:2},manager);
  assert.equal(revised.ontvangst.versie,2);
  const correctie=await f.meet(p,{id:w.ontvangst.id,verwachteVersie:1,reden:'Uur vergeten',waarde:5});
  assert.equal(correctie.ontvangst.versie,2);
  await f.kern.zetEvaluatie(f.s,{idem:idem(),proefId:p.id},manager);
  const g=f.s.creator.groei;
  assert.deepEqual(g.evaluaties[0],origineel);
  assert.equal(g.evaluaties.at(-1).streefwaarde,4,'de proef houdt doelversie 1');
  assert.equal(g.evaluaties.at(-1).uitslag,'streefwaarde_niet_gehaald');
  assert.equal(g.doelen.length,2); assert.equal(g.waarnemingen.length,3);
  assert.equal((await f.meet(p,{id:w.ontvangst.id,verwachteVersie:1,reden:'Verouderd'})).status,409);
});

test('ontbrekende basis, eindstand, steekproef of looptijd blijft onvoldoende bewijs', async () => {
  const f=fixture(), d=await f.doel({...f.doelBody(),uitgangswaarde:null,uitgangsbronref:null,uitgangsdatum:null}),p=await f.proef(d);
  await f.meet(p); f.klok(begin+3600000);
  await f.kern.zetEvaluatie(f.s,{idem:idem(),proefId:p.id},manager);
  const e=f.s.creator.groei.evaluaties[0];
  assert.equal(e.uitslag,'onvoldoende_bewijs');
  assert.deepEqual(e.redenen,['uitgangsbewijs_ontbreekt','te_weinig_waarnemingen','eindstand_ontbreekt']);
});

test('zelfde idem is eenmaal, payloadconflict weigert, herstart bewaart receipt', async () => {
  const f=fixture(), body=f.doelBody();
  const rs=await Promise.all([f.kern.zetDoel(f.s,body,manager),f.kern.zetDoel(f.s,body,manager)]);
  assert.equal(f.s.creator.groei.doelen.length,1);
  assert.deepEqual(rs[0].ontvangst,rs[1].ontvangst); assert.equal(rs[1].herhaald,true);
  assert.equal((await f.kern.zetDoel(f.s,{...body,titel:'Anders'},manager)).status,409);
  const k2=maakCreator(f.deps), herladen=JSON.parse(JSON.stringify(f.s));
  assert.equal((await k2.zetDoel(herladen,body,manager)).herhaald,true);
  assert.equal((await k2.zetDoel(f.ander,body,manager)).herhaald,false,'idem is per eigenaar');
});

test('autorisatie en vreemde IDs, ook rechtstreeks op de kern, falen gesloten', async () => {
  const f=fixture();
  assert.equal((await f.kern.zetDoel(f.s,f.doelBody(),{manager:false})).status,403);
  assert.equal(f.s.creator,undefined);
  assert.equal((await f.kern.zetDoel(f.s,{...f.doelBody(),eigenaar:'ANDER'},manager)).status,400);
  const d=await f.doel(),p=await f.proef(d);
  assert.equal((await f.kern.zetEvaluatie(f.ander,{idem:idem(),proefId:p.id},manager)).status,404);
  assert.equal((await f.kern.zetDoel(f.ander,{...f.doelBody(),id:d.id,verwachteVersie:1,reden:'gekaapt'},manager)).status,404);
  assert.equal(f.kern.exportGroei(f.s,{manager:false}).status,403);
  assert.equal(f.kern.groeiOverzicht(f.ander,manager).doelen.length,0);
});

test('geen opslagbinding of mislukte duurzame commit geeft nooit succes; retry schrijft opnieuw', async () => {
  const f=fixture(), body=f.doelBody(), k=maakCreator({...f.deps,bijeen:null});
  assert.equal((await k.zetDoel(f.s,body,manager)).status,503);
  assert.equal(f.s.creator,undefined);
  f.storing(true); assert.equal((await f.kern.zetDoel(f.s,body,manager)).status,503);
  f.storing(false); const r=await f.kern.zetDoel(f.s,body,manager);
  assert.equal(r.ok,true); assert.equal(r.herhaald,true);
  assert.equal(f.s.creator.groei.doelen.length,1); assert.equal(f.tellers().commits,1);
});

test('stoppen en urenoverschrijding kunnen geen gunstige eindconclusie opleveren', async () => {
  const f=fixture(),d=await f.doel(),p=await f.proef(d);
  await f.meet(p,{bestedeUren:9});
  const r=await f.kern.zetProef(f.s,{idem:idem(),actie:'stop',id:p.id,verwachteVersie:1,reden:'Capaciteit op'},manager);
  assert.equal(r.ontvangst.versie,2);
  f.klok(begin+3600000);
  assert.equal((await f.meet(p)).status,400);
  await f.kern.zetEvaluatie(f.s,{idem:idem(),proefId:p.id},manager);
  assert.ok(f.s.creator.groei.evaluaties[0].redenen.includes('proef_voortijdig_gestopt'));
  assert.ok(f.s.creator.groei.evaluaties[0].redenen.includes('urenlimiet_overschreden'));
});

test('onvolledige of te grote invoer, dubbele meetmomenten en toekomstige standen worden geweigerd', async () => {
  const f=fixture();
  for(const extra of [{streefwaarde:''},{capaciteitUren:-1},{richting:'meer'},{meeteenheid:'talentscore'},{uitgangswaarde:Infinity},{idem:'kort'}]) {
    assert.equal((await f.kern.zetDoel(f.s,{...f.doelBody(),...extra},manager)).status,400);
  }
  const d=await f.doel(), p=await f.proef(d);
  assert.equal((await f.meet(p,{waargenomenOp:iso(begin+1)})).status,400);
  assert.equal((await f.meet(p,{bronref:''})).status,400);
  await f.meet(p);
  assert.equal((await f.meet(p)).status,409);
  const g=f.kern.groeiOverzicht(f.s,manager); g.doelen[0].titel='onbedoelde mutatie';
  assert.notEqual(f.s.creator.groei.doelen[0].titel,g.doelen[0].titel);
});

test('export bevat eigen revisies, geen modelclaim of andermans dossier', async () => {
  const f=fixture(),d=await f.doel();
  await f.kern.zetDoel(f.ander,{...f.doelBody(),titel:'ANDERMANS GEHEIM'},manager);
  const e=f.kern.exportGroei(f.s,manager);
  assert.equal(e.eigenaar,'MAKER'); assert.equal(e.ondertekend,false);
  assert.equal(e.doelen[0].id,d.id);
  assert.ok(!JSON.stringify(e).includes('ANDERMANS GEHEIM'));
  assert.ok(!JSON.stringify(e).includes('vingerafdruk'));
});

test('vakkeuze, zelfopgegeven volgers, gepost is verklaring en AI terugval zijn eerlijk', async () => {
  const f=fixture();
  f.kern.zetProfiel(f.s,{vakken:['muziek','ontwerp']});
  f.kern.zetTarief(f.s,{soort:'ambacht',prijs:40});
  f.kern.zetPlatform(f.s,{platform:'blog',volgers:20});
  const id=f.kern.overzicht(f.s).platforms[0].id;
  assert.ok(f.kern.zetPlatform(f.s,{id,volgers:25}).ok,'bijstellen zonder opnieuw platform te kiezen');
  const i=f.kern.zetIdee(f.s,{tekst:'Eigen tentoonstelling'}).idee;
  f.kern.zetIdee(f.s,{id:i.id,status:'gepost',bronref:'eigen opgave'});
  const o=f.kern.overzicht(f.s);
  assert.equal(o.stats.bereik,25); assert.equal(o.stats.zelfOpgegevenVolgers,25); assert.equal(o.stats.gemetenBereik,null);
  assert.equal(o.ideeen[0].publicatie.providerBevestigd,false);
  assert.equal(o.ideeen[0].publicatie.bron,'zelf_verklaard');
  const hulp=await f.kern.contentHulp(f.s,'Bewijs dat ik succesvol groei',false);
  assert.equal(hulp.bron,'lokaal_sjabloon'); assert.equal(hulp.gedaan,false);
  assert.match(hulp.antwoord,/geen resultaat gemeten/);
  assert.equal(f.kern.overzicht(f.s).groei,undefined,'publieke/teamprojectie bevat geen privédoelen');
});
