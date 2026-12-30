/* SYNTHETISCHE bankbestanden. Geen echte bank, rekening of tegenpartij. */
'use strict';
const eu = c => (Math.abs(c) / 100).toFixed(2), dc = c => c < 0 ? 'DBIT' : 'CRDT';
const camt = ({ versie = '02', begin = 100000, regels, eind, id = 'S1', iban = 'NL00SYNT0000001234', dag = '2027-01-31', kop = '<?xml version="1.0" encoding="UTF-8"?>' }) => {
  const nieuw = Number(versie) >= 8, som = regels.reduce((s, r) => s + (r.sts && r.sts !== 'BOOK' ? 0 : r.c), begin);
  const bal = (code, c, d) => '<Bal><Tp><CdOrPrtry><Cd>' + code + '</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">' + eu(c) + '</Amt><CdtDbtInd>' + dc(c) + '</CdtDbtInd><Dt><Dt>' + d + '</Dt></Dt></Bal>';
  const tx = d => '<TxDtls><Refs><EndToEndId>' + d.ref + '</EndToEndId>' + (d.bank ? '<AcctSvcrRef>' + d.bank + '</AcctSvcrRef>' : '') + '</Refs>' + (d.c == null ? '' : nieuw ? '<Amt Ccy="EUR">' + eu(d.c) + '</Amt>' : '<AmtDtls><TxAmt><Amt Ccy="EUR">' + eu(d.c) + '</Amt></TxAmt></AmtDtls>') + '<RltdPties><Dbtr><Nm>Geheime &amp; Tegenpartij</Nm></Dbtr></RltdPties></TxDtls>';
  const ntry = r => '<Ntry>' + (r.eigen ? '<NtryRef>' + r.eigen + '</NtryRef>' : '') + '<Amt Ccy="EUR">' + eu(r.c) + '</Amt><CdtDbtInd>' + dc(r.c) + '</CdtDbtInd>' + (r.omgekeerd ? '<RvslInd>true</RvslInd>' : '') +
    '<Sts>' + (nieuw ? '<Cd>' + (r.sts || 'BOOK') + '</Cd>' : (r.sts || 'BOOK')) + '</Sts><BookgDt><Dt>' + (r.dag || '2027-01-10') + '</Dt></BookgDt><NtryDtls>' + (r.delen || [{ ref: r.ref, bank: r.bank }]).map(tx).join('') + '</NtryDtls></Ntry>';
  return kop + '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.' + versie + '"><BkToCstmrStmt><GrpHdr><MsgId>M</MsgId></GrpHdr><Stmt><Id>' + id + '</Id><Acct><Id><IBAN>' + iban + '</IBAN></Id></Acct>' +
    bal('OPBD', begin, '2027-01-01') + bal('CLBD', eind == null ? som : eind, dag) + regels.map(ntry).join('') + '</Stmt></BkToCstmrStmt></Document>';
};
const mt = (regels, eind = 'C270131EUR1000,00', kop = '') => kop + ':20:PROEF\r\n:25:NL00SYNT0000001234 EUR\r\n:28C:1/1\r\n:60F:C261231EUR1000,00\r\n' + regels.join('\r\n') + '\r\n:62F:' + eind + '\r\n-' + (kop ? '}' : '') + '\r\n';
const bestand = (tekst, naam = 'proef.xml', tekenset = 'utf8') => ({ naam, data: Buffer.from(tekst, tekenset).toString('base64') });
module.exports = { camt, mt, bestand };
