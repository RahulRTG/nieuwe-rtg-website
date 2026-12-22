/* Het SMTP-gesprek met één gekozen mailserver. DNS, adreskeuze en herkansen
   blijven bij de bezorger; protocolcodes en TLS blijven hier samen. */
'use strict';
const net = require('net');
const tls = require('tls');
const os = require('os');
const { sniVan } = require('./lib/sni');
const beleid = require('./lib/tls-beleid');
const CRLF = '\r\n';
const TIJD = Number(process.env.MAIL_TIMEOUT_MS || 20000);

/* Een gesprek met een mailserver. Bewust klein: verbinden, antwoorden lezen,
   commando's sturen, en bij elke stap de CODE teruggeven -- want die code
   bepaalt of we later opnieuw mogen proberen. */
function praat(sok) {
  const lezer = require('./smtp-antwoord')(sok, { timeout: TIJD, encoding: 'binary', ruweTekst: true });
  const zeg = regel => {
    sok.write(regel + CRLF, 'binary');
    return lezer.lees();
  };
  return { lees: lezer.lees, zeg };
}

const tijdelijk = (code) => code >= 400 && code < 500;
const goed = (code) => code >= 200 && code < 400;

/* Afleveren bij EEN mailserver. Geeft altijd een uitslag terug met een soort:
   'bezorgd', 'tijdelijk' of 'permanent'. Nooit een kale exception naar boven --
   de aanroeper moet kunnen beslissen of hij het later nog eens probeert. */
async function bijServer(host, poort, { van, naar, bericht, naam }) {
  let sok;
  try {
    sok = await new Promise((res, rej) => {
      const s = net.createConnection({ host, port: poort || 25, timeout: TIJD }, () => res(s));
      s.once('error', rej);
      s.once('timeout', () => { s.destroy(); rej(new Error('verbinding met ' + host + ' liep in een time-out')); });
    });
  } catch (e) {
    return { soort: 'tijdelijk', host, waarom: e.message };
  }

  let lijn = null;   // wat er echt is afgesproken; null = in platte tekst afgeleverd
  try {
    let g = praat(sok);
    let a = await g.lees();
    if (!goed(a.code)) return { soort: tijdelijk(a.code) ? 'tijdelijk' : 'permanent', host, code: a.code, waarom: a.tekst };

    const ik = naam || process.env.MAIL_HELO || os.hostname();
    a = await g.zeg('EHLO ' + ik);
    const kanTls = /STARTTLS/i.test(a.tekst);
    if (!goed(a.code)) return { soort: 'tijdelijk', host, code: a.code, waarom: a.tekst };

    if (kanTls) {
      const s = await g.zeg('STARTTLS');
      if (goed(s.code)) {
        /* STARTTLS is alleen bescherming als het certificaat ook bij de MX-host
           hoort. Een onbekend certificaat wordt daarom een tijdelijke fout:
           opnieuw proberen is veilig, doorsturen via een mogelijke MITM niet. */
        /* SNI alleen bij een NAAM -- de regel woont sinds 26 augustus 2026 in
           ./lib/sni.js, omdat hij hier wel stond en in smtp.js en redis.js niet. */
        sok = tls.connect({ ...beleid.extern(), socket: sok, rejectUnauthorized: true, ...sniVan(host) });
        // secureConnect volgt pas na certificaatcontrole; secure is te vroeg.
        await new Promise((res, rej) => { sok.once('secureConnect', res); sok.once('error', rej); });
        lijn = beleid.meldKlassiek(host, sok);
        g = praat(sok);
        a = await g.zeg('EHLO ' + ik);
        if (!goed(a.code)) return { soort: 'tijdelijk', host, code: a.code, waarom: a.tekst };
      }
    }

    a = await g.zeg('MAIL FROM:<' + van + '>');
    if (!goed(a.code)) return { soort: tijdelijk(a.code) ? 'tijdelijk' : 'permanent', host, code: a.code, waarom: a.tekst };
    a = await g.zeg('RCPT TO:<' + naar + '>');
    if (!goed(a.code)) return { soort: tijdelijk(a.code) ? 'tijdelijk' : 'permanent', host, code: a.code, waarom: a.tekst };
    a = await g.zeg('DATA');
    if (!goed(a.code)) return { soort: tijdelijk(a.code) ? 'tijdelijk' : 'permanent', host, code: a.code, waarom: a.tekst };

    // dot-stuffing: een regel die met een punt begint zou het bericht beeindigen
    const lijf = String(bericht).replace(/\r?\n/g, CRLF).replace(/^\./gm, '..');
    sok.write(lijf + CRLF + '.' + CRLF, 'binary');
    a = await g.lees();
    if (!goed(a.code)) return { soort: tijdelijk(a.code) ? 'tijdelijk' : 'permanent', host, code: a.code, waarom: a.tekst };
    try { await g.zeg('QUIT'); } catch (e) { /* de deur dichtdoen is beleefdheid, geen eis */ }
    return { soort: 'bezorgd', host, code: a.code, tekst: a.tekst, tls: lijn };
  } catch (e) {
    return { soort: 'tijdelijk', host, waarom: e.message };
  } finally {
    try { sok.destroy(); } catch (e) {}
  }
}

module.exports = { bijServer };
