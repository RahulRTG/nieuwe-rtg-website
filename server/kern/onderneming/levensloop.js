/* Onderneming-deelmodule "levensloop": het object aanmaken en bijwerken.

   Los van ./index.js omdat dat bestand over de 10 kB van het modulebeleid
   ging. De naad loopt langs de vraag wie er SCHRIJFT: hier de vier handelingen
   die het ondernemingsobject zelf veranderen (aanmaken, rechtsvorm kiezen, de
   zaak koppelen, de inschrijving vastleggen), daar het samenstellen en lezen.

   Krijgt de gedeelde context een keer bij het opstarten mee, zoals de andere
   opgeknipte kernmodules. */
'use strict';

const RV = require('./rechtsvorm');

module.exports = ({ bak, band, findSupplier, crypto, scho, save, nu, ondernemingBeeld, ondernemingNaam, aanmeldingen }) => {

  /* ---- aanmaken: de onderneming bestaat vanaf "misschien" ----
     Rechtsvorm mag leeg blijven. "Ik weet nog niet wat ik word" is een echte
     stand in de ideefase en krijgt hier geen standaardwaarde aangemeten. */
  function ondernemingNieuw(eigenaar, body, idemRuw) {
    if (!eigenaar) return { status: 401, error: 'Log in om een onderneming te beginnen.' };
    const naam = scho((body || {}).naam, 80);
    if (!naam) return { status: 400, error: 'Hoe zou de onderneming heten? Een werktitel is genoeg.' };
    const rvIn = (body || {}).rechtsvorm;
    if (rvIn && !RV.isRechtsvorm(rvIn)) return { status: 400, error: 'Deze rechtsvorm kennen we niet.' };
    /* DE HERHAALSLEUTEL STAAT OP DE ONDERNEMING ZELF. Het scherm stuurt per
       poging een `idem`; komt die terug (een tweede tik, of opnieuw na een
       afgebroken verbinding of een herstart), dan is het dezelfde onderneming.
       Zonder deze sleutel stond er na een stroomstoring en een herhaling een
       tweede onderneming met dezelfde naam (scripts/lib/voltooi/onderneming.js). */
    const idem = scho(idemRuw, 80) || null;
    const eerder = idem && bak().find(x => x.eigenaar === eigenaar && x.idem === idem);
    if (eerder && (eerder.naam !== naam || (eerder.rechtsvorm || null) !== (rvIn || null)))
      return { status: 409, error: 'Deze herhaalsleutel hoort bij een andere onderneming; er is niets aangemaakt.' };
    if (eerder) return { ok: true, herhaald: true, onderneming: ondernemingBeeld(eerder) };
    const o = {
      id: 'ond_' + crypto.randomBytes(6).toString('hex'),
      eigenaar, naam,
      rechtsvorm: rvIn || null,
      supplierCode: null, kvk: null, plan: null,
      gestart: nu()
    };
    if (idem) o.idem = idem;
    bak().push(o);
    save();
    return { ok: true, onderneming: ondernemingBeeld(o) };
  }

  /* De rechtsvorm zetten of wijzigen. Wijzigen mag: een eenmanszaak die een
     B.V. wordt is een normale stap, geen fout. Wat er niet mag is een vorm
     verzinnen. */
  function ondernemingRechtsvorm(o, id) {
    if (!RV.isRechtsvorm(id)) return { status: 400, error: 'Deze rechtsvorm kennen we niet.' };
    o.rechtsvorm = id;
    save();
    return { ok: true, onderneming: ondernemingBeeld(o) };
  }

  /* De zaak die RTG uit de eigen aanvraag van deze onderneming heeft gemaakt,
     of null. Gelezen uit de aanmeldingslaag en niet hier bijgehouden: die laag
     is de waarheid over wat er uit een aanvraag is voortgekomen. */
  function zaakVanAanvraag(o) {
    if (!o.aanmeldingId || !aanmeldingen || !aanmeldingen.een) return null;
    const r = aanmeldingen.een(o.aanmeldingId);
    const a = r && r.ok ? r.aanmelding : null;
    return (a && a.gezaakt && a.gezaakt.code) || null;
  }

  /* Een vervallen koppeling eraf. Het plan, het bestuur en de rechtsvorm blijven
     van de eigenaar; het kassaldo was dat van de zaak en gaat weg. `zaakEerder`
     staat er alleen om hem te kunnen zeggen wat er is gebeurd. */
  function maakLos(x) {
    x.zaakEerder = x.supplierCode;
    x.supplierCode = null;
    delete x.gekoppeld;
    delete x.kasSaldo;
  }

  /* ---- de naad dicht: de onderneming wijst de bestaande zaak aan ----
     Idempotent voor dezelfde zaak. Een zaak hoort bij precies één onderneming;
     twee ondernemingen op dezelfde zaak zou de tweede waarheid terugzetten die
     deze module juist opruimt.

     KOPPELEN VRAAGT BEWIJS DAT DE ZAAK VAN U IS. Dat stond hier eerst NIET, en
     dat was een gat waar het hele OS doorheen lekte: er werd alleen gekeken of
     de zaak bestaat en nog vrij is. Elk ingelogd lid kan codes opvragen
     (POST /api/suppliers geeft ze), dus wie een vrije code vond, koppelde hem
     aan zijn eigen onderneming en las daarna via precies dezelfde
     eigendomscontrole het klantenboek, de debiteuren, de kas, de belasting en
     het dagbeeld van die zaak -- en schreef via /relaties/notitie zelfs in het
     klantenboek van een ander.

     Er zijn precies TWEE bewijzen, en allebei bestonden ze al:

       1. DE EIGEN AANVRAAG. RTG heeft deze zaak gemaakt uit de aanmelding die
          bij deze onderneming hoort (a.gezaakt.code). Dat is de normale weg.
       2. EEN BEHEERPLEK OP DIE ZAAK. De aanvrager staat als actieve manager in
          het personeelsregister van die zaak. Dat is de weg voor een zaak die
          al bestond voordat de onderneming werd aangemaakt.

     Geen bewijs betekent 403 en niet 404: hier verklapt een eerlijke weigering
     niets: dat de zaak bestaat, wist de aanvrager al -- hij typte de code. Of de
     plek bezet is, hoort hij pas NA het bewijs; andersom las iedere
     buitenstaander aan de foutmelding af welke zaak al een onderneming heeft.

     EEN VERBROKEN BAND HOUDT DE PLEK NIET BEZET (./zaakband.js). De beheerder van
     nu koppelt gewoon, en de oude koppeling gaat er dan ook echt af: kwam de
     vorige later terug als beheerder, dan had de zaak er anders twee. Wie nu
     geen beheerder is verdringt niemand, ook niet met een eigen aanvraag. */
  function ondernemingKoppel(o, code, bewijs) {
    const s = findSupplier(code);
    if (!s) return { status: 404, error: 'Deze zaak bestaat niet.' };
    const huidig = band.zaakVan(o);
    if (o.supplierCode === s.code) return huidig ? { ok: true, onderneming: ondernemingBeeld(o) } : band.weigering(o);
    if (huidig) return { status: 409, error: 'Deze onderneming is al aan een zaak gekoppeld.' };

    const uitAanvraag = zaakVanAanvraag(o) === s.code;
    const alsBeheerder = typeof bewijs === 'function' ? bewijs(s.code) === true : false;
    if (!uitAanvraag && !alsBeheerder) {
      return { status: 403,
        error: 'Deze zaak is niet van u.',
        uitleg: 'Koppelen kan met een zaak die RTG uit uw eigen aanvraag heeft gemaakt, of met een zaak waar u als beheerder in het personeelsregister staat. Anders zou iedereen die een code kent de boekhouding van een ander kunnen openen.' };
    }

    const vorige = bak().filter(x => x !== o && x.supplierCode === s.code);
    /* Eerst of hij er NU over gaat: de raad hieronder kan alleen een beheerder opvolgen. */
    if (vorige.length && !band.beheert(s.code, o.eigenaar)) {
      return { status: 403, error: 'U staat met dit account niet (meer) als beheerder bij ' + s.name + '.',
        uitleg: 'Deze zaak is intussen aan een andere onderneming gekoppeld. Alleen wie er nu beheerder is, kan haar opnieuw koppelen.' };
    }
    const bezet = vorige.find(x => band.zaakVan(x));
    if (bezet) {
      // de weg staat in `error`: een scherm toont lang niet altijd ook `uitleg`
      return { status: 409, uitleg: 'Een zaak hoort bij precies een onderneming.',
        error: bezet.eigenaar === o.eigenaar
          ? 'U hebt deze zaak al aan een andere onderneming op uw naam gekoppeld.'
          : 'Een andere beheerder heeft deze zaak al aan een onderneming gekoppeld. Hoort die persoon daar niet meer, haal hem of haar dan in de zaak-app weg als beheerder. De koppeling vervalt dan vanzelf.' };
    }
    vorige.forEach(maakLos);
    if (o.supplierCode) maakLos(o);
    o.supplierCode = s.code;
    delete o.zaakEerder;
    /* De lokale naam gaat WEG en wordt niet gekopieerd: vanaf nu is de zaak
       de waarheid over hoe dit bedrijf heet. Zie de kop. */
    delete o.naam;
    o.gekoppeld = nu();
    save();
    return { ok: true, onderneming: ondernemingBeeld(o) };
  }

  /* De KvK-inschrijving vastleggen. Alleen het feit -- het inschrijven zelf
     loopt via kern/overheid/onderneming.js, en die blijft de plek waar dat
     gebeurt. */
  function ondernemingIngeschreven(o, kvk) {
    const n = scho(kvk, 20);
    if (!n) return { status: 400, error: 'Welk KvK-nummer hoort bij deze onderneming?' };
    o.kvk = n;
    save();
    return { ok: true, onderneming: ondernemingBeeld(o) };
  }

  return { ondernemingNieuw, ondernemingRechtsvorm, ondernemingKoppel, ondernemingIngeschreven };
};
