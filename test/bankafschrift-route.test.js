/* Het kantoor legt een camt.053 naast de betaalopdrachten (/api/office/bank/opdrachten/afschrift). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
function wereld() {
  const routes = {}, audit = [], regels = [];
  const app = { post: (p, ...h) => { routes[p] = h; } };
  const op = require('../server/kern/betaalopdracht')({ d: () => regels.d || (regels.d = {}), save() {}, crypto: require('crypto'), nu: () => Date.parse('2026-12-10'), railInzenden: async () => ({}) });
  const officeAuth = () => {};
  require('../server/routes/kantoren/bank-bevoegd')({ app, officeAuth, boardroomAuth() {}, veilig: (res, fn) => res.klaar(fn()),
    afdelingen: { audit: (wie, t) => audit.push(t) }, sseToOffice() {}, naam: () => 'Proef', zwaar: {}, boardroomUser() {},
    kern: { bank: { bankOpdrachtenAfschrift: (r, p) => op.vergelijkAfschrift(r, p) } } });
  const h = routes['/api/office/bank/opdrachten/afschrift'];
  return { op, audit, officeAuth, h, roep: body => { let uit; h.at(-1)({ body }, { klaar: x => { uit = x; } }); return uit; } };
}
const camt = (ref, eur) => '<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><Id>1</Id>' +
  '<Acct><Id><IBAN>NL91ABNA0417164300</IBAN></Id></Acct>' +
  ['OPBD', 'CLBD'].map((c, i) => '<Bal><Tp><CdOrPrtry><Cd>' + c + '</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">' + (i ? (100 - eur).toFixed(2) : '100.00') + '</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-12-10</Dt></Dt></Bal>').join('') +
  '<Ntry><Amt Ccy="EUR">' + eur.toFixed(2) + '</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-12-10</Dt></BookgDt><NtryDtls><TxDtls><Refs><EndToEndId>' + ref + '</EndToEndId></Refs></TxDtls></NtryDtls></Ntry></Stmt></BkToCstmrStmt></Document>';
const bestand = x => ({ naam: 'dec.xml', data: Buffer.from(x).toString('base64') });

test('een echt camt.053-bestand naast de rij: de regel van de bank wijst de open opdracht aan, en niets verandert', () => {
  const w = wereld(), o = w.op.maak({ soort: 'pay-uit', centen: 1250, bron: 'partner:Z', bestemming: 'NL91ABNA0417164300', ledgerRef: 'PB1' });
  const r = w.roep({ maand: '2026-12', bestand: bestand(camt('PB1', 12.5)) });
  assert.equal(r.error, undefined, r.error);
  assert.deepEqual(r.sluitbaar.map(x => [x.id, x.centen]), [[o.id, 1250]]);
  assert.equal(w.op.vind(o.id).status, 'GEBOEKT');
  assert.match(w.audit[0], new RegExp(r.bestand.sha256.slice(0, 16)));
  assert.equal(w.h[0], w.officeAuth, 'alleen het kantoor');
});
test('zonder maand, met een kapot bestand of een afschrift dat niet sluit komt er een weigering en geen vergelijking', () => {
  const w = wereld();
  assert.equal(w.roep({ maand: '2026-13' }).status, 400);
  assert.equal(w.roep({ maand: '2026-12' }).status, 400);
  assert.match(w.roep({ maand: '2026-12', bestand: bestand(camt('X', 5).replace('>95.00<', '>90.00<')) }).error, /sluit niet/);
  assert.equal(w.audit.length, 0);
});
