/* RTG Eten (kern): DE LUS ROND EEN BESTELLING -- wie hoort wat, en hoe loopt
   het af als er niemand antwoordt.

   Een bestelling die bij ontvangst wordt betaald, kwam stil binnen: alleen een
   open scherm zag haar. En de gast hoorde nooit iets. Hier staat voor allebei de
   kanten een bewaarde melding, uit een plek, zodat niet elke deur zijn eigen
   zinnen verzint.

   DE GAST WORDT GEVONDEN OP ZIJN CODENAAM (keyVanCodenaam). Zijn sleutel komt
   niet op de rekening van de zaak te staan. Een gast zonder account heeft geen
   codenaam in de gids en krijgt dus geen melding; hij ziet de stand wel.

   NIEMAND ANTWOORDT. Beide schermen vragen bij het lezen eerst `loopNa`, en de
   uurronde van het huis (opzet/verloopronde.js) doet hetzelfde voor wie niet kijkt. Is een bestelling na haar termijn niet aangenomen en is
   er online niets betaald, dan vervalt zij. Is er WEL online betaald, dan
   beslist geen termijn over het geld: de gast hoort dat hij zelf kan annuleren
   en de zaak hoort dat er iemand wacht. */
'use strict';

const klok = require('../../lib/klok');
const tijdzone = require('../tijdzone');
const { OPEN_KANALEN } = require('./orderbeeld-basis');

const TERMIJN_UREN = 3;          // na het bestellen, of na de afgesproken tijd als die later is
const KLACHT_HERINNER_UREN = 24; // daarna hoort de zaak nog een keer dat er een klacht open staat
const UUR = 3600000;
const euro = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');

const STAND = {
  geaccepteerd: ['Bestelling aangenomen', 'De zaak heeft je bestelling aangenomen.'],
  'in-bereiding': ['In de keuken', 'De keuken is met je bestelling begonnen.'],
  klaar: ['Bestelling klaar', 'Je bestelling is klaar.'],
  onderweg: ['Onderweg', 'Je bestelling is onderweg naar je toe.'],
  geleverd: ['Bezorgd', 'Je bestelling is bezorgd. Eet smakelijk.'],
  opgehaald: ['Opgehaald', 'Je bestelling is opgehaald. Eet smakelijk.']
};

module.exports = (kern) => {
  const { save, findSupplier } = kern;
  const horeca = require('../horeca')(kern);
  const bezorglaag = require('../horeca/bezorglaag')({ save, horeca, haversine: kern.haversine });
  const voorraad = require('../horeca/voorraadboeking')({ keuken: kern.keuken, nu: horeca.nu });
  const stoppen = require('./stoppen')({ horeca, save, voorraad, bezorglaag, korting: kern.etenKorting,
    zaakVan: findSupplier, werkStaat: require('../../db/blijvend').werkStaat });

  /* Een melding mag de handeling nooit laten mislukken: de stand staat er al. */
  async function meldGast(zaakcode, rek, title, body) {
    try {
      const lid = await kern.keyVanCodenaam(rek.gastId);
      if (!lid || !lid.key) return false;
      const s = findSupplier(zaakcode);
      kern.notify(lid.key, { icon: 'horeca', title: (s ? s.name : 'RTG Eten') + ': ' + title, body, scope: 'eten' });
      return true;
    } catch (e) { return false; }
  }
  function meldZaak(zaakcode, title, body) {
    try { kern.notifySupplier(zaakcode, { icon: 'horeca', title, body, scope: 'eten' }); return true; } catch (e) { return false; }
  }
  const zakelijk = require('./zakelijk')({ horeca, save, findSupplier, stoppen, voorraad, meldZaak, meldBestelling: (c, r) => nieuweBestelling(c, r), tijdVan: (c, r) => afgesproken(c, r) });
  const watVoor = rek => (rek.kanaal === 'bezorging' ? 'Bezorging' : 'Afhalen') + ((rek.bezorg || rek.afhaal || {}).tijd
    ? ' om ' + (rek.bezorg || rek.afhaal).tijd : '') + ' · ' + euro(horeca.totaal(rek).bruto);

  /* Een melding per bestelling, en bij een aanvulling nog een. Online betaald: pas na de betaling. */
  function nieuweBestelling(zaakcode, rek) {
    const n = (rek.regels || []).filter(r => !r.bezorgkosten).length;
    if (!n || rek.gemeldeRegels === n) return false;
    const titel = rek.gemeldeRegels ? 'RTG Eten: bestelling aangevuld' : 'RTG Eten: nieuwe bestelling';
    rek.gemeldeRegels = n;
    const controle = rek.regels.some(r => r.bevestiging === 'wacht') ? ' Er wacht een controle op u.' : '';
    return meldZaak(zaakcode, titel, watVoor(rek) + '.' + (rek.zakelijk ? ' Op factuur naar ' + rek.zakelijk.orgNaam + '.' : '') + controle);
  }
  function standGewijzigd(zaakcode, rek, naar) {
    const sleutel = naar === 'overgedragen' ? (rek.kanaal === 'afhaal' ? 'opgehaald' : null) : naar;
    const t = STAND[sleutel];
    if (!t || rek.gemeldeStand === sleutel) return Promise.resolve(false);
    rek.gemeldeStand = sleutel;
    return meldGast(zaakcode, rek, t[0], sleutel === 'klaar' && rek.kanaal === 'afhaal' ? 'Je bestelling is klaar om op te halen.' : t[1]);
  }

  // het keukenslot hoort bij de bestelling: een aanvulling of andere tijd geeft eerst het oude terug
  function neemSlot(zaakcode, rek, vraag) {
    const oud = rek.slot;
    if (oud) bezorglaag.geefSlotTerug(zaakcode, oud);
    const uit = bezorglaag.reserveerSlot(zaakcode, vraag);
    if (uit.error) { if (oud) bezorglaag.reserveerSlot(zaakcode, oud); return uit; }
    rek.slot = { datum: uit.datum, tijd: uit.tijd, minuten: uit.gereserveerd };
    return uit;
  }

  const geldZin = t => !t.centen ? '' : t.handmatig ? ' De zaak geeft je ' + euro(t.centen) + ' zelf terug.'
    : t.onderweg ? ' ' + euro(t.centen) + ' is onderweg terug naar je.' : ' ' + euro(t.centen) + ' is terugbetaald.';
  async function stop(zaakcode, rek, vraag) {
    const uit = await stoppen.stopBestelling(zaakcode, rek, vraag);
    if (!uit.nieuw) return uit;
    zakelijk.gestopt(rek, vraag.door === 'gast' ? 'gast' : 'verkoper');
    if (rek.nietVerstuurd) return uit; // de zaak wist van niets
    const reden = String(vraag.reden || '').replace(/\.$/, '');
    if (vraag.door === 'gast') meldZaak(zaakcode, 'RTG Eten: bestelling geannuleerd', 'De gast heeft geannuleerd. ' + watVoorKort(rek) + ' hoeft niet meer gemaakt te worden.');
    else await meldGast(zaakcode, rek, vraag.door === 'verlopen' ? 'Bestelling vervallen' : 'Bestelling gaat niet door', reden + '.' + geldZin(uit.terug));
    return uit;
  }
  const watVoorKort = rek => (rek.kanaal === 'bezorging' ? 'De bezorging' : 'De afhaalbestelling');

  const onbeantwoord = rek => ['open', 'betaald'].includes(rek.status) && !rek.stopt && !rek.geaccepteerdAt &&
    !stoppen.keukenBegon(rek) && (rek.regels || []).some(r => !r.bezorgkosten) && !(rek.fulfillment && rek.fulfillment.status);
  const besteldOp = rek => Math.max(0, ...(rek.regels || []).map(r => Date.parse(r.at) || 0), Date.parse(rek.geopendAt) || 0);
  // het afgesproken moment in de tijd van de zaak, of 0
  function afgesproken(zaakcode, rek) {
    const p = rek.bezorg || rek.afhaal || {}, m = /^(\d{2}):(\d{2})$/.exec(p.tijd || '');
    if (!m) return 0;
    const zone = tijdzone.zaakZoneOfHuis(findSupplier(zaakcode));
    const dag = p.datum || (rek.slot && rek.slot.datum) || tijdzone.datumIn(new Date(besteldOp(rek)), zone);
    return tijdzone.moment(dag, Number(m[1]) * 60 + Number(m[2]), zone).getTime() || 0;
  }
  function verlooptOp(zaakcode, rek) {
    return Math.max(besteldOp(rek), afgesproken(zaakcode, rek)) + TERMIJN_UREN * UUR;
  }

  async function loopEenNa(zaakcode, rek) {
    if (!OPEN_KANALEN.includes(rek.kanaal)) return;
    const nu = klok.nu();
    if (await stoppen.maakTerugAf(zaakcode, rek) && !stoppen.terugOpen(rek))
      await meldGast(zaakcode, rek, 'Geld terug', geldZin(stoppen.terugVan(rek)).trim());
    if (onbeantwoord(rek) && nu > verlooptOp(zaakcode, rek)) {
      if (!(rek.betalingen || []).length) await stop(zaakcode, rek, { door: 'verlopen', wie: 'systeem',
        reden: rek.betaalVoorkeur === 'online' ? 'Er is niet betaald, dus de bestelling is vervallen' : 'De zaak heeft niet op tijd geantwoord' });
      else if (!rek.wachtOpZaak && rek.betalingen.some(b => b.waarheidId)) {
        rek.wachtOpZaak = horeca.nu(); save();
        meldZaak(zaakcode, 'RTG Eten: betaalde bestelling wacht nog', watVoor(rek) + '. Neem haar aan of weiger haar; de gast kan ook zelf annuleren.');
        await meldGast(zaakcode, rek, 'Nog geen antwoord', 'De zaak heeft je bestelling nog niet aangenomen. Je kunt haar annuleren; dan krijg je je geld terug.');
      }
    }
    const n = (rek.nietThuis || [])[(rek.nietThuis || []).length - 1];
    if (n && !n.besluit && !n.herinnerdAt && nu > (Date.parse(n.at) || nu) + KLACHT_HERINNER_UREN * UUR) {
      n.herinnerdAt = horeca.nu(); save();
      meldZaak(zaakcode, 'RTG Eten: bezorging wacht op uw besluit', 'Er was niemand thuis. Opnieuw bezorgen of terug naar de zaak?');
    }
    const i = rek.incident;
    if (i && !i.opgelostAt && !i.herinnerdAt && nu > (Date.parse(i.at) || nu) + KLACHT_HERINNER_UREN * UUR) {
      i.herinnerdAt = horeca.nu(); save();
      meldZaak(zaakcode, 'RTG Eten: klacht wacht op antwoord', 'Een gast wacht nog op een antwoord over een bestelling.');
    }
  }
  const lopen = new Map();
  function loopNa(zaakcode, rekeningen) {
    if (lopen.has(zaakcode)) return lopen.get(zaakcode);
    const p = (async () => { for (const r of rekeningen) { try { await loopEenNa(zaakcode, r); } catch (e) { /* de volgende lezing probeert het weer */ } } })()
      .finally(() => lopen.delete(zaakcode));
    lopen.set(zaakcode, p);
    return p;
  }

  async function loopAllesNa() {
    for (const code of horeca.zaakcodes()) await loopNa(code, Object.values(horeca.Hlees(code).rekeningen || {}));
  }

  return Object.freeze({ meldGast, meldZaak, nieuweBestelling, standGewijzigd, neemSlot, stop, loopNa, loopAllesNa,
    zakelijk, voorraad, magStoppen: stoppen.magStoppen, laatGeld: stoppen.laatGeld, keukenBegon: stoppen.keukenBegon,
    terugVan: stoppen.terugVan, TERMIJN_UREN });
};
