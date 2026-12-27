/* VERGETEN OP DE BALIE (AVG art. 17): DE KLANT ERUIT, HET BESLUIT BLIJFT.

   Support, Outreach, Pipeline, Delivery, Finance en de Comment & DM-agent leggen
   een voorstel op de balie dat over een klant gaat. Daar staat zijn codenaam (of
   zijn RTMAIL-adres) bij en vaak ook wat hij schreef, tot zeshonderd tekens:
   "mijn zoon is allergisch voor noten". Vraagt die klant om vergeten te worden,
   dan hoort dat weg.

   Dezelfde afweging als in kern/vergeten/anoniem.js: DAT de zaak een voorstel
   goedkeurde, wie dat deed en wanneer, is haar eigen administratie en blijft;
   wie de klant was en wat hij schreef niet. Het concept gaat mee weg, want een
   antwoord herhaalt de vraag. Wacht het voorstel nog, dan heeft het geen
   ontvanger meer en vervalt het, met een regel in het journaal van de balie.

   Dat journaal zelf hoeft niet te worden herschreven: daar staat van een concept
   alleen een vingerafdruk in, en van de klant niets (./journaal.js).

   Een voorstel dat niet over hem gaat maar zijn codenaam noemt (een herinnering
   bij een factuur, een getypte zin), verliest alleen die naam. Wacht het nog, dan
   gaat het niet meer de deur uit voor de zin is aangepast (./vorm.js LEGE_PLEK). Het is
   dan een nieuwe versie van RTG (./balie-besluit.js): een scherm dat de oude tekst nog
   open heeft staan, zet zijn naam niet terug door te bewaren.

   DE ZAAK LEEST NIET WIE ER WEGGING. Op het gewiste voorstel blijft daarom niets
   staan dat naar hem terugwijst: geen adres in de uitkomst, geen reden die het
   zegt, en ook geen nummer van zijn mail, ticket of klus, want in haar eigen
   lijsten staat achter dat nummer soms nog een naam. Dat nummer staat wel apart
   (`marketinggewist`, nooit in een antwoord): zonder dat legt de afdeling dezelfde
   mail bij de volgende druk weer op de balie (`isGewist`). Een gastchat niet: die is
   zelf gewist, en in zijn nummer zit de sleutel van het lid.

   EEN PAGINA MET VEELGESTELDE VRAGEN (`uitVoorstellen`) herhaalt wat hier weggaat en
   gaat dus mee. Noemt een oude pagina haar bronnen niet (./balie-bron.js), dan gaat zij
   mee zodra er iets van hem weggaat: of er een zin van hem in staat, is niet te zien.
   Wat de zaak daarvan al op haar site zette, is haar eigen publicatie.

   HETZELFDE ALS EEN WERK OS-WERKRUIMTE WORDT VERNIETIGD (kern/tenant/
   levensloop.js): het bewijs daarvan zegt dat de gegevens niet meer bestaan, en
   dan mag de vraag van een melder niet op de balie van een zaak blijven staan. */
'use strict';
const heelnaam = require('../../lib/heelnaam');
const { KLANTAFDELINGEN, WERKOS_UITGANGEN, WEG, toets } = require('./vorm');
const { zonderBronnen } = require('./balie-bron');

const OP_VERZOEK = '(op verzoek verwijderd)';
/* Hooguit zoveel bronnen per zaak onthouden; de oudste is dan jaren oud. */
const MAX_BRONNEN = 2000;

module.exports = ({ eigen, noteer, nu }) => {
  /* Elke tekst in het voorstel waar de codenaam in staat, ook in de uitkomst. `naam` is de
     hele naam (lib/heelnaam.js): "Amberen Vos" staat letterlijk in "Amberen Vos 1A2B", en
     dat is een ander. */
  function naamEruit(o, naam) {
    let raak = false;
    for (const k of Object.keys(o)) {
      const w = o[k];
      if (naam.noemt(w)) { o[k] = naam.zonder(w, WEG); raak = true; }
      else if (w && typeof w === 'object') raak = naamEruit(w, naam) || raak;
    }
    return raak;
  }

  const bronVan = (v) => {
    if (v.gastlijn) return v.uitgang === 'gastchat' ? '' : v.gastlijn.key;
    const a = KLANTAFDELINGEN.find((x) => v[x.veld]);
    return a ? v[a.veld].id : '';
  };
  const merk = (uitgang, id) => uitgang + '|' + id;
  function onthoud(code, v) {
    const id = bronVan(v);
    if (!id) return;
    const alles = eigen.bak('marketinggewist');
    alles[code] = [...new Set([...(alles[code] || []), merk(v.uitgang, id)])].slice(-MAX_BRONNEN);
  }
  /* Kwam er over deze mail, dit ticket of deze klus al een voorstel dat gewist is? */
  const isGewist = (code, uitgang, id) => (eigen.kijk('marketinggewist')[code] || []).includes(merk(uitgang, id));

  /* De klant eruit, het besluit blijft. Wacht het voorstel nog, dan vervalt het.
     `afdeling` is bij een gastchat een afdeling van de zaak; bij post en tickets
     staat er het onderwerp, en dat zijn woorden van de klant. */
  function wis(code, v, reden) {
    if (v.gastlijn) Object.assign(v.gastlijn, { key: '', gast: WEG, vraag: '', spoed: [] }, v.uitgang === 'gastchat' ? null : { afdeling: '' });
    for (const a of KLANTAFDELINGEN) if (v[a.veld]) Object.assign(v[a.veld], { id: '', klant: WEG, omschrijving: '' });
    /* Welk bericht of welke vraag het was, wijst ook naar hem terug (./balie-vraag.js). */
    for (const o of [v.gastlijn, v.aanvraag]) if (o) delete o.laatste;
    Object.assign(v, { concept: OP_VERZOEK, treffers: [] });
    if (v.uitkomst) v.uitkomst = 'uitgevoerd';
    if (v.status !== 'wacht') return;
    v.status = 'afgewezen';
    v.besluit = { door: 'RTG', op: nu() };
    v.uitgangReden = reden;
    noteer(code, v, 'vervallen', 'RTG');
  }

  /* `over(v)`: gaat dit voorstel over hem, of kwam het uit die werkruimte? Dan gaat
     alles eruit, ook van een pagina die het herhaalt; die staat er altijd na, want ze
     is uit beantwoorde vragen gemaakt. `noemt(v)`: haalt verder alleen de naam weg. */
  function elk(over, noemt, reden, metBron) {
    let geraakt = 0;
    for (const code of Object.keys(eigen.kijk('marketingbalie'))) {
      const gewist = new Set();
      for (const v of eigen.bak('marketingbalie')[code] || []) {
        const weg = over(v) || (v.uitVoorstellen || []).some((id) => gewist.has(id)) || (gewist.size > 0 && zonderBronnen(v));
        if (weg) {
          gewist.add(v.id);
          if (metBron) onthoud(code, v);
          wis(code, v, reden);
        }
        if (noemt(v) || weg) geraakt++;
      }
    }
    return geraakt;
  }

  /* `isVan` zegt of een afzender of klant deze persoon is, als codenaam of als
     RTMAIL-adres; het adresmodel is van een ander domein en komt dus binnen. */
  function vergeet({ codenaam, key, isVan }) {
    const cn = String(codenaam || '').trim();
    if (!cn) return 0;
    const naam = heelnaam(cn);
    return elk((v) => {
      const lijn = v.gastlijn;
      return !!(lijn && (isVan(lijn.gast) || (key && String(lijn.key || '').split('|')[1] === key))) ||
        KLANTAFDELINGEN.some((a) => v[a.veld] && isVan(v[a.veld].klant));
    }, (v) => {
      const raak = naamEruit(v, naam);
      if (raak && v.status === 'wacht') Object.assign(v, { versie: (v.versie || 1) + 1, aangepast: { door: 'RTG', op: nu() },
        treffers: (v.treffers || []).filter((t) => t.bron === 'zaak').concat(toets(v.concept, null, v.soort)) });
      return raak;
    }, 'vervallen', true);
  }

  /* Alles wat uit deze werkruimtes kwam. */
  function vergeetRuimtes(codes) {
    const weg = new Set(codes || []);
    return weg.size ? elk((v) => WERKOS_UITGANGEN.includes(v.uitgang) && weg.has(v.werkruimte), () => false,
      'de werkruimte waar dit uit kwam is vernietigd', false) : 0;
  }

  return { vergeet, vergeetRuimtes, isGewist };
};
module.exports.OP_VERZOEK = OP_VERZOEK;
