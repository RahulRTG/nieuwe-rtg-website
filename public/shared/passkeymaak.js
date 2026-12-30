/* EEN PASSKEY AANMAKEN -- één keer voor Passkeys en RTG iD.

   De vertaling tussen browser en server woont in shared/passkey.js; dit is de ANDERE
   ceremonie (create in plaats van get), en die staat daar met opzet niet in. Een passkey is
   een blijvende sleutel, dus de server vraagt eerst of u het bent (herbevestigingNodig,
   server/kern/identiteit/herbevestiging.js); dit bestand vraagt alleen en beslist niets.

   RTGPasskeyMaak({ vraag(route, body), token, naam }) geeft { sleutels }, { fout }, of
   { gestopt: true } als de mens de bevestiging wegklikt. */
(function (w) {
  'use strict';
  w.RTGPasskeyMaak = async function ({ vraag, token, naam }) {
    const P = w.RTGPasskey;
    if (!P || !('credentials' in navigator)) return { fout: 'Deze browser kent geen passkeys.' };
    let o = (await vraag('registreer/opties')).body;
    if (o.herbevestigingNodig && w.RTGHerbevestig) {
      const b = await w.RTGHerbevestig.vraag({ wegen: o.wegen, actie: o.actie, token, passkey: (o.wegen || []).includes('passkey'),
        uitleg: 'Een passkey toevoegen geeft blijvend toegang tot uw account. Vul daarom eerst uw huidige wachtwoord in.' });
      if (!b) return { gestopt: true };
      if (b.fout) return { fout: b.fout };
      o = (await vraag('registreer/opties', b)).body;
    }
    if (o.error || !o.opties) return { fout: o.error || 'De passkey kon niet worden gestart.' };
    const pub = Object.assign({}, o.opties, { challenge: P.naarBuf(o.opties.challenge),
      user: Object.assign({}, o.opties.user, { id: P.naarBuf(o.opties.user.id) }),
      excludeCredentials: (o.opties.excludeCredentials || []).map(c => Object.assign({}, c, { id: P.naarBuf(c.id) })) });
    let cred;
    try { cred = await navigator.credentials.create({ publicKey: pub }); } catch (e) { return { fout: 'Afgebroken: ' + e.message }; }
    const r = (await vraag('registreer', { naam, antwoord: {
      id: cred.id, rawId: P.naarB64(cred.rawId), type: cred.type, clientExtensionResults: cred.getClientExtensionResults(),
      response: { attestationObject: P.naarB64(cred.response.attestationObject), clientDataJSON: P.naarB64(cred.response.clientDataJSON),
        transports: cred.response.getTransports ? cred.response.getTransports() : [] } } })).body;
    return r.error ? { fout: r.error } : { sleutels: r.sleutels || [] };
  };
})(window);
