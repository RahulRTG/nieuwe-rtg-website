/* pgwire, deel "auth": het inloggen van de Client. Regel 1: geen eigen crypto --
   alleen node:crypto en de scram-helper. De methoden worden op Client.prototype
   gemengd en draaien dus met dezelfde `this` (this.sock, this.cfg, this._login).

   WIJ KIEZEN DE METHODE, NIET DE SERVER. Het protocol laat de server zeggen hoe er
   wordt ingelogd, en deze client deed wat hem werd gevraagd: het wachtwoord in
   klare tekst sturen, het als md5 sturen, of niets. Wie zich voor de database
   uitgaf, kreeg het zo in handen of kwam er zonder in. Wat mag staat daarom in
   ./transport.js (require_auth), en de server krijgt alleen daar antwoord op.

   "GOED" TELT PAS NA HET BEWIJS. SCRAM laat ook de server bewijzen dat hij het
   wachtwoord kent. Een AuthenticationOk zonder dat bewijs, of een ReadyForQuery
   zonder AuthenticationOk, is geen login. Dat geldt in elke omgeving. */
'use strict';
const crypto = require('crypto');
const { cstr, bericht, leesCstrs } = require('./protocol');
const scram = require('./scram');
const { inlogKeuze } = require('./transport');
const { isLoopback } = require('../lib/luisteradres');

const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const weiger = (tekst) => { throw Object.assign(new Error('pg: ' + tekst), { code: 'RTG_PG_LOGIN' }); };

module.exports = {
  /* Een geweigerde login sluit de lijn: er komt na deze server niets meer dat telt. */
  _auth(p) {
    try { this._loginStap(p.readInt32BE(0), p.subarray(4)); }
    catch (e) { this._weigerLogin(e); }
  },
  _weigerLogin(e) { this._dood = true; this._fout(e); this.sock.destroy(); },

  _loginStap(sub, data) {
    const l = this._login;
    if (l.klaar) weiger('de server begint opnieuw over de login');
    if (sub === 0) {                                        // AuthenticationOk
      if (!l.methode) this._mag('none');
      if (l.scram && !l.bewezen) weiger('de server sloot de login af zonder te bewijzen dat hij het wachtwoord kent');
      l.klaar = true;
    } else if (sub === 3) {                                 // cleartext
      this._mag('password');
      if (!this.sock.encrypted && !isLoopback(this.cfg.host))
        weiger('de server vraagt het wachtwoord in klare tekst over een onversleutelde lijn; dat gaat niet weg');
      this.sock.write(bericht('p', cstr(this.cfg.password || '')));
    } else if (sub === 5) {
      this._mag('md5');
      const inner = md5(String(this.cfg.password || '') + this.cfg.user);
      this.sock.write(bericht('p', cstr('md5' + md5(Buffer.concat([Buffer.from(inner), data.subarray(0, 4)])))));
    } else if (sub === 10) {                                // SASL
      this._mag('scram-sha-256');
      this._scramStart(leesCstrs(data, 20).filter(Boolean));
    } else if (sub === 11 && l.scram && !l.scram.serverSignature) this._scramVervolg(data);
    else if (sub === 12 && l.scram && l.scram.serverSignature) {
      scram.eindeControle(data, l.scram.serverSignature);
      l.bewezen = true;
    } else weiger('niet-ondersteunde of misplaatste loginstap ' + sub);
  },

  _mag(methode) {
    const mag = inlogKeuze(this.cfg.inlog);
    const heet = methode === 'none' ? 'geen login' : methode;
    if (!mag.includes(methode))
      weiger('de server vraagt ' + heet + '; toegestaan is ' + mag.join(', ') + ' (require_auth in de connection string)');
    if (this.cfg.kanaalbinding === 'require' && methode !== 'scram-sha-256')
      weiger('channel_binding=require, maar de server vraagt ' + heet);
    this._login.methode = methode;
  },

  /* Channel binding knoopt de login aan het certificaat van deze lijn vast. Kunnen
     wij dat en biedt de server het niet aan, dan zeggen wij dat (gs2-vlag y). Een
     server die het wel aanbood, weet dan dat iemand zijn aanbod heeft weggehaald. */
  _scramStart(mechs) {
    const wil = this.cfg.kanaalbinding || 'prefer', plus = mechs.includes('SCRAM-SHA-256-PLUS');
    const cert = wil !== 'disable' && this.sock.encrypted && this.sock.getPeerCertificate && this.sock.getPeerCertificate(false);
    const cb = cert ? scram.kanaalBinding(cert.raw) : null;
    if (wil === 'require' && !(cb && plus))
      weiger('channel_binding=require, maar ' + (cb ? 'de server biedt SCRAM-SHA-256-PLUS niet aan' : 'deze lijn heeft geen TLS met een certificaat'));
    if (!(cb && plus) && !mechs.includes('SCRAM-SHA-256')) weiger('de server biedt geen SCRAM-SHA-256 aan');
    this._login.bewezen = false;
    this._login.scram = scram.start(plus ? cb : null, !!cb && !plus);
    this.sock.write(bericht('p', this._login.scram.body));
  },
  _scramVervolg(data) {
    const s = this._login.scram;
    const { clientFinal, serverSignature } = scram.vervolg({ password: this.cfg.password, nonce: s.nonce,
      clientFirstBare: s.clientFirstBare, serverFirst: data.toString('utf8'), gs2: s.gs2, cbindData: s.cbindData });
    s.serverSignature = serverSignature;
    this.sock.write(bericht('p', clientFinal));
  }
};
