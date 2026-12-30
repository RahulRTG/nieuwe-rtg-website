/* RTG Eten (kern): EEN BESTELLING OP REKENING VAN EEN BEDRIJF, een teamlunch of een zakendiner.
   De bestelling blijft een gewone horecarekening; of het mag en wie akkoord geeft, zegt de
   gedeelde laag (kern/aankoop). Hier staat wat dat voor eten betekent:

   - zij krijgt altijd een EIGEN rekening. Prive en zakelijk staan nooit op een bon, ook niet
     als het lid bij dezelfde zaak al iets heeft lopen;
   - tot het akkoord heet de rekening `wacht-akkoord`: geen keuken, kassa of werkblad ziet haar,
     want die lezen allemaal `open`. `nietVerstuurd` blijft staan als het akkoord nooit komt;
   - geen fooi op kosten van het bedrijf, en er wordt niets online of aan de deur betaald;
   - bij bezorgen of ophalen gaat er een factuur naar het bedrijf: eerst de factuur, dan de
     stand. Gestopt, geweigerd of niet thuis: geen factuur. Daarna alleen nog een creditnota.

   Op de rekening staat, net als bij elke andere, geen lidsleutel. Wie bestelde loopt via zijn
   personeelsplek in het kenmerk. */
'use strict';
const klok = require('../../lib/klok');
const { totalen } = require('./orderbeeld-basis');
const ZO_SNEL_UREN = 3;
const UUR = 3600000;

module.exports = ({ horeca, save, findSupplier, stoppen, voorraad, meldZaak, meldBestelling, tijdVan }) => {
  let laag = null;
  const STAND = { 'wacht-akkoord': 'nog niet besteld', open: 'besteld', betaald: 'afgerond', geannuleerd: 'gaat niet door' };
  const z = rek => rek.zakelijk;
  const lijst = () => horeca.zaakcodes().flatMap(code => Object.values(horeca.Hlees(code).rekeningen || {}).filter(z));
  const gerechten = rek => (rek.regels || []).filter(r => !r.bezorgkosten);
  const naamVan = rek => { const s = findSupplier(z(rek).zaak); return s ? s.name : 'RTG Eten'; };
  // zonder afgesproken tijd is "zo snel mogelijk" na een paar uur geen lunch meer
  const uiterste = rek => tijdVan(z(rek).zaak, rek) || (Date.parse(z(rek).sinds) || 0) + ZO_SNEL_UREN * UUR;

  /* Stoppen zonder dat de zaak ervan hoort: zij wist van niets. */
  const stil = (rek, reden) => stoppen.stopBestelling(z(rek).zaak, rek, { door: 'bedrijf', wie: 'bedrijf', reden });
  const bron = {
    soort: 'eten', naam: 'Eten', lijst, id: r => r.id, ref: r => 'RTG Eten ' + r.id, key: r => laag.lidVan(z(r)), verkoper: r => z(r).zaak,
    titel: r => naamVan(r) + ', ' + gerechten(r).map(g => g.aantal + 'x ' + g.naam).join(', ').slice(0, 90),
    wanneer: r => { const p = r.bezorg || r.afhaal || {}; return [p.datum || String(z(r).sinds).slice(0, 10), p.tijd].filter(Boolean).join(' '); },
    stand: r => (r.stopt ? STAND.geannuleerd : (r.fulfillment && { geleverd: 'bezorgd', opgehaald: 'opgehaald', onderweg: 'onderweg' }[r.fulfillment.status]) || STAND[r.status] || r.status),
    telt: r => !r.stopt && ['open', 'betaald'].includes(r.status),
    kanIntrekken: r => r.status === 'open' && !stoppen.magStoppen(r, 'bedrijf'),
    teLaat: r => klok.nu() > uiterste(r),
    vrijgeven(r) {
      const s = findSupplier(z(r).zaak), kaart = (s && s.menu) || [];
      if (!s || (s.settings && s.settings.ordersOpen === false)) return { status: 409, error: 'Deze zaak neemt nu geen bestellingen aan. Wijs de aanvraag af.' };
      if (bron.teLaat(r)) return { status: 409, error: 'Het moment van deze bestelling is al voorbij. Wijs de aanvraag af.' };
      const weg = gerechten(r).find(g => { const m = kaart.find(x => String(x.id) === String(g.itemId)); return m && m.available === false; });
      if (weg) return { status: 409, error: weg.naam + ' is intussen uitverkocht. Wijs de aanvraag af; uw medewerker kan opnieuw kiezen.' };
      r.status = 'open'; delete r.nietVerstuurd;
      r.geopendAt = horeca.nu(); // vanaf nu loopt de reactietijd van de zaak
      maakVrij(r); meldBestelling(z(r).zaak, r); save();
      return { ok: true };
    },
    stoppen: (r, waarom) => (r.status === 'wacht-akkoord' ? stil(r, waarom === 'verlopen' ? 'Je bedrijf gaf op tijd geen akkoord' : 'Je bedrijf gaf geen akkoord') : null),
    async intrekken(r) {
      const uit = await stil(r, 'Je bedrijf heeft de bestelling ingetrokken');
      if (!uit.ok) return uit;
      if (uit.nieuw) meldZaak(z(r).zaak, 'RTG Eten: bestelling geannuleerd', z(r).orgNaam + ' heeft een bestelling ingetrokken. Zij hoeft niet meer gemaakt te worden.');
      return uit;
    },
    /* De dagcijfers van de zaak tellen de rekening; die zakt mee met de creditnota. */
    gecrediteerd(r, centen, reden) {
      const b = (r.betalingen || []).find(x => x.factuur);
      r.kortingen = (r.kortingen || []).concat({ id: horeca.id(3), reden: 'Creditnota: ' + reden, centen, at: horeca.nu(), door: 'facturatie', bron: 'creditnota' });
      r.terugbetalingen = (r.terugbetalingen || []).concat({ id: horeca.id(4), betalingId: b ? b.id : null, centen, stand: 'uitgevoerd', soort: 'creditnota', reden, at: horeca.nu() });
    }
  };

  /* Zodra de zaak hem mag zien, mag de keuken beginnen (zelfde regel als betalen bij ontvangst). */
  function maakVrij(rek) {
    const tijd = (rek.bezorg || rek.afhaal || {}).tijd || null;
    for (const r of gerechten(rek)) if (r.stand !== 'uitgegeven' && r.bevestiging !== 'wacht') { r.vrijAt = r.vrijAt || horeca.nu(); if (tijd && !r.serveerOm) r.serveerOm = tijd; }
  }

  /* Voor het bestellen: null (gewoon prive), { error } of { kenmerk }. */
  function vraag(key, body, zaak, centen) {
    const v = body && body.zakelijk;
    if (!v) return null;
    if (!laag || typeof v !== 'object') return { status: 400, error: 'Zakelijk bestellen kan nu niet. Je kunt dit prive bestellen.' };
    const uit = laag.voorstel(key, { org: v.org, kostenplaats: v.kostenplaats, reden: v.reden, centen, leverancier: zaak });
    return uit.kenmerk ? { kenmerk: { ...uit.kenmerk, zaak } } : uit;
  }
  /* De bestelling staat er helemaal: naar het bedrijf, of meteen naar de zaak. */
  function plaats(rek, kenmerk) {
    rek.zakelijk = kenmerk; rek.betaalVoorkeur = 'zakelijk'; rek.fooiCenten = 0;
    if (kenmerk.status === 'wacht') { rek.status = 'wacht-akkoord'; rek.nietVerstuurd = true; }
    else { maakVrij(rek); meldBestelling(kenmerk.zaak, rek); }
    laag.gemaakt('eten', rek.id);
  }

  /* Wat er op de factuur komt. Een korting zakt mee in elke regel, op de cent. */
  function factuurregels(rek) {
    const t = totalen(rek), uit = [];
    let restKorting = t.korting, restBruto = t.bruto;
    for (const r of rek.regels || []) {
      const som = r.gecorrigeerd ? 0 : r.centen * r.aantal;
      if (!som) continue;
      const af = Math.round(restKorting * som / restBruto);
      restKorting -= af; restBruto -= som;
      if (som > af) uit.push({ omschrijving: (r.aantal > 1 ? r.aantal + ' x ' : '') + r.naam, aantal: 1, stuk: (som - af) / 100 });
    }
    return uit;
  }
  /* Bezorgd of opgehaald: de factuur. Geeft { ok } of { error }; pas daarna mag de stand om. */
  async function rondAf(rek) {
    if (!z(rek) || rek.status === 'betaald') return { ok: true };
    const t = totalen(rek), bedrag = t.bruto - t.korting;
    if (bedrag > z(rek).centen) return { status: 409, error: 'Deze bestelling is nu duurder dan waar ' + z(rek).orgNaam + ' akkoord op gaf. Haal van de rekening wat er later bij kwam.' };
    let factuur = null;
    if (bedrag > 0) {
      const f = await laag.factureer('eten', rek.id, factuurregels(rek));
      if (f.error) return { status: f.status || 409, error: 'De factuur aan ' + z(rek).orgNaam + ' is niet gemaakt: ' + f.error };
      factuur = f.factuur;
    }
    if (rek.status !== 'open') return { ok: true, factuur };
    rek.fooiCenten = 0;
    if (factuur) rek.betalingen.push({ id: horeca.id(3), wijze: 'rekening', centen: bedrag, at: horeca.nu(), door: 'facturatie', factuur: factuur.id });
    rek.status = 'betaald'; rek.geslotenAt = horeca.nu();
    voorraad.boekRekeningAf(rek, findSupplier(z(rek).zaak), 'RTG Eten ' + rek.id);
    save();
    return { ok: true, factuur };
  }

  return Object.freeze({ vraag, plaats, rondAf,
    gestopt: (rek, door) => { if (z(rek) && laag) laag.gestopt('eten', rek.id, door); },
    koppel(aankoop) { laag = aankoop; aankoop.bron(bron); } });
};

/* Wat de zaak en het lid op de bestelling zien. Waarvoor het is en op welke kostenplaats,
   weet alleen het bedrijf. */
module.exports.beeld = rek => (rek.zakelijk ? { bedrijf: rek.zakelijk.orgNaam, status: rek.zakelijk.status,
  factuur: rek.zakelijk.factuur ? rek.zakelijk.factuur.nummer : null, creditnota: !!(rek.zakelijk.creditnotas || []).length } : null);
/* Een kassaknop hoort hier niet: anders betaalt iemand aan de deur wat ook op de factuur komt. */
module.exports.dicht = rek => (rek.zakelijk ? 'Deze bestelling gaat op factuur naar ' + rek.zakelijk.orgNaam + '. Reken haar niet aan de kassa af.' : null);
