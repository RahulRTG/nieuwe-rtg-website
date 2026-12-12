/* WELKE BASIS MAG EEN LINK IN EEN E-MAIL KRIJGEN ALS APP_URL ONTBREEKT?

   De centrale appUrl-factory hieronder legt uit waarom de Origin- en Host-kop
   geen bron zijn voor een herstellink: die zet de aanvrager zelf, en dan stuurt
   RTG een echte mail met een echt hersteltoken naar het domein van een
   aanvaller. In productie was dat al dicht. BUITEN productie nam appUrl() de kop
   nog gewoon over, en "buiten productie" is ook een server zonder NODE_ENV op een
   publiek adres. Een POST /api/auth/forgot met `Origin: https://kwaad.example`
   schreef die link in de outbox.

   DE REGEL. Een kop mag de basis alleen leveren als de link die eruit ontstaat
   naar DEZE machine of het eigen netwerk wijst (../lib/lokaaladres.js) -- dan
   kan een aanvaller er niets mee, want het token komt terecht bij een adres van
   het slachtoffer zelf. In de toetsstand mag het altijd: die luistert alleen op
   de loopback (../config/omgeving.js) en zijn toetsen lopen op wisselende
   poorten. In alle andere gevallen is er GEEN basis, en dan weigert de route
   die een link wil versturen met de reden -- liever geen mail dan een mail met
   het domein van iemand anders. */
'use strict';
const { lokaalAdres } = require('./lokaaladres');

/* Is de host van deze URL lokaal? Een IPv6-adres tussen haken wordt hier zelf
   gelezen: lokaalAdres() knipt op de eerste dubbele punt, en dan heet elk
   IPv6-adres "lokaal" omdat er een lege naam overblijft. */
function lokaleUrl(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch (e) { return false; }
  if (!host) return false;
  if (host.startsWith('[')) return host === '[::1]';
  return lokaalAdres(host);
}

/* De basis uit het verzoek, of '' als die niet te vertrouwen is. */
function basisUitVerzoek(req, env) {
  if (!req || !req.headers) return '';
  const kandidaat = req.headers.origin || (req.protocol && req.get ? req.protocol + '://' + req.get('host') : '');
  if (!kandidaat || kandidaat === 'null') return '';
  if ((env || process.env).NODE_ENV === 'test') return kandidaat;
  return lokaleUrl(kandidaat) ? kandidaat : '';
}

const ONTBREEKT = 'APP_URL ontbreekt: deze installatie kent haar eigen adres niet, en een link in een e-mail '
  + 'wordt nooit gebouwd uit een adres dat de aanvrager meestuurt. Zet APP_URL, of open de site via een lokaal adres.';

/* DE VASTE BASIS: APP_URL, of anders een ECHTE openbare hostnaam uit
   RTG_DOMAINS. Hier stond in ../server.js "het eerste element van RTG_DOMAINS"
   -- maar die variabele draagt meestal CODEdomeinen (`member,social`,
   ../opzet/routes.js), en dan werd 'https://member' de basis van elke link in
   een e-mail: een adres dat nergens heen wijst, terwijl de installatie meende
   haar eigen adres te kennen. Een element telt nu alleen als het een openbare
   hostnaam is in de zin van ../config/adressoort.js (dezelfde indeling als de
   productiekeuring, ../config/openbaar.js) -- geen codedomein, geen lokaal of
   gereserveerd adres. Staat er geen, dan is er geen vaste basis (null), en
   valt appUrl() terug op wat zonder vaste basis geldt. */
function vasteBasis(env) {
  const e = env || process.env;
  const gezet = String(e.APP_URL || '').trim();
  if (gezet) return gezet.replace(/\/+$/, '');
  const { adresSoort } = require('../config/adressoort');
  for (const ruw of String(e.RTG_DOMAINS || '').split(',')) {
    const t = ruw.trim();
    if (!t) continue;
    let u;
    try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); } catch (x) { continue; }
    if (adresSoort(u.hostname) === 'openbaar') return 'https://' + u.host.toLowerCase();
  }
  return null;
}

/* HET ADRES VAN DE LINK IN EEN E-MAIL KOMT NIET UIT HET VERZOEK.

   appUrl() bouwt de links die in onze uitgaande e-mail terechtkomen: de
   bevestigingslink en -- ernstiger -- de wachtwoord-herstellink met een geldig
   token erin. Hij nam daarvoor de Origin- of Host-header over, en die zet de
   aanvrager zelf.

   Dat is een werkende overname. Iemand POST /api/auth/forgot met het adres van
   een ander en `Origin: https://kwaadaardig.example`. Het slachtoffer krijgt een
   ECHTE mail van RTG, van ons adres, met onze tekst -- en een link naar de
   server van de aanvaller, met daarin het echte hersteltoken. Er is geen
   phishing-pagina nodig die op ons lijkt; de mail is van ons.

   In productie mag dat dus niet meer. De volgorde is nu:
   1. APP_URL, als die gezet is. Dat is het antwoord van de beheerder en die
      wint altijd.
   2. Anders: een ECHTE openbare hostnaam uit RTG_DOMAINS -- ook uit de
      omgeving, dus ook niet te sturen. Niet "het eerste element": die variabele
      draagt meestal codedomeinen (member, social), en 'https://member' is geen
      adres (lib/linkbasis.js vasteBasis).
   3. Anders, in productie: WEIGEREN we te gokken. Liever een link naar
      https://localhost die zichtbaar niet werkt dan een link naar een domein
      dat de aanvrager koos. Dat valt op en wordt gerepareerd; het andere niet.
   4. Buiten productie: gewoon de header, want daar draait het op wisselende
      poorten en is dit precies wat je wilt.

   De config-controle weigert inmiddels iedere productiestart zonder een vast
   geldig APP_URL; deze terugval blijft alleen extra verdediging voor het geval
   deze helper ooit vóór de configuratiekeuring wordt aangeroepen. */
function maakAppUrl(env = process.env) {
  const vast = vasteBasis(env), productie = env.NODE_ENV === 'production';
  return req => {
    if (vast) return vast;
    if (productie) return 'https://localhost';
    return basisUitVerzoek(req, env);
  };
}

module.exports = { basisUitVerzoek, lokaleUrl, vasteBasis, maakAppUrl, ONTBREEKT };
