/* Van het bestand van de bank naar regels om af te stemmen.

   Drie vormen: camt.053 (ISO 20022), MT940 en CSV. Een AFSCHRIFT moet zichzelf bewijzen:
   beginsaldo plus alle geboekte regels is het eindsaldo, en opeenvolgende afschriften van één
   rekening sluiten op elkaar aan. Klopt dat niet, dan ontbreekt er iets en wordt er niets
   gelezen. Een CSV draagt geen saldo; dat staat er dan ook bij.

   Van het bestand blijven naam, vorm, saldi en de SHA-256 over de ORIGINELE bytes bewaard, zodat
   een controleur kan vaststellen dat hij hetzelfde bestand voor zich heeft. Tegenpartijen en
   omschrijvingen worden niet overgenomen. */
'use strict';
const crypto = require('node:crypto');
const camt = require('./camt053'), mt940 = require('./mt940');
const { bankCenten, datumUit, stop } = require('./bankbestand-vorm');
const MAX_BYTES = 5 * 1024 * 1024;

/* Een verkeerde tekenset verandert referenties. UTF-8 dus streng, en anders de westerse tabel. */
function tekstUit(bytes) {
  const kop = /^<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(bytes.subarray(0, 200).toString('latin1').replace(/^\u00ef\u00bb\u00bf/, ''));
  if (kop && /^(iso-8859-1|windows-1252)$/i.test(kop[1])) return new TextDecoder('windows-1252').decode(bytes);
  if (kop && !/^(utf-8|us-ascii)$/i.test(kop[1])) throw stop('De tekenset ' + kop[1].slice(0, 20) + ' wordt niet gelezen. Lever UTF-8 aan.');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch (e) { if (kop) throw stop('Dit bestand is geen geldige UTF-8.'); return new TextDecoder('windows-1252').decode(bytes); }
}
/* 1.234,56 en 1,234.56 zijn allebei duidelijk. 1.234 is dat niet: duizend of ruim één euro?
   Dan wordt er niet gegokt. */
function csvBedrag(rauw) {
  const m = /^([+-]?)(.*)$/.exec(String(rauw || '').trim()), t = m[2];
  if (/^\d{1,3}[.,]\d{3}$/.test(t)) throw stop('het bedrag ' + t + ' kan twee dingen betekenen. Schrijf het met twee decimalen.');
  const kaal = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t) ? t.replace(/\./g, '') : /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(t) ? t.replace(/,/g, '') : t;
  if (!/^\d+([.,]\d{1,2})?$/.test(kaal)) throw stop('geen geldig bedrag.');
  return (m[1] === '-' ? -1 : 1) * bankCenten(kaal);
}
function csv(tekst) {
  const regels = tekst.split(/\r?\n/), rijen = [];
  for (let i = 1; i < regels.length; i++) {
    if (!regels[i].trim()) continue;
    const [ref, bedrag, valuta, datum, status, soort] = regels[i].split(';').map(c => c.trim().replace(/^"|"$/g, ''));
    try { rijen.push({ ref, centen: csvBedrag(bedrag), valuta: valuta || 'EUR', datum: datumUit(datum), status, soort }); }
    catch (e) { throw stop('Regel ' + (i + 1) + ': ' + e.message); }
  }
  return rijen;
}
function sluit(afschriften) {
  const eerder = new Map(), gezien = new Set();
  for (const a of [...afschriften].sort((x, y) => String((x.begin || {}).datum || '').localeCompare(String((y.begin || {}).datum || '')))) {
    const waar = 'Afschrift ' + (a.id || 'zonder nummer').slice(0, 40);
    if (!a.begin || !a.eind) throw stop(waar + ' mist een begin- of eindsaldo.');
    if (a.eind.valuta !== a.begin.valuta || a.rijen.some(r => r.valuta !== a.begin.valuta)) throw stop(waar + ' bevat meer dan één valuta.');
    if (a.rijen.reduce((s, r) => s + r.centen, a.begin.centen) !== a.eind.centen) throw stop(waar + ' sluit niet: beginsaldo plus regels is niet het eindsaldo.');
    const sleutel = a.rekening + '|' + a.begin.valuta;
    if (gezien.has(sleutel + '|' + a.id)) throw stop(waar + ' staat er twee keer in.');
    gezien.add(sleutel + '|' + a.id);
    if (eerder.has(sleutel) && eerder.get(sleutel) !== a.begin.centen) throw stop(waar + ' sluit niet aan op het vorige afschrift van deze rekening. Er ontbreekt er waarschijnlijk een.');
    eerder.set(sleutel, a.eind.centen);
  }
}
/* `maand` begrenst elk bestand: een regel uit een andere maand hoort in een andere afstemming
   en zou anders dubbel in het volume tellen. */
function lees(b, maand) {
  try {
    if (!b || typeof b.data !== 'string' || !b.data || b.data.length > Math.ceil(MAX_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.data))
      throw stop('Kies een bestand van hoogstens 5 MB.');
    const bytes = Buffer.from(b.data, 'base64'), tekst = tekstUit(bytes).replace(/^\ufeff/, '');
    const kop = { naam: String(b.naam || 'bestand').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 120), sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
    const isXml = /^\s*</.test(tekst), isMt = /^\s*(\{1:|:20:|:940:)/m.test(tekst);
    if (!isXml && !isMt) {
      const alle = csv(tekst), rijen = alle.filter(r => !r.datum || r.datum.slice(0, 7) === maand);
      return { rijen, bestand: { ...kop, vorm: 'CSV', regels: rijen.length, saldocontrole: false, buitenMaand: alle.length - rijen.length } };
    }
    const u = isXml ? camt.lees(tekst.trimStart()) : mt940.lees(tekst);
    if (!u.afschriften.length) throw stop('Er staat geen afschrift in dit bestand.');
    sluit(u.afschriften);
    const alle = u.afschriften.flatMap(a => a.rijen);
    if (alle.some(r => !r.datum)) throw stop('Een geboekte regel heeft geen datum.');
    const rijen = alle.filter(r => r.datum.slice(0, 7) === maand);
    if (!rijen.length) throw stop('Er staan geen geboekte regels uit ' + maand + ' in dit bestand.');
    return { rijen, bestand: { ...kop, vorm: u.vorm, regels: rijen.length, saldocontrole: true, buitenMaand: alle.length - rijen.length,
      nietGeboekt: u.afschriften.reduce((s, a) => s + a.nietGeboekt, 0), afschriften: u.afschriften.length,
      rekeningen: [...new Set(u.afschriften.map(a => '…' + a.rekening.slice(-4)))].slice(0, 20) } };
  } catch (e) { if (e.bestand) return { error: e.message, status: 400 }; throw e; }
}
module.exports = { lees, MAX_BYTES };
