/* DE SCHRIJFWEG VAN DE SCHADUWMETING -- de buffer en het spoelen.

   Deel van ./mensdeur.js; zie de kop daar voor wat er geteld wordt en waarom
   het een teller is en geen journaal. Dit bestand gaat alleen over HOE die
   tikken de opslag bereiken, en het staat apart omdat die vraag een eigen
   uitleg verdient -- hij heeft dit huis een gebroken PostgreSQL-opstelling
   gekost.

   WAT ER MISGING. De eerste versie deed in een finish-haak het voor de hand
   liggende: db.data muteren en save() roepen. Dat brak de PostgreSQL-opstelling
   volledig -- twee instances op een gedeelde database, en de server werd niet
   meer `ready` (`writeHealthy: false`, elk verzoek 503). Niet af en toe:
   reproduceerbaar, 11 geslaagde integratietoetsen werden er 1.

   De reden staat uitgeschreven in ../kosten/meter.js, en gold hier woord voor
   woord: *een timer heeft geen requestcommit; hij mag daarom nooit eerst de
   levende db.data muteren en daarna save() roepen -- in PostgreSQL sluit dat
   terecht de verkeerspoort.* Een `finish`-handler is precies zo'n moment: de
   response is verstuurd, de request-transactie is voorbij, en wat er daarna
   schrijft staat buiten elke commit.

   Vandaar dezelfde vorm als die meter, en niet een eigen vinding:

     tellen      gaat naar een RAM-buffer. Nooit I/O in het pad van een verzoek.
     spoelen     gaat door `bewerkCollectie` -- het collectieslot van de opslag,
                 de enige autoritatieve baan -- op een timer die unref't.
     mislukken   legt de batch TERUG in de buffer en plant opnieuw. Een teller
                 die stilletjes tikken weggooit, meet iets anders dan hij zegt.
     lezen       projecteert de buffer over de opgeslagen stand, zodat een
                 leesverzoek nooit een verborgen schrijfactie wordt.

   Zonder `bewerkCollectie` (de eenprocesmotoren) valt hij terug op db.data plus
   save(); daar bestaat het probleem niet, en de terugval staat er expliciet in
   plaats van als stilzwijgende aanname.

   `pasToe` woont hier en niet in twee bestanden: spoelen en lezen rekenen met
   DEZELFDE functie. Twee kopieen van die rekensom is de vorm waarin een teller
   op het scherm iets anders zegt dan in de opslag. */
'use strict';
const { losVanVerzoek } = require('../../lib/losvanverzoek');

/* Hoe lang tikken in RAM mogen blijven. Kort genoeg dat een herstart weinig
   kost, lang genoeg dat een drukke minuut niet honderd schrijfacties wordt. */
const SPOEL_MS = 5000;
/* En een bovengrens op de buffer zelf: geen enkele lezer mag hem laten groeien
   tot hij zelf het probleem is (dezelfde regel als BUFFER_MAX in kosten/meter). */
const BUFFER_MAX = 500;

/* `velden` zijn de tellers per sleutel. De standaard is die van ./mensdeur.js;
   de beleidsmotor (kern/beleidsmotor/) telt met dezelfde schrijfweg andere
   tellers, want een tweede spoeler zou de PostgreSQL-les hierboven een tweede
   keer moeten leren. */
/* `plafonden` (11 oktober 2026): sleutels met een eigen VOORVOEGSEL tellen
   tegen een eigen plafond en lopen over in `<voorvoegsel>overig`; de rest telt
   alleen tegen `maxPaden` en loopt over in `overig`. Zonder dit deelden de
   uitvoertellers van de beleidsmotor (~790 sleutels) het plafond met de
   deurtellers, en slokte `overig` stil deurrijen op -- dan kan de rijpheid van
   een deur dalen door iets wat niets met die deur te maken heeft. Wat overloopt
   wordt GETELD (`overgelopen` op de overig-rij): stil opslokken is geen meting. */
function maakSpoeler({ bak, save, bewerkCollectie, collectie, maxPaden, velden, plafonden }) {
  const P = Array.isArray(plafonden) ? plafonden.filter(x => x && x.voorvoegsel && x.max > 0) : [];
  const plafondVan = (pad) => P.find(x => String(pad).startsWith(x.voorvoegsel)) || null;
  const V = Array.isArray(velden) && velden.length ? velden.slice() : ['metMens', 'zonderMens'];
  const leeg = () => { const t = {}; for (const v of V) t[v] = 0; return t; };
  /* De RAM-buffer: sleutel -> { <veld>: aantal }, nog niet weggeschreven. */
  let wacht = new Map();
  let klaarZetter = null;

  /* De batch over een kaart leggen. EEN plek, zodat spoelen en lezen nooit
     uiteenlopen. Boven het plafond landt alles in de bak `overig`: de sleutel is
     het PAD en dat komt van buiten, dus zonder plafond kan een vreemde met een
     geldige kantoorcode de opslag laten groeien door paden te verzinnen. */
  function pasToe(kaart, batch) {
    /* De bezetting per plafond wordt EEN keer per batch geteld en daarna
       bijgehouden, niet per nieuwe sleutel opnieuw over alle sleutels gelopen.
       Dat was O(sleutels x nieuwe paden): onder de storm van De Beproeving
       (18 oktober 2026) kostte een spoelronde zo 67 ms op de lus en 160 MB aan
       tijdelijke sleutellijsten per 40 s. De telling is dezelfde als voorheen --
       voor een plafond alle sleutels die met zijn voorvoegsel beginnen, voor de
       rest alle sleutels zonder plafond -- en een sleutel die in deze ronde
       wordt toegevoegd telt vanaf dat moment mee, precies zoals de herteling
       hem zou hebben gezien. */
    let bezetting = null;
    const bakVan = pl => (pl ? pl.voorvoegsel : '');
    const telBezetting = () => {
      bezetting = new Map();
      for (const k of Object.keys(kaart)) {
        for (const x of P) if (k.startsWith(x.voorvoegsel)) bezetting.set(x.voorvoegsel, (bezetting.get(x.voorvoegsel) || 0) + 1);
        if (!plafondVan(k)) bezetting.set('', (bezetting.get('') || 0) + 1);
      }
    };
    for (const [pad, tik] of batch) {
      let sleutel = pad;
      if (!kaart[sleutel]) {
        const pl = plafondVan(pad);
        if (!bezetting) telBezetting();
        const bezet = bezetting.get(bakVan(pl)) || 0;
        if (bezet >= (pl ? pl.max : maxPaden)) sleutel = pl ? pl.voorvoegsel + 'overig' : 'overig';
      }
      if (!kaart[sleutel]) {
        kaart[sleutel] = Object.assign({ pad: sleutel }, leeg());
        if (bezetting) {
          for (const x of P) if (sleutel.startsWith(x.voorvoegsel)) bezetting.set(x.voorvoegsel, (bezetting.get(x.voorvoegsel) || 0) + 1);
          if (!plafondVan(sleutel)) bezetting.set('', (bezetting.get('') || 0) + 1);
        }
      }
      /* `overgelopen` telt TIKKEN en geen batchregels: een sleutel die in een
         spoelronde vijf keer tikte, is vijf waarnemingen die geen eigen rij
         kregen -- en zo staat hij ook in stand.overgelopen. */
      if (sleutel !== pad) kaart[sleutel].overgelopen = (kaart[sleutel].overgelopen || 0) + V.reduce((n, v) => n + (tik[v] || 0), 0);
      for (const v of V) kaart[sleutel][v] = (kaart[sleutel][v] || 0) + (tik[v] || 0);
    }
  }

  function planSpoel() {
    if (klaarZetter) return;
    klaarZetter = losVanVerzoek(setTimeout, () => {   // voor alle verzoeken: nulcontext
      klaarZetter = null;
      try { spoel(); } catch (e) { /* een meting houdt nooit iets tegen */ }
    }, SPOEL_MS);
    /* unref: een teller mag een proces nooit in leven houden. */
    if (klaarZetter.unref) klaarZetter.unref();
  }

  /* DE ENIGE SCHRIJFWEG NAAR DE OPSLAG. Via het collectieslot waar dat bestaat;
     bij een fout gaat de batch terug de buffer in en wordt opnieuw gepland. */
  function spoel() {
    if (!wacht.size) return false;
    const batch = wacht; wacht = new Map();
    const terug = () => {
      for (const [pad, tik] of batch) {
        const t = wacht.get(pad) || leeg();
        for (const v of V) t[v] += tik[v] || 0;
        wacht.set(pad, t);
      }
      planSpoel();
      return false;
    };
    try {
      if (typeof bewerkCollectie === 'function') {
        // op PostgreSQL komt het antwoord later, en dan kan het nog nee zijn
        Promise.resolve(bewerkCollectie(collectie, (kaart) => pasToe(kaart, batch))).catch(terug);
      } else {
        pasToe(bak(), batch);
        save();
      }
      return true;
    } catch (e) { return terug(); }
  }

  /* Een tik erbij. Doet nooit I/O: hij plant hoogstens een spoeling. */
  function tikVeld(pad, veld) {
    if (!V.includes(veld)) return;
    const t = wacht.get(pad) || leeg();
    t[veld] += 1;
    wacht.set(pad, t);
    if (wacht.size >= BUFFER_MAX) spoel(); else planSpoel();
  }
  const tik = (pad, heeftMens) => tikVeld(pad, heeftMens ? 'metMens' : 'zonderMens');

  /* De nog niet gespoelde tikken over een beeld leggen, voor de lezer. */
  const projecteer = (beeld) => { if (wacht.size) pasToe(beeld, wacht); return beeld; };

  return { tik, tikVeld, spoel, projecteer, SPOEL_MS, BUFFER_MAX };
}

module.exports = { maakSpoeler, SPOEL_MS, BUFFER_MAX };
