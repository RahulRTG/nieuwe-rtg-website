/* Guest OS (deellaag): BEZORGEN EN AFHALEN vanaf de ledenapp.

   De poort is hier `auth` en niet `gastAuth`. Dat is geen inconsistentie maar
   het kanaalverschil: aan tafel bewijst de QR dat je er bent, thuis bestaat dat
   bewijs niet en moet er iemand bereikbaar zijn. Wat er ONDER ligt is identiek
   (rekening, orderlaag, idempotentie en audit).

   DE VOLGORDE IS GEDRAG. Een bezorgbestelling wordt in deze volgorde
   opgebouwd: eerst de zone (mag het hier, wat kost het), dan het mandje (de
   regels), dan het tijdslot (kan de keuken het aan). Andersom reserveer je
   keukenminuten voor een bestelling die buiten de zone valt, en dan knijpt de
   rem een keuken dicht voor een rit die nooit gaat rijden. */
'use strict';
const { werkStaat } = require('../../db/blijvend');

module.exports = (kern) => {
  const { app, auth, schoon, findSupplier, horeca, orderlaag, buitenshuis, bezorglaag, beleid, stuur, naad } = kern;

  /* De codenaam van het lid. Nooit de echte naam en nooit de sleutel: de
     identiteitskluis blijft gescheiden, ook als de bezorger voor de deur staat
     -- die krijgt een adres, geen personalia. */
  /* De handle van een lid op een rekening komt uit kern/gast/naad.js, dezelfde
     als in foodcourt.js: anders vinden je bezorgbestellingen en je mandje
     elkaar niet meer, zonder enige foutmelding. */
  const handleVan = naad.handleVanReq;

  const zaakVan = (req, res) => {
    const s = findSupplier(schoon((req.body || {}).zaak, 30));
    if (!s) { res.status(404).json({ error: 'Deze zaak kennen we niet.', code: 'zaak-onbekend' }); return null; }
    return s;
  };

  const betaalBuiten = require('./betalen-buiten')({ kern, zaakVan, handleVan,
    horeca, orderlaag, naad });

  const korting = kern.rtgEten.korting; // kern/eten/kortingscode.js, een instantie (opzet/kernlaag5f.js)
  const checkoutVan = require('./checkout-buiten')({ kern, horeca, bezorglaag, beleid, schoon, korting });

  const publiekCheckout = (uit) => {
    const schoonUit = Object.assign({}, uit);
    delete schoonUit._check; delete schoonUit._korting;
    return schoonUit;
  };

  // de promotiecode: rem op raden en de atomaire claim (./korting-buiten.js)
  const { lidVan, geremd, telMislukt, claimVoor, zetKorting } = require('./korting-buiten')({ kern, korting });
  const { herhaling, zetBetaalwijze } = require('./herhaling-buiten')({ kern, horeca, orderlaag, naad, betaalBuiten, save: kern.save });

  require('./controle-buiten')({ kern, zaakVan, bezorglaag, checkoutVan, publiekCheckout, geremd, telMislukt, lidVan, betaalBuiten });
  require('./profiel-buiten')({ kern, zaakVan, horeca, bezorglaag, beleid, schoon });

  const wis = (code, rek) => { delete horeca.H(code).rekeningen[rek.id]; kern.save(); };

  /* ---------- bestellen ---------- */
  async function bestelBuiten(req, res, kanaal) {
    const s = zaakVan(req, res); if (!s) return;
    const b = req.body || {};
    const handle = handleVan(req);
    // dezelfde knop nog eens gaat voor elke keuring hieronder: die is voor een nieuwe bestelling
    if (herhaling(req, res, s, kanaal, handle)) return;
    if (geremd(req, res)) return;

    /* Eerst het HELE mandje en de zone, dan pas een rekening openen. Dezelfde
       functie voedt de controlesheet in de app, maar de server voert hem hier
       opnieuw uit: een oude of aangepaste browser kan de grens niet omzeilen. */
    const voorbeeld = checkoutVan(s, b.zakelijk ? { ...b, fooiCenten: 0 } : b, kanaal, lidVan(req));
    if (voorbeeld.error) return stuur(res, voorbeeld);
    telMislukt(req, voorbeeld);
    /* Een vol slot houdt de oude, herstelbare API-belofte: de regels worden
       aangenomen en het antwoord noemt een alternatief. De nieuwe checkout
       voorkomt dat normale schermgebruikers zover komen, maar een oudere app
       verliest zijn bestelling niet. Andere blokkades openen niets. */
    if (!voorbeeld.bevestigbaar && (voorbeeld.blokkadeCode !== 'slot-vol' || b.zakelijk))
      return res.status(409).json({ error: voorbeeld.blokkade,
        code: voorbeeld.blokkadeCode, checkout: publiekCheckout(voorbeeld) });
    const check = voorbeeld._check;

    const zak = kern.rtgEten.lus.zakelijk.vraag(lidVan(req), b, s.code, voorbeeld.totaalCenten); // op rekening van een bedrijf
    if (zak && zak.error) return stuur(res, zak);
    const lop = buitenshuis.lopende(s.code, kanaal, handle, { eigen: !!zak });
    if (lop.error) return stuur(res, lop);
    const rek = lop.rekening; rek.koperPas = rek.koperPas || req.session.tier; // commissie
    const betalingLoopt = betaalBuiten.bewaakRekening(rek);
    if (betalingLoopt) return res.status(betalingLoopt.status).json(betalingLoopt);

    // de promotiecode telt atomair VOOR de bestelling; mislukt die, dan komt hij terug
    const claim = await claimVoor(req, res, s, voorbeeld, rek, handle); if (!claim) return zak ? wis(s.code, rek) : undefined;
    const kaart = kern.gastKaartVanZaak(s.code);
    const uit = orderlaag.bestel(s.code, rek, lop.deelnemer, {
      items: b.items, allergie: schoon(b.allergie, 120) || null,
      idem: b.idem, apparaat: schoon(b.apparaat, 40) || null,
      kaartVan: id => buitenshuis.bestelProduct(kaart.find(x => x.id === id))
    });
    if (uit.error) { await claim.geefTerug(); if (zak) wis(s.code, rek); return stuur(res, uit); }
    if (uit.herhaald && !(orderlaag.herhaling.vind(s.code, b.idem) || {}).half) return res.json(uit);

    /* Nu pas het tijdslot. Lukt dat niet, dan staat de bestelling er wel maar
       zonder tijd -- en het antwoord zegt welk slot wel kan. Terugdraaien van
       de regels zou erger zijn: dan is de bestelling weg en moet de gast alles
       opnieuw kiezen omdat het een kwartier te druk was. */
    let slot = null;
    if (b.tijd) {
      const minuten = Math.max(5, Math.min(120, (rek.regels || []).length * 5));
      slot = kern.rtgEten.lus.neemSlot(s.code, rek, { datum: b.datum, tijd: b.tijd, minuten });
      if (slot.error && zak) { await claim.geefTerug(); wis(s.code, rek); return stuur(res, slot); } // een halve zakelijke bestelling bestaat niet
      if (slot.error) {
        orderlaag.herhaling.zetHalf(s.code, b.idem, true); // met een andere tijd maakt dezelfde knop haar af
        werkStaat();
        return res.status(slot.status || 409).json(Object.assign({}, slot,
          { bestellingStaat: true, rekeningId: rek.id,
            let: 'Je bestelling staat klaar maar heeft nog geen tijd. Kies een ander tijdslot.' }));
      }
    }

    if (kanaal === 'bezorging') {
      buitenshuis.zetBezorging(rek, { adres: b.adres, postcode: b.postcode, lat: b.lat, lng: b.lng,
        zone: check.zone, kostenCenten: check.kostenCenten, datum: b.datum, tijd: b.tijd, opmerking: b.opmerking });
      /* De bezorgkosten opnieuw uitrekenen NA het mandje: gratis-vanaf hangt aan
         het bedrag, en dat weet je pas als de regels erop staan. */
      const na = bezorglaag.bezorgCheck(s.code, s, { postcode: b.postcode, lat: b.lat, lng: b.lng,
        bedragCenten: (rek.regels || []).filter(r => !r.bezorgkosten).reduce((t, r) => t + r.centen * r.aantal, 0) });
      buitenshuis.zetBezorgkosten(rek, na.kostenCenten || 0, check.zone ? check.zone.naam : null);
      rek.bezorg.kostenCenten = na.kostenCenten || 0;
      if (!na.haaltMinimum) rek.bezorg.tekort = na.tekort;
      else delete rek.bezorg.tekort;
    } else {
      buitenshuis.zetAfhaal(rek, { datum: b.datum, tijd: b.tijd, opmerking: b.opmerking });
    }
    rek.fooiCenten = voorbeeld.fooiCenten || 0;
    zetKorting(rek, voorbeeld);
    rek.prijsversie = voorbeeld.prijsversie;
    if (zak) kern.rtgEten.lus.zakelijk.plaats(rek, zak.kenmerk);
    else zetBetaalwijze(rek, b.betalingWijze); // en daarmee of de keuken al mag beginnen
    orderlaag.herhaling.zetHalf(s.code, b.idem, false);
    orderlaag.audit(rek, { actor: handle, bron: 'gast', apparaat: schoon(b.apparaat, 40) || null,
      wat: kanaal, naar: (b.tijd || 'zonder tijd') });
    // online betaald meldt zich pas na de betaling (./betalen-buiten.js)
    if (!zak && rek.betaalVoorkeur !== 'online') kern.rtgEten.lus.nieuweBestelling(s.code, rek);
    kern.save();

    res.json({ ok: true, kanaal, toegevoegd: uit.toegevoegd, bevestiging: uit.bevestiging || null,
      bezorg: rek.bezorg || null, afhaal: rek.afhaal || null,
      slot: slot && slot.ok ? { datum: slot.datum, tijd: slot.tijd } : null,
      tekort: rek.bezorg && rek.bezorg.tekort ? rek.bezorg.tekort : 0,
      rekening: orderlaag.gastBeeld(rek, lop.deelnemer) });
  }

  /* De gegevenspoort staat HIER en niet in bestelBuiten(). Twee redenen, en de
     tweede is de echte: een lezer ziet aan de route zelf welke gegevens hij
     eist, en de keuring leest de body van de route (check.js regel over derde
     partijen) -- een poort die in een hulpfunctie wegkruipt, is een poort die
     de handhaver niet kan zien. Bezorging vraagt telefoon EN adres, want er
     komt iemand langs; afhalen alleen een nummer, want de tas ligt klaar op een
     code en een adres zou meer zijn dan nodig. */
  app.post('/api/gast/bezorg/bestel', auth, async (req, res) => {
    if (kern.gegevensStop(req, res, 'bezorging')) return;
    await bestelBuiten(req, res, 'bezorging');
  });
  app.post('/api/gast/afhaal/bestel', auth, async (req, res) => {
    if (kern.gegevensStop(req, res, 'bestelling')) return;
    await bestelBuiten(req, res, 'afhaal');
  });

  require('./mijn-buiten')({ kern, zaakVan, handleVan, horeca, orderlaag,
    buitenshuis, findSupplier, stuur });
};
