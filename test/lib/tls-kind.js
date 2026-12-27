'use strict';
/* Een functie draaien in een kindproces dat de toetscertificaten vertrouwt.

   Node leest NODE_EXTRA_CA_CERTS alleen bij de start. Zo blijft de controle op het
   certificaat in deze toetsen de gewone, en zet niemand hem uit om te kunnen meten.
   Alleen het telefoonboek is nagebootst: elke naam wijst naar deze machine. Dan is
   ook te toetsen wat over een net gaat en wat niet.

   De functie gaat als TEKST naar het kind: zij ziet niets van het bestand eromheen
   en haalt zelf op wat zij nodig heeft, met paden vanaf de wortel van de repo. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const x509 = require('../../server/lib/x509');

const WORTEL = path.join(__dirname, '..', '..');

/* Twee certificaten (EC en RSA) voor deze namen, en een map met beide als anker. */
function vertrouwen(namen) {
  const maak = type => { const c = x509.selfSigned({ type, names: namen, cn: 'toets' }); return { cert: c.certPem, key: c.keyPem }; };
  const ec = maak('ec'), rsa = maak('rsa');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-tlskind-'));
  const ca = path.join(map, 'ca.pem');
  fs.writeFileSync(ca, ec.cert + '\n' + rsa.cert);
  process.on('exit', () => { try { fs.rmSync(map, { recursive: true, force: true }); } catch (e) {} });

  function inKind(werk, invoer, env) {
    const code = `const dns = require('node:dns');
      dns.lookup = (naam, o, klaar) => { if (typeof o === 'function') klaar = o;
        setImmediate(() => o && o.all ? klaar(null, [{ address: '127.0.0.1', family: 4 }]) : klaar(null, '127.0.0.1', 4)); };
      const regels = []; for (const k of ['warn', 'error']) console[k] = (...a) => regels.push(a.join(' '));
      console.log = (...a) => process.stderr.write(a.join(' ') + '\\n');   // stdout is voor de uitslag
      (${werk})(${JSON.stringify(invoer === undefined ? null : invoer)}).then(
        uit => process.stdout.write(JSON.stringify({ uit, regels }), () => process.exit(0)),
        e => process.stderr.write(String(e && e.stack || e), () => process.exit(1)));`;
    return new Promise((klaar, mis) => {
      const p = spawn(process.execPath, ['-e', code], { cwd: WORTEL,
        env: { PATH: process.env.PATH, NODE_ENV: 'test', NODE_EXTRA_CA_CERTS: ca, ...env } });
      let uit = '', fout = '';
      p.stdout.on('data', d => { uit += d; }); p.stderr.on('data', d => { fout += d; });
      const t = setTimeout(() => p.kill('SIGKILL'), 45000);
      p.on('close', c => {
        clearTimeout(t);
        try { klaar(JSON.parse(uit)); } catch (e) { mis(new Error('het kindproces gaf geen uitslag (code ' + c + '): ' + (fout || uit))); }
      });
    });
  }
  return { ec, rsa, ca, inKind };
}

module.exports = { vertrouwen };
