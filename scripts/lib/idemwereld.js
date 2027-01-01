/* ============================================================================
   DE WERELD KLAARZETTEN VOOR DE IDEMPOTENTIEPROEF -- en waarom dat geen valsspelen is.

   HET PROBLEEM. Het plausibele lijf (scripts/lib/rolproef.js) is voor alle
   routes hetzelfde, en dat kan niet anders: het weet niet welke IBAN of welke
   codenaam er in DEZE database bestaan. Een route die daardoor 404 geeft, heeft
   geen werk gedaan -- en een route die niets doet, kun je niet betrappen op een
   tweede keer doen. Van de vierenveertig geld- en bankroutes stonden er
   negenendertig op `ongemeten` (TAKEN.md 4.30), en dat is precies de kolom waar
   het het meest toe doet.

   WAT DIT WEL EN NIET IS. Dit zet geen uitkomst klaar en zet geen poort open:
   het maakt een rekening, stort er geld op, geeft een pas uit, zet een vaste
   betaling en laat een tweede lid een klompje sturen -- allemaal langs de gewone
   routes, met de gewone poorten ervoor. Wat er daarna gemeten wordt, is
   onaangeraakt: doet een tweede oproep met dezelfde sleutel het nog een keer?

   EN WAT HET NADRUKKELIJK NIET DOET -- twee dingen, en de tweede is er op
   30 augustus 2026 bij gekomen.

   WEL EEN RIJKSOVERHEID, MAAR NIET LANGS DE AANMELDBALIE. Vierenzestig routes
   onder /api/overheid/ antwoorden "Alleen voor het rijk.": `magBehandelen`
   vraagt een leverancier van het genre `rijk`. Dat genre staat in de seed als
   `status: 'intern'`, en die stand betekent letterlijk "dit genre hoort bij de
   wereld zelf en wordt niet door een partner aangevraagd" (seed/genres.js).

   Eerst liet deze proef ze daarom ongemeten, met als reden dat een
   overheidsaccount een IDENTITEIT is en geen voorwerp. Die redenering ging over
   de verkeerde deur. Een intern genre wordt niet AANGEVRAAGD en dus ook niet
   goedgekeurd op een vergunning die een mens heeft gezien -- het wordt door RTG
   zelf aangesloten, en daar bestaat een eigen weg voor:
   /api/office/instelling/aansluiten, achter de boardroom-sleutel. Besluit van de
   eigenaar, 30 augustus 2026: dat genre is van ons, koppel het.

   Dus loopt de proef die weg af, en geen andere. Wat hij NIET doet is een
   aanvraag door de aanmeldbalie duwen of een vergunningcontrole overslaan; die
   deur blijft dicht, en de kredietroutes hieronder blijven dat ook.

   En het oudere geval: de drie kredietroutes forceren. Die geven
   503 met "hiervoor is een vergunning nodig die nog niet is vastgelegd" -- een
   bewuste, eerlijke stop. Een proef die zijn eigen meetobject openbreekt om een
   getal te halen, meet niets meer. Ze blijven ongemeten, en dat hoort.

   WAAROM PER ROUTE, en niet een grotere gedeelde bak. `bank/sepa` noemt zijn
   doel `naarIban`, `pay/verzoek` noemt zijn bedrag `totaalCenten`, `bank/bulk`
   wil `posten[].naarIban` en `bank/pas/uitgeven` wil `soort: 'debit'` terwijl
   `bank/rekening/open` met datzelfde woord een REKENINGsoort bedoelt. Die
   namen kun je niet in een gedeelde bak leggen zonder dat ze elkaar in de weg
   zitten -- `soort` alleen al zou de andere drieduizend routes een ander lijf
   geven. Dus staat het per route, met de veldnamen van die route.

   ALLEEN DEZE PROEF. De rolproef en de invoerproef delen `plausibelLijf`; zou
   de verrijking daar in gaan zitten, dan verschuiven hun registers in dezelfde
   ronde mee en heb je twee grote uitslagen door elkaar.
   ========================================================================== */
'use strict';

/* Een IBAN buiten RTG voor de SEPA-uitgaande route -- het bekende
   voorbeeld-IBAN uit de ISO-documentatie, geen rekening van iemand. */
const BUITEN_IBAN = 'NL91ABNA0417164300';

async function zetWereldKlaar({ post, tokens, datamap, geldlid, tweedeLid }) {
  const w = {};
  /* WIE DE GELDWERELD BEZIT -- `geldlid` en `tweedeLid`, allebei optioneel.

     De bank, RTG Pay en de wallet zijn ZWARE paden: de poort
     (server/kern/identiteit/bezitsbewijs.js) eist daar een eigen account met een
     gebonden toestel. De demo-pas in `tokens.member` kan dat per definitie niet,
     en kreeg sinds A-P1-04 op /api/bank/akkoord een 403 -- dan is er geen
     rekening, en meet geen enkele bankroute nog iets. De idempotentieproef geeft
     daarom twee PROEFLEDEN mee (./proeftoestel.js): echte accounts met een
     gebonden toestel, waarvan de post van de proef elk zwaar verzoek ondertekent.

     `geldlid` is het token van het eerste lid; de schil in ./proeftoestel.js
     zet het demo-token op een zwaar pad toch al om naar dit lid, maar de wereld
     zegt het hier HARDOP, ook voor de ene leesroute die niet zwaar is en wel bij
     de geldwereld hoort (de openstaande factuur uit /api/state: die moet van
     hetzelfde lid zijn als wie /api/pay/saldo betaalt). `tweedeLid` vervangt de
     tweede demo-inlog. Zonder beide gedraagt deze wereld zich exact als
     hiervoor -- de andere proeven die hem gebruiken merken niets. */
  const lid = geldlid || tokens.member;
  /* HET LOGBOEK VAN DE OPBOUW -- want een keten die faalt, faalde tot vandaag
     STIL. `stil()` slikt elke fout in (dat is zijn taak: een wereld die niet
     compleet is, mag de proef niet tegenhouden), en dus leverde een gebroken
     stap gewoon `null` op en liep de opbouw door. Vier keer op een avond is dat
     gebeurd -- de klas, het werkplekdocument, de stadsafdeling en twee keer de
     studie -- en wat het elke keer aanwees was een REGEL DIE ER TOEVALLIG STOND:
     de proef drukt zijn voorvoegsels met hun velden af, en daar ontbrak er dan
     een. Redden door toeval is geen ontwerp.

     Vanaf nu houdt de opbouw bij wat elke oproep deed, en zegt hij achteraf
     welke voorwerpen NIET zijn klaargekomen, met de status en de melding van de
     stap die ze had moeten opleveren. */
  const logboek = [];
  /* `merk` is er voor routes die MEER DAN EEN voorwerp opleveren. `gemist` zoekt
     de LAATSTE aanroep van een pad, en dat klopt zolang een route hoort bij een
     object. Zodra een lus dezelfde route voor drie genres aanroept, wijst de
     melding altijd de laatste aan -- en dan staat er "gaf 200" bij het voorwerp
     dat juist wel klaarkwam, terwijl het gebroken exemplaar zwijgt. Precies dat
     gebeurde hier: de marechaussee kwam niet klaar en de melding toonde de status
     van de aansluiting die daarna kwam. Een diagnose die de verkeerde regel
     aanwijst, is duurder dan geen diagnose. */
  const stil = async (pad, lijf, tok, merk) => {
    let r;
    try { r = await post(pad, lijf, tok); } catch (e) { r = { status: 0, data: { error: e.message } }; }
    logboek.push({ pad: merk || pad, status: r.status, error: (r.data && r.data.error) || null });
    return r;
  };
  const veld = (r, ...pad) => { let v = r && r.data; for (const k of pad) { if (!v) return null; v = v[k]; } return v || null; };

  /* 1. DE BANK AAN. In een verse database staat de leden-bank niet live, en dat
        gaf eenendertig bankroutes een 403. Een schakelaar, geen defect. */
  await stil('/api/office/bank/leden', { aan: true }, tokens.office);

  /* 2. AKKOORD = de eerste rekening, met een echte IBAN. */
  w.iban = veld(await stil('/api/bank/akkoord', {}, lid), 'rekening', 'iban');

  /* 3. EEN TWEEDE LID, want geld sturen vraagt een ontvanger die niet jezelf is,
        en een klompje betalen vraagt iemand die het gestuurd heeft. */
  const ander = tweedeLid ? { token: tweedeLid } : (await stil('/api/login', { tier: 'lifestyle' })).data;
  if (ander && ander.token) {
    w.anderToken = ander.token;
    w.iban2 = veld(await stil('/api/bank/akkoord', {}, ander.token), 'rekening', 'iban');
    w.cn2 = veld(await stil('/api/pay/overzicht', {}, ander.token), 'codenaam');
  }
  w.cn1 = veld(await stil('/api/pay/overzicht', {}, lid), 'codenaam');

  /* 4. SALDO. Zonder geld op de rekening geven de wallet-routes 402 en strandt
        elke boeking op "onvoldoende saldo" -- dan is er weer geen werk. */
  if (w.iban) await stil('/api/bank/storten', { iban: w.iban, centen: 500000, route: 'ideal' }, lid);

  /* 5. EEN SPAARREKENING (een spaardoel hoort bij een spaarrekening) en EEN PAS
        (vier pas-routes wachtten op een pas die bestaat). */
  w.spaarIban = veld(await stil('/api/bank/rekening/open', { soort: 'spaar', naam: 'Proefspaarpot' }, lid), 'rekening', 'iban');
  if (w.iban) w.pasId = veld(await stil('/api/bank/pas/uitgeven', { iban: w.iban, soort: 'debit', naam: 'Proefpas' }, lid), 'pas', 'id');

  /* 6. TWEE VASTE BETALINGEN -- en let op de `idem`, want die ontbrak en dat kostte twee
        metingen.

        DE FOUT DIE HIER ZAT. `stil()` stuurt geen idempotentiesleutel mee, en
        /api/bank/terugkerend/zet is een GELDroute: die weigert zonder sleutel met 400
        ("Deze opdracht verplaatst geld en vraagt een idempotentiesleutel"). De reeks werd
        dus nooit aangemaakt, `w.terugkerendId` bleef null, en `heel()` liet
        /api/bank/terugkerend/stop terecht uit geldLijf() vallen -- die route staat in
        IDEMPROEF.json dan ook op `ongemeten` met een lege opslag. Dat de PROEF zelf
        /api/bank/terugkerend/zet wel gemeten krijgt, verhulde het: zij stuurt op elke
        gemeten oproep een sleutel mee, dus de route werkt en alleen het VOORWERK faalde.

        DE TWEEDE REEKS IS VOOR DE INCASSORONDE, en die is met opzet apart:
        /api/office/bank/incasso weigerde met 400 ("Er staat geen enkele vaste betaling aan
        de beurt") omdat `zet` de eerste termijn een heel interval in de toekomst legt. De
        eerste reeks kan dat gat niet vullen, want /api/bank/terugkerend/stop zet juist die
        op `actief: false` en de proef kent geen vaste route-orde -- een meting die van de
        volgorde afhangt is geen meting. Deze reeks wordt door geen enkele route opgemaakt.

        WEEK EN GEEN MAAND: het lijf in geldLijf() zet `tot` op nu + 8 dagen, dus deze reeks
        is exact EEN keer aan de beurt en de maandreeks hierboven niet. Een verre grens zou
        de lus in kern/bank/incasso.js tot 500 termijnen laten tellen.

        EN DIT BREEKT HET MEETOBJECT NIET OPEN. Vergelijk `bank/krediet/besluit`, dat in
        geldLijf() met reden blind blijft omdat de proef er een vergunning voor zou moeten
        forceren. Hier wordt niets geforceerd: een lid zet langs de gewone route een vaste
        betaling, en de vraag aan het kantoor blijft de echte vraag -- in wat er aan de beurt
        is. */
  if (w.iban && w.iban2) {
    w.terugkerendId = veld(await stil('/api/bank/terugkerend/zet',
      { vanIban: w.iban, naarIban: w.iban2, centen: 100, interval: 'maand', oms: 'proefreeks',
        idem: 'wereld-tk-maand' }, lid), 'terugkerend', 'id');
    w.incassoReeksId = veld(await stil('/api/bank/terugkerend/zet',
      { vanIban: w.iban, naarIban: w.iban2, centen: 100, interval: 'week', oms: 'proefincasso',
        idem: 'wereld-tk-week' }, lid), 'terugkerend', 'id');
    if (w.incassoReeksId) w.incassoTot = Date.now() + 8 * 24 * 60 * 60 * 1000;
  }

  /* 7. TWEE KLOMPJES, en dat is met opzet twee. `verzoek/betaal` wil er een die
        AAN mij gericht is (van de ander), `verzoek/intrek` wil er een die VAN
        mij is -- je kunt geen verzoek intrekken dat je zelf moet betalen. Met
        een van de twee bleef de andere route op 404 staan. */
  const eersteId = (r) => { const v = veld(r, 'verzoeken'); return (Array.isArray(v) && v[0] && v[0].id) || veld(r, 'verzoek', 'id'); };
  if (w.anderToken && w.cn1) {
    w.verzoekAanMij = eersteId(await stil('/api/pay/verzoek', { aan: [w.cn1], totaalCenten: 500, oms: 'proefklompje' }, w.anderToken));
  }
  if (w.cn2) {
    w.verzoekVanMij = eersteId(await stil('/api/pay/verzoek', { aan: [w.cn2], totaalCenten: 500, oms: 'proefklompje' }, lid));
  }

  /* 8. EEN KASCODE om te innen (eenmalig bruikbaar; een verrijking, geen garantie). */
  const kas = await stil('/api/pay/kascode', { centen: 100 }, lid);
  w.code = (kas.data && (kas.data.code || (kas.data.kascode && kas.data.kascode.code))) || null;

  /* 9. GEEN TIKCODE IN DE WERELD -- die staat als VOORZIENING bij VOORZIENINGEN
        hieronder, en dat is een gemeten correctie (14 september 2026).

        Hier stond hij wel: `pay/tik` betaalt naar de eigenaar van de code, dus die
        moet van het TWEEDE lid komen -- je eigen tik weigert de kern terecht ("Dit
        is je eigen tik"). Die reden is nog steeds juist en verhuist mee.

        WAT ER NIET AAN KLOPTE: een tikcode leeft vijf minuten (KASCODE_MS in
        kern/pay/stand.js) en deze wereld wordt eenmalig aan het BEGIN van een ronde
        opgezet die tientallen minuten duurt. In de ronde van 14 september gaf
        /api/pay/tik drie keer 404 "Deze tik is niet (meer) geldig" -- de code was
        verlopen voordat de meetlus bij die route was. Dat een eerdere ronde hem op
        200 had, was geluk in de volgorde en geen eigenschap van deze opzet.

        De voorziening draait NA de pasladder-ijkoproep en VOOR de eerste gemeten
        oproep, en is dus per definitie vers. Een tweede plek die hetzelfde probeert
        te regelen is weg: `heel()` laat /api/pay/tik zonder lijf uit geldLijf()
        vallen, en de voorziening levert het hele lijf. */

  /* 10. EEN OPENSTAANDE FACTUUR van het lid zelf, voor `pay/saldo`. Die maken we
         niet: de demostand heeft er een, en we zoeken hem op. Een factuur
         verzinnen zou de proef een eigen boekhouding geven. */
  const staat = await stil('/api/state', {}, lid);
  const facturen = (staat.data && staat.data.state && staat.data.state.invoices) || [];
  const open = facturen.find(f => f && f.status === 'open');
  w.factuurId = (open && open.id) || null;

  /* 10a. EEN LOCATIE IN HET LAB-FONDS, en dit is geen luxe maar een gat dat al
          op main stond. Zes labfondsroutes gaven `ongemeten` met de reden "de
          eerste oproep deed geen werk (status 404)" -- doneer, voorstel/maak,
          stem, beslis, scheidsrechter en financiering. Dat 404 is geen
          eigenschap van die routes maar van de wereld: elk van hen noemt een
          locId of een voorstel-id, en er was geen enkele locatie.

          De naam draagt een UNIEK achtervoegsel. `locatieMaak` normaliseert de
          naam en de idem-poort leidt uit de inhoud een sleutel af; met een
          vaste naam is de tweede ronde een herkende dubbeltik en krijg je de
          locatie van de vorige ronde terug in plaats van een verse. */
  w.labLocId = veld(await stil('/api/labfonds/locatie/maak',
    { naam: 'Proeflocatie ' + Date.now(), land: 'NL' }, tokens.member), 'locatie', 'id');

  /* ============================================================================
     11. DE WERELDEN MET EEN EIGEN SLEUTEL IN HET LIJF.

     De ronde van 29 augustus 2026 legde per route vast WAT hem tegenhield, en
     toen bleek de grootste post geen raadsel maar een ontbrekend voorwerp. De
     vier zwaarste zinnen, met hun aantal:

        208  "Log opnieuw in bij je gezin."
        122  "Dit gezin kennen we niet. Klopt de gezinscode?"
        105  "Onbekende werkruimte of verkeerd lid-token."
         82  "Dit bedrijf kennen we niet."

     Geen van vieren gaat over idempotentie. Het zijn deuren die om een sleutel
     in het LIJF vragen (scripts/lib/bewakers.js noemt dat een lichaamssleutel),
     en die sleutel bestond in deze wereld gewoon niet. Vierhonderdzeventien
     routes stonden daardoor als ONGEMETEN in het register.

     Dus maken we ze hier: een gezin, een werkruimte met een toegelaten lid, en
     het bestaande werkplek-huis. Echt aangemaakt via de gewone routes -- niet
     in de database gezet, want dan meet de proef straks een toestand die langs
     de eigen deuren van het huis is binnengekomen. */

  /* 11a. EEN GEZIN. `bevoegdGezin` en `privacyAkkoord` zijn buiten NODE_ENV=test
          verplicht, en dat hoort ook: het zijn de twee verklaringen waarmee een
          volwassene zegt dat hij dit gezin mag aanmaken. De proef zet ze dus
          netjes, in plaats van de server in de teststand te zetten om eronderuit
          te komen -- dan zou hij een andere server meten dan er draait. */
  const gez = await stil('/api/foundation/gezin/maak', {
    gezinsnaam: 'Proefgezin', naam: 'Proefbeheerder', pin: '1234',
    bevoegdGezin: true, privacyAkkoord: true
  });
  w.gezinCode = veld(gez, 'code');
  w.gezinToken = veld(gez, 'token');

  /* 11b. EEN WERKRUIMTE MET EEN TOEGELATEN LID. Twee sleutels en met opzet twee:
          `beheerToken` opent de beheerdeur, `lidToken` de ledendeur. Een lid is
          na aanmelden nog 'wacht' en zijn token werkt dan nergens voor -- er moet
          dus eerst een besluit overheen. Zonder die derde oproep waren de 105
          routes achter lidVan() blijven staan. */
  const wr = await stil('/api/bedrijf/werkruimte/maak', { naam: 'Proefwerkruimte' });
  w.werkruimte = veld(wr, 'werkruimte');
  w.beheerToken = veld(wr, 'beheerToken');
  if (w.werkruimte) {
    const lid = await stil('/api/bedrijf/lid/aanmeld', { werkruimte: w.werkruimte, naam: 'Proeflid', functie: 'proef' });
    const lidId = veld(lid, 'lidId');
    w.lidToken = veld(lid, 'lidToken');
    if (lidId && w.beheerToken) {
      await stil('/api/bedrijf/lid/besluit', { werkruimte: w.werkruimte, beheerToken: w.beheerToken, lidId, akkoord: true });
    }
  }

  /* 11c. EEN SCHOOL, EN ALLEEN LANGS DE ECHTE WEG.

          server/school/beheer.js heeft een snelle deur (/school/school/maak) die
          buiten NODE_ENV=test een 410 geeft, met de reden erbij: die zou voor de
          BRIN- en privacycontrole langs een beheersleutel uitgeven. De
          verleiding is om de proefserver dan maar in de teststand te zetten.
          Dat doen we niet -- dan meet de proef een server die op meer plekken
          anders is dan deze ene, en het verschil staat nergens.

          Dus loopt de proef de hele registratiebalie af, precies zoals een
          echte school dat zou doen:

            1. aanvragen        (open achter een rem; een school heeft nog geen account)
            2. per controle-eis een uitkomst vastleggen  -- BOARDROOM
            3. besluit: goedkeuren                        -- BOARDROOM
            4. activeren met het eenmalige geheim         (open, met een rem)

          Stap 2 is de reden dat dit pas nu kan: zonder boardroom-sleutel was er
          geen weg naar goedkeuring, en dus geen school. Het is meteen de eerste
          keer dat deze keten van buiten helemaal is doorlopen.

          EN HET GEHEIM KOMT NIET TERUG OVER DE API -- met opzet. Het besluit
          antwoordt "De persoonlijke activatielink is naar het gecontroleerde
          schooladres gestuurd", en meer niet. De proef leest die link dus uit de
          POSTBUS van het adres dat hij zelf heeft opgegeven: de outbox in zijn
          eigen wegwerpmap (server/mail-outbox.js). Dat is geen omweg om de deur
          heen maar precies wat de echte directeur doet -- zijn mail openen. Wat
          de proef daarbij NIET doet is in de database kijken: het geheim staat
          daar als hash, en die is niet te gebruiken. */
  const brin = '0' + Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^0-9A-Z]/g, 'X');
  const aanvraag = await stil('/api/foundation/registratie/aanvragen', {
    type: 'school', naam: 'Proefschool', plaats: 'Proefstad', contactNaam: 'Proefdirecteur',
    email: 'proefschool@example.invalid', brin,
    bevoegd: true, waarheidsgetrouw: true, privacyAkkoord: true
  });
  const regId = veld(aanvraag, 'id');
  if (regId && tokens.boardroom) {
    /* Welke eisen er open staan, staat in het antwoord zelf -- niet in een
       lijst hier. Zou die lijst hier staan, dan loopt hij achter zodra er een
       controle bijkomt, en dan slaagt de proef stil niet meer. */
    const eisen = ((aanvraag.data && aanvraag.data.aanvraag && aanvraag.data.aanvraag.controles) || []).map(c => c.id);
    for (const onderdeel of eisen) {
      await stil('/api/office/foundation/registratie/controle', {
        id: regId, onderdeel, uitkomst: 'geverifieerd',
        referentie: 'proefronde idemwereld: synthetische registratie, geen echte instelling'
      }, tokens.boardroom);
    }
    await stil('/api/office/foundation/registratie/besluit',
      { id: regId, action: 'goedkeuren' }, tokens.boardroom);
    const activatie = await uitPostbus(datamap, 'activeren=');
    if (activatie) {
      const act = await stil('/api/foundation/school/school/activeren', { activatie });
      w.schoolCode = veld(act, 'schoolCode');
      w.schoolBeheerToken = veld(act, 'beheerToken');
    }
  }

  /* 11d. EEN LERAAR EN EEN KLAS -- de tweede grote post na /api/rtf/.
          54 routes stonden op "Onbekende klas of verkeerd token."; de wereld had
          wel een school maar geen klas, en een klas maakt alleen een GOEDGEKEURDE
          leraar.

          Ook hier de echte weg en niet de snelle. `/school/personeel/aanmeld`
          geeft buiten NODE_ENV=test een 410 met de reden erbij ("vraag de directie
          om een persoonlijke uitnodiging op uw schoolmail"), dus loopt de proef
          precies dat af: de directie nodigt uit, het geheim komt per mail, en de
          medewerker accepteert. Dezelfde postbus als bij de school hierboven --
          de proef opent de mail die hij zelf heeft laten sturen. */
  if (w.schoolCode && w.schoolBeheerToken) {
    await stil('/api/foundation/school/personeel/uitnodig', {
      schoolCode: w.schoolCode, beheerToken: w.schoolBeheerToken,
      naam: 'Proefleraar', email: 'proefleraar@example.invalid', rollen: ['leraar']
    });
    const uitnodiging = await uitPostbus(datamap, 'uitnodiging=');
    if (uitnodiging) {
      const acc = await stil('/api/foundation/school/personeel/uitnodiging/accepteer', { uitnodiging });
      w.personeelToken = veld(acc, 'personeelToken');
    }
    /* Een tweede leraar, want meelezen met een les doet een ander dan de maker.
       De postbus houdt de vorige uitnodiging nog vast; vandaar het wachten op
       een andere. */
    await stil('/api/foundation/school/personeel/uitnodig', {
      schoolCode: w.schoolCode, beheerToken: w.schoolBeheerToken,
      naam: 'Proefcollega', email: 'proefcollega@example.invalid', rollen: ['leraar']
    });
    let tweede = null;
    for (let i = 0; i < 10 && !tweede; i++) {
      const u = await uitPostbus(datamap, 'uitnodiging=');
      if (u && u !== uitnodiging) tweede = u; else await new Promise(r => setTimeout(r, 200));
    }
    if (tweede) w.collegaToken = veld(await stil('/api/foundation/school/personeel/uitnodiging/accepteer', { uitnodiging: tweede }), 'personeelToken');
    if (w.personeelToken) {
      const klas = await stil('/api/foundation/school/leraar/klas/maak', {
        schoolCode: w.schoolCode, personeelToken: w.personeelToken, naam: 'Proefklas'
      });
      /* De klascode staat op het HOOGSTE niveau van het antwoord ({ok, code,
         naam, fase, trap}) en niet onder `klas`. Die aanname kostte een ronde:
         w.klasCode bleef null, de 54 routes bleven staan, en niets zei er iets
         over -- precies waarom de proef zijn voorvoegsels met hun velden
         afdrukt. */
      w.klasCode = veld(klas, 'code');
    }
  }

  /* 11d2. EEN LEERLING IN DIE KLAS.

           Na de klas bleven 28 schoolroutes staan op vier varianten van dezelfde
           zin: "Deze leerling staat niet in de administratie", "Dit kind zit niet
           in deze klas", "Deze leerling zit niet in jouw klas", "Geen kind van
           jullie in deze klas". Een klas zonder leerling is voor de helft van de
           schooladministratie een lege huls -- absentie, rapporten, documenten,
           bijdragen en berichten aan het gezin gaan allemaal over een KIND.

           De echte weg, en niet de snelle: aanmelden en dan PLAATSEN. Dat zijn
           twee routes omdat het in het echt ook twee handelingen zijn -- een
           aanmelding is nog geen leerling, en de administratie besluit. De proef
           doorloopt allebei en slaat niets over.

           `gezinCode` gaat mee zodat het kind aan het proefgezin hangt: zonder
           die koppeling blijven de routes staan die vragen of dit een kind van
           JOUW gezin is, en dat is precies een van de vier zinnen hierboven. */
  if (w.schoolCode && w.personeelToken && w.klasCode) {
    const aanmelding = await stil('/api/foundation/school/leerling/aanmeld', {
      schoolCode: w.schoolCode, personeelToken: w.personeelToken,
      naam: 'Proefleerling', geboren: '2014-05-05',
      gezinCode: w.gezinCode || undefined
    });
    const leerlingId = veld(aanmelding, 'leerling', 'id');
    if (leerlingId) {
      const plaatsing = await stil('/api/foundation/school/leerling/besluit', {
        schoolCode: w.schoolCode, personeelToken: w.personeelToken,
        leerlingId, besluit: 'plaatsen', klasCode: w.klasCode
      });
      /* Pas als het PLAATSEN slaagde is er een leerling IN een klas. Bleef hij
         op de aanmelding staan, dan is de sleutel er niet -- en dan hoort hij
         ook niet in het lijf, want een id dat nergens bij hoort levert dezelfde
         404 op als geen id. */
      if (plaatsing.status >= 200 && plaatsing.status < 300) w.leerlingId = leerlingId;
    }
  }

  /* 11e. EEN DOCUMENT PER KANTOORPAKKET, en dat is met opzet vier keer.
          51 routes stonden op "Document niet gevonden." De laag eronder is een
          en dezelfde (kern/office/docs.js), maar de DOOS verschilt per kring:
          een lid, het kantoor, een zaak en de werkplek hebben elk hun eigen
          documenten. Een document dat het kantoor aanmaakt, vindt het lid niet
          -- en dat hoort ook zo.

          Dus maakt de proef er een per kring, met het token van die kring, en
          geeft hem alleen door aan routes met datzelfde voorvoegsel. `id` is een
          te algemene naam om in het gedeelde lijf te zetten: dan zouden
          drieduizend andere routes er ineens een krijgen. */
  const doosjes = [
    ['kp', '/api/kantoorpakket/maak', tokens.member],
    ['kpOffice', '/api/office/kantoorpakket/maak', tokens.office],
    ['kpSupplier', '/api/supplier/kantoorpakket/maak', tokens.supplier],
    /* De werkplekkant wil ook weten WELK huis: /api/werkplek/ hangt aan
       kern/werkplek.js met twee vaste codes, en de baas mag overal in. */
    ['kpWerkplek', '/api/werkplek/kantoorpakket/maak', tokens.boardroom, { bedrijf: 'rtg' }]
  ];
  for (const [sleutel, pad, tok, extraLijf] of doosjes) {
    const d = await stil(pad, { titel: 'Proefdocument', ...(extraLijf || {}) }, tok);
    w[sleutel] = veld(d, 'document', 'id') || veld(d, 'id') || veld(d, 'doc', 'id');
  }

  /* 11f. DE RIJKSOVERHEID, langs de weg die daarvoor bestaat.

          Drie stappen, alle drie gewone routes met hun gewone poort ervoor:

            1. aansluiten   /api/office/instelling/aansluiten (boardroom) -- geeft
                            een bedrijfscode en een eenmalige beheer-PIN terug,
                            precies zoals bij een goedgekeurde partneraanvraag.
            2. wie is er    /api/supplier/roster -- de inlogkiezer die elke zaak
                            heeft; hij geeft het personeelsID bij de PIN.
            3. inloggen     /api/supplier/login met code + staffId + pin.

          Stap 2 is nodig omdat het aansluiten wel de PIN teruggeeft maar niet
          het ID waar hij bij hoort, en de personeelslogin allebei wil. Dat is
          geen omweg: het is hetzelfde scherm dat een medewerker ziet.

          De naam draagt met opzet het woord "proef": wie deze instelling in een
          lijst tegenkomt, hoort te zien dat hij van een proefronde is en niet
          van een echte overheidsdienst. */
  if (tokens.boardroom) {
    const inst = await stil('/api/office/instelling/aansluiten', {
      genre: 'rijk', naam: 'Proefrijksdienst (idemproef)', plaats: 'Proefstad', beheerder: 'Proefbeheerder'
    }, tokens.boardroom);
    const code = veld(inst, 'code'), pin = veld(inst, 'pin');
    if (code && pin) {
      const rooster = await stil('/api/supplier/roster', { code });
      const eerste = ((rooster.data && rooster.data.staff) || [])[0];
      if (eerste) {
        const login = await stil('/api/supplier/login', { code, staffId: eerste.id, pin });
        w.rijkToken = veld(login, 'token');
        w.rijkCode = code;
        /* DE SLEUTEL IN DE BOS, want een voorvoegsel geeft hier een ROL door en
           geen lijf, en tokenVoor() leest die rol rechtstreeks uit deze bak
           (scripts/lib/proefsleutels.js). Zonder deze regel wijst
           `rol: 'rijk'` naar een sleutel die niet bestaat en roept de proef de
           64 routes aan met GEEN token -- stiller mis dan met de verkeerde. */
        if (w.rijkToken) tokens.rijk = w.rijkToken;
      }
    }
  }

  /* 11g. GEEN TAXIBEDRIJF -- en waarom die deur toch dicht blijft.

          Eenenvijftig routes onder /api/supplier/mob, /api/staff/mob, /oog, /ov
          en /flits antwoorden "Deze functie is voor dit genre zaken
          uitgeschakeld door RTG." Dat is geen bevoegdheid maar een
          functieschakelaar per genre, en de demozaak van de proef is een hotel.
          Er staat wel een taxibedrijf in de seed (MKKX), maar dat heeft geen
          personeelsinlog: de demo-inlog komt altijd op DEMO_SUPPLIER uit.

          IK HEB DE AANMELDWEG GEBOUWD EN WEER WEGGEHAALD. De redenering was dat
          `taxi` een OPEN genre is en niet in BEWIJS_EISEN staat -- de acht
          genres die pas een zaak krijgen als een mens het papier heeft gezien.
          Dat klopte, en het was toch fout: ik had maar EEN van de twee lijsten
          gelezen. De aanvraagroute vraagt daarnaast om de officiele referenties
          uit `controle.eisenVoor()`, en voor taxi is dat de
          Kiwa-ondernemersvergunning taxivervoer. De proef kreeg gewoon een 400
          met die eis erin.

          Dat is de scherpere regel dan die ik bij de Rijksoverheid formuleerde.
          Niet "identiteit tegenover voorwerp", maar: EEN GENRE DAT BIJ HET
          AANMELDEN OM EEN VERGUNNINGREFERENTIE VRAAGT, IS EEN GENRE WAAR EEN
          MENS IETS HEEFT MOETEN ZIEN. Een proefronde die daar een verzonnen
          vergunningnummer intypt om eenenvijftig regels uit de kolom `ongemeten`
          te halen, verzint bewijs voor een gereguleerd beroep. Ze blijven
          ongemeten, en dat is de eerlijke uitslag.

          Wat hier WEL kan, en hieronder gebeurt: `ov` is een INTERN genre --
          dezelfde stand als `rijk` -- en gaat dus via
          /api/office/instelling/aansluiten en niet langs de aanmeldbalie. Dat
          dekt zeven van de eenenvijftig. De andere vierenveertig hangen aan
          `mob`, `oog` en `flits` en vragen alle drie een taxi- of vervoersgenre;
          die blijven dicht. */

  /* 11h. HET OPENBAAR VERVOER, langs dezelfde interne weg als de Rijksoverheid.

          Zeven routes (/api/staff/ov/*, /api/supplier/ov/overzicht) hangen aan
          de genre-schakelaar. `ov` staat in seed/genres-lijst-a.js als
          `status: 'intern'`, precies zoals `rijk`, dus geldt hier hetzelfde: dit
          genre wordt niet door een partner aangevraagd maar door RTG zelf
          aangesloten, en er komt geen vergunningreferentie aan te pas.

          DIT IS EEN UITBREIDING VAN HET BESLUIT OVER `rijk` naar een tweede
          intern genre, op dezelfde grond en langs dezelfde route. Het staat er
          zo bij zodat het terug te draaien is als de eigenaar dat anders ziet. */
  if (tokens.boardroom) {
    const ov = await stil('/api/office/instelling/aansluiten', {
      genre: 'ov', naam: 'Proefvervoerder (idemproef)', plaats: 'Proefstad', beheerder: 'Proefbeheerder'
    }, tokens.boardroom);
    const ovCode = veld(ov, 'code'), ovPin = veld(ov, 'pin');
    if (ovCode && ovPin) {
      const rooster = await stil('/api/supplier/roster', { code: ovCode });
      const eerste = ((rooster.data && rooster.data.staff) || [])[0];
      if (eerste) {
        const login = await stil('/api/supplier/login', { code: ovCode, staffId: eerste.id, pin: ovPin });
        w.ovToken = veld(login, 'token');
        if (w.ovToken) tokens.ov = w.ovToken;   // zelfde reden als bij `rijk`
      }
    }
  }

  /* 11h2. DRIE INTERNE GENRES MEER, langs dezelfde weg en op hetzelfde besluit.

           `gemeente`, `luchthaven` en `marechaussee` staan in
           seed/genres-lijst-a.js en -b.js met `status: 'intern'` -- exact dezelfde
           stand als `rijk` en `ov`. Het besluit van de eigenaar van 30 augustus
           2026 gaat over die stand en niet over die twee namen: een intern genre
           wordt niet door een partner AANGEVRAAGD maar door RTG zelf aangesloten,
           en er komt geen vergunningreferentie aan te pas. Ze horen hier dus bij,
           en dat ze er niet stonden was een gat en geen grens.

           WAT HIER NIET BIJ KOMT, en dat is de scherpere helft. `beveiliging`
           draagt `status: 'bewijs'`: acht genres krijgen pas een zaak als een mens
           het papier heeft gezien. Eenentwintig routes onder /api/supplier/beveiliging
           blijven daarom ongemeten, net als de vierenveertig onder `mob`, `oog` en
           `flits` die om een Kiwa-vergunning vragen. Een proefronde die daar een
           verzonnen vergunningnummer intypt om een kolom leeg te krijgen, verzint
           bewijs voor een gereguleerd beroep -- zie 11g.

           `politie`, `brandweer` en `ambulance` zijn ook intern maar leveren elk
           EEN ongemeten route op (de aansluitroute zelf), dus ze staan er niet in:
           drie extra instellingen in de proefdatabase voor drie regels is de
           ruis niet waard. Ze staan hier genoemd zodat de volgende lezer weet dat
           ze zijn overwogen en niet vergeten.

           EN `marechaussee` HEEFT HIER GESTAAN EN IS ER WEER AF -- met een reden
           die de moeite van het opschrijven waard is. Het genre is intern, dus
           aansluiten mag: dat gaf ook gewoon 200. De personeelslogin daarna gaf
           403: "Voor werk in dit genre is een eigen RTG-account met een
           vastgestelde identiteit nodig." Dat is server/kern/persoonseis.js met
           reikwijdte `werk` -- grensdiensten houden de SESSIE tegen tot er een
           mens achter zit die RTG heeft gezien, en dat geldt uitdrukkelijk ook
           voor de beheerder.

           Dat is dezelfde grens als bij `beveiliging` (status `bewijs`) en bij de
           Kiwa-vergunning van `mob`, alleen op de PERSOON in plaats van op de
           zaak. Acht routes onder /api/kmar/ blijven daarom ongemeten, en dat is
           de eerlijke uitslag: een proefronde die een identiteit vaststelt die
           niemand heeft gezien, verzint precies het bewijs waar die eis voor is.

           HET KOSTTE EEN OMWEG OM DIT TE WETEN, en die is hier gerepareerd. De
           melding zei eerst "aansluiten gaf 200" -- want `gemist` zoekt de
           LAATSTE aanroep van een pad, en drie genres delen die ene route. De
           diagnose wees dus de aansluiting aan die juist wel lukte. Zie `merk` in
           stil() hierboven. */
  if (tokens.boardroom) {
    for (const [genre, sleutel, naam] of [
      ['gemeente', 'gemeenteToken', 'Proefgemeente (idemproef)'],
      ['luchthaven', 'luchthavenToken', 'Proefluchthaven (idemproef)']
    ]) {
      const merk = 'intern genre ' + genre;
      const inst = await stil('/api/office/instelling/aansluiten', {
        genre, naam, plaats: 'Proefstad', beheerder: 'Proefbeheerder'
      }, tokens.boardroom, merk + ': aansluiten');
      const code = veld(inst, 'code'), pin = veld(inst, 'pin');
      if (!code || !pin) continue;
      const rooster = await stil('/api/supplier/roster', { code }, null, merk + ': rooster');
      const eerste = ((rooster.data && rooster.data.staff) || [])[0];
      if (!eerste) { logboek.push({ pad: merk, status: rooster.status,
        error: 'het rooster gaf geen personeelslid terug' }); continue; }
      const login = await stil('/api/supplier/login', { code, staffId: eerste.id, pin }, null, merk);
      w[sleutel] = veld(login, 'token');
      /* DE SLEUTEL IN DE BOS, om dezelfde reden als bij `rijk`: een voorvoegsel
         geeft hier een ROL door en geen lijf, en tokenVoor() leest die rol
         rechtstreeks uit deze bak. Zonder deze regel wijst de rol naar een
         sleutel die niet bestaat en roept de proef de routes aan met GEEN token
         -- stiller mis dan met de verkeerde. */
      if (w[sleutel]) tokens[genre] = w[sleutel];
    }
  }

  /* 11i. VIJF OBJECTEN VOOR VIJF WERELDEN -- samen 192 routes.

          Na de vier grote deuren bleven er vijf clusters over die elk om
          hetzelfde vroegen: een voorwerp dat op naam van de aanvrager staat.
          Ze zijn stuk voor stuk een maak-route en een veldnaam, en die twee
          verschillen per wereld:

            festival      /api/festival/nieuw          veld `festival`   (zaak)
            entiteit      /api/concern/entiteit/nieuw  veld `entiteit`   (lid)
            onderneming   /api/onderneming/nieuw       veld `id`         (lid)
            onderzoek     /api/lab2/studie/maak        veld `id`         (kantoor)
            stadsafdeling /api/rtfos/stad/maak         veld `id`         (kantoor)

          Let op de laatste drie: ze heten alle drie `id`. Dat is precies waarom
          dit per VOORVOEGSEL gaat en niet in het gedeelde lijf -- `id` daarin
          zetten zou drieduizend andere routes een vreemd voorwerp geven. */
  {
    const fes = await stil('/api/festival/nieuw', { naam: 'Proeffestival' }, tokens.supplier);
    w.festival = veld(fes, 'festival', 'id');

    /* Een entiteit hangt aan een concern, dus die eerst. */
    const con = await stil('/api/concern/nieuw', { naam: 'Proefconcern' }, tokens.member);
    w.concern = veld(con, 'concern', 'id');
    const ent = await stil('/api/concern/entiteit/nieuw',
      { concern: w.concern || undefined, naam: 'Proefentiteit', rechtsvorm: 'bv' }, tokens.member);
    w.entiteit = veld(ent, 'entiteit', 'id');

    const ond = await stil('/api/onderneming/nieuw', { naam: 'Proefonderneming' }, tokens.member);
    w.onderneming = veld(ond, 'onderneming', 'id');

    /* Een studie hangt aan een LAB, en de seed heeft er een actief. Hem
       opzoeken in plaats van een id overtypen: een vaste code hier veroudert
       stil zodra de seed verandert. En `vraagstuk` moet echt tien tekens hebben
       -- met alleen een titel gaf de route 400 en bleef het cluster staan. */
    const labs = await stil('/api/lab2/labs', {}, tokens.office);
    const lab = ((labs.data && (labs.data.labs || labs.data.lijst)) || [])[0];
    if (lab && lab.id) {
      /* `soort: 'software'` en niet iets menselijks: SOORTEN in
         kern/livinglab/kader.js merkt de helft als `menselijk: true`, en een
         onderzoek met mensen erin hangt aan een ethiekstap. Een proefronde die
         zichzelf een gedragsonderzoek toekent, doet meer dan meten. */
      const studie = await stil('/api/lab2/studie/maak', { labId: lab.id, titel: 'Proefonderzoek',
        soort: 'software',
        vraagstuk: 'Een synthetisch vraagstuk voor de idempotentieproef, lang genoeg voor de eis.',
        doel: 'Meten wat een tweede oproep doet.' }, tokens.office);
      w.studie = veld(studie, 'studie', 'id');
    }

    /* Een stadsafdeling openen doet het LANDELIJKE bestuur (magBoardroom), niet
       het kantoor. Met de kantoorsleutel gaf de route 403 en bleef het cluster
       staan -- dezelfde soort vergissing als de klascode: een aanname over wie
       er aan de deur staat, die nergens zei dat hij fout was. */
    const stad = await stil('/api/rtfos/stad/maak', { naam: 'Proefstad' }, tokens.boardroom);
    w.stad = veld(stad, 'stad', 'id');
  }

  /* 11j. TWEE WEBSITES -- een van het lid en een van de zaak, samen negentien routes.

          De websitemaker stond bijna in zijn geheel op "Website niet gevonden":
          negen ledenroutes en negen zaakroutes vragen het `id` van een site die
          van de aanvrager is, en het plausibele lijf kent er geen; de
          negentiende (`team/zet`) vraagt een medewerker van de zaak. Dat zijn
          precies de handelingen die het stuur mag klaarzetten (publiceren,
          plannen, uit de lucht halen, een oudere versie terugzetten), en
          scripts/gevolgdekking.js noemde hun gevolg daarom `onbekend`. Gemeten
          op 17 december 2026: van de 97 onbekende paden waren er 23 van de
          websitemaker. Vier blijven staan en horen dat ook: `domein` aan beide
          kanten (503, de functie staat uit), `foto` (vraagt een afbeelding) en
          `sjabloon` (vraagt een sjabloon dat het Atelier heeft vrijgegeven).

          WAT ER GEBOUWD WORDT, per kant, langs de gewone routes: een site
          (bewaar), een tweede stand (nog een bewaar op hetzelfde id, zodat er
          een versie is om terug te zetten) en een adres (publiceer). De
          herhaalsleutel staat IN het ontwerp en niet ernaast: dat is de sleutel
          die de maker zelf meestuurt (kern/webmaker.js, bewaar).

          WAAROM `id` HIER PER ROUTE GAAT EN NIET PER VOORVOEGSEL. Onder
          /api/site/ woont ook `verwijder`, en een lid heeft een pasladder: de
          ijkoproep stuurt het lijf van de route een keer extra. Met een
          voorvoegsel zou die ijkoproep de gedeelde site weggooien voordat de
          andere negen routes aan de beurt zijn. De routes die een site NODIG
          hebben staan daarom met naam in geldLijf(); `verwijder` en `bewaar`
          houden het lijf dat ze hadden.

          Een zaak heeft geen verwijderroute en mag twaalf sites hebben
          (PER_LID); daarom bouwt deze stap er per kant EEN en maken de
          voorzieningen er geen bij. */
  for (const [sleutel, basis, tok, naam] of [
    ['site', '/api/site/', tokens.member, 'lid'],
    ['zaakSite', '/api/supplier/site/', tokens.supplier, 'zaak']]) {
    if (!tok) continue;
    const ontwerp = (tekst) => ({ titel: 'Proefsite ' + naam, thema: 'licht', blokken: [{ type: 'tekst', tekst }] });
    const eerste = await stil(basis + 'bewaar',
      { design: { ...ontwerp('De eerste stand.'), idem: 'wereld-site-' + naam } }, tok);
    w[sleutel] = veld(eerste, 'design', 'id');
    if (!w[sleutel]) continue;
    await stil(basis + 'bewaar', { design: { ...ontwerp('De tweede stand.'), id: w[sleutel] } }, tok,
      basis + 'bewaar (tweede stand)');
    const pub = await stil(basis + 'publiceer',
      { id: w[sleutel], adres: 'proefsite-' + naam + '-' + String(w[sleutel]).slice(-6) }, tok);
    w[sleutel + 'Adres'] = veld(pub, 'adres');
  }
  /* Wie er op de site van de zaak mag staan is een keuze per MEDEWERKER, en
     `team/zet` weigert een id dat er niet werkt (404). De lijst komt van de
     zaak zelf; staat er niemand op, dan blijft de route eerlijk ongemeten. */
  if (tokens.supplier)
    w.zaakSiteMedewerker = veld(await stil('/api/supplier/site/team', {}, tokens.supplier), 'lijst', 0, 'id');

  return { wereld: w, extra: gedeeldLijf(w), perRoute: geldLijf(w), perVoorvoegsel: voorvoegselLijf(w),
    gemist: gemist(w, logboek) };
}

/* De postbus van de wegwerpserver. Zonder SMTP legt server/mail-outbox.js elk
   bericht neer als bestand in <datamap>/outbox; dat is de brievenbus van de
   adressen die deze proef zelf heeft aangemaakt. We zoeken het NIEUWSTE bericht
   met het gevraagde merk erin en halen de waarde eruit.

   De grens: alleen lezen, alleen in de wegwerpmap, en alleen naar een adres dat
   de proef zelf heeft opgegeven. Zou hier ooit een echte datamap onder liggen,
   dan leest dit mee met de post van echte mensen -- vandaar dat de aanroeper de
   map expliciet meegeeft en deze functie er zelf geen kiest. */
async function uitPostbus(datamap, merk) {
  if (!datamap) return null;
  /* WACHTEN OP DE POSTBODE. De route antwoordt voordat het bericht op schijf
     staat -- mailVeilig() wordt niet afgewacht. Een keer kijken vond dus niets,
     en de school bleef stil ongemaakt; dat is precies het soort race dat een
     proef zwijgend zwakker maakt. Vandaar een korte poging-lus met een grens:
     tien keer een vijfde seconde, en daarna eerlijk niets. */
  for (let poging = 0; poging < 10; poging++) {
    const gevonden = zoekInPostbus(datamap, merk);
    if (gevonden) return gevonden;
    await new Promise(r => setTimeout(r, 200));
  }
  return null;
}

function zoekInPostbus(datamap, merk) {
  try {
    const fs = require('fs'); const path = require('path');
    const map = path.join(datamap, 'outbox');
    if (!fs.existsSync(map)) return null;
    const bestanden = fs.readdirSync(map).sort().reverse();
    for (const b of bestanden) {
      const tekst = fs.readFileSync(path.join(map, b), 'utf8');
      const i = tekst.indexOf(merk);
      if (i < 0) continue;
      const rest = tekst.slice(i + merk.length);
      const waarde = rest.split(/[\s'"<>]/)[0];
      if (waarde) { try { return decodeURIComponent(waarde); } catch (e) { return waarde; } }
    }
  } catch (e) { /* geen postbus is geen fout: dan blijft de school ongemaakt */ }
  return null;
}

/* ---------------------------------------------------------------------------
   HET LIJF PER VOORVOEGSEL, en waarom dit geen gedeeld lijf mag zijn.

   `gedeeldLijf` gaat over ELKE route. Daar horen alleen namen in die nergens
   anders iets betekenen. `code` staat er al in als KASCODE, en een gezinscode
   heet ook `code` -- die twee over drieduizend routes heen mengen zou van elke
   betaalroute een gezinsroute maken en andersom.

   Een voorvoegsel is de juiste maat: binnen /api/foundation/ betekent `code`
   onmiskenbaar de gezinscode, en daarbuiten raakt hij niets. `rol` mag er ook
   in: sommige van deze deuren willen niet alleen een sleutel in het lijf maar
   ook een bepaald token in de kop (het werkplek-huis laat alleen de eigenaar
   binnen, via boardroomBaas).
   ------------------------------------------------------------------------- */
/* WAT DE WERELD HOORT TE HEBBEN, en wat het gekost heeft als het er niet is.

   De lijst staat hier en niet verspreid over de opbouw: zo is er EEN plek waar
   staat wat compleet betekent. Wie een keten toevoegt, zet hem hier ook neer --
   doet hij dat niet, dan valt zijn keten stil uit en is dat precies het gat dat
   deze lijst dicht.

   `via` is de route die het voorwerp had moeten opleveren. Ontbreekt het
   voorwerp, dan wordt in het logboek de LAATSTE oproep naar die route opgezocht
   en komt zijn status en melding mee. Dat is het verschil tussen "de klas
   ontbreekt" en "de klas ontbreekt, want /leraar/klas/maak gaf 403: alleen een
   leraar maakt klassen". */
const VERWACHT = [
  { sleutel: 'iban', wat: 'een bankrekening', via: '/api/bank/akkoord' },
  { sleutel: 'gezinCode', wat: 'een gezin', via: '/api/foundation/gezin/maak' },
  { sleutel: 'werkruimte', wat: 'een werkruimte', via: '/api/bedrijf/werkruimte/maak' },
  { sleutel: 'schoolCode', wat: 'een school', via: '/api/foundation/school/school/activeren' },
  { sleutel: 'personeelToken', wat: 'een leraar', via: '/api/foundation/school/personeel/uitnodiging/accepteer' },
  { sleutel: 'klasCode', wat: 'een klas', via: '/api/foundation/school/leraar/klas/maak' },
  { sleutel: 'leerlingId', wat: 'een leerling in die klas', via: '/api/foundation/school/leerling/besluit' },
  { sleutel: 'kp', wat: 'een document van het lid', via: '/api/kantoorpakket/maak' },
  { sleutel: 'kpOffice', wat: 'een document van het kantoor', via: '/api/office/kantoorpakket/maak' },
  { sleutel: 'kpSupplier', wat: 'een document van de zaak', via: '/api/supplier/kantoorpakket/maak' },
  { sleutel: 'kpWerkplek', wat: 'een document van de werkplek', via: '/api/werkplek/kantoorpakket/maak' },
  { sleutel: 'rijkToken', wat: 'een Rijksoverheid-zaak', via: '/api/office/instelling/aansluiten' },
  { sleutel: 'ovToken', wat: 'een OV-zaak', via: '/api/supplier/login' },
  { sleutel: 'gemeenteToken', wat: 'een gemeente', via: 'intern genre gemeente' },
  { sleutel: 'luchthavenToken', wat: 'een luchthaven', via: 'intern genre luchthaven' },
  { sleutel: 'festival', wat: 'een festival', via: '/api/festival/nieuw' },
  { sleutel: 'entiteit', wat: 'een entiteit', via: '/api/concern/entiteit/nieuw' },
  { sleutel: 'onderneming', wat: 'een onderneming', via: '/api/onderneming/nieuw' },
  { sleutel: 'studie', wat: 'een onderzoek', via: '/api/lab2/studie/maak' },
  { sleutel: 'stad', wat: 'een stadsafdeling', via: '/api/rtfos/stad/maak' },
  { sleutel: 'site', wat: 'een website van het lid', via: '/api/site/bewaar' },
  { sleutel: 'zaakSite', wat: 'een website van de zaak', via: '/api/supplier/site/bewaar' }
];

function gemist(w, logboek) {
  const uit = [];
  for (const e of VERWACHT) {
    if (w[e.sleutel]) continue;
    /* De LAATSTE oproep telt: een keten kan een route twee keer aanroepen (een
       poging en een herstelpoging), en dan is de laatste wat er echt gebeurde. */
    /* Een `merk` logt zijn stappen als '<merk>: aansluiten' en '<merk>: rooster'
       (zie stil()); die horen bij hetzelfde voorwerp, anders heet een gefaalde
       aansluiting "nooit aangeroepen". */
    let laatste = null;
    for (const r of logboek) if (r.pad === e.via || String(r.pad).startsWith(e.via + ': ')) laatste = r;
    uit.push({ wat: e.wat, via: e.via,
      status: laatste ? laatste.status : null,
      melding: laatste ? laatste.error : 'deze route is nooit aangeroepen -- de keten brak eerder af' });
  }
  return uit;
}

function voorvoegselLijf(w) {
  const uit = [];
  if (w.gezinCode && w.gezinToken) {
    /* /api/foundation/ EN /api/school/: de schoolkant hangt aan hetzelfde
       gezinsprofiel (server/school/poorten.js leest gezinVan/profielVan). */
    /* LET OP DE VOLGORDE: de eerste treffer wint, en /api/foundation/school/ is
       een SPECIALER geval van /api/foundation/. Stond de brede regel voorop, dan
       kregen 225 schoolroutes het gezinslijf zonder schoolcode -- en dat is
       precies het soort stille halvering waar dit register voor bestaat.

       De schoolkant hangt onder de foundation-router (server/opzet/poortwachters.js
       mount hem op /api/foundation) en heet dus NIET /api/school. Die aanname
       kostte hier een ronde: de regel matchte nul routes en zei niets. */
    /* `klasCode` erbij: de directie mag met haar beheerToken bij alle klassen
       (server/school/poorten.js klasVan), dus de klascode is het enige dat nog
       ontbrak. Een eigen tokenveld is niet nodig en zou botsen met de gezinssleutel. */
    /* `personeelToken` STOND HIER NIET, EN WERD WEL GEBOUWD. Achttien routes
       gaven "Onbekende school of verkeerd personeel-token" terwijl de leraar in
       de wereld gewoon bestond -- server/school/poorten.js kent drie deuren
       (schoolVan op beheerToken, personeelVan op personeelToken, klasVan op
       alledrie) en het lijf droeg er maar twee. Dat is precies de stille
       halvering waar VERWACHT voor bedoeld is: het object stond op de lijst en
       kwam klaar, dus `gemist` zweeg -- maar niemand controleerde of hij ook
       werd doorgegeven. Zie de toets in test/idemwereld.test.js. */
    uit.push({ voorvoegsel: '/api/foundation/school/',
      lijf: { code: w.gezinCode, token: w.gezinToken,
        schoolCode: w.schoolCode || undefined, beheerToken: w.schoolBeheerToken || undefined,
        personeelToken: w.personeelToken || undefined,
        klasCode: w.klasCode || undefined,
        leerlingId: w.leerlingId || undefined } });
    uit.push({ voorvoegsel: '/api/foundation/', lijf: { code: w.gezinCode, token: w.gezinToken } });

    /* EN /api/rtf/, DE GROOTSTE POST VAN ALLEMAAL -- 208 routes.

       Hetzelfde gezinsprofiel, een ander adres. server/routes/baby.js en zijn
       buren doen `rtf.verifieerProfiel(req.body.code, req.body.token)` en
       antwoorden anders "Log opnieuw in bij je gezin." Dat was met afstand de
       meest gehoorde zin in het register: 208 van de 3402 geblokkeerde routes,
       en de nummer twee stond op 64.

       Ze stonden er niet omdat de wereld geen gezin had -- dat maakt hij hierboven
       netjes aan -- maar omdat de regel alleen /api/foundation/ noemde. Sterker:
       zonder deze regel kregen ze `code` uit het GEDEELDE lijf, en dat is de
       KASCODE. Een gezinspoort die een kascode voorgeschoteld krijgt, weigert
       terecht.

       Dezelfde soort vergissing als de /api/school/-regel die hierboven wordt
       beschreven: een aanname over waar iets hangt, die nul routes raakte en
       daarover zweeg. Een voorvoegsel dat niets matcht, hoort iets te zeggen --
       zie de telling die scripts/idemproef-route.js hierna afdrukt. */
    uit.push({ voorvoegsel: '/api/rtf/', lijf: { code: w.gezinCode, token: w.gezinToken } });
  }
  if (w.werkruimte) {
    uit.push({ voorvoegsel: '/api/bedrijf/',
      lijf: { werkruimte: w.werkruimte, beheerToken: w.beheerToken || undefined, lidToken: w.lidToken || undefined } });
  }
  /* Het werkplek-huis is niet aan te maken: server/kern/werkplek.js kent twee
     vaste codes ('rtg', 'rtf') en geen route die er een derde bij zet. `magIn`
     laat de BAAS overal in, en dat is de eigenaar -- dus de boardroom-sleutel. */
  uit.push({ voorvoegsel: '/api/werkplek/', lijf: { bedrijf: 'rtg' }, rol: 'boardroom' });

  /* De overheidskant draait op een EIGEN ROL en niet op een eigen lijf: die 64
     routes willen geen extra veld, ze willen een zaak van het genre `rijk`. Het
     voorvoegsel geeft dus de sleutel mee en verder niets. */
  /* `alleenRol: 'supplier'`, en dat was hier een BESTAANDE fout die pas opviel
     toen /api/gemeente/ hem herhaalde. Onder /api/overheid/ wonen 33 routes voor
     een BURGER naast 64 voor de dienst zelf; de onvoorwaardelijke rol gaf die 33
     het rijkstoken, en alle 33 antwoordden "Niet ingelogd als lid". Ze stonden
     dus in de kolom `ongemeten` om een reden die niets met de route te maken
     had -- en niemand kon dat zien, want een 401 ziet eruit als een route die
     nu eenmaal een andere sleutel wil. */
  if (w.rijkToken) uit.push({ voorvoegsel: '/api/overheid/', lijf: {}, rol: 'rijk', alleenRol: 'supplier' });

  /* De OV-kant, om dezelfde reden een ROL en geen lijf. Smal gehouden: alleen de
     twee ov-voorvoegsels, want /api/staff/ of /api/supplier/ in zijn geheel zou
     honderden routes van de ene zaak naar de andere verhuizen. */
  if (w.ovToken) {
    uit.push({ voorvoegsel: '/api/staff/ov/', lijf: {}, rol: 'ov' });
    uit.push({ voorvoegsel: '/api/supplier/ov/', lijf: {}, rol: 'ov' });
  }
  /* De twee nieuwe interne genres, elk met het voorvoegsel waar hun routes
     wonen. Die namen komen uit de ROUTELIJST en niet uit de genrenaam -- het
     luchthavengenre bedient /api/lucht/ en niet /api/luchthaven/, en zo een
     aanname raakt stil nul routes. Toets 3 in test/idemwereld.test.js houdt dat
     vast. */
  /* `alleenRol: 'supplier'` en niet zomaar `rol`. Onder /api/gemeente/ wonen
     vijftien routes voor een BURGER naast acht voor de gemeente zelf; de eerste
     ronde gaf ze allemaal het leveranciers-token en maakte vijf gemeten routes
     ongemeten. Een wereld die de meting verslechtert, is erger dan een wereld die
     hem niet verbetert -- die eerste ziet er namelijk uit als vooruitgang. */
  if (w.gemeenteToken) uit.push({ voorvoegsel: '/api/gemeente/', lijf: {}, rol: 'gemeente', alleenRol: 'supplier' });
  if (w.luchthavenToken) uit.push({ voorvoegsel: '/api/lucht/', lijf: {}, rol: 'luchthaven' });

  /* De kantoorpakketten, elk met het document van HUN kring. Deze staan hier
     onderaan maar zijn SPECIALER dan /api/werkplek/ en /api/supplier/ hierboven,
     dus ze moeten ervoor -- de eerste treffer wint (zie de waarschuwing bij
     /api/foundation/school/). Vandaar unshift en geen push.

     DIT BLOK IS EEN KEER WEGGEWEEST, op 30 augustus 2026: bij het weghalen van
     de taxiketen sneed ik van "de mobiliteitskant" tot "return uit" weg, en dit
     stond daartussen. Gevolg: vier documenten werden nog wel AANGEMAAKT maar
     nergens meer meegegeven, "Document niet gevonden" sprong van 14 terug naar
     64, en ik las die terugval eerst als variatie in de wereldopbouw. Wat hem
     aanwees was de regel die de proef zelf afdrukt -- de voorvoegsels met hun
     velden -- want daar stonden ze ineens niet meer bij. */
  for (const [voorvoegsel, id, rol] of [
    ['/api/kantoorpakket/', w.kp],
    ['/api/office/kantoorpakket/', w.kpOffice],
    ['/api/supplier/kantoorpakket/', w.kpSupplier],
    ['/api/werkplek/kantoorpakket/', w.kpWerkplek, 'boardroom']
  ]) {
    if (id) uit.unshift(rol ? { voorvoegsel, lijf: { id }, rol } : { voorvoegsel, lijf: { id } });
  }

  /* De vijf objectwerelden. Elk voorvoegsel krijgt ALLEEN het veld dat zijn
     eigen poort leest; drie ervan heten `id` en zouden elkaar in een gedeelde
     bak overschrijven. */
  if (w.festival) uit.push({ voorvoegsel: '/api/festival/', lijf: { festival: w.festival } });
  if (w.entiteit) uit.push({ voorvoegsel: '/api/concern/', lijf: { entiteit: w.entiteit,
    concern: w.concern || undefined, onderneming: w.onderneming || undefined } });
  if (w.onderneming) uit.push({ voorvoegsel: '/api/onderneming/', lijf: { id: w.onderneming } });
  /* `alleenRol`, en om exact dezelfde reden als bij /api/overheid/ hierboven: een
     onvoorwaardelijk voorvoegsel geeft ZIJN sleutel aan alles wat eronder woont.
     Onder /api/lab2/ zit naast het kantoorwerk ook openbaar verkeer, en onder
     /api/rtfos/ zelfs vier publieken (office, member, boardroom en openbaar).
     Die kregen het verkeerde token, antwoordden 401, en belandden in `ongemeten`
     om een reden die niets met de route te maken heeft -- onzichtbaar, want een
     401 ziet eruit als een route die nu eenmaal een andere sleutel wil.

     Dit is dus geen nieuwe regel maar dezelfde die deze twee voorvoegsels bij
     het toevoegen misten; toets D van test/idemwereld.test.js vond ze. */
  if (w.studie) uit.push({ voorvoegsel: '/api/lab2/', lijf: { id: w.studie }, rol: 'office', alleenRol: 'office' });
  if (w.stad) uit.push({ voorvoegsel: '/api/rtfos/', lijf: { id: w.stad }, rol: 'boardroom', alleenRol: 'boardroom' });
  return uit;
}

/* Wat over ELK lijf heen gaat. Alleen namen die nergens anders iets betekenen:
   een IBAN is een IBAN, een codenaam is een codenaam. `soort` en `id` staan hier
   met opzet NIET -- die zouden drieduizend andere routes een ander lijf geven. */
function gedeeldLijf(w) {
  const uit = {};
  if (w.iban) uit.iban = w.iban;
  if (w.cn2) { uit.aan = w.cn2; uit.codenaam = w.cn2; uit.naarCodenaam = w.cn2; }
  if (w.code) uit.code = w.code;
  return uit;
}

/* De veldnamen per geldroute. Wat hier staat is wat DIE route vraagt -- niet
   meer, en met echte waarden uit de wereld hierboven. Een route die hier niet
   in staat, krijgt gewoon het plausibele lijf. */
function geldLijf(w) {
  const post = (naar) => [{ naarIban: naar, centen: 100, oms: 'proefpost' }];
  /* De negen siteroutes die een bestaande site vragen, voor een van de twee
     kanten. Een functie en geen twee lijsten: de ledenmaker en de zaakmaker
     delen dezelfde kern, en twee overgetypte lijsten lopen uiteen. */
  const sitelijven = (basis, id, adres) => {
    const moment = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    const uit = {};
    for (const route of ['haal', 'cijfers', 'versies', 'spoor', 'live', 'offline']) uit[basis + route] = { id };
    uit[basis + 'herstel'] = { id, i: 0 };
    uit[basis + 'publiceer'] = { id, adres };
    uit[basis + 'plan'] = { id, moment };
    return uit;
  };
  const kaart = {
    '/api/bank/overboek': { vanIban: w.iban, naarIban: w.iban2, centen: 100, oms: 'proefboeking' },
    '/api/bank/bulk': { vanIban: w.iban, posten: post(w.iban2), oms: 'proefbatch' },
    '/api/bank/salaris': { vanIban: w.iban, posten: post(w.iban2), oms: 'proefloon' },
    '/api/bank/naar-wallet': { iban: w.iban, centen: 100 },
    '/api/bank/van-wallet': { iban: w.iban, centen: 100 },
    '/api/bank/sepa': { iban: w.iban, naarIban: BUITEN_IBAN, begunstigde: 'Proef Ontvanger', centen: 100, oms: 'proefsepa' },
    '/api/bank/spaardoel': { iban: w.spaarIban, euro: 500 },
    '/api/bank/rekening/open': { soort: 'spaar', naam: 'Nog een proefspaarpot' },
    '/api/bank/pas/uitgeven': { iban: w.iban, soort: 'debit', naam: 'Nog een proefpas' },
    '/api/bank/pas/betaal': { id: w.pasId, centen: 100, oms: 'proefbetaling' },
    '/api/bank/pas/bevries': { id: w.pasId, aan: true },
    '/api/bank/pas/limiet': { id: w.pasId, euro: 500 },
    '/api/bank/pas/sluit': { id: w.pasId },
    '/api/bank/terugkerend/zet': { vanIban: w.iban, naarIban: w.iban2, centen: 100, interval: 'maand', oms: 'proefreeks' },
    '/api/bank/terugkerend/stop': { id: w.terugkerendId },
    '/api/pay/verzoek': { aan: [w.cn2], totaalCenten: 500, oms: 'proefklompje' },
    '/api/pay/verzoek/betaal': { id: w.verzoekAanMij },
    '/api/pay/verzoek/intrek': { id: w.verzoekVanMij },
    '/api/pay/saldo': { invoiceId: w.factuurId },

    /* DE KNELPUNTMOTOR (11 oktober 2026). Zonder doel weigert hij terecht met een
       400 ("Waar wilt u naartoe?"), en dan heette hij hier `ongemeten` -- terwijl
       hij juist op de LEZEN-lijst van het stuur komt en kern/stuur/gevolg.js dan
       zou zeggen dat niemand weet wat hij aanraakt. Een kaal doel is genoeg: de
       wegen worden dan uit de bronnen samengesteld (kern/knelpunt/wegen.js). */
    '/api/knelpunt': { doel: 'een eigen bedrijf beginnen' },

    /* ---- twee ZWARE KANTOORROUTES, en waarom ze hier horen ----

       `npm run kantoormacht` heeft naast de as op PAD een as op EFFECT, en die
       leest de `opslag` van deze proef. Hij was BLIND voor twaalf van de veertien
       zware kantoorroutes, met per stuk dezelfde reden: "de proef kreeg deze route
       niet aan het werk". Beide onderstaande routes gaven 400, en niet omdat ze
       streng zijn maar omdat het gedeelde lijf de verkeerde velden droeg.

       `rekening/open` struikelde over precies de botsing die in de kop van dit
       bestand staat: het gedeelde lijf zet `soort` voor de PASroutes ('debit'), en
       `bank/rekening/open` bedoelt met datzelfde woord een REKENINGsoort -- dus
       "Onbekende rekeningsoort". En de veldnaam van de rekeningnaam is hier
       `naamRek` en niet `naam`, omdat `naam` in het gedeelde lijf al iets anders
       is. Twee routes, twee keer hetzelfde patroon: niet de deur was het
       probleem, maar het woord.

       `rekening/rood` vraagt een BETAALrekening (roodKeur weigert een spaarpot) en
       een bedrag tussen 0 en 50.000 euro. `w.iban` is de rekening uit
       /api/bank/akkoord en dus een betaalrekening.

       WAT ER NIET BIJ STAAT, met de reden. `bank/salaris/run` eist een DEFINITIEVE
       loonrun (een zaak, medewerkers, klokuren, een voorstel, goedkeuring) -- dat
       is een eigen wereld en geen lijf. En `bank/krediet/besluit` vraagt een
       bestaande kredietaanvraag, en die hangt aan de vergunning die de kop van dit
       bestand met zoveel woorden niet forceert: een proef die zijn eigen meetobject
       openbreekt om een getal te halen, meet niets meer. Die twee blijven dus
       blind, en dat staat in KANTOORMACHT.json met hun reden. */
    '/api/office/bank/rekening/open': { codenaam: w.cn2, soort: 'spaar', naamRek: 'Kantoorproefpot' },
    '/api/office/bank/rekening/rood': { iban: w.iban, euro: 100 },
    /* DE INCASSORONDE. `tot` komt uit de wereld (stap 6) en staat er alleen als die
       wereld haar eigen reeks heeft kunnen zetten -- zonder dat is er niets aan de beurt
       en weigert de route terecht. De `heel`-controle hieronder laat deze route dan
       wegvallen in plaats van hem met een halve invoer te laten stranden. */
    '/api/office/bank/incasso': { tot: w.incassoTot },
    /* ====================================================================
       DE ZAAKKANT, en die vraagt andere velden dan de ledenkant -- elk
       hieronder is uit de BRON gelezen en niet uit een broertje afgeleid.

       De verleiding was om er een gedeeld "supplier-lijf" van te maken. Dat
       zou precies de fout zijn waar deze module tegen bestaat: de vier routes
       delen geen enkel veld, en drie ervan rekenen in een andere eenheid dan
       hun buurman. `giftcard/sell` is daarvan de scherpste: hij leest
       `req.body.bedrag` als EURO'S en weigert buiten 10..5000, terwijl elke
       geldroute eronder in CENTEN rekent. Wie daar 500 centen instuurt, krijgt
       geen foutmelding over de eenheid maar een cadeaukaart van vijfhonderd
       euro -- of, met 100, een 400 die eruitziet als een ontbrekend veld.
       ==================================================================== */
    '/api/supplier/betaalverzoek': { codename: w.cn2, centen: 500, omschrijving: 'proefverzoek' },
    /* `bedrag` in EURO'S: zie hierboven. 25 ligt binnen 10..5000. */
    '/api/supplier/giftcard/sell': { bedrag: 25 },
    /* `regels[]` met `stuk` als prijs, en `koperNaam` naast `codenaam`: de
       eerste is wat op de factuur komt te staan, de tweede wie hem krijgt.
       boekMetCodenaam() valt zonder regels terug op een enkele regel uit
       losse velden -- die terugval is hier met opzet niet gebruikt, want dan
       beproeft de meting een pad dat een echte zaak nooit neemt. */
    '/api/supplier/facturen/maak': { soort: 'dienst', koperNaam: 'Proef Koper', codenaam: w.cn2,
      regels: [{ omschrijving: 'Proefregel', aantal: 1, stuk: 25 }] },
    /* ====================================================================
       DE LAATSTE VIJF, en elk veld komt uit wat de route ZELF terugriep
       toen hij het miste -- niet uit de bron afgeleid en niet uit een
       broertje overgenomen. De foutmelding is het betrouwbaarste
       requirements-document dat er is.

         storten        "Storten kan vanaf 1 euro"        -> 100 centen
         pay/oplaad     "Opladen kan van 1 tot 5000 euro" -> binnen de band
         tegoed/koop    "Dat bedrag kan niet"             -> boven MIN_CENTEN,
                        en een ONTVANGER, want tegoed koop je voor iemand
         locatie/maak   "Geef de locatie een duidelijke naam"
         wallet/voeg    "Geef het een naam" EN daarna "Wat is de kaart- of
                        ticketcode?" -- twee poorten achter elkaar, dus het
                        lijf draagt ze allebei
       ==================================================================== */
    '/api/bank/storten': { iban: w.iban, centen: 10000, route: 'ideal', oms: 'proefstorting' },
    '/api/pay/oplaad': { centen: 10000 },
    '/api/pay/tegoed/koop': { centen: 5000, aan: w.cn2, oms: 'prooftegoed' },
    '/api/labfonds/locatie/maak': { naam: 'Proeflocatie', land: 'NL' },
    /* DE VIER DIE EEN LOCATIE NODIG HEBBEN. `bedrag` staat hier in EURO'S en
       niet in centen: kern/labfonds.js doet `naarCenten(euro)` en weigert
       onder EUR 1. Wie hier 500 invult, zamelt vijfhonderd euro in. Dezelfde
       eenheidsval als `giftcard/sell` hierboven, en daarom staat hij er weer
       bij. De teksten halen de ondergrenzen van de route zelf (titel >= 4,
       doel >= 10 tekens); `onderzoek` blijft leeg, want dat veld is optioneel
       en een verzonnen verwijzing zou 400 geven.

       Valt `w.labLocId` weg, dan haalt `heel()` deze vier er vanzelf uit en
       blijven ze eerlijk ongemeten -- niet met een `locId: null` dat op een
       andere manier strandt. */
    '/api/labfonds/doneer': { locId: w.labLocId, bedrag: 5 },
    '/api/labfonds/voorstel/maak': { locId: w.labLocId, titel: 'Proefvoorstel',
      doel: 'Dit levert de omgeving iets op en is met opzet klein gehouden.', bedrag: 5 },
    '/api/rtf/labfonds/doneer': { locId: w.labLocId, bedrag: 5 },
    '/api/rtf/labfonds/voorstel/maak': { locId: w.labLocId, titel: 'Proefvoorstel gezin',
      doel: 'Dit levert de omgeving iets op en is met opzet klein gehouden.', bedrag: 5 },
    /* `keuze` hoort bij het LIJF en het voorstel-id bij de VOORZIENING: stem,
       beslis en scheidsrechter krijgen elk een VERS voorstel, want `beslis`
       sluit het (status !== 'open' -> 409) en dan meet de volgende route een
       toestandscontrole in plaats van zijn eigen gedrag. */
    '/api/labfonds/stem': { keuze: 'voor' },
    '/api/rtf/labfonds/stem': { keuze: 'voor' },
    '/api/wallet/voeg': { soort: 'klantenkaart', titel: 'Proefkaart', code: 'PROEF-0001' },
    /* `proef` vraagt een BESTAANDE provider-id, anders "Onbekende
       betaalprovider". `stripe` staat in de gesloten lijst van
       kern/betaalregie.js. Dit koppelt niets en zet niets aan: de route toetst
       of de vereiste sleutels aanwezig zijn en meldt wat er ontbreekt. */
    '/api/boardroom/betalingen/proef': { provider: 'stripe' },
    /* EEN EIGEN ALIASNAAM VOOR DE ZAAK. Het plausibele lijf draagt overal
       `naam: 'Proefwaarde'`, en tegen de tijd dat deze route aan de beurt is,
       bestaat er een team op dat adres: de route gaf drie keer 400 ("Dit is het
       adres van een team") en mat dus een toestand van de wereld in plaats van
       zijn eigen herhaalgedrag (ronde van 17 december 2026; in september stond
       hij nog op beschermd). Een naam die niemand anders vraagt, en verder niets:
       het postvak van de zaak bestaat al. */
    '/api/supplier/rtmail/alias': { naam: 'proefzaakalias' },

    /* ---- DE WEBSITEMAKER, lid en zaak (stap 11j van de opbouw) ----

       Elke route krijgt het id van de site van DIE kant, en verder alleen wat
       hij zelf vraagt: `i` is de plek in de versielijst (0 = de stand van voor
       de laatste bewaring; de opbouw bewaart twee keer, dus die is er),
       `adres` is het adres waar de site al op staat (publiceren op je eigen
       adres mag, kern/webmaker-publiceren.js) en `moment` ligt een maand
       vooruit, zodat de veger het tijdens de ronde niet uitvoert. `live` en
       `plan` vragen een site die ONLINE staat; dat regelt hun voorziening. */
    ...sitelijven('/api/site/', w.site, w.siteAdres),
    ...sitelijven('/api/supplier/site/', w.zaakSite, w.zaakSiteAdres),
    '/api/supplier/site/team/zet': { id: w.zaakSiteMedewerker, aan: true }
  };
  /* Een route waarvan de wereld het benodigde stuk NIET heeft opgeleverd, krijgt
     hier niets. Anders zou hij een lijf met `id: null` krijgen en op een andere
     manier stranden dan zonder deze laag -- en dan verschuift de meting zonder
     dat iemand het ziet.

     De controle kijkt ook IN lijsten en posten, en dat is geen overdrijving:
     `pay/verzoek` draagt zijn ontvanger als `aan: [codenaam]` en `bank/bulk`
     zijn tegenrekening als `posten[].naarIban`. Met een platte controle kwam
     `aan: [null]` er ongestraft doorheen -- een lijst is immers geen null. */
  const heel = (v) => {
    if (v === null || v === undefined) return false;
    if (typeof v === 'object') return Object.values(v).every(heel);   // lijsten ook: Object.values geeft de elementen
    return true;
  };
  const uit = {};
  for (const [pad, lijf] of Object.entries(kaart)) if (heel(lijf)) uit[pad] = lijf;
  return uit;
}

/* ============================================================================
   DE VOORZIENING -- een VERS onderwerp, vlak voordat de route wordt gemeten.

   HET PROBLEEM, en het is geen ontbrekende fixture. De wereld hierboven maakt
   elk onderwerp EEN keer, voor de hele ronde. Een route die zijn onderwerp
   OPMAAKT -- een pas sluiten, een betaalverzoek intrekken, saldo uitgeven --
   vindt het daarna niet meer. En de eerste die het opmaakt is de proef zelf:
   scripts/lib/idemproef.js doet voor elke LEDENroute eerst een pasladder-
   ijkoproep om te zien welke pas werkt, en die oproep DOET ECHT WERK.

   Nagemeten op 12 september 2026, en het reproduceert woordelijk wat er in
   IDEMPROEF.json stond:

     /api/bank/pas/sluit      ijkoproep 200 (gesloten) -> A 404 "De pas bestaat niet."
     /api/pay/verzoek/intrek  ijkoproep 200            -> A 409 "Dit verzoek is al afgehandeld."

   Die twee stonden daardoor op `ongemeten` met een reden die klopte maar naar
   het verkeerde wees: er was geen ontbrekende wereld, er was een onderwerp dat
   was opgebruikt voordat de meting begon. De bron waarschuwt er zelf voor ("dit
   is een EXTRA oproep per ledenroute, en die kan werk doen"); wat ontbrak was
   de tegenmaatregel.

   DE VORM KOMT UIT ./herstelwereld.js, waar hij zich al bewijst. Een
   voorziening MAAKT het onderwerp langs de GEWONE route, met de gewone poorten
   ervoor, en geeft de identificerende velden terug die in het lijf moeten. Zij
   zet geen uitkomst klaar en slaat geen controle over.

   ZIJ KRIJGT `tokenVoor` EN GEEN VASTE ROL. Een voorziening heeft soms meer dan
   een rol nodig: de zaak kan pas iets oormerken nadat een LID haar heeft
   betaald. De eerste versie gaf haar het token van de route mee, en op een
   leveranciersroute deed haar ledenoproep het daardoor met het verkeerde token
   (401). Wie een voorziening een rol oplegt, bepaalt ongemerkt wat zij kan.

   EN ZIJ LIEGT NIET ALS ZIJ FAALT. Lukt het niet, dan geeft zij `{ fout }` en
   blijft de route eerlijk ongemeten met de hindernis van de route zelf -- plus
   de reden waarom de voorziening het niet redde. Een voorziening die stilletjes
   een half onderwerp achterlaat, is erger dan geen.
   ========================================================================== */
/* ELKE VOORZIENING DRAAGT EEN UNIEKE SLEUTEL, en dat is geen nettigheid.

   De eerste versie maakte een "vers" betaalverzoek zonder `idem`. Het antwoord
   kwam terug met `herhaald: true` en met het id van het klompje dat de wereld
   al eerder had gemaakt -- de idem-poort herkende de oproep terecht als een
   dubbeltik (server/lib/idemsleutels.js leidt daar een sleutel uit de inhoud
   af). De voorziening dacht dat zij een nieuw onderwerp had gemaakt en gaf het
   OUDE terug, dat de ijkoproep net had ingetrokken. Uitslag: `ongemeten`, met
   een reden die nergens naar wees.

   Een voorziening vraagt dus expliciet om een NIEUW ding. Dat is precies wat
   een unieke sleutel betekent, en het is dezelfde regel die elke client hier
   volgt. */
let teller = 0;
const versSleutel = (wat) => 'voorziening-' + wat + '-' + (++teller) + '-' + Date.now();

/* SALDO OP DE REKENING VAN DE ZAAK -- twee voorzieningen hadden hem nodig, dus
   hij staat een keer. De zaak ontvangt via een VERSE kascode van het LID: twee
   rollen in een voorziening, en de kascode uit de wereld is eenmalig en allang
   op tegen de tijd dat deze routes aan de beurt zijn.

   Onder het plafond van de kascode blijven: die weigerde een verkoop van 200 met
   "Boven het maximum van deze code (150.00 euro)". Een voorziening die tegen een
   echte grens aanloopt, verlaagt haar bedrag -- zij verhoogt geen plafond.

   Geeft een string terug bij mislukking en null bij succes, zodat de aanroeper
   hem rechtstreeks in zijn `fout` kan zetten. */
async function zaakSaldo({ post, tokenVoor }) {
  const kas = await post('/api/pay/kascode', { centen: 10000, idem: versSleutel('kascode') }, tokenVoor('member'));
  const code = (kas.data && (kas.data.code || (kas.data.kascode && kas.data.kascode.code))) || null;
  if (!code) return 'pay/kascode gaf ' + kas.status;
  const verkoop = await post('/api/supplier/pos/sale',
    { total: 100, method: 'rtgpay', payCode: code, idem: versSleutel('zaaksaldo') }, tokenVoor('supplier'));
  if (!(verkoop.status >= 200 && verkoop.status < 300))
    return 'pos/sale (rtgpay) gaf ' + verkoop.status + ' ' + ((verkoop.data && verkoop.data.error) || '');
  return null;
}

/* DE SITE WEER ONLINE, voor de twee routes die dat als voorwaarde hebben.

   `live` (wijzigingen naar buiten brengen) en `plan` (een moment kiezen)
   weigeren een site die niet online staat, en `offline` -- die in dezelfde
   ronde wordt gemeten, en bij een lid door de pasladder-ijkoproep nog een keer
   extra wordt aangeroepen -- haalt hem uit de lucht. Zonder dit hangt het van
   de VOLGORDE van de routes af of `plan` een 400 geeft. De voorziening zet de
   site daarom vlak voor de meting online langs de gewone publiceerroute, op het
   adres dat hij al had. Zij maakt geen site bij: een zaak kan er geen
   verwijderen, en twaalf is het plafond. */
const siteOnline = (basis, rol, sleutel) => async ({ post, tokenVoor, w }) => {
  if (!w[sleutel] || !w[sleutel + 'Adres']) return { fout: 'geen website met een adres in de wereld' };
  const r = await post(basis + 'publiceer',
    { id: w[sleutel], adres: w[sleutel + 'Adres'], idem: versSleutel('site-online') }, tokenVoor(rol));
  if (!(r.status >= 200 && r.status < 300))
    return { fout: basis + 'publiceer gaf ' + r.status + ' ' + ((r.data && r.data.error) || '') };
  return {};
};

const VOORZIENINGEN = {
  // Een eigen dossier, na de pasijking; opbouw wordt door de meetmotor herijkt.
  '/api/service/zaak': async ({ post, tokenVoor, rol }) => {
    const token = tokenVoor(rol || 'member');
    if (!token) return { fout: 'geen servicesessie voor de gemeten actor' };
    const r = await post('/api/service/open', { onderwerp: 'bestelling',
      titel: 'Proefdossier voor herhaalde lezing', tekst: 'De levering is nog niet aangekomen.',
      idem: versSleutel('service') }, token);
    const id = r && r.data && r.data.zaak && r.data.zaak.id;
    return r && r.status === 200 && r.data.ok === true && !r.data.error &&
      typeof id === 'string' && id.trim()
      ? { id } : { fout: 'service/open gaf geen bevestigd dossier (' + (r && r.status) + ')' };
  },
  ...require('./idemwereld-agenda')(versSleutel),
  ...require('./idemwereld-inrichting')(versSleutel),
  ...require('./idemwereld-locatie')(versSleutel),
  ...require('./idemwereld-lus-rit')(versSleutel),
  ...require('./idemwereld-lus-eten')(versSleutel),
  ...require('./idemwereld-lus-markt')(versSleutel),
  ...require('./idemwereld-lus-zaak')(versSleutel),
  ...require('./idemwereld-lus-rtf')(versSleutel),
  ...require('./idemwereld-lus-thuis')(versSleutel),
  ...require('./idemwereld-lus-kantoor')(versSleutel),
  ...require('./idemwereld-lus-concern')(versSleutel),
  ...require('./idemwereld-lus-kring')(versSleutel),
  ...require('./idemwereld-lus-stad')(versSleutel),
  ...require('./idemwereld-lus-bureau')(versSleutel),
  ...require('./idemwereld-lus-leren')(versSleutel),
  ...require('./idemwereld-lus-media')(versSleutel),
  ...require('./idemwereld-lus-gezin')(versSleutel),
  ...require('./idemwereld-lus-werkplek')(versSleutel),
  ...require('./idemwereld-lus-stadwerk')(versSleutel),
  ...require('./idemwereld-lus-tafel')(versSleutel),
  ...require('./idemwereld-lus-samen')(versSleutel),
  ...require('./idemwereld-lus-dossier')(versSleutel),
  ...require('./idemwereld-lus-prive')(versSleutel),
  ...require('./idemwereld-lus-mall')(versSleutel),
  ...require('./idemwereld-lus-avond')(versSleutel),
  ...require('./idemwereld-lus-huis')(versSleutel),
  ...require('./idemwereld-lus-huisdagen')(versSleutel),
  ...require('./idemwereld-lus-klas')(versSleutel),
  ...require('./idemwereld-lus-schoolbalie')(versSleutel),
  ...require('./idemwereld-lus-schoolbureau')(versSleutel),
  ...require('./idemschoolles').schoolles,
  /* EEN VERS SJABLOON, want verwijderen vraagt er sinds 18 oktober 2026 een dat
     bestaat: een onbekend id gaf tot dan `ok: true`, en dat las de herstelproef
     als een geslaagde verwijdering (kern/atelierweb.js). De proef stuurde geen
     id en kreeg daarna drie keer 404 -- de route viel terug van beschermd naar
     ongemeten. Het sjabloon wordt langs de gewone bewaarroute gemaakt en heeft
     geen blokken; de meting gooit het zelf weer weg. */
  '/api/office/atelierweb/verwijder': async ({ post, tokenVoor }) => {
    const r = await post('/api/office/atelierweb/bewaar',
      { design: { titel: 'Proefsjabloon om te verwijderen', blokken: [] }, idem: versSleutel('sjabloon') }, tokenVoor('office'));
    const id = r && r.data && r.data.design && r.data.design.id;
    return id ? { id } : { fout: 'atelierweb/bewaar gaf ' + (r && r.status) };
  },
  '/api/site/live': siteOnline('/api/site/', 'member', 'site'),
  '/api/site/plan': siteOnline('/api/site/', 'member', 'site'),
  '/api/supplier/site/live': siteOnline('/api/supplier/site/', 'supplier', 'zaakSite'),
  '/api/supplier/site/plan': siteOnline('/api/supplier/site/', 'supplier', 'zaakSite'),
  /* Een VERSE pas, want de ijkoproep sluit de vorige. */
  '/api/bank/pas/sluit': async ({ post, tokenVoor, w }) => {
    if (!w.iban) return { fout: 'geen rekening in de wereld' };
    const r = await post('/api/bank/pas/uitgeven',
      { iban: w.iban, soort: 'debit', naam: 'Verse proefpas', idem: versSleutel('pas') }, tokenVoor('member'));
    const id = r && r.data && r.data.pas && r.data.pas.id;
    return id ? { id } : { fout: 'pas/uitgeven gaf ' + (r && r.status) };
  },
  /* De loonrun stond op 402 "Onvoldoende saldo of rood-staan-ruimte voor de hele
     batch". Dat is een TOESTAND en geen lijf: de wereld stort eenmalig en
     tientallen bankroutes geven dat daarna uit, dus tegen de tijd dat salaris
     aan de beurt is, is de rekening leeg. Hij krijgt daarom vlak voor zijn
     meting vers geld -- niet meer dan nodig, en langs de gewone stortroute. */
  '/api/bank/salaris': async ({ post, tokenVoor, w }) => {
    if (!w.iban) return { fout: 'geen rekening in de wereld' };
    const r = await post('/api/bank/storten',
      { iban: w.iban, centen: 500000, route: 'ideal', idem: versSleutel('loonsaldo') }, tokenVoor('member'));
    if (!(r.status >= 200 && r.status < 300))
      return { fout: 'bank/storten gaf ' + r.status + ' ' + ((r.data && r.data.error) || '') };
    return {};
  },
  /* Een verse pas EN geld erop. `pas/betaal` stond op 402 "Onvoldoende saldo":
     de wereld stort eenmalig, en tientallen bankroutes geven dat daarna uit. */
  '/api/bank/pas/betaal': async ({ post, tokenVoor, w }) => {
    if (!w.iban) return { fout: 'geen rekening in de wereld' };
    await post('/api/bank/storten', { iban: w.iban, centen: 100000, route: 'ideal', idem: versSleutel('storting') }, tokenVoor('member'));
    const r = await post('/api/bank/pas/uitgeven',
      { iban: w.iban, soort: 'debit', naam: 'Verse betaalpas', idem: versSleutel('betaalpas') }, tokenVoor('member'));
    const id = r && r.data && r.data.pas && r.data.pas.id;
    return id ? { id } : { fout: 'pas/uitgeven gaf ' + (r && r.status) };
  },
  /* ======================================================================
     EEN VERS VOORSTEL IN HET LAB-FONDS, voor de drie routes die er een
     NOEMEN. Zij delen er met opzet geen: `beslis` zet de status weg van
     'open', en daarna geeft `stem` 409 ("Over dit voorstel is al beslist")
     en meet de proef een toestandscontrole in plaats van duplicaatgedrag.
     Dat is precies het onderscheid dat MUTATIECONTRACT.md niet wil zien
     vervagen, dus elk van de drie krijgt zijn eigen voorstel.

     Het voorstel wordt door het LID gemaakt, ook voor de gezinsdeur: het
     grootboek is een en dezelfde, en het id is er niet anders om. Wie hier
     de gezinssessie zou gebruiken, beproeft de voorziening in plaats van de
     route. De titel draagt een unieke sleutel om dezelfde reden als de
     locatie hierboven. ====================================================== */
  ...(() => {
    const versVoorstel = async ({ post, tokenVoor, w }) => {
      if (!w.labLocId) return { fout: 'geen labfondslocatie in de wereld' };
      const r = await post('/api/labfonds/voorstel/maak',
        { locId: w.labLocId, titel: 'Vers proefvoorstel', bedrag: 5,
          doel: 'Dit levert de omgeving iets op en is met opzet klein gehouden.',
          idem: versSleutel('labvoorstel') }, tokenVoor('member'));
      const id = r && r.data && r.data.voorstel && r.data.voorstel.id;
      return id ? { id } : { fout: 'labfonds/voorstel/maak gaf ' + (r && r.status) +
        ' ' + ((r && r.data && r.data.error) || '') };
    };
    /* EN `beslis` VRAAGT EEN VOORSTEL VAN DE JUISTE INDIENER. `beslis` weigert
       met 403 "Alleen wie dit voorstel indiende, sluit de stemming" zodra
       `v.doorKey` niet de aanroeper is. Een voorstel dat het LID heeft
       ingediend is voor de GEZINSdeur dus onbruikbaar: die schrijft in het
       grootboek op `rtf:CODE:pid` en niet op de lidsleutel. Gemeten: de
       gezinsroute stond op `ongemeten (403)` zolang hij het lid-voorstel
       kreeg. Voor die ene route maakt de voorziening het voorstel daarom
       LANGS DE GEZINSDEUR ZELF -- dezelfde route, dezelfde poort, alleen een
       stap eerder. `stem` en `scheidsrechter` stellen die eis niet en houden
       het goedkopere lid-voorstel. */
    const versGezinsVoorstel = async ({ post, tokenVoor, w }) => {
      if (!w.labLocId) return { fout: 'geen labfondslocatie in de wereld' };
      if (!w.gezinCode || !w.gezinToken) return { fout: 'geen gezinssessie in de wereld' };
      const r = await post('/api/rtf/labfonds/voorstel/maak',
        { code: w.gezinCode, token: w.gezinToken, locId: w.labLocId, bedrag: 5,
          titel: 'Vers gezinsvoorstel',
          doel: 'Dit levert de omgeving iets op en is met opzet klein gehouden.',
          idem: versSleutel('labvoorstelgezin') }, tokenVoor('member'));
      const id = r && r.data && r.data.voorstel && r.data.voorstel.id;
      return id ? { id } : { fout: 'rtf/labfonds/voorstel/maak gaf ' + (r && r.status) +
        ' ' + ((r && r.data && r.data.error) || '') };
    };
    const uit = {};
    for (const p of ['/api/labfonds/stem', '/api/labfonds/beslis', '/api/labfonds/scheidsrechter',
      '/api/rtf/labfonds/stem', '/api/rtf/labfonds/scheidsrechter'])
      uit[p] = versVoorstel;
    uit['/api/rtf/labfonds/beslis'] = versGezinsVoorstel;
    return uit;
  })(),
  /* EEN VERSE GEZINSSESSIE VOOR DE TWEE ROUTES DIE HAAR OPMAKEN (11 oktober 2026).
     `gezin/sessie/intrek` meldt de sessie in het lijf af en `gezin/sessie/roteer`
     ruilt haar in -- en dat lijf droeg de ENE sessie van de wereld. Gemeten met een
     peiling over foundation/gezin/: tot en met sessie/intrek deed elke gezinsroute
     werk, daarna gaf ELKE gezinsroute 403 "Log opnieuw in bij je gezin." In de volle
     ronde stonden daardoor 108 Foundation- en RTF-routes ongemeten, en niet om hun
     eigen gedrag maar om dat van een route die alfabetisch eerder kwam.

     Dus krijgen deze twee een EIGEN sessie, langs de gewone inlogdeur: dezelfde
     gezinssessie plus de pincode van de beheerder levert een tweede sessie voor
     hetzelfde profiel (foundation/gezinstoegang.js, "bij wisselen"). Niet met de
     gezinscode: `gezin/code/roteer` komt alfabetisch eerder en vervangt die. Zonder
     profielId sluit intrek alleen de sessie die hij krijgt, dus de wereld houdt de
     hare. */
  ...(() => {
    const verseGezinssessie = async ({ post, w }) => {
      if (!w.gezinCode || !w.gezinToken) return { fout: 'geen gezinssessie in de wereld' };
      const r = await post('/api/foundation/gezin/inloggen', { code: w.gezinCode, token: w.gezinToken, pin: '1234' });
      const token = r && r.data && r.data.token;
      return token ? { token } : { fout: 'gezin/inloggen gaf ' + (r && r.status) + ' ' + ((r && r.data && r.data.error) || '') };
    };
    return { '/api/foundation/gezin/sessie/intrek': verseGezinssessie,
      '/api/foundation/gezin/sessie/roteer': verseGezinssessie };
  })(),
  /* Een vers klompje VAN mij, want de ijkoproep trekt het vorige in. */
  '/api/pay/verzoek/intrek': async ({ post, tokenVoor, w }) => {
    if (!w.cn2) return { fout: 'geen tweede codenaam in de wereld' };
    const r = await post('/api/pay/verzoek',
      { aan: [w.cn2], totaalCenten: 500, oms: 'vers proefklompje', idem: versSleutel('klompje') }, tokenVoor('member'));
    const v = r && r.data && r.data.verzoeken;
    const id = (Array.isArray(v) && v[0] && v[0].id) || (r && r.data && r.data.verzoek && r.data.verzoek.id);
    return id ? { id } : { fout: 'pay/verzoek gaf ' + (r && r.status) };
  },
  /* Een beleidsregel om weg te gooien. De wereld maakte er geen; `beleid/weg`
     stond daardoor op 404 "Deze regel bestaat niet". `minimumbuffer` is de
     eenvoudigste van de vier soorten: geen pot nodig, geen niveau-uitzondering. */
  '/api/geld/beleid/weg': async ({ post, tokenVoor }) => {
    const r = await post('/api/geld/beleid/zet', { soort: 'minimumbuffer', drempelCenten: 10000, idem: versSleutel('beleidregel') }, tokenVoor('member'));
    const d = r && r.data;
    const id = (d && d.regel && d.regel.id) ||
      (d && Array.isArray(d.regels) && d.regels.length && d.regels[d.regels.length - 1].id) || null;
    return id ? { id } : { fout: 'beleid/zet gaf ' + (r && r.status) + ' ' + ((d && d.error) || '') };
  },
  /* Een OPEN kamerrekening met een regel erop. `method: 'kamer'` eist geen
     bestaande tafel (dat doet alleen 'tafel'), dus dit is de kortste weg naar
     een echte openstaande rekening. */
  '/api/supplier/pos/checkout': async ({ post, tokenVoor }) => {
    const kamer = 'Proefkamer-' + Math.random().toString(36).slice(2, 8);
    const r = await post('/api/supplier/pos/sale',
      { total: 12.5, method: 'kamer', room: kamer, items: [{ name: 'Proefregel', qty: 1, price: 12.5 }],
        idem: versSleutel('kamerbon') }, tokenVoor('supplier'));
    if (!(r && r.status >= 200 && r.status < 300)) return { fout: 'pos/sale gaf ' + (r && r.status) };
    return { room: kamer, method: 'contant' };
  },
  /* DE TIK, EN WAAROM HIJ HIER HOORT EN NIET IN DE WERELD (stap 9 legt het uit).
     Een tikcode leeft vijf minuten; deze plek is de enige die gegarandeerd vers is.

     DE ONTVANGER IS EEN ANDER LID: kern/pay/tik.js weigert met "Dit is je eigen tik"
     zodra de code van de aanroeper zelf is. `w.anderToken` is het tweede lid uit stap
     3 van de wereld.

     Er wordt niets geforceerd en geen grens verhoogd: het tweede lid zet zijn toestel
     langs de gewone route op ontvangen. Dat de proef die code drie keer gebruikt is
     geen oprekking maar het ontwerp -- de code wijst alleen de ONTVANGER aan, dus er
     kan enkel geld naar hem toe, en daarom mag een hele tafel hem binnen die vijf
     minuten gebruiken. */
  '/api/pay/tik': async ({ post, w }) => {
    if (!w.anderToken) return { fout: 'geen tweede lid in de wereld' };
    const r = await post('/api/pay/tikcode', {}, w.anderToken);
    const code = r.data && r.data.code;
    if (!code) return { fout: 'pay/tikcode gaf ' + r.status + ' ' + ((r.data && r.data.error) || '') };
    return { code, centen: 100, oms: 'proeftik' };
  },

  /* Saldo op de rekening van de ZAAK, want oormerken kan niet uit niets. */
  '/api/supplier/pay/treasury/apart': async ({ post, tokenVoor }) => {
    const f = await zaakSaldo({ post, tokenVoor });
    if (f) return { fout: f };
    return { naam: 'Proefoormerk', centen: 1000, doel: 'btw' };
  },
  /* UITBETALEN VRAAGT TWEE DINGEN, en het eerste is niet wat het lijkt.

     De triagelijst had de 409 hier genoteerd als "niets uit te betalen". De bron
     zegt iets anders (kern/pay/partner.js partnerUitbetaal): de EERSTE poort is
     of er uberhaupt een bankrekening van de zaak bekend is --

       "Er staat geen bankrekening voor deze zaak. Zonder rekening zou het saldo
        van de wallet af gaan zonder ergens aan te komen, en dat gebeurt hier niet."

     -- en dat is de 409 die de proef werkelijk zag (reden `geen-rekening`). Pas
     DAARNA komt het saldo, en dat geeft een 400 en geen 409. Wie de status uit
     een broertje had afgeleid, had hier saldo aangeschoven en was op dezelfde
     409 blijven staan.

     De rekening wordt voor het EERST gezet en niet gewijzigd, en dat scheelt de
     wachttijd: zaakRekeningZet() geeft een nieuwe rekening `bruikbaarVanaf` nu,
     terwijl een WIJZIGING vier uur wacht -- een rem tegen iemand die de inlog
     van een zaak overneemt. Die rem wordt hier niet omzeild maar niet geraakt. */
  '/api/supplier/pay/uitbetaal': async ({ post, tokenVoor }) => {
    const rek = await post('/api/supplier/pay/rekening',
      { iban: BUITEN_IBAN, naam: 'Proefzaak Uitbetaling', idem: versSleutel('zaakrekening') },
      tokenVoor('supplier'));
    if (!(rek.status >= 200 && rek.status < 300))
      return { fout: 'pay/rekening gaf ' + rek.status + ' ' + ((rek.data && rek.data.error) || '') };
    const f = await zaakSaldo({ post, tokenVoor });
    if (f) return { fout: f };
    return {};
  },
  /* EEN VERS BESTAND IN DE EIGEN KLUIS, voor het documentcontract. De ronde van 27
     september gaf drie keer 404 "Dat bestand staat niet in uw eigen kluis": de route
     zoekt een `id` met een `expectedVersion`, en de proef had geen van beide. Sinds
     de Documents-pilot (22 september) staat deze route in VOORSTEL, dus Rahul mag hem
     klaarzetten -- en een AI-pad zonder gevolgmeting is precies wat
     scripts/gevolgdekking.js `onbekend` noemt (95 -> 96).

     Het bestand wordt gemaakt langs de GEWONE uploadroute, en de versie wordt
     gelezen uit `/api/bestanden/mijn` en niet geraden: de route weigert een
     verouderde versie met 409, en dan meet de proef een toestandscontrole. De
     `operationId` staat VAST in het lijf, zodat de herhaling met dezelfde sleutel
     ook dezelfde logische handeling is -- dat is het contract van de route. */
  '/api/bestanden/actie': async ({ post, tokenVoor }) => {
    const up = await post('/api/bestanden/upload',
      { naam: 'proefbestand.txt', dataUrl: 'data:text/plain;base64,cHJvZWY=' }, tokenVoor('member'));
    const id = up && up.data && up.data.id;
    if (!id) return { fout: 'bestanden/upload gaf ' + (up && up.status) + ' ' + ((up && up.data && up.data.error) || '') };
    const lijst = await post('/api/bestanden/mijn', {}, tokenVoor('member'));
    const f = ((lijst && lijst.data && lijst.data.items) || []).find(x => x && x.id === id);
    if (!f || f.documentVersion == null) return { fout: 'het nieuwe bestand stond niet met een versie in /api/bestanden/mijn' };
    /* `strikt`: het contract weigert elk veld dat het niet kent, dus de proef mag
       hier geen `idem` in het lijf stoppen -- zie de STRIKTE stand in
       ./idemproef.js. De operationId is van de vorm die het contract eist. */
    return { strikt: true, capability: 'documents.trash', contractVersion: 1, id,
      expectedVersion: f.documentVersion,
      operationId: versSleutel('document').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100) };
  }
};

/* Geeft de voorziening van dit pad, of null. De aanroeper draait hem NA de
   pasladder-ijkoproep en VOOR de eerste gemeten oproep -- dat is de enige plek
   waar het onderwerp gegarandeerd vers is. */
const voorzieningVoor = (pad) => VOORZIENINGEN[pad] || null;

module.exports = { zetWereldKlaar, gedeeldLijf, geldLijf, voorvoegselLijf, BUITEN_IBAN,
  VOORZIENINGEN, voorzieningVoor };
