/* Backoffice (deelmodule): DE ROUTEDEKKING IN HET RTG KANTOOR.

   WAAROM DIT ER IS. De dekkingsmeting was iets wat in een terminal gebeurde en
   in een terminal bleef. Wie geen `npm run dekking` kan draaien -- dus vrijwel
   iedereen die hier werkt -- had geen enkele manier om te zien welke routes dit
   huis heeft en of ze beproefd zijn. "Het staat op 100%" was daarmee een
   mededeling en geen navraagbaar feit.

   DIT SCHERM REKENT MET DEZELFDE FUNCTIE ALS DE POORT.

   Niet met dezelfde formule, maar met dezelfde FUNCTIE: kern/routedekking.js
   meet(). scripts/dekking.js voert die de journaalregels van een testronde, deze
   module voert hem de bewezen-aangeraakt lijst uit DEKKING.json -- beide keren
   in de vorm "METHODE patroon", dus dezelfde rekenkant. Er is hier geen tweede
   optelling die uit de eerste kan lopen (LAT.md regel 4), en dat is precies wat
   je wil bij een cijfer dat 100% moet zijn.

   HET IS GEEN AFDRUK VAN EEN CIJFER MAAR EEN VERGELIJKING.

   Het bewijsstuk zegt welke routes tijdens de laatste volledige suite echt zijn
   aangeraakt. De SERVER zegt welke routes hij op DIT MOMENT registreert. Een
   route die er na de meting bij is gekomen valt hier dus meteen op als ongedekt,
   zonder dat er eerst een suite hoeft te draaien. Een opgeslagen percentage zou
   blijven zeggen dat alles in orde is.

   EN ZONDER BEWIJSSTUK ZEGT HET SCHERM DAT. Geen 0%, geen 100%, maar "niet
   gemeten": een meter zonder invoer hoort niet stil een cijfer te tonen dat op
   niets rust (LAT.md regel 3). */
'use strict';
const fs = require('fs');
const path = require('path');
const routedekking = require('../../kern/routedekking');

const STANDAARDPAD = path.join(__dirname, '../../..', 'DEKKING.json');

/* `opties.bewijspad` is er alleen voor de toets: het echte bewijsstuk is een
   register, en een toets die wil zien dat een NIEUW bewijsstuk doorkomt mag
   daar niet aan zitten. */
module.exports = (octx, opties) => {
  const { app, officeAuth } = octx.kern;
  const BEWIJSPAD = (opties && opties.bewijspad) || STANDAARDPAD;

  /* De routekaart van deze server verandert na het opstarten niet meer, dus
     eenmalig. Het bewijsstuk WEL: wie `npm run dekking:vast` draait hoort dit
     scherm te zien bijkomen zonder herstart, dus dat leest opnieuw zodra de
     tijdstempel verandert. */
  let kaartCache = null;
  const kaart = () => (kaartCache || (kaartCache = typeof app._routes === 'function' ? app._routes() : []));

  let bewijsCache = null;
  function bewijs() {
    let mtime = 0;
    try { mtime = fs.statSync(BEWIJSPAD).mtimeMs; } catch (e) { return null; }
    if (bewijsCache && bewijsCache.mtime === mtime) return bewijsCache;
    try {
      const d = JSON.parse(fs.readFileSync(BEWIJSPAD, 'utf8'));
      if (!Array.isArray(d.aangeraakt)) return null;
      bewijsCache = { mtime, gemeten: d.gemeten || null, aangeraakt: d.aangeraakt };
    } catch (e) { return null; }   // een onleesbaar bewijsstuk is geen bewijs
    return bewijsCache;
  }

  /* De stand. `meet()` doet het rekenwerk; hier staat alleen wat er in het
     KANTOOR van te zeggen valt.

     m.vreemd betekent hier iets anders dan in de poort en dat is geen truc maar
     dezelfde vraag vanaf de andere kant: het zijn de routes die het bewijsstuk
     noemt en die de server niet meer registreert. Dus: opgeruimde routes, en
     daarmee het bewijs dat het bewijsstuk ouder is dan de code. Zonder die kant
     ziet een verouderd bewijsstuk er in orde uit zolang er alleen routes zijn
     weggehaald. */
  function stand(vraag) {
    const b = bewijs();
    const r = reken(b), m = r.m;
    return {
      stand: !b ? 'niet gemeten' : (m.gaten || m.vreemd.length ? 'achterhaald' : 'in orde'),
      eis: 100,
      gemeten: b ? b.gemeten : null,
      /* HET TOTAAL DRAAGT OOK DE NIET-MEETBARE ROUTES, en dat is geen detail:
         `m.totaal` laat een app.all()-route buiten de noemer (die is niet te
         meten, zie kern/routedekking.js), terwijl `ongedekt` hem wel meetelt.
         Zonder deze optelling zou er op het scherm gedekt + ongedekt > totaal
         staan zodra er zo'n route bij komt -- en een teller die niet klopt is
         precies waarom niemand een dekkingscijfer nog gelooft. */
      totaal: m.totaal + m.onmeetbaar.length,
      gedekt: m.geraakt,
      ongedekt: m.nooitAangeraakt + m.onmeetbaar.length,
      pct: m.pct,
      verdwenenSindsMeting: r.verdwenen,
      onmeetbaar: r.onmeetbaar,
      perDomein: r.perDomein,
      lijst: pagina(r, vraag || {})
    };
  }

  /* HET REKENWERK GEBEURT EEN KEER PER BEWIJSSTUK, NIET PER VERZOEK.

     De uitkomst hangt van twee dingen af: de routekaart (die staat na het
     opstarten vast, zie hierboven) en het bewijsstuk. Toch werd bij elk verzoek
     de hele kaart opnieuw geinventariseerd en gesorteerd, en in pagina() nog
     een tweede keer: ruim vijfduizend routes maal hun lagen, gemeten 40 tot 58
     ms in een adem op de lus (De Beproeving, 17 december 2026). De vraag van de
     lezer -- zoeken, domein, pagina -- verandert daar niets aan; die kiest
     alleen uit wat al vaststaat.

     DE INVENTARIS HOORT BIJ DE KAART, DUS EEN KEER PER PROCES. Hij is het dure
     deel (elke laag van elke route langs) en het bewijsstuk verandert er niets
     aan. meet() krijgt daarna de inventaris zelf als kaart: de kern slikt die
     vorm al (een regel per methode, de bewakers erbij) en maakt er dezelfde
     inventaris van, dus het is nog steeds dezelfde functie als de poort en
     geen tweede optelling. test/routedekking.test.js houdt beide vast: de
     inventaris van een inventaris is dezelfde inventaris, en het antwoord hier
     is dat van opnieuw rekenen over de rauwe kaart. */
  let basisCache = null;
  function basis() {
    if (basisCache !== null) return basisCache;
    const inv = routedekking.inventaris(kaart());
    /* DE BEWAKER STAAT ERBIJ. Sinds de foutwikkel zijn naam doorgeeft
       (lib/foutisolatie.js) kan de router zeggen welke middleware voor een route
       hangt, en dan hoeft het kantoor niet meer te vertrouwen dat "beproefd" ook
       "bewaakt" betekent -- dat zijn twee dingen. Een leeg lijstje betekent hier
       aantoonbaar geen bewakerslaag; ruim vijfhonderd routes controleren een
       capability-token IN de handler en dat is geen leemte maar een andere vorm. */
    const rijen = inv.routes.map(r => ({ methode: r.methode, pad: r.pad, domein: r.domein,
      bewakers: Array.isArray(r.bewakers) ? Object.freeze(r.bewakers) : null }));
    const sleutels = rijen.map(r => r.methode + ' ' + r.pad);
    return (basisCache = { kaart: inv.routes.concat(inv.onmeetbaar), rijen, sleutels,
      klein: sleutels.map(x => x.toLowerCase()) });
  }

  /* DE SLEUTEL IS HET BEWIJS-OBJECT ZELF. bewijs() geeft hetzelfde object terug
     zolang de tijdstempel van het bestand gelijk is, een nieuw zodra hij
     verandert en null als er niets leesbaars staat. Een andere uitkomst dan
     de vorige is dus altijd een andere sleutel, en er is geen tweede regel
     over "wanneer verversen" die uit de eerste kan lopen.

     Wat hier bewaard wordt gaat in elk antwoord mee en is daarom bevroren: wie
     er een rij van aanpast zou hem voor iedere volgende lezer aanpassen. */
  let rekenCache = null;
  function reken(b) {
    if (rekenCache !== null && rekenCache.b === b) return rekenCache;
    const s = basis();
    const m = routedekking.meet(s.kaart, b ? b.aangeraakt : []);
    const ongedekt = new Set(m.ongeraakt.map(r => r.methode + ' ' + r.pad));
    const rijen = s.rijen.map((r, i) => Object.freeze({ methode: r.methode, pad: r.pad, domein: r.domein,
      bewakers: r.bewakers, gedekt: !ongedekt.has(s.sleutels[i]) }));
    return (rekenCache = { b, m, rijen, klein: s.klein,
      verdwenen: Object.freeze(m.vreemd.slice(0, 50)),
      onmeetbaar: Object.freeze(m.onmeetbaar.map(r => r.methode + ' ' + r.pad)),
      perDomein: Object.freeze(m.perDomein.map(d => Object.freeze({ domein: d.domein, totaal: d.totaal,
        gedekt: d.geraakt, ongedekt: Object.freeze(d.ongeraakt.slice(0, 10)) }))) });
  }

  /* Doorbladeren en zoeken, zodat "uitzien" ook echt kan: alle routes van het
     huis, met per route of hij beproefd is. */
  function pagina(stuk, vraag) {
    const zoek = String(vraag.zoek || '').trim().toLowerCase().slice(0, 120);
    const domein = String(vraag.domein || '').trim().slice(0, 40);
    const alleenGaten = !!vraag.alleenGaten;
    const klein = stuk.klein;
    const rijen = stuk.rijen.filter((r, i) => (!domein || r.domein === domein) &&
      (!alleenGaten || !r.gedekt) && (!zoek || klein[i].includes(zoek)));
    const limiet = Math.max(1, Math.min(250, Number(vraag.limiet) || 50));
    const nr = Math.max(1, Number(vraag.pagina) || 1);
    return { zoek, domein, alleenGaten, pagina: nr, limiet, totaal: rijen.length,
      paginas: Math.max(1, Math.ceil(rijen.length / limiet)),
      resultaten: rijen.slice((nr - 1) * limiet, (nr - 1) * limiet + limiet) };
  }

  app.post('/api/office/routedekking', officeAuth, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(stand(req.body || {}));
  });

  return { stand };
};
