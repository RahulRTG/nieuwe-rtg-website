/* DE VERKOOPAFSPRAAK: heeft deze zaak de commissieregels aanvaard, en sinds wanneer?

   ZONDER AKKOORD GEEN COMMISSIE. Partners van voor deze regels hebben 0 procent
   getekend. Dat blijft zo tot een manager van die zaak de nieuwe afspraak zelf
   aanvaardt; er is geen knop waarmee RTG dat voor hem doet.

   EEN TIJDLIJN EN GEEN STAND. Voor een bestelling geldt het tarief van het moment
   van bestellen, ook als de zaak daarna overstapt. Elke bestelling, rit en
   boeking draagt al haar tijdstip en de pas van de koper. Wat ontbrak was de
   kant van de zaak: die staat hier als rij `regimes`, waar alleen iets achteraan
   bij komt. `opMoment` leest daarin terug.

   HET ABONNEMENT MOET BEKEND ZIJN. Een zaak van voor de ladder draait op een
   terugval (./zaakabonnement.js). Die is bedoeld om niets af te pakken en niet
   om een tarief op te baseren, dus zo'n zaak kan pas aanvaarden als het kantoor
   haar abonnement heeft vastgelegd. */
'use strict';
const klok = require('../../lib/klok');
const matrix = require('./commissiematrix');

function maakVerkoopafspraak({ db, save, zaakAbonnement, nu }) {
  const tijd = nu || klok.nu;
  const eigen = require('../eigencollectie')({ db, domein: 'kern/commercie/verkoopafspraak', bezit: { verkoopafspraken: 'kaart' } });
  const alleAfspraken = () => eigen.kijk('verkoopafspraken');
  const zaakcode = c => String(c || '').toUpperCase();
  const afspraakVan = code => (Object.hasOwn(alleAfspraken(), zaakcode(code)) ? alleAfspraken()[zaakcode(code)] : null);

  /* Het abonnement van een zaak, als verkoper en ook als kopend bedrijf (./commissiematrix.js).
     Gratis, betaald of null: niet vastgelegd, of een contract dat eerst nagekeken moet worden. */
  function verkoperVan(code) {
    const a = zaakAbonnement.van(code);
    if (a.herkomst === 'voor-de-ladder' || a.controleNodig || !a.pas) return null;
    return a.pas === 'gratis' ? 'gratis' : 'betaald';
  }

  function aanvaardAfspraak(code, { versie, land, door, bron }) {
    const c = zaakcode(code), oud = afspraakVan(c);
    if (!c) return { status: 400, error: 'Welke zaak?' };
    if (versie !== matrix.VERSIE)
      return { status: 409, code: 'AFSPRAAK_VERSIE', error: 'Deze afspraak is intussen gewijzigd. Lees de nieuwe tekst en ga daarna akkoord.' };
    if (oud) return { status: 200, ok: true, herhaald: true, afspraak: oud };
    const landcode = String(land || '').toUpperCase();
    if (!/^[A-Z]{2}$/.test(landcode)) return { status: 400, error: 'Kies het land waar uw onderneming is gevestigd.' };
    if (!door) return { status: 403, error: 'Een afspraak vraagt een persoon op naam.' };
    const verkoper = verkoperVan(c);
    if (!verkoper) return { status: 409, code: 'ABONNEMENT_ONBEKEND',
      error: 'Het abonnement van uw zaak is nog niet vastgelegd, dus we weten niet welk percentage geldt. Vraag RTG om het vast te leggen.' };
    const at = tijd();
    /* Een platformdienst aan een Nederlandse onderneming: 21 procent. Voor elk
       ander land kiest een mens van het kantoor, na controle van het btw-nummer. */
    const btwProfiel = landcode === 'NL' ? 'nl-21' : null;
    const a = { code: c, versie, at, door: String(door).slice(0, 80), bron: bron || 'zaak', land: landcode, btwProfiel,
      regimes: [{ van: at, verkoper }] };
    eigen.bak('verkoopafspraken')[c] = a;
    save();
    return { status: 200, ok: true, afspraak: a };
  }

  /* Is het abonnement veranderd? Dan komt er een regel bij; oude regels blijven. */
  function peilAbonnement(code) {
    const a = afspraakVan(code);
    if (!a) return false;
    const verkoper = verkoperVan(code), laatste = a.regimes[a.regimes.length - 1];
    if (laatste.verkoper === verkoper) return false;
    /* De ronde peilt om de vijf minuten; de overstap zelf was eerder. Dat moment
       staat bij het abonnement en telt, zolang het niet voor de vorige regel ligt. */
    const s = zaakAbonnement.van(code).sinds, sinds = typeof s === 'number' ? s : Date.parse(s);
    const van = Number.isFinite(sinds) && sinds > laatste.van && sinds <= tijd() ? sinds : tijd();
    eigen.bak('verkoopafspraken')[a.code] = { ...a, regimes: [...a.regimes, { van, verkoper }] };
    save();
    return true;
  }
  const peilAlle = () => Object.keys(alleAfspraken()).filter(peilAbonnement).length;

  /* Welke afspraak gold er op dat tijdstip? null = nog geen afspraak, dus geen commissie. */
  function opMoment(code, at) {
    const a = afspraakVan(code), t = typeof at === 'number' ? at : Date.parse(at);
    if (!a || !Number.isFinite(t)) return null;
    const r = a.regimes.filter(x => x.van <= t).pop();
    return r ? { versie: a.versie, verkoper: r.verkoper, btwProfiel: a.btwProfiel } : null;
  }

  function zetAfspraakBtw(code, profiel, door) {
    const a = afspraakVan(code);
    if (!a) return { status: 404, error: 'Deze zaak heeft de verkoopafspraak nog niet aanvaard.' };
    if (!matrix.dienstprofiel(profiel)) return { status: 400, error: 'Kies een van de drie btw-behandelingen.' };
    if (a.btwProfiel === profiel) return { status: 200, ok: true, herhaald: true, code: a.code, btwProfiel: profiel };
    eigen.bak('verkoopafspraken')[a.code] = { ...a, btwProfiel: profiel, btwDoor: String(door || '').slice(0, 80), btwAt: tijd() };
    save();
    return { status: 200, ok: true, code: a.code, btwProfiel: profiel };
  }

  /* Wat er wettelijk op de factuur van RTG aan deze zaak hoort te staan. */
  function zetFactuurgegevens(code, g, door) {
    const a = afspraakVan(code), v = (w, n) => String(w == null ? '' : w).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
    if (!a) return { status: 409, error: 'Aanvaard eerst de verkoopafspraak.' };
    const nieuw = { naam: v(g.naam, 80), adres: v(g.adres, 80), plaats: v(g.plaats, 60),
      btwNummer: v(g.btwNummer, 20).toUpperCase().replace(/[\s.-]/g, '') || null };
    if (nieuw.naam.length < 2 || nieuw.adres.length < 4 || nieuw.plaats.length < 3)
      return { status: 400, error: 'Vul de naam, het adres en de postcode met plaats van uw onderneming in.' };
    if (nieuw.btwNummer && !/^[A-Z]{2}[A-Z0-9+*]{2,13}$/.test(nieuw.btwNummer))
      return { status: 400, error: 'Dit btw-nummer klopt niet. Het begint met de landcode, bijvoorbeeld NL.' };
    if (JSON.stringify(a.factuurgegevens || null) === JSON.stringify(nieuw)) return { status: 200, ok: true, herhaald: true, factuurgegevens: nieuw };
    eigen.bak('verkoopafspraken')[a.code] = { ...a, factuurgegevens: nieuw, factuurDoor: String(door || '').slice(0, 80), factuurAt: tijd() };
    save();
    return { status: 200, ok: true, factuurgegevens: nieuw };
  }

  /* De commissiestand per verkochte reis (./reisverkopen.js). Hij staat hier en niet op
     het reiscontract: dat is versievast en van de reisketen. */
  function reisstand(code, ref) {
    const r = (afspraakVan(code) || {}).reizen;
    return r && Object.hasOwn(r, ref) ? r[ref] : null;
  }
  function zetReisstand(code, ref, velden) {
    const a = afspraakVan(code);
    if (!a) throw new Error('Een reisstand vraagt een aanvaarde verkoopafspraak.');
    eigen.bak('verkoopafspraken')[a.code] = { ...a, reizen: { ...a.reizen, [ref]: { ...reisstand(code, ref), ...velden } } };
  }

  return { reisstand, zetReisstand, zetFactuurgegevens, afspraakVan, alleAfspraken: () => Object.values(alleAfspraken()), verkoperVan, aanvaardAfspraak,
    peilAbonnement, peilAlle, opMoment, zetAfspraakBtw };
}

module.exports = { maakVerkoopafspraak };
