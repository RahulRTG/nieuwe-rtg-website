/* ============================================================================
   DE TENANTSTATUS -- en de poort waar elke enterprisebewering doorheen moet.

   DIT IS DE LAAG DIE DE DODE ENTERPRISE-SCHIL ONMOGELIJK MAAKT. Die schil
   (public/shared/enterprise-shell.js, inmiddels weg) zette "Enterprise
   beveiligd · versleutelde werkruimte · audit gereed · Commercial" op het
   scherm, en er was geen enkele bron die een van die vier kon dragen. Het
   probleem was niet die ene schil maar dat er geen MECHANISME was: een
   bewering was een stuk tekst, en tekst kun je altijd typen.

   Hier is een bewering een OBJECT met een bron. `stand()` geeft per bewering
   terug of hij vandaag waar is en waarom (of waarom niet), en een scherm mag
   alleen tonen wat hier op `mag: true` staat. Een nieuwe bewering zonder bron
   kun je nog steeds intypen -- maar niet meer uit deze lijst halen, en dat is
   het verschil tussen een afspraak en een gewoonte.

   DE CIJFERS ZIJN PLATFORMBREED EN DAT STAAT ERBIJ. De SLO's meten de hele
   server en niet deze klant. Een statuspagina die platformcijfers als "uw
   beschikbaarheid" presenteert, is preciezer dan de meting en dus onwaar.
   Sinds server/meting-capaciteit.js is er wel een meting per CAPABILITY, en
   die staat er ook: daarmee is te zien of een storing zat in een onderdeel dat
   deze klant gebruikt. Een cijfer per ORGANISATIE is er nog steeds niet, en
   dus staat er ook geen. Wat we per tenant WEL weten -- zijn contract, zijn
   levensloop, zijn verbruik -- staat apart.

   ER IS GEEN SLA, en dat is hier een berekening en geen mening: vier
   voorwaarden, en zolang er een van vier ontbreekt komt hij niet op `mag`.
   SLO.md zegt hetzelfde in woorden; dit is dezelfde zin in code.
   ========================================================================== */
'use strict';


/* Wat de OMGEVING levert (back-ups, meting, een incidentproces) staat in
   ./bewijs-sla.js. Dat is een andere vraag dan "welke bewering mag er op een
   scherm", en de twee lopen alleen bij de SLA samen. */
const sla = require('./bewijs-sla');
const laatsteBackup = sla.laatsteBackup;
const BACKUP_DAGEN = sla.BACKUP_DAGEN;
/* Los binden en niet `sla.backupStand()` aanroepen: binnen beweringen() staat
   een lokale `const sla = slaVoorwaarden(t)`, en die overschaduwt de module.
   De aanroep viel dan in de dode zone van die lokale en gooide "Cannot access
   'sla' before initialization" -- op de server, met een 500 en zeven gezakte
   toetsen. Dezelfde valkuil als in herstelproef.js. */
const backupStand = sla.backupStand;

/* De meting per capability. LUI geladen en in een try: deze module wordt ook
   los getoetst, zonder server en zonder functiecatalogus, en dan hoort er geen
   crash te komen maar een eerlijke `null` met de reden -- een meter zonder
   invoer zakt, hij gokt niet (LAT-regel 3). */
function perCapability() {
  try {
    const meting = require('../../meting');
    const functies = require('../../functies');
    return require('../../meting-capaciteit').stand(meting, functies);
  } catch (e) {
    return { nietBeschikbaar: 'De meting per capability is hier niet te lezen (' + e.message + ').' };
  }
}

module.exports = ({ register, contract, levensloop, ssoKoppelingen, db, herstelproef }) => {
  function werkruimtesVan(t) {
    const w = require('./opslag')({ db }).werkruimtesKijk();
    return t.werkruimtes.map(c => (Object.prototype.hasOwnProperty.call(w, c) ? w[c] : null)).filter(Boolean);
  }

  const slaVoorwaarden = sla.maak({ contract, herstelproef });

  const { beweringen } = require("./beweringen")({ contract, herstelproef, levensloop, werkruimtesVan, ssoKoppelingen, backupStand, BACKUP_DAGEN, slaVoorwaarden });

  function stand(org) {
    const t = register.haal(org);
    if (!t) return null;
    const rijen = beweringen(t);
    const l = levensloop.stand(t.org);
    return {
      org: t.org, naam: t.naam, modus: t.modus,
      levensloop: { stand: l.stand, sinds: l.sinds, bewaarTot: l.bewaarTot },
      contract: contract.van(t.org),
      beweringen: rijen,
      toonbaar: rijen.filter(r => r.mag).map(r => r.id),
      platformbreed: Object.assign({
        wat: 'De SLO-doelen en de beschikbaarheidscijfers gaan over de hele server en niet over deze organisatie.',
        waar: 'SLO.md en /api/metrics',
        nietGemeten: 'Er is geen meting per ORGANISATIE: de telling gaat per routepatroon en draagt geen tenant. Er staat hier daarom geen beschikbaarheidscijfer voor u. Wat er wel is, is de meting per CAPABILITY hieronder -- daarmee is te zien of een storing zat in een onderdeel dat u gebruikt.'
      }, { perCapability: perCapability() }),
      let: 'Een scherm mag alleen tonen wat hierboven op mag:true staat. Wat op false staat, staat er met de reden -- ' +
        'weglaten leest als vergeten, en dan typt iemand het een keer met de hand.'
    };
  }

  return { stand, beweringen, slaVoorwaarden, laatsteBackup, BACKUP_DAGEN };
};
