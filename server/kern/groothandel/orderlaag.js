/* Groothandel (deelmodule): de orderketen: bestellen, de statusketen
   (aangevraagd -> geleverd), annuleren, de lijsten voor koper en
   groothandel, verbruik en het slimme bijbestelvoorstel. orders en markt
   komen via de context binnen nadat kern/groothandel.js de
   assortimentlaag heeft gemount. */
module.exports = (ctx) => {
  const { db, save, crypto, findSupplier, notify, notifySupplier, sseToSupplier, sseToCustomer, sseToOffice, anthropic, bijGeleverd,
    GH_FUNCTIES, GH_KETEN, GH_KLAAR, CATEGORIEEN,
    id, nu, schoon, getal, isGroothandel, defaults, kijk, functieAan, klantSoortVan, functieVoorKlant, prijsVoor } = ctx;
  const { functieLijst, zetFunctie, zetProduct, zetVoorraad, orders, actieveGroothandels, publiekProduct, markt } = ctx;
  const { publiekeOrder, mijnBestellingen, inkomend } = require('./orderbeeld')({ orders, klantSoortVan, GH_KLAAR });
  const lus = require('./leverlus')(ctx);
  function plaatsBestelling(groothandelCode, koper, regelsIn, opts) {
    opts = opts || {};
    const s = findSupplier(groothandelCode);
    if (!isGroothandel(s)) return { status: 404, error: 'Groothandel niet gevonden.' };
    const soort = klantSoortVan(koper);
    /* Een herhaalsleutel per bestelling (19 oktober 2026): een dubbele tik of een
       herhaling na afbreken maakte een tweede bestelling en hield de voorraad
       twee keer vast (voltooiproef tab:bestellen). Ook na een herstart. */
    const idem = typeof opts.idem === 'string' && opts.idem.trim() ? opts.idem.trim().slice(0, 80) : null;
    const al = idem && orders().find(o => o.idem === idem && o.klant.soort === soort && o.klant.id === koper.id);
    if (al) return { status: 200, ok: true, order: publiekeOrder(al, 'klant'), herhaald: true };
    const fnodig = functieVoorKlant(soort);
    if (!functieAan(s, fnodig)) return { status: 409, error: 'Deze groothandel levert niet aan dit type klant.' };
    const bezorgen = opts.bezorgen !== false;
    if (bezorgen && !functieAan(s, 'bezorgen')) return { status: 409, error: 'Deze groothandel bezorgt niet; kies afhalen.' };
    if (!bezorgen && !functieAan(s, 'afhalen')) return { status: 409, error: 'Afhalen kan hier niet; kies bezorgen.' };
    const g = defaults(s);
    const regels = [];
    let subtotaal = 0;
    /* EERST nakijken, PAS DAARNA afboeken. De aftrek stond in de lus met een
       bodem (Math.max(0, voorraad - aantal)) en zonder te kijken of het paste;
       annuleren zette daarna de VOLLE hoeveelheid terug, dus elke rondgang blies
       de voorraad op met het verschil. Heen en terug horen elkaars omgekeerde te
       zijn. Per product optellen: twee regels moeten ook samen passen. */
    const nodig = new Map();
    for (const r of (Array.isArray(regelsIn) ? regelsIn : [])) {
      const p = g.producten.find(x => x.id === r.productId && x.actief);
      if (!p) continue;
      const aantal = Math.max(0, Math.round(Number(r.aantal) || 0));
      if (aantal <= 0) continue;
      const prijs = prijsVoor(p, soort);
      const som = (nodig.get(p.id) || 0) + aantal;
      if (typeof p.voorraad === 'number' && p.voorraad < som)
        return { status: 409, error: 'Van ' + p.naam + ' ligt er nog ' + p.voorraad + ' ' + (p.eenheid || 'stuks') + '; pas de hoeveelheid aan.' };
      nodig.set(p.id, som);
      // keukenArtikel: het artikel van de koper (uit het inkoopadvies), alleen in diens eigen keuken.
      const ka = r.keukenArtikel ? schoon(r.keukenArtikel, 40) : '';
      regels.push(Object.assign({ productId: p.id, naam: p.naam, eenheid: p.eenheid, aantal, prijs }, ka ? { keukenArtikel: ka } : {}));
      subtotaal += prijs * aantal;
    }
    if (!regels.length) return { status: 400, error: 'Kies minstens een product.' };
    /* Boven de grens van de zaak zelf wacht de bestelling van een medewerker op een
       manager; de groothandel hoort dan nog niets (./leverlus.js). */
    const akkoord = lus.akkoordNodig({ soort, id: koper.id }, subtotaal, opts.aanvrager), stand = akkoord ? 'wacht-akkoord' : 'aangevraagd';
    const order = {
      ref: id('GH').toUpperCase(), groothandelCode: s.code, groothandelNaam: s.name,
      klant: { soort, id: koper.id, naam: koper.naam || 'Klant' },
      regels, subtotaal: Math.round(subtotaal * 100) / 100, bezorgen,
      soort: soort === 'lid' ? 'boodschappen' : soort === 'groothandel' ? 'doorverkoop' : 'b2b',
      bron: opts.bron === 'ai' ? 'ai' : 'handmatig', status: stand, at: nu(), stappen: [{ status: stand, at: nu() }],
      ...(idem ? { idem } : {}), ...(akkoord ? { akkoord } : {})
    };
    if (!akkoord) lus.telBij(order, regels, -1);
    orders().unshift(order);
    db.data.groothandelOrders = orders().slice(0, 20000);
    save();
    if (akkoord) lus.meldWacht(order); else lus.meldNieuw(order);
    return { status: 200, ok: true, order: publiekeOrder(order, 'klant') };
  }

  // De gereserveerde voorraad terug op de plank. Een order valt maar een keer uit
  // de keten (geannuleerd en geweigerd staan allebei in GH_KLAAR), dus dubbel kan niet.
  const voorraadTerug = o => lus.telBij(o, o.regels, 1);

  /* `van`: de stand die het scherm zag. Een dubbele tik op "Volgende stap" sloeg
     anders een stap over (bevestigd -> onderweg); nu is de tweede een 409. */
  function orderVerder(groothandelCode, ref, actie, actor, van) {
    const o = orders().find(x => x.ref === ref && x.groothandelCode === groothandelCode);
    if (!o || o.status === 'wacht-akkoord') return { status: 404, error: 'Bestelling niet gevonden.' };
    if (GH_KLAAR[o.status]) return { status: 409, error: 'Deze bestelling is al afgerond.' };
    if (van && van !== o.status) return { status: 409, error: 'Deze bestelling staat al op ' + o.status + '.' };
    // weigeren is ook een niet-doorgegane bestelling: voorraad terug. Dat gebeurde
    // alleen bij annuleren, dus een geweigerde order bleef als verkocht afgeboekt.
    if (actie === 'weiger') { o.status = 'geweigerd'; voorraadTerug(o); }
    else if (actie === 'verder') { const volgende = GH_KETEN[o.status]; if (!volgende) return { status: 409, error: 'Geen volgende stap.' }; o.status = volgende; }
    else return { status: 400, error: 'Onbekende actie.' };
    o.stappen.push({ status: o.status, at: nu(), door: (actor && actor.name) || null });
    /* Geleverd bij een zaak: de keukenvoorraad vult zich aan en de bestelling
       houdt bij wat er is ingeboekt. Een fout houdt de levering niet tegen
       (de dozen staan er al), maar wordt niet meer stil ingeslikt. */
    if (o.status === 'geleverd' && o.klant.soort !== 'lid' && bijGeleverd) {
      const niet = reden => o.regels.map(x => ({ naam: x.naam, reden }));
      try {
        const r = bijGeleverd(o);
        o.ontvangst = r ? { geboekt: r.geboekt, nietGeboekt: r.nietGeboekt, at: nu() }
          : { geboekt: 0, nietGeboekt: niet('deze zaak heeft geen keukenvoorraad'), at: nu() };
      } catch (e) {
        o.ontvangst = { geboekt: 0, nietGeboekt: niet('inboeken mislukt'), fout: true, at: nu() };
      }
    }
    save();
    const mist = o.ontvangst && o.ontvangst.nietGeboekt.length;
    notifKlant(o, o.status === 'geweigerd' ? 'Bestelling geweigerd'
      : 'Bestelling: ' + o.status + (mist ? ' -- ' + mist + ' regel(s) niet in de keukenvoorraad ingeboekt' : ''));
    sseToSupplier(groothandelCode, 'sync', { scope: 'groothandel' });
    sseToOffice('sync', { scope: 'groothandel' });
    return { status: 200, ok: true, status2: o.status };
  }
  function notifKlant(o, tekst) {
    if (o.klant.soort === 'lid') { sseToCustomer(o.klant.id, 'sync', { scope: 'groothandel' }); notify(o.klant.id, { icon: '\u{1F6D2}', title: o.groothandelNaam, body: tekst, scope: 'orders' }); }
    else { sseToSupplier(o.klant.id, 'sync', { scope: 'inkoop' }); notifySupplier(o.klant.id, { icon: '\u{1F4E6}', title: o.groothandelNaam, body: tekst }); }
  }
  ctx.notifKlant = notifKlant;
  function annuleer(koper, ref) {
    const o = orders().find(x => x.ref === ref && x.klant.soort === klantSoortVan(koper) && x.klant.id === koper.id);
    if (!o) return { status: 404, error: 'Bestelling niet gevonden.' };
    if (o.status === 'geannuleerd') return { status: 200, ok: true, herhaald: true };
    const lag = o.status === 'aangevraagd'; // anders wacht hij nog op akkoord en weet de groothandel van niets
    if (!lag && o.status !== 'wacht-akkoord') return { status: 409, error: 'Alleen een nog niet bevestigde bestelling kan geannuleerd worden.' };
    o.status = 'geannuleerd'; o.stappen.push({ status: 'geannuleerd', at: nu() });
    if (lag) { voorraadTerug(o); notifySupplier(o.groothandelCode, { icon: '\u{1F4E6}', title: 'Bestelling geannuleerd', body: o.klant.naam + ' · € ' + o.subtotaal + '. De voorraad is weer vrij.' }); }
    save();
    sseToSupplier(o.groothandelCode, 'sync', { scope: 'groothandel' });
    return { status: 200, ok: true };
  }

  /* Het slimme bijbestelvoorstel is een eigen onderwerp (verkoopdata lezen,
     schatten, matchen) en woont daarom in ./bijbestel; deze laag gaat over de
     orderketen zelf. Afgesplitst toen dit bestand de 10 KB passeerde. */
  const { bijbestelVoorstel } = require('./bijbestel')({ db, findSupplier, isGroothandel, kijk, functieAan, prijsVoor });

  return { lus, plaatsBestelling, orderVerder, annuleer, mijnBestellingen, inkomend, bijbestelVoorstel };
};
