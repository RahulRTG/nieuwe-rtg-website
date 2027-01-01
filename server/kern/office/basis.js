/* RTG Office, de gedeelde basis: grenzen, sjablonen en de helpers die
   elke office-functie nodig heeft (opslag, rechten, namen bij sleutels
   en het schoonmaken van inhoud per soort). De soorten sleutels:
   leden op eigen account, teams als 'sup:CODE', de RTG-kantoren als
   'rtg:kantoor' en RTF-gezinsprofielen als 'rtf:CODE:handle'. */

const SOORTEN = ['tekst', 'blad', 'presentatie', 'formulier', 'schets', 'bord'];
const MAX_DOCS = 200;            // per eigenaar (lid, zaak of kantoor)
const MAX_BYTES = 500000;        // per document (ruime kantoortekst, blad of deck)
const MAX_TITEL = 120;
const MAX_VERSIES = 15;
const MAX_DIAS = 60;
/* De celopmaak van een rekenblad en de indelingen van een dia: een korte,
   vaste lijst, zodat het scherm het kan tekenen en er nooit vreemde waarden
   in de opslag belanden. */
const OPMAAK = ['kop', 'geld', 'procent', 'getal', 'datum'];
const INDELINGEN = ['titel', 'punten', 'twee', 'citaat', 'cijfer'];
// de thema's van een deck; dezelfde vier als in apps/office/pres.js
const THEMAS = ['nacht', 'papier', 'bordeaux', 'goud'];
/* Het formulier en de schets: dezelfde aanpak als opmaak en indelingen --
   een korte vaste lijst per soort, en grenzen die het scherm ook hanteert. */
const VRAAGSOORTEN = ['open', 'keuze', 'schaal'];
const MAX_VRAGEN = 30;
const MAX_INZENDINGEN = 500;     // per formulier; een enquete, geen volkstelling
const VORMEN = ['kader', 'ovaal', 'ruit', 'pijl', 'tekst'];
const MAX_VORMEN = 300;
const VLAK_B = 1200, VLAK_H = 800; // het tekenvlak van een schets (viewBox)
/* Een documentstatus is geen decoratie. Concept, beoordeling, goedgekeurd en
   archief zijn de vier menselijke standen van hetzelfde stuk. Rahul mag een
   voorstel doen, maar zet nooit zelf een document op goedgekeurd. */
const FASES = ['concept', 'beoordeling', 'goedgekeurd', 'archief'];
const MAX_AUDIT = 60;

const { SJABLONEN } = require('./sjablonen');

const { schoonInhoud } = require('./inhoud')({ MAX_BYTES, MAX_TITEL, MAX_DIAS, OPMAAK, INDELINGEN, THEMAS, VRAAGSOORTEN, MAX_VRAGEN, VORMEN, MAX_VORMEN, VLAK_B, VLAK_H });

function maakBasis({ db, crypto, codenaamVan }) {
  const id = () => 'doc' + crypto.randomBytes(6).toString('hex');
  const nu = () => new Date().toISOString();

  const eigen = require('../eigencollectie')({ db, domein: 'kern/office/basis', bezit: { officeDocs: 'kaart', officeAntwoorden: 'kaart' } });
  const lijsten = (alleenLezen = false) => alleenLezen ? eigen.kijk('officeDocs') : eigen.bak('officeDocs');
  const docMet = did => Object.values(lijsten()).find(d => d.id === String(did || '')) || null;
  // Beoordeel de gedeelde bron zonder de oorspronkelijke commitbasis te
  // vervangen. Ook zonder notificatie moet een gewijzigde bron zichtbaar zijn.
  async function verversDocument(did, controle) {
    if (typeof controle !== 'function' || typeof db.verversVerzoekCollectie !== 'function') return false;
    await db.verversVerzoekCollectie('officeDocs', { bewaarLezing: true });
    return require('../../db/verzoekcontext').zonder(() => controle(
      Object.values(eigen.kijk('officeDocs')).find(d => d.id === String(did || '')) || null)) === true;
  }
  // de grootte van de inhoud (JSON), zodat een document niet ongelimiteerd groeit
  const grootteVan = inhoud => { try { return Buffer.byteLength(JSON.stringify(inhoud || null)); } catch (e) { return Infinity; } };
  // de naam bij een sleutel: leden op codenaam, teams op zaakcode, RTG als kantoor
  const naamVan = key => {
    const k = String(key || '');
    if (k.startsWith('sup:')) return 'Team ' + k.slice(4);
    if (k === 'rtg:kantoor') return 'RTG Kantoor';
    if (k.startsWith('rtf:')) return k.split(':')[2] || 'gezinslid';
    return codenaamVan(k);
  };
  const { inKring, magSchrijven, magLezen } = require('./rechten');
  const faseVan = d => FASES.includes(d && d.fase) ? d.fase : 'concept';
  /* Exports staan in een EIGEN ring (`uitgaand`, kern/office/formaten.js):
     iedereen die mag lezen mag exporteren, en zestig downloads mogen een
     verlaging van strikt naar intern niet uit het beheerspoor duwen -- ook
     niet uit wat de eigenaar ziet. Daarom: het beheerspoor (twintig) plus de
     laatste vijf exports, samen op tijd. */
  const spoorVan = d => (d.audit || []).slice(0, 20).concat((d.uitgaand || []).slice(0, 5))
    .sort((a, b) => String(b.om).localeCompare(String(a.om)));
  const schrijfAudit = (d, door, actie, extra) => {
    if (!d.audit) d.audit = [];
    d.audit.unshift(Object.assign({ om: nu(), door: naamVan(door), actie: String(actie || '').slice(0, 40) }, extra || {}));
    if (d.audit.length > MAX_AUDIT) d.audit.length = MAX_AUDIT;
  };

  return { id, nu, eigen, lijsten, docMet, verversDocument, grootteVan, naamVan, inKring, magSchrijven, magLezen,
    faseVan, schrijfAudit, spoorVan, schoonInhoud };
}

module.exports = { SOORTEN, MAX_DOCS, MAX_BYTES, MAX_TITEL, MAX_VERSIES, MAX_DIAS,
  OPMAAK, INDELINGEN, THEMAS, VRAAGSOORTEN, MAX_VRAGEN, MAX_INZENDINGEN,
  VORMEN, MAX_VORMEN, VLAK_B, VLAK_H, FASES, MAX_AUDIT, SJABLONEN, maakBasis };
