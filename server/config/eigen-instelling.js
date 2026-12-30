/* EEN INSTALLATIE VAN ÉÉN INSTELLING (BANKINGOS.md par. 7).

   Een bank die de software zelf draait, wil geen RTG-ledenwereld, geen RTG-wachtwoorden en
   geen adres op het open internet. RTG_EIGEN_INSTELLING=<organisatie> zet dat in één keer:
     - binnenkomen kan alleen via de identiteitsprovider van die organisatie (OIDC of SAML);
     - alleen Werk OS en het beheer van de installatie staan open (../middleware/eigen-instelling.js);
     - er gaat geen geld doorheen: RTG_BETALEN_UIT=1 is verplicht.
   Eén uitzondering, en die staat hier hardop: het EIGENAARSACCOUNT mag met wachtwoord of
   passkey inloggen. Zonder die deur is de koppeling met de provider niet in te stellen, en
   niet te herstellen als de provider uitvalt. Het is het noodaccount van de instelling zelf.

   RTG_SSO_INTERN_HOSTS noemt de providers die op een intern adres mogen staan. Zonder die
   lijst blijft elk intern adres dicht (../sso/haal.js). Het certificaat van een eigen CA gaat
   via NODE_EXTRA_CA_CERTS; de controle erop gaat nooit uit.

   Een onbekende waarde faalt dicht: de start breekt af, hij valt niet terug op "geen
   instelling", want dan stond de ledenwereld ineens open. */
'use strict';
const net = require('node:net');
const VLAG = 'RTG_EIGEN_INSTELLING', HOSTS = 'RTG_SSO_INTERN_HOSTS';
const GEWEIGERD = 'Op deze installatie logt u in via uw eigen organisatie.';

const org = (env = process.env) => String(env[VLAG] || '').trim().toLowerCase() || null;
const internHosts = (env = process.env) => String(env[HOSTS] || '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean);

function keur(env, hardeFouten) {
  const o = org(env);
  if (o && !/^[a-z0-9][a-z0-9-]{0,39}$/.test(o)) hardeFouten.push(VLAG + ' is geen geldige organisatiecode: kleine letters, cijfers en streepjes.');
  for (const h of internHosts(env)) if (!net.isIP(h) && !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(h))
    hardeFouten.push(HOSTS + ' bevat "' + h.slice(0, 60) + '". Noem losse hostnamen, zonder https://, poort of jokerteken.');
  if (o && String(env.RTG_BETALEN_UIT || '') !== '1')
    hardeFouten.push(VLAG + ' vraagt RTG_BETALEN_UIT=1: door een installatie van een instelling loopt geen geld.');
}
/* `via` komt van de deur die het bewijs controleerde, nooit uit een verzoek. */
function eisInlog({ via, eigenaar }, env = process.env) {
  if (!org(env) || via === 'instelling' || eigenaar) return;
  throw Object.assign(new Error(GEWEIGERD), { status: 403, code: 'ALLEEN_EIGEN_INSTELLING' });
}
module.exports = { VLAG, HOSTS, GEWEIGERD, org, internHosts, keur, eisInlog };
