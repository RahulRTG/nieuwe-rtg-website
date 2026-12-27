/* EEN WERKRUIMTE DIE KAN BETALEN VAN DE REKENING VAN HAAR ENTITEIT, langs de echte
   deuren opgebouwd. Voor de toetsen over wat er met dat geld gebeurt als de
   eigenaar van de entiteit weggaat.

   Eva is het lid van de fixture: directie, en eigenaar van de entiteit (`v.token`
   is haar RTG-account). Dan is ook directie en heeft een eigen account; hij keurt
   goed en betaalt. Fin dient de uitgaven in. Op de rekening van de entiteit staat
   400 euro. */
'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./ondernemen'), verkoper = require('./ondernemen-verkoper'), bank = require('./ondernemen-bank');

const kort = (r) => r.status + ' ' + JSON.stringify(r.body).slice(0, 300);

async function wereld(omgeving) {
  const f = await fixture(omgeving);
  try {
    const v = await verkoper(f), geld = await bank(f, v);
    const w = { f, v, eva: f.eigenaar, E: v.entiteit, iban: geld.rekening.iban, prive: geld.prive.iban,
      W: f.eigenaar.context.werkruimte, ontvangst: geld.ontvangst };
    w.goed = async (pad, body, token) => { const r = await f.api(pad, body, token); assert.equal(r.status, 200, pad + ' ' + kort(r)); return r.body; };
    w.account = async (naam) => w.goed('/api/auth/register', { name: naam, email: 'ent-' + crypto.randomUUID() + '@example.test',
      password: 'Test-werkgever-123!', phone: '0612345679', geboortedatum: '1986-01-01', tier: 'rtg', pasApp: 'rtg' });
    w.dan = await f.lid('Dan', ['directie']); w.fin = await f.lid('Fin', ['financieel']);
    w.danToken = (await w.account('Dan')).token;
    await w.goed('/api/bedrijf/lid/koppel', w.dan.context, w.danToken);
    await geld.ontvangst(40000);
    w.saldo = async (entiteit = w.E, token = v.token) => (await w.goed('/api/concern/rekening', { entiteit }, token)).rekening.saldoCenten;
    w.kies = (wijze, wie) => f.api('/api/bedrijf/werkruimte/betaalwijze', { ...wie, wijze });
    w.lijst = (wie) => w.goed('/api/bedrijf/uitgaven', { ...wie });
    w.stand = async (wie) => (await w.lijst(wie)).betaalwijze;
    /* Een uitgave van Fin die Dan heeft goedgekeurd: rond, en klaar om te betalen. */
    w.uitgave = async (bedrag, naar = 'NL91ABNA0417164300') => {
      const id = (await w.goed('/api/bedrijf/uitgave/maak', { ...w.fin.context, omschrijving: 'Drukwerk ' + bedrag, begunstigde: 'Drukkerij BV', bedrag, iban: naar })).uitgave.id;
      await w.goed('/api/bedrijf/keur', { ...w.dan.context, soort: 'uitgave', id, recht: 'geld.goedkeuren' });
      return id;
    };
    w.betaal = (id) => f.api('/api/bedrijf/uitgave/betaal', { ...w.dan.context, id });
    w.noteer = (id, kenmerk) => f.api('/api/bedrijf/uitgave/betaald', { ...w.dan.context, id, kenmerk });
    w.vertrekt = (lid) => w.goed('/api/bedrijf/lid/uit-dienst', { ...f.beheer, lidId: lid.id, reden: 'Vertrokken' });
    w.los = (token, body) => f.api('/api/concern/entiteit/werkruimte/los', { entiteit: w.E, werkruimte: w.W, ...body }, token);
    /* Een stand die alleen na een storing bestaat: de server stopt, `doe` past de
       opgeslagen uitgaven aan, en de server start weer. Vraagt om RTG_STORE 'json'. */
    w.storing = async (doe) => {
      const data = JSON.parse(await f.opslag());
      doe(data.werkruimtes[w.W].uitgaven);
      f.zetOpslag(JSON.stringify(data));
      await f.herstart();
    };
    return w;
  } catch (e) { await f.sluit(); throw e; }
}

module.exports = { wereld, kort };
