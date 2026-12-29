/* Afzonderlijk proces met de echte opslagmotor en kaartmodule. Pay is een
   gecontroleerde grens met een apart duurzaam proefbewijs, geen bankkoppeling. */
'use strict';
const crypto = require('node:crypto'), d = require('../../server/db');
const mode = process.argv[2], tarief = Number(process.argv[3] || 250);
d.load();
const contract = { mobKaartjes: 'lijst', mobKaartAankopen: 'kaart', koopProefPay: 'kaart' };
const toestand = () => d.bewerkCollectie(contract, s => JSON.parse(JSON.stringify(s)));
let boekPogingen = 0, meldingen = 0;
const afwezig = () => ({ status: 404, code: 'PAY_BOEKING_ONBEKEND', onbekend: true, error: 'Afwezig.' });
const ctx = { ...d, crypto, opslag: require('../../server/kern/mobiliteit/opslag')(d),
  id: () => { throw Error('Deze proef vereist een herhaalsleutel'); },
  schoon: (v, n) => String(v || '').slice(0, n), codenaamVan: key => 'code-' + key,
  nu: () => new Date().toISOString(), haversine: () => 1000, ovPrijsVan: () => tarief,
  findSupplier: () => ({ code: 'OV-A', type: 'ov', name: 'Vervoerder A', lijnen: [{
    id: 'lijn-1', naam: 'Lijn 1', soort: 'bus', haltes: ['a', 'b', 'c'].map(id => ({ id, naam: id })) }] }),
  modAan: () => ({ aan: true }), magVerkopen: () => ({ mag: true, overeenkomst: { id: 'contract-1' } }),
  notify: () => meldingen++, kaartBeeld: k => k,
  pay: {
    saldoVan: () => 100000, laadOp: async () => { throw Error('Geen bankopdracht verwacht'); },
    async boekBekend(b) {
      const rij = toestand().koopProefPay[b.economischeSleutel];
      return rij ? { ok: true, boeking: rij } : afwezig();
    },
    async boekAsync(b) {
      boekPogingen++;
      if (mode === 'crash-voor-pay') process.kill(process.pid, 'SIGKILL');
      const rij = await d.bewerkCollectie({ koopProefPay: 'kaart' }, s => {
        const al = s.koopProefPay[b.economischeSleutel];
        if (al) return al;
        return s.koopProefPay[b.economischeSleutel] = { id: 'betaalbewijs-1', at: 1798362312123,
          ...Object.fromEntries(['van', 'naar', 'centen', 'soort', 'ref'].map(v => [v, b[v]])) };
      }, { duurzaam: true });
      if (mode === 'crash-na-pay') process.kill(process.pid, 'SIGKILL');
      if (mode === 'weiger-uitgifte') {
        if (process.env.RTG_STORE === 'json') {
          const fs = require('node:fs'), rename = fs.renameSync, bestand = require('../../server/db/opslag').DB_FILE;
          fs.renameSync = function (van, naar) {
            if (naar === bestand) throw Error('Proef: fysieke uitgiftewrite geweigerd');
            return rename.apply(this, arguments);
          };
        } else require('../../server/lib/verraadfase').zetVerkeerAan();
      }
      return { ok: true, boeking: rij };
    }
  }
};
async function main() {
  const r = mode === 'lees' ? null : await require('../../server/kern/mobiliteit/kaartje')(ctx).kaartKoop(
    { key: 'reiziger-a', tier: 'rtg' },
    { vervoerder: 'OV-A', lijnId: 'lijn-1', product: 'enkel', van: 'a', naar: mode === 'ander-traject' ? 'c' : 'b', idem: 'herstel-1' },
    { vanaf: '2099-01-03T10:00:00.000Z' });
  console.log(JSON.stringify({ r, staat: await toestand(), boekPogingen, meldingen }));
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
