/* Een plekcode opent een deelnemer op de bestaande horecarekening. Alleen
   hashes worden bewaard. Een accountdeelnemer houdt zijn accountbinding;
   accountloos Diner krijgt Gast N en blijft aan de exacte QR-uitgifte gebonden.
   Een afgesloten rekening opent uitsluitend het eigen betaalbewijs. */
'use strict';

module.exports = ({ db, save, crypto, schoon, horeca }) => {
  const { H, nu, id, eenOpen } = horeca;
  // wie er aan een rekening zit is één rekensom; zie de opmerking bij schuifAan
  const gezelschap = require('../horeca/gezelschap')({ horeca, schoon });

  const plekcode = require('./plekcode')({ db, save, crypto, horeca });
  const afdruk = plekcode.afdruk;

  /* ---------- de QR van een PLEK ----------
     Een plek is een tafel of een hotelkamer. Ze delen de mechaniek -- een
     gedrukte sticker die jaren meegaat, een gehashte afdruk in de opslag -- en
     verschillen in wat er daarna geldt: een tafel opent een rekening, een kamer
     mag dat alleen zolang daar een gastrekening op staat.

     Waarom `soort` op de RIJ staat en niet in de sleutel: bestaande QR-codes uit
     de tijd dat er alleen tafels waren dragen geen soort, en die horen te
     blijven werken. Ze vallen terug op 'tafel'. Opnieuw uitgeven blijft een
     aparte handeling, want stil vernieuwen maakt elke gedrukte sticker dood. */
  const SOORTEN = ['tafel', 'kamer'];
  const plekToken = (zaakcode, naam, opties) => plekcode.geefUit(zaakcode, naam, opties);
  const trekPlekTokenIn = (zaakcode, naam, opties) => plekcode.trekIn(zaakcode, naam, opties);
  // de oude naam blijft bestaan: gastbeheer.js en de toetsen gebruiken hem
  const tafelToken = (zaakcode, tafel, opties) => plekToken(zaakcode, tafel, Object.assign({ soort: 'tafel' }, opties || {}));

  /* Zoek de zaak en de plek bij een gescand token. Loopt over de zaken die een
     QR hebben; dat zijn er in een gewone installatie enkele tientallen en de
     vergelijking gaat over de afdruk, niet over het token. */
  const zaakBijToken = (token, opties) => plekcode.vind(token, opties);

  /* ---------- de rekening van een plek ----------
     Er is er hooguit een open per plek; die regel staat al in de
     leveranciersroute en wordt hier NIET overgeschreven maar gevolgd. Bestaat
     hij nog niet, dan opent de eerste gast hem.

     EEN KAMER IS GEEN TAFEL, en dat verschil is de grendel van deze hele
     roomservice-laag: op een tafel mag altijd een rekening open, op een kamer
     alleen zolang daar een GASTREKENING (folio) op staat. Een kamer-QR die
     iemand op de gang fotografeert is dus niets waard zodra de gast uitcheckt
     -- en een bestelling kan nooit landen op een kamer die leegstaat. Dezelfde
     regel als de betaalwijze 'kamer' in horeca/betalen.js al hanteerde; hij
     staat nu ook voor de deur ervoor. */
  function rekeningVoorPlek(zaakcode, soort, naam, { open = true, folioVan = null } = {}) {
    const h = H(zaakcode);
    const kanaal = soort === 'kamer' ? 'roomservice' : 'tafel';
    /* DE FOLIO-GRENDEL GELDT VOOR DE PLEK EN NIET ALLEEN VOOR HET OPENEN. Dit
       stond eerst onder de zoekactie, en dat was een gat: na het uitchecken kan
       de roomservice-rekening nog OPEN staan (er stond geld op), en dan gaf
       deze functie hem gewoon terug -- waarna de volgende die de kamer-QR
       scant, op de rekening van de vorige gast landt. Geen open gastrekening,
       geen toegang tot die kamer, punt. Een toets houdt dat vast. */
    if (soort === 'kamer' && folioVan && !folioVan(zaakcode, naam)) {
      return { status: 409, code: 'geen-verblijf',
        error: 'Er staat geen open gastrekening op kamer ' + naam + '. Roomservice loopt via de receptie.' };
    }
    const daar = r => r.kanaal === kanaal && (soort === 'kamer' ? r.kamer === naam : r.tafel === naam);
    const bestaand = Object.values(h.rekeningen).find(r => r.status === 'open' && daar(r));
    if (bestaand) return bestaand;
    if (!open) return null;
    if (soort === 'kamer' && !folioVan) {
      return { status: 409, code: 'geen-verblijf',
        error: 'Er staat geen open gastrekening op kamer ' + naam + '. Roomservice loopt via de receptie.' };
    }
    const r = { id: id(5), kanaal, tafel: soort === 'kamer' ? null : naam, naam: null, gasten: 1,
      status: 'open', regels: [], kortingen: [], betalingen: [], fooiCenten: 0,
      gastId: null, kamer: soort === 'kamer' ? naam : null, deelnemers: [], audit: [],
      gastherhaling: require('../horeca/gastherhaling').nieuw(),
      geopendAt: nu(), door: 'gast', at: nu(), viaGast: true };
    h.rekeningen[r.id] = r;
    eenOpen(zaakcode, 'rekeningen', daar);
    save();
    return r;
  }
  // de oude naam blijft: bestaande aanroepers vragen om een tafel
  const rekeningVoorTafel = (zaakcode, tafel, opties) => rekeningVoorPlek(zaakcode, 'tafel', tafel, opties);

  /* ---------- aanschuiven ----------
     Een deelnemer krijgt een nummer (dat is het `gastNr` dat de bestaande
     rekening al kent, dus de splitlaag per persoon werkt meteen) en een eigen
     sleutel. De sleutel gaat een keer over de lijn en wordt gehasht bewaard. */
  function schuifAan(zaakcode, plek, { naam, codenaam, account, lid, leeftijd, leeftijdGeverifieerd, soort, folioVan, plekbewijs }) {
    const diner = plekbewijs?.gastToegang === 'diner-tafel';
    if (plekbewijs && (!diner || (soort && soort !== 'tafel') || !plekcode.dinerGeldig(zaakcode, plek, plekbewijs)))
      return { status: 401, code: 'sessie-weg', error: 'Deze Diner-code is niet meer geldig.' };
    const r = rekeningVoorPlek(zaakcode, soort || 'tafel', plek, { folioVan });
    if (r.error) return r;   // een kamer zonder open gastrekening: geen sessie
    if (diner && !plekcode.dinerGeldig(zaakcode, plek, plekbewijs, r))
      return { status: 403, code: 'gast-scope', error: 'Deze rekening hoort niet bij de Diner-tafelcontext.' };
    if (!Array.isArray(r.deelnemers)) r.deelnemers = [];
    if (r.deelnemers.length >= 40) return { status: 409, error: 'Er zitten al veertig mensen op deze rekening.' };
    const sleutel = crypto.randomBytes(16).toString('hex');
    /* Het nummer komt uit kern/horeca/gezelschap.js en wordt hier niet zelf
       gerekend. Dat was wel zo (`max(nr) + 1`), en dat hergebruikt een nummer
       zodra er iemand is opgestaan -- terwijl de bedieningsdeur op dezelfde
       rekening dat juist niet doet. Twee gedragingen op één model is precies
       wat er niet moet gebeuren (LAT-regel 4). */
    const nr = gezelschap.volgendNummer(r);
    const deelnemer = {
      nr,
      handle: diner && !account ? 'Gast ' + nr : schoon(codenaam, 40) || schoon(naam, 40) || ('Gast ' + nr),
      lid: diner && !account ? false : !!lid,
      // het account dat aanschoof (zijn codenaam): de tafelsleutel werkt alleen voor die sessie
      account: account || null,
      /* De leeftijd staat hier als FEIT en niet als bewering: alleen een
         geverifieerde leeftijd telt bij de alcoholregel in beleid.js. */
      leeftijd: leeftijd == null ? null : Math.max(0, Math.min(120, parseInt(leeftijd, 10) || 0)),
      leeftijdGeverifieerd: diner && !account ? false : !!leeftijdGeverifieerd,
      ...(diner ? { gastToegang: 'diner-tafel', plekbewijs: {
        zaakcode: String(zaakcode), plek, soort: 'tafel', gastToegang: 'diner-tafel', hash: plekbewijs.hash
      } } : {}),
      hash: afdruk(sleutel),
      at: nu()
    };
    r.deelnemers.push(deelnemer);
    r.gasten = Math.max(r.gasten || 1, r.deelnemers.length);
    save();
    return { rekening: r, deelnemer, sleutel };
  }

  /* Herken een terugkerende deelnemer aan zijn sleutel. Geeft de rekening en de
     deelnemer, of null -- nooit een half antwoord waarmee de aanroeper alsnog
     iets op de verkeerde rekening zet. */
  function herken(sleutel, { betaalbewijs = false } = {}) {
    const h = afdruk(String(sleutel || ''));
    if (!sleutel || String(sleutel).length < 24) return null;
    for (const [zaakcode, doos] of Object.entries(db.data.horeca || {})) {
      for (const r of Object.values(doos.rekeningen || {})) {
        // Geen algemene heropening: alleen de betaalroute kan een betaalde
        // rekening bereiken. De betaallaag geeft dan uitsluitend eerder bewijs.
        if (r.status !== 'open' && !(betaalbewijs && r.status === 'betaald')) continue;
        const d = (r.deelnemers || []).find(x => x.hash === h);
        if (d && (d.gastToegang !== undefined || d.plekbewijs !== undefined) &&
            (d.gastToegang !== 'diner-tafel' || !plekcode.dinerGeldig(zaakcode, r.tafel, d.plekbewijs, r))) return null;
        if (d) return { zaakcode, rekening: r, deelnemer: d };
      }
    }
    return null;
  }

  return { SOORTEN, plekToken, tafelToken, trekPlekTokenIn, zaakBijToken,
    rekeningVoorPlek, rekeningVoorTafel, schuifAan, herken, afdruk };
};
