/* Media OS (deelmodule): AFSPEELLIJSTEN OVER DE VIER VORMEN HEEN.

   Een lijst is het tweede ding dat in geen van de vier domeinen bestond (het
   eerste is de bibliotheek in ./eigen.js). Klankwerk kent uitgaven, Clips kent
   clips, het Theater kent video's -- maar niemand kende "de rit naar Ibiza":
   drie nummers, een video en twee korte clips achter elkaar.

   DE LIJST BEWAART ALLEEN ID's, net als de bibliotheek. Wat een stuk IS blijft
   van zijn domein. Dat is geen zuinigheid maar de enige manier waarop dit
   klopt: haalt een maker zijn nummer weg, dan is het hier ook weg -- en het
   verdwijnt niet stil, maar staat als "weggehaald door de maker" in de lijst
   (LAT.md regel 4 en 5). Een bevroren kopie zou een lijst opleveren die
   nummers toont die niemand meer kan spelen.

   EN DE DEUR BLIJFT VAN HET DOMEIN. Wat u niet mag zien, staat niet in uw
   lijst -- ook niet als u het er ooit zelf in zette en de deur later dichtging
   (een 18+-kanaal, een clip van iemand die u blokkeerde). De lijst lost elk
   stuk op via dezelfde catalogus als de wereld, met uw eigen sessie. Er is
   dus geen weg om via een lijst iets binnen te halen wat de wereld u weigert.

   DELEN IS LEZEN, EN IEDER LEEST MET ZIJN EIGEN OGEN. Een lijst is te delen
   met iemand met wie u verbonden bent. Die ander LEEST hem: hij kan er niets in
   zetten, hem niet hernoemen en hem niet weggooien -- samen aan een lijst
   werken bestaat hier niet, en een publieke lijst van een maker ook niet
   (TAKEN.md).

   De vraag die onder het delen ligt is wat er gebeurt met een stuk dat voor de
   EEN wel en voor de ANDER niet opengaat. Het antwoord valt samen met de regel
   hierboven: de lijst draagt alleen id's, en iedere lezer lost ze op met zijn
   eigen sessie. Een gedeelde lijst is dus geen doorgeefluik -- wat de ander
   niet mag zien, ziet hij niet, en hij leest dat er iets stond in plaats van
   het stilzwijgend te missen. Zie test/medialijstdelen.test.js. */
'use strict';

const MAX_LIJSTEN = 50;
const MAX_PER_LIJST = 300;
const MAX_GEDEELD = 25;

module.exports = ({ db, save, schoon, crypto, catalogus, codenaamVan, keyVanCodenaam, zijnVrienden }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/mediaos/lijsten', bezit: { mediaLijsten: 'kaart' } });
  const nu = () => new Date().toISOString();
  const id = () => 'ml' + crypto.randomBytes(4).toString('hex');

  function tabel() {
    return eigen.bak('mediaLijsten');
  }
  const mijne = (key) => {
    const t = tabel();
    if (!Array.isArray(t[key])) t[key] = [];
    return t[key];
  };
  /* KIJKEN ZONDER SCHEPPEN. `mijne()` hierboven SCHRIJFT -- hij zet `t[key] = []`
     als de lezer nog geen enkele lijst had. Op de leesweg is dat verkeerd: wie
     een lijst opvraagt die niet bestaat, krijgt een 404 en hoort niets achter te
     laten. De staatproef ving dat als een gezakte ROLLBACK. Op de SCHRIJFwegen
     blijft `mijne()` staan: daar hoort de rij te ontstaan. */
  const leesTabel = () => eigen.kijk('mediaLijsten');
  const leesRij = key => {
    const rij = leesTabel()[key];
    return Array.isArray(rij) ? rij : [];
  };
  const kijk = (key, lid) => leesRij(key).find(l => l.id === String(lid || '')) || null;
  const kort = (l) => ({ id: l.id, naam: l.naam, aantal: (l.stukken || []).length, at: l.at, bijgewerkt: l.bijgewerkt || l.at,
    gedeeldMet: (l.gedeeld || []).map(x => (codenaamVan ? codenaamVan(x) : x)) });

  /* "Wie mag er nog meer bij" is een eigen onderwerp en staat in ./lijstdelen.js:
     het opzoeken van een lijst die met MIJ gedeeld is, het delen zelf, en de
     lijst van wat anderen met mij deelden. */
  const delen = require('./lijstdelen')({ tabel: leesTabel, kort, nu, save, codenaamVan, keyVanCodenaam, zijnVrienden, MAX_GEDEELD });
  const vindGedeeld = delen.vindGedeeld;

  /* ---- de lijst als geheel ---- */
  function maak(sess, opdracht) {
    const naam = schoon((opdracht || {}).naam, 60);
    if (!naam) return { status: 400, error: 'Geef de lijst een naam.' };
    const rij = mijne(sess.key);
    /* De sleutel staat OP de lijst: de centrale idempotentielaag vergeet bij
       een crash, en dan maakte dezelfde tik een tweede lijst
       (test/medialijst-herhaal.test.js). */
    const idem = String((opdracht || {}).idem || '').slice(0, 200);
    const al = idem && rij.find(l => l.idem === idem);
    if (al) return { status: 200, ok: true, herhaald: true, lijst: kort(al) };
    if (rij.length >= MAX_LIJSTEN) return { status: 409, error: 'U heeft de bovengrens van ' + MAX_LIJSTEN + ' lijsten bereikt.' };
    const l = { id: id(), naam, stukken: [], gedeeld: [], at: nu(), bijgewerkt: nu() };
    if (idem) l.idem = idem;
    rij.unshift(l); save();
    return { status: 200, ok: true, lijst: kort(l) };
  }
  /* Wie een lijst wil VERANDEREN moet de eigenaar zijn. Het verschil tussen
     "bestaat niet" en "is met u gedeeld om te lezen" hoort in het antwoord te
     staan: anders leest een lezer "bestaat niet" over een lijst die hij op dat
     moment openheeft, en dat is geen fout maar een leugen (LAT.md regel 5). */
  function vanMij(sess, lid) {
    const l = kijk(sess.key, lid);
    if (l) return { l };
    if (vindGedeeld(sess.key, lid))
      return { fout: { status: 403, error: 'Deze lijst is met u gedeeld om te lezen; alleen de eigenaar wijzigt hem.' } };
    return { fout: { status: 404, error: 'Deze lijst bestaat niet.' } };
  }
  function zet(sess, opdracht) {
    const o = opdracht || {};
    const m = vanMij(sess, o.id); if (m.fout) return m.fout;
    const l = m.l;
    if (o.weg === true) {
      tabel()[sess.key] = mijne(sess.key).filter(x => x !== l); save();
      return { status: 200, ok: true, weg: true, lijsten: mijne(sess.key).map(kort) };
    }
    const naam = schoon(o.naam, 60);
    if (!naam) return { status: 400, error: 'Geef de lijst een naam.' };
    l.naam = naam; l.bijgewerkt = nu(); save();
    return { status: 200, ok: true, lijst: kort(l) };
  }

  /* ---- stukken erin, eruit, en op volgorde ----
     Eén ingang voor de drie handelingen, want ze raken alle drie precies
     dezelfde rij: er is geen stand waarin "toevoegen" en "verplaatsen" iets
     anders van de lijst weten. */
  function stuk(sess, opdracht) {
    const o = opdracht || {};
    const m = vanMij(sess, o.id); if (m.fout) return m.fout;
    const l = m.l;
    const sid = String(o.stukId || '');
    if (!catalogus.deelId(sid)) return { status: 400, error: 'Dit is geen geldig stuk-id.' };
    l.stukken = Array.isArray(l.stukken) ? l.stukken : [];
    const staat = l.stukken.findIndex(x => x.id === sid);
    if (o.aan === false) {
      if (staat < 0) return { status: 404, error: 'Dit stuk staat niet in deze lijst.' };
      l.stukken.splice(staat, 1);
    } else if (o.naar != null) {
      /* Verplaatsen kan alleen wat er al in staat. Een "verplaats" die stilletjes
         toevoegt, maakt van een misgetikte volgorde een nieuwe rij (regel 5). */
      if (staat < 0) return { status: 404, error: 'Dit stuk staat niet in deze lijst.' };
      const naar = Math.min(Math.max(Math.round(Number(o.naar)) || 0, 0), l.stukken.length - 1);
      const [x] = l.stukken.splice(staat, 1);
      l.stukken.splice(naar, 0, x);
    } else {
      if (staat >= 0) return { status: 409, error: 'Dit stuk staat al in deze lijst.' };
      if (l.stukken.length >= MAX_PER_LIJST) return { status: 409, error: 'Een lijst draagt hoogstens ' + MAX_PER_LIJST + ' stukken.' };
      l.stukken.push({ id: sid, at: nu() });
    }
    l.bijgewerkt = nu(); save();
    return { status: 200, ok: true, lijst: kort(l), volgorde: l.stukken.map(x => x.id) };
  }

  const { een, alle } = require('./lijstlezen')({
    kijk, leesRij, kort, vindGedeeld, delen, catalogus, codenaamVan,
    MAX_LIJSTEN, MAX_PER_LIJST
  });

  /* Voor "verwijder mijn gegevens" (kern/vergeten/eigenladen.js): zijn lijsten gaan weg, ook
     wat hij deelde, en van een lijst van een ander gaat hij af. */
  function vergeet(key) {
    const t = leesTabel();
    delete t[key];
    for (const rij of Object.values(t)) for (const l of Array.isArray(rij) ? rij : [])
      if (l && Array.isArray(l.gedeeld) && l.gedeeld.includes(key)) l.gedeeld = l.gedeeld.filter(x => x !== key);
  }

  return { mediaLijstenVergeet: vergeet,
    mediaLijsten: alle, mediaLijst: een, mediaLijstMaak: maak, mediaLijstZet: zet, mediaLijstStuk: stuk,
    mediaLijstDeel: (sess, o) => delen.deel(sess, o, vanMij), MEDIA_MAX_LIJSTEN: MAX_LIJSTEN };
};
