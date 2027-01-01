/* EEN PASSKEY VOOR EEN KANTOORMEDEWERKER, en de ceremonie op de kantoordeur.

   Sinds het besluit van 25 september 2026 (routes/kantoren/bank-passkey.js)
   vragen BEIDE handtekeningen onder een geldhandeling van het kantoor een
   passkey: wie de incassoronde aanvraagt, en wie hem als tweede mens aftekent.
   Zonder passkey is er geen terugval meer. Elke toets die geld door de hele
   baan wil laten lopen, heeft dus twee medewerkers met een passkey nodig -- en
   drie kopieen van deze paar regels zouden uit elkaar lopen zodra het formaat
   van de ceremonie verandert.

   Gebruik:
     const pk = kantoorPasskey(base);
     const sleutelA = await pk.zet(lidTokenVanA, wachtwoordVanA);   // op zijn EIGEN account
     const c = await pk.ceremonie(sleutelA, '/api/office/bank/incasso/opties', { tot }, kantoorTokenVanA);
     // c = { ceremonie, antwoord } -- mee in het lichaam van de handeling
*/
'use strict';
const { maakAuthenticator } = require('./webauthn-authenticator');

function kantoorPasskey(base) {
  const origin = new URL(base).origin;
  const post = (pad, body, token) => fetch(base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

  /* Het wachtwoord is verplicht: een eerste passkey vraagt het (P1-2). */
  async function zet(lidToken, wachtwoord, bestaande) {
    if (!wachtwoord) throw new Error('kantoorPasskey.zet: geef het wachtwoord van dit account mee; een passkey toevoegen vraagt het.');
    const sleutel = maakAuthenticator(new URL(base).hostname);
    const bewijs = bestaande
      ? await ceremonie(bestaande, '/api/webauthn/bevestig/opties', { actie: 'passkey-nieuw' }, lidToken)
      : { huidig: wachtwoord };
    const o = await post('/api/webauthn/registreer/opties', bewijs, lidToken);
    if (o.status !== 200) throw new Error('registratieopties: ' + JSON.stringify(o.body).slice(0, 160));
    const r = await post('/api/webauthn/registreer',
      { antwoord: sleutel.registratieAntwoord(o.body.opties.challenge, origin), naam: 'Toestel kantoor' }, lidToken);
    if (r.status !== 200) throw new Error('passkey registreren: ' + JSON.stringify(r.body).slice(0, 160));
    return { sleutel, teller: 0 };
  }

  async function ceremonie(pk, optiesPad, body, kantoorToken) {
    const o = await post(optiesPad, body, kantoorToken);
    if (o.status !== 200) throw new Error(optiesPad + ': ' + o.status + ' ' + JSON.stringify(o.body).slice(0, 160));
    pk.teller += 1;
    return { ceremonie: o.body.ceremonie, antwoord: pk.sleutel.loginAntwoord(o.body.opties.challenge, origin, pk.teller) };
  }

  /* De eigenaar van de demowereld als kantoormens MET passkey: wat elke toets nodig
     heeft die een enkele zware handeling doorloopt. `vinger(loket, body)` geeft
     { ceremonie, antwoord } voor precies die handeling. Heeft hij al een passkey (een
     tweede server op dezelfde kluis), geef die dan mee. */
  async function eigenaar(bestaande) {
    const eig = await post('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' });
    const k = await post('/api/account/start', { rol: 'kantoor' }, eig.body.token);
    if (!k.body.token) throw new Error('eigenaar op kantoor: ' + JSON.stringify(k.body).slice(0, 160));
    const sleutel = bestaande || await zet(eig.body.token, 'Imran');
    return { lid: eig.body.token, kantoor: k.body.token, sleutel,
      vinger: (loket, body) => ceremonie(sleutel, '/api/office/' + loket, body, k.body.token) };
  }

  return { zet, ceremonie, eigenaar };
}

module.exports = { kantoorPasskey };
