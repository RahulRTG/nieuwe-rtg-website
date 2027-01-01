/* Het oordeel van de IDOR-proef, apart en puur -- los toetsbaar. IDOR staat
   voor Insecure Direct Object Reference: een ingelogde die met de JUISTE rol
   maar als de VERKEERDE persoon bij het object van een ander kan. De rolproef
   legt precies deze foutklasse buiten zijn grens ("twee leden met DEZELFDE
   rol"); dit is het instrument dat de grens oppakt.

   DE UITKOMSTEN, en de eerlijkheid zit in het onderscheid:

     gescheiden   B kreeg 401/403/404 op het object van A. Het huis zegt dat
                  het object niet van B is (of niet bestaat voor B). Dit is het
                  BEWIJS van scheiding waar de proef naar zoekt.
     doorbraak    B kreeg 2xx op een object dat uit A's antwoord kwam. Dat is
                  een BEVINDING, geen zekerheid: het object kan publiek zijn
                  (een productenlijst die iedereen mag zien). Elke doorbraak
                  hoort met de hand nagekeken -- is dit object echt van A? Een
                  proef die dat verzwijgt, meldt lekken die er niet zijn.
     onbereikbaar B kwam niet tot de eigenaarschapsvraag: een 400 (validatie
                  strandde eerder), of geen id van A om mee te proberen. Geen
                  uitspraak over scheiding.

   WAT DIT NIET IS: een bewering dat elke 2xx een lek is. De scherpte zit in de
   controle: alleen objecten die A ZELF terugkreeg, en een doorbraak is een
   vraag en geen vonnis. */
'use strict';

/* Boodschappen die verraden dat een weigering iets prijsgeeft (dezelfde
   familie als de rolproef, hier smal gehouden op het IDOR-geval: een naam of
   adres in een 403 zegt "het object bestaat en zo heet de eigenaar"). */
const VERRAADT = /("(naam|name|email|adres|address|iban|telefoon|phone)"\s*:\s*"[^"]+")/i;

function oordeelIdor(status, lijf) {
  const s = Number(status) || 0;
  if (s >= 200 && s < 300) {
    return { staat: 'doorbraak',
      reden: 'B kreeg ' + s + ' op een object uit A\'s antwoord; NAKIJKEN of dat object echt van A is ' +
        'of publiek (een 2xx op een gedeeld object is geen lek)' };
  }
  /* EEN DEUR DIE EEN TOESTEL VRAAGT, IS GEEN SCHEIDING (18 oktober 2026). Een
     zwaar pad (kern/identiteit/bezitsbewijs.js) weigert elk verzoek zonder
     een toestel dat zijn sleutel aantoont, met `bezitsbewijs: 'vereist'` in het
     antwoord -- ook als het object WEL van B was. Die 401/403 als "gescheiden"
     tellen is een geldige uitslag op het verkeerde experiment (BEWIJSMACHINE.md
     par. 6a): negen zware routes stonden zo als bewijs in IDOR.json zonder dat
     de eigenaarschapsvraag ooit was gesteld. */
  if ((s === 401 || s === 403) && /"bezitsbewijs"\s*:\s*"vereist"/.test(String(lijf || ''))) {
    return { staat: 'onbereikbaar',
      reden: 'B kreeg ' + s + ' aan de toesteldeur (bezitsbewijs vereist): de eigenaarschapsvraag is niet gesteld' };
  }
  if (s === 401 || s === 403 || s === 404) {
    const verraadt = VERRAADT.test(String(lijf || ''));
    return { staat: 'gescheiden',
      reden: 'B kreeg ' + s + ': het object is niet van B' + (verraadt ? ' -- maar de weigering LEKT een persoonsveld' : ''),
      lek: verraadt };
  }
  return { staat: 'onbereikbaar', reden: 'B kreeg ' + s + ': de eigenaarschapsvraag was niet aan de beurt' };
}

/* De tegenpoging moet de referentiecontrole bereiken. Deze export accepteert
   uitsluitend kleine letters in een appsleutel; ZZ-... strandde al op syntaxis.
   De eigenaar blijft de sessie en de inhoudelijke lekdetectie blijft actief.
   Andere routes en velden behouden hun bestaande onbekende verwijzing. */
function tegenLijf(pad, lijf, velden, verzonnen) {
  const nep = { ...lijf };
  for (const veld of velden) {
    const waarde = verzonnen();
    nep[veld] = pad === '/api/appstore/eigen-inhoud' && veld === 'sleutel' ? waarde.toLowerCase() : waarde;
  }
  return nep;
}

module.exports = { oordeelIdor, tegenLijf, VERRAADT };
