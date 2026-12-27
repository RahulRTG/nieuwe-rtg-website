/* Hoe een adres, een datum en een kopregel in een mail worden geschreven. Alleen
   tekst: geen verbinding en geen inloggegevens. ./smtp.js bouwt er zijn bericht
   mee en geeft ze door aan wie zelf een bericht opstelt. */
'use strict';

/* Een adres uit "Naam <adres@host>" of een kaal adres halen (voor MAIL/RCPT). */
function adresVan(s) {
  const m = String(s).match(/<([^>]+)>/);
  return (m ? m[1] : String(s)).trim();
}
function adressen(to) {
  const lijst = Array.isArray(to) ? to : String(to).split(',');
  return lijst.map(adresVan).filter(Boolean);
}

/* RFC 5322-datum met +0000 (Node's toUTCString eindigt op GMT). */
function rfcDatum(d) {
  const dg = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p = n => String(n).padStart(2, '0');
  return `${dg[d.getUTCDay()]}, ${p(d.getUTCDate())} ${mn[d.getUTCMonth()]} ${d.getUTCFullYear()} ` +
    `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} +0000`;
}

/* Een header-waarde met niet-ASCII veilig maken (RFC 2047 encoded-word, base64). */
function kopWaarde(s) {
  s = String(s == null ? '' : s);
  if (/^[\x20-\x7E]*$/.test(s)) return s;             // pure ASCII: laat staan
  return '=?UTF-8?B?' + Buffer.from(s, 'utf8').toString('base64') + '?=';
}

module.exports = { adresVan, adressen, rfcDatum, kopWaarde };
