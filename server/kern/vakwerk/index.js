/* Vakwerk: het slimme dashboard voor de dienstverlenende genres, de
   zelfstandige professional (zzp), de privechef (chef), wellness & spa
   (wellness) en bouw & installatie (bouw: timmerman, loodgieter,
   elektricien). Deze genres draaien op hetzelfde aanbod-/boekingsmodel
   (s.services + db.data.boekingen met de statusketen aangevraagd ->
   bevestigd -> afgerond). Deze module tilt ze naar hetzelfde niveau als de
   horeca- en hoteltorens: een vandaag-bord, de eerstvolgende afspraken, de
   aanvragen die op bevestiging wachten, omzet-KPI's en een genre-bewuste
   AI-assistent.

   Alles op codenaam: een boeking toont de codenaam van het lid, nooit de
   echte naam. Volgt het vaste kern-patroon maakVakwerk(state). Dit is de
   orkestrator: de genres, de gedeelde helpers en het bord wonen hier; de
   beschikbaarheid en tijdvakken in ./agenda, de AI-adviseur in ./advies. */

const { VAK_GENRES } = require('./genres');

function maakVakwerk({ db, save, anthropic, findSupplier, boekingenVanZaak, ordersVanZaak, schoon,
  crypto, notify, notifySupplier, sseToCustomer, sseToSupplier, boekingenVoegToe, bewerkCollectie }) {
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n || 200));
  const vandaagStr = () => new Date().toISOString().slice(0, 10);
  const rond = n => Math.round((Number(n) || 0) * 100) / 100;
  // datum, tijd en het rekenen met minuten staan in kern/agendatijd.js, gedeeld
  // met de capaciteitslaag: waar "wanneer" vandaan komt hoort op een plek
  const { datumVan, tijdVan, geldigeTijd, naarMin, naarTijd } = require('../agendatijd');
  // de dag waarop de omzet valt: betaald -> betaaldatum, anders de aanmaakdatum
  // dezelfde definitie als het gedeelde klantenboek; niet twee keer opschrijven
  const geldDag = require('../klantenboek').geldDag;

  function genreVan(s) { return s ? VAK_GENRES[s.type] : null; }
  function isVak(s) { return !!genreVan(s); }

  function publiek(b) {
    return {
      ref: b.ref, klant: b.customerCodename || 'Gast',
      dienst: (b.service && b.service.name) || 'Dienst',
      soort: (b.service && b.service.soort) || 'dienst',
      duurMin: (b.service && b.service.duurMin) || null,
      prijs: b.price || 0, wanneer: b.wanneer || null,
      datum: datumVan(b), tijd: tijdVan(b),
      status: b.status, paid: !!b.paid && !b.refunded,
      betaalMoment: b.betaalMoment || null,
      note: b.note || null
    };
  }

  /* Het bord: alles wat een dienstverlener op een dag wil zien, in een
     oogopslag. Onbetaalde vooraf-aanvragen (wacht-op-betaling) tellen nog
     niet als werk; die laten we buiten de werklijsten. */
  function bord(code) {
    const s = findSupplier(code);
    const g = genreVan(s);
    if (!g) return { status: 403, error: 'Dit dashboard is voor dienstverlenende zaken.' };

    const alle = (boekingenVanZaak(code) || []);
    const echt = alle.filter(b => b.status !== 'wacht-op-betaling'); // betaald of achteraf-aanvraag
    const actief = echt.filter(b => b.status === 'aangevraagd' || b.status === 'bevestigd');
    const vd = vandaagStr();

    const opTijd = arr => arr.slice().sort((a, b) =>
      String(a.wanneer || '9999').localeCompare(String(b.wanneer || '9999')));

    const vandaag = opTijd(actief.filter(b => datumVan(b) === vd)).map(publiek);
    const binnenkort = opTijd(actief.filter(b => datumVan(b) && datumVan(b) > vd)).slice(0, 25).map(publiek);
    const zonderDatum = actief.filter(b => !datumVan(b)).map(publiek);
    const teBevestigen = opTijd(echt.filter(b => b.status === 'aangevraagd')).map(publiek);

    // het aanbod met, per dienst, hoe vaak het al geboekt is en de omzet
    const perDienst = {};
    for (const b of echt) {
      const id = b.service && b.service.id; if (!id) continue;
      const p = perDienst[id] || (perDienst[id] = { boekingen: 0, omzet: 0 });
      p.boekingen++; if (b.paid && !b.refunded) p.omzet = rond(p.omzet + (b.price || 0));
    }
    const aanbod = (s.services || []).map(x => ({
      id: x.id, name: x.name, desc: x.desc || null, price: x.price || 0,
      duurMin: x.duurMin || null, soort: x.soort || 'dienst',
      boekingen: (perDienst[x.id] || {}).boekingen || 0,
      omzet: (perDienst[x.id] || {}).omzet || 0
    }));

    // KPI's: omzet vandaag/week/maand op betaalde boekingen, plus bezetting
    const week = new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10);
    const maand = vd.slice(0, 7);
    let omzetVandaag = 0, omzetWeek = 0, omzetMaand = 0, betaaldMaand = 0;
    for (const b of echt) {
      if (!b.paid || b.refunded) continue;
      const dag = geldDag(b);
      if (dag === vd) omzetVandaag = rond(omzetVandaag + (b.price || 0));
      if (dag >= week) omzetWeek = rond(omzetWeek + (b.price || 0));
      if (dag.slice(0, 7) === maand) { omzetMaand = rond(omzetMaand + (b.price || 0)); betaaldMaand++; }
    }
    const bezetMinVandaag = actief.filter(b => datumVan(b) === vd && b.status === 'bevestigd')
      .reduce((n, b) => n + ((b.service && b.service.duurMin) || 0), 0);

    return {
      ok: true, genre: s.type, label: g.label, werk: g.werk, werkMv: g.werkMv,
      vandaag, binnenkort, zonderDatum, teBevestigen, aanbod,
      kpi: {
        omzetVandaag, omzetWeek, omzetMaand,
        gemBon: betaaldMaand ? rond(omzetMaand / betaaldMaand) : 0,
        openAanvragen: teBevestigen.length,
        afsprakenVandaag: vandaag.length,
        bezetUurVandaag: rond(bezetMinVandaag / 60)
      }
    };
  }

  // de gedeelde ctx voor de deelbestanden
  const ctx = { db, save, anthropic, findSupplier, boekingenVanZaak, ordersVanZaak, scho, vandaagStr, rond,
    datumVan, tijdVan, geldDag, genreVan, isVak, geldigeTijd, naarMin, naarTijd, publiek, bord, VAK_GENRES,
    crypto, notify, notifySupplier, sseToCustomer, sseToSupplier, boekingenVoegToe, bewerkCollectie };
  const claim = require('./boekingsclaim')(ctx);
  ctx.boekingsWerk = claim.werk; ctx.claimGesloten = claim.gesloten;
  // Een zorglezing schrijft haar eigen inzagejournaal. Die gebeurt pas na
  // de capaciteitscommit en nooit binnen de synchrone collectiecallback.
  async function boekingVraag(boeking, tijd, opties, leesZorg) {
    const r = await claim.plaatsAanvraag(boeking, tijd, opties);
    if (r.error || !leesZorg) return r;
    const open = status => ({ status: status || 503, code: 'BOEKING_ZORG_OPEN', ref: boeking.ref,
      boekingAangevraagd: true, zorgKoppeling: 'open',
      error: 'Uw aanvraag is vastgelegd. De zorgkoppeling is nog niet voltooid; bekijk uw bestaande boeking.' });
    if (opties.actueel() !== true) return open(403);
    try {
      const zorg = leesZorg();
      if (zorg && typeof zorg.then === 'function') throw Error('De zorg-eigenaar moet synchroon lezen.');
      const uit = await claim.werk(opties, w => {
        const b = w.boekingen.find(x => x.ref === boeking.ref && x.customerKey === boeking.customerKey &&
          x.supplierCode === boeking.supplierCode);
        if (!b || ['geweigerd', 'geannuleerd', 'terugbetaald'].includes(b.status))
          return { status: 409, error: 'De aanvraag is intussen gewijzigd.' };
        b.zorg = zorg == null ? null : JSON.parse(JSON.stringify(zorg));
        return { ok: true, boeking: JSON.parse(JSON.stringify(b)) };
      });
      return uit.error ? open(uit.status) : uit;
    } catch (e) {
      require('../../log').log.uitzondering(e, { bron: 'boeking-zorgkoppeling', ref: boeking.ref });
      return open(503);
    }
  }
  const { werk, gesloten, plaatsAanvraag, ...claimApi } = claim;
  const api = { GENRES: VAK_GENRES, isVak, bord, ...claimApi, boekingVraag };
  Object.assign(api, require('./agenda')(ctx), require('./advies')(ctx),
    require('./pro')(ctx), require('./pro2')(ctx), require('./pro3')(ctx), require('./pro4')(ctx));
  return { vakwerk: api };
}

module.exports = { maakVakwerk, VAK_GENRES };
