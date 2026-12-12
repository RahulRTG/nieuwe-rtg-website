/* Persoonlijke browserfixture: echte registratie en onboarding, met alleen
   op expliciet verzoek een bestaande RTG-pas in de eigen tijdelijke database. */
'use strict';
module.exports = ({ post, postAls }) => {
  /* Een geldhandeling vraagt eenmalig om een identiteitsdocument. De centrale
     browserpersona moet ook die echte productpoort hebben doorlopen; anders
     opent de eerste betaalproef terecht het onboardinggesprek en kan dezelfde
     proef de overige zichtbare bediening niet meer afzonderlijk aanraken.
     Dit is een minimale wegwerpafbeelding en geen nagemaakte verificatiestatus:
     /api/verify/upload zet haar via de gewone route op `pending`. */
  const PROEF_IDENTITEIT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII=';

  async function haal(basis, opties = {}) {
    const u = Date.now().toString().slice(-8) + Math.floor(Math.random() * 90 + 10);
    const email = 'pf' + u + '@voorbeeld.nl';
    const r = await post(basis + '/api/auth/register', { name: 'Proeflid',
      email, phone: '06' + u.slice(0, 8),
      password: 'geheim12345', geboortedatum: '1985-05-05' });
    if (!r || !r.token) return null;
    // Alleen een expliciet aangewezen eigen tijdelijke SQLite-database.
    // De productregistratie blijft gratis; deze bestaande-pasfixture bewijst
    // geen betaling en wordt nooit op een onbekende server toegepast.
    if (opties.betaaldeTestDatamap) {
      require('../../test/helper').maakBetaaldRtgTestaccount(opties.betaaldeTestDatamap, email);
      const me = await postAls(basis + '/api/auth/me', {}, r.token);
      if (me.status !== 200 || me.data?.user?.tier !== 'rtg')
        throw new Error('de expliciete RTG-pasfixture werd niet door de eigen server bevestigd');
    }
    await rondLidAf(basis, r.token, 'Proeflid');
    return r.token;
  }

  /* Een browserproef die een gewone, bestaande functie meet hoort niet achter
     de eenmalige ledenovereenkomst te blijven staan. Rond de proefsessie daarom
     via exact dezelfde publieke onboardingroutes af als een mens. Dit vervangt
     de verspreide `status: klaar`-mocks: de deur is werkelijk open, inclusief
     de actuele contractversie en server-side ondertekening. */
  async function rondLidAf(basis, token, naam = 'Proeflid') {
    let antwoord = await postAls(basis + '/api/onboarding/status', {}, token);
    if (antwoord.status >= 400 || !antwoord.data) throw new Error('onboarding/status gaf HTTP ' + antwoord.status);
    let status = antwoord.data;
    const waarden = { geboortedatum: '1985-05-05', naam, email: 'proeflid@voorbeeld.nl',
      telefoon: '0612345678', adres: 'Proefstraat 1', postcode: '1000 AA',
      woonplaats: 'Amsterdam', land: 'Nederland', nationaliteit: 'Nederlands' };
    const velden = {};
    for (const veld of status.velden || []) {
      if (!veld.ingevuld && veld.type !== 'kyc' && waarden[veld.id]) velden[veld.id] = waarden[veld.id];
    }
    if (Object.keys(velden).length) {
      antwoord = await postAls(basis + '/api/onboarding/opslaan', { velden }, token);
      if (antwoord.status >= 400 || !antwoord.data) throw new Error('onboarding/opslaan gaf HTTP ' + antwoord.status);
      status = antwoord.data;
    }
    if (!status.klaar) {
      antwoord = await postAls(basis + '/api/onboarding/teken', {
        naam, akkoord: true, contractVersion: status.contract && status.contract.versie
      }, token);
      if (antwoord.status >= 400 || !antwoord.data) throw new Error('onboarding/teken gaf HTTP ' + antwoord.status);
      status = antwoord.data;
    }
    if (!status.klaar) throw new Error('de echte onboardingroute rondde de proefsessie niet af');
    antwoord = await postAls(basis + '/api/verify/upload', { image: PROEF_IDENTITEIT }, token);
    if (antwoord.status >= 400 || !antwoord.data || antwoord.data.status !== 'pending') {
      throw new Error('verify/upload activeerde de betaalpoort niet: HTTP ' + antwoord.status);
    }
    return status;
  }

  return { haal, rondLidAf };
};
