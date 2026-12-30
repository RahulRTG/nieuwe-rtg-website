/* Een bankafschrift als SWIFT MT940: het oudere formaat dat banken nog breed uitgeven.

   De referentie van de opdrachtgever staat bij SEPA in het vrije veld :86:, in de Nederlandse
   schrijfwijze (/EREF/...) of de Duitse (EREF+...). Pas daarna telt die in regel :61:. */
'use strict';
const { bankCenten, datumUit, bruikbaar, stop } = require('./bankbestand-vorm');

const dag = s => datumUit('20' + s.slice(0, 2) + '-' + s.slice(2, 4) + '-' + s.slice(4, 6));
/* :61: draagt een valutadatum met jaar en een boekdatum zonder. Rond de jaarwisseling kan de
   boekdatum in het andere jaar vallen; dan is het jaar dat het dichtst bij ligt het juiste. */
function boekdag(valuta, mmdd) {
  const v = dag(valuta); if (!mmdd) return v;
  const jaar = Number(v.slice(0, 4)), rest = '-' + mmdd.slice(0, 2) + '-' + mmdd.slice(2);
  const kan = [jaar - 1, jaar, jaar + 1].map(j => j + rest).filter(d => !Number.isNaN(Date.parse(d)));
  if (!kan.length) throw stop('Een boekdatum is niet geldig: ' + mmdd);
  return datumUit(kan.sort((a, b) => Math.abs(Date.parse(a) - Date.parse(v)) - Math.abs(Date.parse(b) - Date.parse(v)))[0]);
}
function saldo(s) {
  const m = /^([CD])(\d{6})([A-Z]{3})([\d,]+)$/.exec(s.trim()); if (!m) throw stop('Een saldo is niet leesbaar: ' + s.slice(0, 40));
  return { centen: (m[1] === 'C' ? 1 : -1) * bankCenten(m[4]), valuta: m[3], datum: dag(m[2]) };
}
function eref(vrij) {
  const plat = vrij.replace(/\n(?:\?\d{2})?/g, '').replace(/\?\d{2}/g, '');
  const nl = /\/EREF\/(.{1,80}?)(?=\/[A-Z]{3,5}\d?\/|\/?$)/.exec(plat); if (nl) return nl[1].trim();
  const de = /EREF\+(.{1,80}?)(?=(?:KREF|MREF|CRED|DEBT|SVWZ|ABWA|ABWE|BREF|IBAN|BIC)\+|$)/.exec(plat); return de ? de[1].trim() : '';
}
function velden(tekst) {
  const uit = [];
  for (const r of tekst.split('\n')) {
    const m = /^:(\d{2}[A-Z]?):(.*)$/.exec(r);
    if (m) uit.push({ tag: m[1], waarde: m[2] });
    else if (/^(\{.*|-\}?.*)$/.test(r) && !/^-[^}]/.test(r)) uit.push({ tag: 'einde', waarde: '' });
    else if (uit.length && uit[uit.length - 1].tag !== 'einde') uit[uit.length - 1].waarde += '\n' + r;
  }
  return uit;
}
function lees(tekst) {
  const afschriften = []; let a = null, laatste = null;
  for (const { tag, waarde } of velden(tekst.replace(/\r\n?/g, '\n'))) {
    if (tag === '20') { a = { id: waarde.trim(), rekening: '', begin: null, eind: null, rijen: [], nietGeboekt: 0 }; afschriften.push(a); laatste = null; continue; }
    if (!a) continue;
    if (tag === '25') a.rekening = waarde.split('\n')[0].trim().replace(/\s*[A-Z]{3}$/, '');
    else if (tag === '28C' || tag === '28') a.id += ' ' + waarde.trim();
    else if (tag === '60F' || tag === '60M') a.begin = saldo(waarde);
    else if (tag === '62F' || tag === '62M') { a.eind = saldo(waarde); laatste = null; }
    else if (tag === '61') {
      const m = /^(\d{6})(\d{4})?(R?[CD])([A-Z])?([\d,]+)[A-Z][A-Z0-9]{3}([^\n]*)/.exec(waarde);
      if (!m || !a.begin) throw stop('Een boekingsregel is niet leesbaar: ' + waarde.slice(0, 40));
      const [klant, bank] = m[6].split('//').map(x => (x || '').trim());
      /* RC draait een bijschrijving terug, dus geld eraf; RD het omgekeerde. */
      laatste = { ref: [klant, bank].find(bruikbaar) || '', centen: (m[3] === 'C' || m[3] === 'RD' ? 1 : -1) * bankCenten(m[5]),
        valuta: a.begin.valuta, datum: boekdag(m[1], m[2]), ...(m[3].length === 2 ? { soort: 'terugbetaling' } : {}) };
      a.rijen.push(laatste);
    } else if (tag === '86' && laatste) { const r = eref(waarde); if (bruikbaar(r)) laatste.ref = r; if (/\/RTRN\//.test(waarde)) laatste.soort = 'terugbetaling'; laatste = null; }
  }
  return { vorm: 'MT940', afschriften };
}
module.exports = { lees };
