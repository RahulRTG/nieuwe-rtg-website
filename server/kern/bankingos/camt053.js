/* Een bankafschrift volgens ISO 20022, camt.053 (bank to customer statement).

   De versies verschillen op details, niet op de kern: vanaf .08 staat de status in <Cd>, en
   het bedrag van een deeltransactie staat in <TxAmt> of rechtstreeks. Beide worden gelezen.
   Alleen GEBOEKTE regels tellen; wat de bank nog verwacht is geen boeking. */
'use strict';
const X = require('../../sso/saml/xml');
const { bankCenten, datumUit, bruikbaar, stop } = require('./bankbestand-vorm');
const NS = /^urn:iso:std:iso:20022:tech:xsd:camt\.053\.001\.(\d{2})$/;

function lees(tekst) {
  let wortel; try { wortel = X.lees(tekst.replace(/^\ufeff/, '')); } catch (e) { throw stop('Dit XML-bestand is niet leesbaar: ' + e.message); }
  const ns = wortel.ns, v = NS.exec(ns || '');
  if (!v || wortel.naam !== 'Document') throw stop('Dit is geen camt.053-bestand. Andere berichtsoorten worden niet gelezen.');
  const pad = (el, ...namen) => namen.reduce((x, n) => x && X.kind(x, ns, n), el);
  const waarde = (el, ...namen) => { const x = pad(el, ...namen); return x ? X.tekstVan(x).trim() : ''; };
  const bedrag = el => {
    if (!el) return null;
    return { centen: bankCenten(X.tekstVan(el).trim()), valuta: X.attr(el, 'Ccy') || '' };
  };
  const richting = el => {
    const r = waarde(el, 'CdtDbtInd'); if (r !== 'CRDT' && r !== 'DBIT') throw stop('Een bedrag heeft geen richting (CdtDbtInd).');
    return r === 'CRDT' ? 1 : -1;
  };
  const datum = el => el ? datumUit(waarde(el, 'Dt') || waarde(el, 'DtTm')) : null;
  const referentie = tx => tx ? ['EndToEndId', 'InstrId', 'TxId', 'AcctSvcrRef'].map(n => waarde(tx, 'Refs', n)).find(bruikbaar) || '' : '';

  function boeking(n) {
    const totaal = bedrag(X.kind(n, ns, 'Amt')); if (!totaal) throw stop('Een boeking heeft geen bedrag.');
    const teken = richting(n), dag = datum(X.kind(n, ns, 'BookgDt')) || datum(X.kind(n, ns, 'ValDt'));
    const eigen = ['NtryRef', 'AcctSvcrRef'].map(k => waarde(n, k)).find(bruikbaar) || '';
    const omgekeerd = waarde(n, 'RvslInd') === 'true';
    const delen = X.kinderen(n, ns, 'NtryDtls').flatMap(d => X.kinderen(d, ns, 'TxDtls'));
    const regel = (ref, c, tx) => ({ ref, centen: c, valuta: totaal.valuta, datum: dag, ...(omgekeerd || (tx && X.kind(tx, ns, 'RtrInf')) ? { soort: 'terugbetaling' } : {}) });
    if (delen.length > 1) {
      /* Een verzamelboeking valt alleen uiteen als de delen samen precies het geheel zijn. */
      const los = delen.map(tx => ({ tx, b: bedrag(pad(tx, 'AmtDtls', 'TxAmt', 'Amt') || X.kind(tx, ns, 'Amt')), r: X.kind(tx, ns, 'CdtDbtInd') ? richting(tx) : teken }));
      if (los.every(x => x.b && x.b.valuta === totaal.valuta) && los.reduce((s, x) => s + x.r * x.b.centen, 0) === teken * totaal.centen)
        return los.map(x => regel(referentie(x.tx), x.r * x.b.centen, x.tx));
      return [regel(eigen, teken * totaal.centen, null)];
    }
    return [regel(referentie(delen[0]) || eigen, teken * totaal.centen, delen[0])];
  }

  const berichten = X.kinderen(wortel, ns, 'BkToCstmrStmt').flatMap(b => X.kinderen(b, ns, 'Stmt'));
  return { vorm: 'camt.053.001.' + v[1], afschriften: berichten.map(s => {
    const saldo = (...codes) => {
      const b = X.kinderen(s, ns, 'Bal').find(x => codes.includes(waarde(x, 'Tp', 'CdOrPrtry', 'Cd'))); if (!b) return null;
      const a = bedrag(X.kind(b, ns, 'Amt')); return a && { centen: richting(b) * a.centen, valuta: a.valuta, datum: datum(X.kind(b, ns, 'Dt')) };
    };
    const geboekt = [], rest = [];
    for (const n of X.kinderen(s, ns, 'Ntry')) {
      const st = X.kind(n, ns, 'Sts'), code = st ? waarde(st, 'Cd') || X.tekstVan(st).trim() : '';
      (code === 'BOOK' ? geboekt : rest).push(n);
    }
    return { id: waarde(s, 'Id'), rekening: waarde(s, 'Acct', 'Id', 'IBAN') || waarde(s, 'Acct', 'Id', 'Othr', 'Id'),
      begin: saldo('OPBD') || saldo('PRCD'), eind: saldo('CLBD'), rijen: geboekt.flatMap(boeking), nietGeboekt: rest.length };
  }) };
}
module.exports = { lees };
