/* Het wisrecht op de gesprekken van de communicatiekern (kern/comm).

   WAAROM DIT EEN EIGEN BESTANDJE IS. De regel stond als lus binnen wisLid(),
   en daar was hij niet te toetsen zonder een halve server op te tuigen met twee
   verbonden leden. Het gevolg was voorspelbaar: de bezem in
   test/vergeten.test.js liep groen over een database waar de gesprekken van het
   verwijderde lid gewoon nog in stonden -- niet omdat de bezem faalde, maar
   omdat de wandeling ervoor nooit een gesprek maakte, en een tak die niet is
   aangeraakt kan niet worden gevonden.

   Een regel die je niet los kunt aanroepen, kun je ook niet los nalopen. Dus
   staat hij hier, en roept wisLid() hem aan.

   WAT DE REGEL IS, en waarom die lezing. Dezelfde als bij de eigen Salon-posts
   (zie de opmerking daar in ../vergeten.js): wat DIT lid schreef gaat weg.
     - blijft er niemand over in het gesprek, dan gaat het hele gesprek weg;
     - blijft de ander er wel, dan blijft ZIJN kant staan. Dat is zijn inhoud en
       niet de onze om te wissen, met de gaten die het vertrek achterlaat. Dat
       is de prijs, en die is bij de posts al bewust betaald.
   De leesstanden en vlaggen van het lid (gelezen tot, vastgezet, stilgezet) gaan
   integraal weg: dat is geen inhoud maar zijn eigen schakelaarstand.

   EN WAT HET GESPREK ZELF OVER HEM ZEGT. Een lijn met een zaak draagt in `meta` zijn
   codenaam en zijn pas, een sollicitatie zijn echte naam, en de sleutel van zo'n lijn is
   gebouwd uit de zijne (`gast:KIKUNOI|user-37|Team`). Een duim onder andermans bericht
   staat op zijn sleutel. En een zaak die antwoordt spreekt hem bij zijn codenaam aan; haar
   bericht blijft, die naam niet. Wat een ander LID schreef blijft zoals het is. */
'use strict';
const heelnaam = require('../../lib/heelnaam');

// kern/comm/gast-lijn.js zet de eerste twee, kern/comm/werk.js de derde
const WIE_VELDEN = ['codename', 'tier', 'metWie'];

function persoonUitGesprek(g, berichten, key, naam) {
  const m = g.meta || {};
  for (const veld of WIE_VELDEN) if (m[veld] != null) m[veld] = null;
  // `soort:deel|deel`: zit zijn sleutel er als heel deel in, dan wijst de lijn hem aan
  if (m.sleutel && ('|' + String(m.sleutel).replace(/^[a-z]+:/, '') + '|').includes('|' + key + '|')) m.sleutel = null;
  for (const b of berichten) {
    for (const [teken, wie] of Object.entries(b.reacties || {})) {
      if (!Array.isArray(wie) || !wie.includes(key)) continue;
      const over = wie.filter((k) => k !== key);
      if (over.length) b.reacties[teken] = over; else delete b.reacties[teken];
    }
    if (String(b.van).startsWith('zaak:')) for (const veld of ['tekst', 'was']) if (naam.noemt(b[veld])) b[veld] = naam.zonder(b[veld], heelnaam.WEG);
  }
}

function wisGesprekkenVan(db, key, codenaam) {
  if (!db || !db.data || !key) return { gesprekkenWeg: 0, berichtenWeg: 0 };
  const data = db.data;
  let gesprekkenWeg = 0, berichtenWeg = 0;
  const naam = heelnaam(codenaam);

  if (Array.isArray(data.commGesprekken)) {
    const berichten = data.commBerichten || (data.commBerichten = {});
    const houden = [];
    for (const g of data.commGesprekken) {
      const was = Array.isArray(g.deelnemers) ? g.deelnemers : [];
      if (!was.includes(key)) { houden.push(g); continue; }
      g.deelnemers = was.filter((d) => d !== key);
      if (!g.deelnemers.length) {
        berichtenWeg += (berichten[g.id] || []).length;
        delete berichten[g.id];
        gesprekkenWeg++;
        continue;
      }
      /* WIE HET GESPREK OPENDE staat apart in `door`, en dat veld is geen
         deelnemer en geen bericht -- dus liep het langs beide lussen heen. Een
         sleutel die daar blijft staan is precies waarmee iemand terug te
         vinden is, en dat het nergens meer gelezen wordt maakt niet uit: het
         wisrecht gaat over wat er STAAT.

         Het gaat op null en niet naar de eerstvolgende deelnemer: die heeft
         het gesprek niet geopend, en een verkeerd antwoord is erger dan geen.
         Dat dit lang groen bleef, kwam doordat tussen() de twee sleutels
         alfabetisch zet -- in de toets stond de blijver toevallig vooraan. */
      if (g.door === key) g.door = null;
      // wat `meta` over hem zegt doet persoonUitGesprek hieronder
      const voor = (berichten[g.id] || []).length;
      berichten[g.id] = (berichten[g.id] || []).filter((m) => m.van !== key);
      berichtenWeg += voor - berichten[g.id].length;
      persoonUitGesprek(g, berichten[g.id], key, naam);
      const laatste = berichten[g.id][berichten[g.id].length - 1];
      g.laatst = laatste ? laatste.at : g.op;
      houden.push(g);
    }
    data.commGesprekken = houden;
  }
  if (data.commStand) delete data.commStand[key];
  return { gesprekkenWeg, berichtenWeg };
}

/* DE SCHAKEL VAN EEN SOLLICITATIE. db.data.applyChats[id] is sinds de
   verhuizing geen berichtenvoorraad meer maar het record dat een sollicitatie
   aan haar gesprek koppelt -- en dat record draagt wie de sollicitant is.

   Dat gat is ouder dan de verhuizing. vergeten/anoniem.js haalde de persoon
   netjes uit db.data.applications (naam, contact, cv, codenaam, sleutel), maar
   deze tweede tak droeg diezelfde sleutel en naam nog een keer, en niemand
   kwam er langs. Het gesprek zelf is wel gedekt: het lid is deelnemer, dus
   wisGesprekkenVan() haalt hem eruit.

   Dezelfde lezing als bij de sollicitaties zelf: het bedrijf houdt zijn
   administratie -- welk vak, welke datum -- maar zonder iets dat naar deze
   persoon herleidbaar is. Het record blijft dus staan; de persoon gaat eruit. */
function wisSollicitatiechats(db, key) {
  if (!db || !db.data || !key) return 0;
  let raak = 0;
  for (const chat of Object.values(db.data.applyChats || {})) {
    const a = chat && chat.applicant;
    if (!a || a.key !== key) continue;
    a.key = null;
    a.naam = '(op verzoek verwijderd)';
    raak++;
  }
  return raak;
}

/* DEZELFDE SCHAKEL VOOR EEN GEZINSLID (./gezinsprofiel.js). Dat heeft geen lidsleutel, en zijn
   deelnemer (../comm/wie.js gezin()) onderscheidt twee kinderen uit een gezin niet. Daarom gaat het
   hier per gesprek en niet over alle gesprekken van die deelnemer. */
function wisGezinswerkgesprekken(db, code, profielId) {
  const { applyChats, commGesprekken, commBerichten } = db.data;
  for (const chat of Object.values(applyChats || {})) {
    const a = chat && chat.applicant;
    if (!a || a.gezinCode !== code || a.profielId !== profielId) continue;
    const g = (commGesprekken || []).find((x) => x && x.meta && x.meta.sleutel === 'werk:' + chat.id);
    const wie = g && (g.deelnemers || []).find((d) => String(d).startsWith('gezin:'));
    if (wie) wisGesprekkenVan({ data: { commGesprekken: [g], commBerichten } }, wie, a.naam);
    if (Array.isArray(chat.berichten)) chat.berichten = chat.berichten.filter((m) => m && m.van !== 'sollicitant');
    Object.assign(a, { kind: 'weg', naam: '(op verzoek verwijderd)', gezinCode: null, profielId: null });
  }
}

module.exports = { wisGesprekkenVan, wisSollicitatiechats, wisGezinswerkgesprekken };
