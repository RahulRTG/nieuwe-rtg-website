/* WAT EEN LID ZELF MET ZIJN EIGEN LIDMAATSCHAP MAG.

   HET GAT DAT DIT SLUIT. `/api/aanmelding/verleng`, `/opzeggen` en `/contracten`
   stonden alle drie achter `officeAuth`. Een lid kon zijn eigen abonnement dus
   niet zien, niet opzeggen en niet nalezen wat hij had afgesproken -- hij moest
   het kantoor vragen. Dat is geen ontbrekend scherm maar een ontbrekend RECHT:
   de motor eronder (../commercie/contract.js) kende opzeggen al, alleen niet
   voor de persoon die het aangaat.

   DE IDENTITEIT KOMT UIT DE SESSIE EN NOOIT UIT HET LICHAAM. Dat is dezelfde
   regel als bij ./aanvraag.js, en om een scherpere reden: de kantoorroute neemt
   een `aanmeldingId` uit de body aan, en die route achter een ledendeur hangen
   zou betekenen dat elk lid elk willekeurig lidmaatschap kan opzeggen. Hier
   wordt het aanmeldingId dus GEVONDEN uit het accountId en nooit aangenomen.

   GEEN TWEEDE OPZEGKNOP. Het werk gebeurt in ./betaalschema.js
   (`zegOpLidmaatschap`), precies dezelfde functie die het kantoor aanroept.
   Hier staat alleen WIE hem mag aanroepen en WAT het lid daarbij te zien krijgt.
   Een eigen opzeglus ernaast zou een tweede waarheid zijn over of een
   lidmaatschap nog loopt (LAT regel 4).

   WAT HET LID MET OPZET NIET KAN, en beide zijn een grens en geen gat:

   1. VERLENGEN. `contracten.verleng(c, nieuwCenten)` is het ENIGE moment waarop
      de afgesproken prijs mag veranderen. Een lid dat zijn eigen verlenging
      aanroept, zou dus zijn eigen prijs kunnen zetten. En hij hoeft het niet:
      een consumentenabonnement verlengt stilzwijgend, en dat doet de
      commerciele ronde (../commercie/ronde.js). Niet verlengen is hier dus
      hetzelfde als niets doen, en dat mag hij al.
   2. EEN GEEINDIGDE AFSPRAAK HEROPENEN. Tot de einddatum trekt het lid zijn opzegging
      zelf in (./lidabonnement-intrek.js); daarna is het een nieuwe afspraak. Reeds
      gestarte facturen en providerbewijzen blijven behouden door betaalschema-opzeg.js.

   Dit bestand SELECTEERT het eigen contract; ./lidabonnement-beeld.js toont
   zijn status en afspraken zonder toegang te verlenen. Het opzeggen
   zelf staat in ./lidabonnement-opzeg.js. De naad lag hier toch al -- de
   leeskant raakt niets aan en de opzegkant verandert een verbintenis -- en de
   keuring dwong hem af bij 11,7 kB. Het is dezelfde scheiding als bij
   ../commercie/contract.js (de winkel) en ../commercie/contract/vorm.js (de
   vorm). */
'use strict';

module.exports = ({ A, B, contracten, PASSEN, eur, zegOpLidmaatschap, wordtGast = () => false }) => {

  /* Eigen aanvraag: expliciet contract indien gekozen, anders eerst het lopende
     persoonlijke contract. Een zakelijke afspraak vervangt de persoon niet. */
  function aanmeldingVan(accountId, contractId) {
    const id = accountId == null ? null : Number(accountId);
    if (!Number.isFinite(id)) return null;
    const mijn = A().filter(a => Number(a.accountId) === id && a.status === 'geaccepteerd')
      .filter(a => { const c = contractVan(a.id, contractId); return c && (c.accountId == null || c.accountId === id); })
      .sort((a, b) => {
        const ca = contractVan(a.id, contractId), cb = contractVan(b.id, contractId);
        const prioriteit = c => (contracten.LOPEND.has(c.status) ? 1 : 0) + (!c.aanbod || c.aanbod.scope.soort === 'persoon' ? 2 : 0);
        return prioriteit(cb) - prioriteit(ca) || Date.parse(cb.startAt) - Date.parse(ca.startAt);
      });
    return mijn[0] || null;
  }

  /* Het contract achter een aanmelding. Via de betaalschemarij, want die draagt
     het contractId; `contracten.lijst({aanmeldingId})` geeft een PUBLIEKE vorm
     terug en daar kan `zegOp` niet mee werken. */
  function contractVan(aanmeldingId, contractId) {
    const ids = new Set(B().filter(r => r.aanmeldingId === String(aanmeldingId || '') &&
      (!contractId || r.contractId === contractId)).map(r => r.contractId));
    const kandidaten = [...ids].map(id => contracten.vind(id)).filter(c => c && c.aanmeldingId === String(aanmeldingId || ''));
    const lopend = kandidaten.filter(c => contracten.LOPEND.has(c.status));
    if (lopend.length > 1) return null; // Nooit gokken tussen gelijktijdige afspraken.
    return lopend[0] || kandidaten.sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt))[0] || null;
  }

  /* De termijnen die nog moeten komen, uit de betaalschemarij. Er wordt hier
     niets opnieuw gerekend: wat er staat, staat er. */
  function komende(aanmeldingId, contractId, eindigtOp) {
    const gekozen = contractVan(aanmeldingId, contractId);
    const rij = gekozen && B().find(r => r.aanmeldingId === String(aanmeldingId || '') && r.contractId === gekozen.id);
    return require('./lidabonnement-termijnen')({ rij, contract: gekozen, contracten, op: Date.now(), eindigtOp });
  }

  const termijnen = (aanmeldingId, contractId) => { const r = B().find(x => x.aanmeldingId === String(aanmeldingId) && x.contractId === contractId); return (r && r.termijnen) || []; };
  const { beeld, datum } = require('./lidabonnement-beeld')({ contracten, PASSEN, eur, komende, termijnen, wordtGast });

  /* WAT HET LID LEEST. In de stem van zijn eigen pas (CLAUDE.md: "je" bij de
     RTG Pass, "u" bij Lifestyle en Business).

     Geen contract is hier GEEN fout. Er zijn leden die hun pas langs een andere
     weg kregen -- een demo-persona, een geseed account, een aanmelding van voor
     de contractmotor -- en die hebben geen afspraak om te tonen. Een 404 zou dat
     als defect laten lezen; het is een eerlijke mededeling met de weg erbij. */
  function mijn(accountId, input = {}) {
    const a = aanmeldingVan(accountId, input.contractId);
    if (!a) return { ok: true, abonnement: null,
      reden: 'Er is voor dit account geen lidmaatschapsafspraak vastgelegd. Vraag de ledenbalie wat er voor jou geldt.' };
    const c = contractVan(a.id, input.contractId);
    if (!c) return { ok: true, abonnement: null,
      reden: 'Je aanmelding is goedgekeurd, maar er staat geen contract bij. De ledenbalie kan dat aanvullen.' };
    return { ok: true, abonnement: beeld(a, c) };
  }

  /* DE KALE STAND, voor de poortwachter en niet voor een scherm.

     `mijn()` hierboven geeft een BEELD: namen, bedragen in euro's, zinnen in de
     stem van de pas. Dat is precies wat `auth()` niet moet doen -- die draait op
     elk ledenverzoek, en een tekst opmaken om hem weg te gooien is werk voor
     niets. Hier staat dus alleen wat de poort nodig heeft, uit dezelfde twee
     functies: geen tweede weg naar het contract van een lid (LAT regel 4).

     GEEFT HET CONTRACT ZELF TERUG EN GEEN SAMENVATTING. Wie hier `loopt: true`
     zou afleiden, zet de vraag "wat is lopend" op een tweede plek naast
     ../commercie/contract/vorm.js. Het oordeel hoort in ../commercie/lidpoort.js
     en de stand daar; dit bestand ZOEKT alleen op. */
  function stand(accountId) {
    const a = aanmeldingVan(accountId);
    if (!a) return null;
    const c = contractVan(a.id);
    // De ledenpoort beoordeelt persoonlijke rechten. Een bedrijfscontract
    // houdt geen persoonlijke pas overeind nadat die overeenkomst eindigde.
    return c && (!c.aanbod || c.aanbod.scope.soort === 'persoon') ? c : null;
  }

  return { aanmeldingVan, contractVan, komende, beeld, datum, mijn, stand, wordtGast };
};
