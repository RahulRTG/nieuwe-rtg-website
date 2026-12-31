/* RTG Podium, deelbestand "kaartterug": HET GELD VAN EEN KAARTJE TERUG.

   WANNEER EEN KOPER ZIJN GELD TERUG KAN HALEN, ook als de maker niets doet:
   - het evenement is afgelast;
   - er is een halve dag na de begintijd nog niet uitgezonden;
   - de maker heeft hem geblokkeerd voordat er werd uitgezonden;
   - de maker staat zelf annuleren toe en het is nog op tijd (./zelfannuleren.js).
   Dat wordt gerekend bij het lezen; er loopt geen klok.

   EERST HET GELD, DAN DE STATUS. Elke verkoop draagt een eigen sleutel voor zijn
   teruggave, dus twee keer klikken geeft niet twee keer geld. Lukt een teruggave
   niet, dan blijft de verkoop open staan en ziet de maker hoeveel er nog moet.

   Krijgt de gedeelde ctx van kern/podium/index.js. */
'use strict';
const UITBLIJVEN = 12 * 3600 * 1000;    // zo lang na de begintijd zonder uitzending mag het geld terug
const tijd = iso => new Date(iso).getTime();
const zelf = require('./zelfannuleren');
const eur = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');

const ONZEKER = 'RTG Pay heeft uw betaling nog niet bevestigd. Is er afgeschreven, dan krijgt u vanzelf uw kaartje of uw geld terug.';
module.exports = (ctx) => {
  const { save, nu, codenaamVan, notify, pay, poort } = ctx;
  const P = ctx.opslag;
  const open = v => v.stand === 'betaald' && !!v.koper;

  /* waarom dit geld terug kan, of null als het kaartje gewoon geldt */
  function reden(k, v) {
    if (!open(v)) return null;
    if (v.laat) return v.laat;
    if (v.wegAt) return 'U annuleerde dit kaartje.';
    if (v.afgelast) return 'Het evenement gaat niet door.';
    if (v.uitgezonden) return null;
    // alleen als de MAKER blokkeert: anders annuleert een koper zelf, door de maker te blokkeren
    if ((k.geblokkeerd || []).includes(v.koper) || poort.blokkeerde(k.key, v.koper)) return 'U kunt dit kanaal niet meer bekijken.';
    if (v.start && Date.now() > tijd(v.start) + UITBLIJVEN) return 'Er is niet uitgezonden.';
    return null;
  }

  /* ---- het geld terug ---- */
  async function geefTerug(k, v) {
    if (v.stand !== 'betaald') return true;
    let r;
    try {
      r = await pay.stuur({ van: codenaamVan(k.key), aanCodenaam: codenaamVan(v.koper), centen: v.centen,
        oms: 'Podium · kaartje terug ' + k.naam, idem: 'podiumkaartterug:' + v.id, soort: 'podium' });
    } catch (e) { r = { error: 'onbekend' }; }
    if (r.error) return false;
    if (v.stand !== 'betaald') return true; // een tweede klik wachtte op dezelfde betaling
    v.stand = 'terug'; v.terugAt = nu();
    k.verdiend = Math.max(0, Math.round((k.verdiend || 0) - v.centen));
    // wie zelf annuleerde is zijn toegang al kwijt, en kan intussen een nieuw kaartje hebben
    if (!v.wegAt && k.kaartjes && k.kaartjes[v.koper] === v.tot) delete k.kaartjes[v.koper];
    if (!v.wegAt && (k.kijkers || {})[v.koper]) delete k.kijkers[v.koper];
    save();
    notify(v.koper, { title: 'RTG Podium', scope: 'podium', link: '/apps/podium.html?zone=evenement',
      body: (v.afgelast ? '"' + v.titel + '" gaat niet door. ' : 'Uw kaartje voor "' + v.titel + '" is terugbetaald. ') + eur(v.centen) + ' staat weer op uw RTG-saldo.' });
    return true;
  }

  /* De koper haalt zijn geld zelf terug. De kaart van de maker wordt daar niet voor
     belast: dit is niet zijn klik. Heeft hij te weinig saldo, dan hoort hij dat er een
     teruggave wacht. */
  async function terugvragen(key, verkoopId) {
    for (const k of P.kijk('podiumKanalen')) {
      const v = (k.kaartVerkoop || []).find(x => x.id === verkoopId && x.koper === key);
      if (!v) continue;
      if (v.stand === 'terug') return { status: 409, error: 'Uw geld is al terug.' };
      if (!reden(k, v)) {
        if (!zelf.mag(k, v)) return { status: 409, error: 'Dit kaartje is geldig. ' + zelf.tekst(k, v) + ' Gaat het evenement niet door, dan krijgt u uw geld terug.' };
        /* Zelf geannuleerd, en dat blijft zo: de deur gaat dicht en de maker hoort het. Heeft
           hij nu te weinig saldo, dan staat het geld open, ook als de tijd intussen voorbij is. */
        v.wegAt = nu(); if (k.kaartjes && k.kaartjes[key] === v.tot) delete k.kaartjes[key];
        save();
        notify(k.key, { title: 'RTG Podium', scope: 'podium', link: '/apps/podium.html?zone=evenement', body: 'Een koper annuleerde een kaartje voor "' + v.titel + '" (' + eur(v.centen) + '). De plek is weer vrij.' });
      }
      const wacht = { status: 409, error: 'De maker heeft nu te weinig saldo en heeft daar bericht van. Probeer het later opnieuw, of dien een klacht in.' };
      if (pay.saldoVan(pay.rekLid(codenaamVan(k.key))) >= v.centen)
        return await geefTerug(k, v) ? { status: 200, ok: true, centen: v.centen } : { status: 502, error: 'Terugbetalen lukte nu niet. Probeer het later opnieuw.' };
      if (!v.gevraagd) {
        v.gevraagd = nu(); save();
        notify(k.key, { title: 'RTG Podium', scope: 'podium', link: '/apps/podium.html?zone=evenement',
          body: 'Een koper van "' + v.titel + '" vraagt ' + eur(v.centen) + ' terug. Uw saldo is te laag; vul het aan en geef het terug bij Mijn kanaal.' });
      }
      return wacht;
    }
    return { status: 404, error: 'Dit kaartje vinden we niet.' };
  }

  /* De eigen kaartjes van een lid, over alle kanalen heen. */
  function mijnKaartjes(key) {
    const verkocht = P.kijk('podiumKanalen').flatMap(k => (k.kaartVerkoop || []).filter(v => v.koper === key).map(v => [k, v])), uit = [];
    for (const [k, v] of (ctx.evenement ? ctx.evenement.naloop.onzeker(key) : []).concat(verkocht)) {
      const waarom = v.onzeker ? ONZEKER : reden(k, v), vast = !v.onzeker;
      uit.push({ id: v.id, kanaal: k.naam, titel: v.titel, start: v.start, tot: v.tot, centen: v.centen, at: v.at,
        stand: v.onzeker ? 'onzeker' : v.stand === 'terug' ? 'terug' : v.afgelast ? 'afgelast' : tijd(v.tot) < Date.now() ? 'voorbij' : 'geldig', waarom, kanTerug: vast && !!waarom,
        kanWeg: !waarom && zelf.mag(k, v), annuleren: v.stand === 'terug' || waarom || tijd(v.tot) < Date.now() ? null : zelf.tekst(k, v) });
    }
    return uit.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 30);
  }

  return { reden, open, geefTerug, terugvragen, mijnKaartjes };
};
