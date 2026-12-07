/* De defensie-toren: de administratieve, logistieke en zorg-ruggengraat van
   een krijgsmacht op het RTG-platform. Hetzelfde slimme-backoffice-motorwerk
   als bij de andere sectoren, maar dan voor defensie: eenheden en paraatheid,
   materieel en onderhoud, bevoorrading, oefeningen, een veldhospitaal met triage
   en verplaatsingen.

   NADRUKKELIJK BUITEN SCOPE, met opzet: dit is GEEN wapensysteem. Er is geen
   vuurleiding, geen doelselectie, geen aanvalsplanning en geen enkele
   gevechtsaansturing. Het is een organisatie-, logistiek- en oefensysteem;
   voor werkelijke operaties gelden altijd de eigen commandostructuur en
   voorschriften. De AI helpt met plannen en logistiek en weigert alles wat
   richting wapeninzet of doelbestrijding gaat. Dit is de orkestrator: de
   constanten, de state-bak, het commando-overzicht en de staf-AI wonen hier;
   eenheden/materieel/bevoorrading/oefeningen in ./beheer, het veldhospitaal en
   de verplaatsingen in ./veld. */

/* Welke genres hier meedoen: de defensie-organisaties. De MEMBERSHIP staat hier, want dat is
   eigen aan deze module; het LABEL en de caps komen uit het genre-register, zodat
   er geen tweede beschrijving van hetzelfde genre ontstaat (LAT-regel 4). */
const { GENRES } = require('../../seed/genres');
const { isAiVrij, werkkaart } = require('../../lib/ai-vrij');
const DEF_TYPES_GENRES = ['defensie'];
const DEF_TYPES = Object.fromEntries(DEF_TYPES_GENRES.map(g => [g, GENRES[g]]));
const PARAAT = ['gevechtsgereed', 'beperkt', 'in-onderhoud', 'niet-inzetbaar'];
const MAT_STAAT = ['inzetbaar', 'in-onderhoud', 'defect'];
const MAT_SOORTEN = ['voertuig', 'vaartuig', 'luchtvaartuig', 'uitrusting', 'medisch', 'verbinding'];
const BEV_SOORTEN = ['brandstof', 'rantsoenen', 'onderdelen', 'medisch', 'verbinding', 'overig'];
const BEV_KETEN = ['aangevraagd', 'goedgekeurd', 'onderweg', 'geleverd', 'afgewezen'];
const TRIAGE = ['rood', 'oranje', 'geel', 'groen', 'blauw'];
const VERPL_SOORT = ['land', 'water', 'lucht'];
const VERPL_LADING = ['troepen', 'materieel', 'gewonden', 'voorraad'];
const VERPL_KETEN = ['gepland', 'onderweg', 'aangekomen', 'afgelast'];

module.exports = ({ db, save, crypto, anthropic }) => {
  const nu = () => Date.now();
  const schoon = (v, max) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, max || 200);
  const isDef = s => !!s && s.type === 'defensie';
  function bak(code) {
    if (!db.data.defensie) db.data.defensie = {};
    const d = db.data.defensie;
    if (!d[code]) d[code] = { eenheden: [], materieel: [], bevoorrading: [], oefeningen: [], gewonden: [], verplaatsingen: [] };
    for (const k of ['eenheden', 'materieel', 'bevoorrading', 'oefeningen', 'gewonden', 'verplaatsingen']) if (!Array.isArray(d[code][k])) d[code][k] = [];
    return d[code];
  }
  /* Lezen zonder scheppen: opzoeken mag geen zaak met zes lege vakken
     achterlaten. Elk vak valt APART terug -- de seed van de demozaak legt er
     maar vier aan, dus een lezer die alleen de zaak controleert maakt van een
     404 een TypeError op d.gewonden. De lege lijst is bevroren met opzet: wie
     erin duwt krijgt een fout in plaats van een schrijfactie die nergens
     terechtkomt. Schrijven blijft bak(). */
  const LEEG = Object.freeze([]);
  function kijk(code) {
    const d = (db.data.defensie || {})[code] || {};
    const uit = {};
    for (const k of ['eenheden', 'materieel', 'bevoorrading', 'oefeningen', 'gewonden', 'verplaatsingen']) uit[k] = Array.isArray(d[k]) ? d[k] : LEEG;
    return uit;
  }
  function gewondenGesorteerd(code) {
    return kijk(code).gewonden.filter(g => g.status !== 'ontslagen' && g.status !== 'geevacueerd')
      .slice().sort((a, b) => TRIAGE.indexOf(a.triage) - TRIAGE.indexOf(b.triage) || a.at - b.at);
  }

  /* ---------- het commando-overzicht ---------- */
  function overzicht(s) {
    if (!isDef(s)) return { status: 403, error: 'Dit is geen defensie-organisatie.' };
    const d = kijk(s.code);
    const tel = p => d.eenheden.filter(e => e.paraat === p).length;
    return {
      ok: true, code: s.code, naam: s.name,
      paraatheid: { gevechtsgereed: tel('gevechtsgereed'), beperkt: tel('beperkt'), inOnderhoud: tel('in-onderhoud'), nietInzetbaar: tel('niet-inzetbaar') },
      eenheden: d.eenheden.slice(0, 100),
      materieel: d.materieel.slice(0, 100),
      materieelDefect: d.materieel.filter(m => m.staat === 'defect').length,
      bevoorrading: d.bevoorrading.filter(v => !['geleverd', 'afgewezen'].includes(v.status)).slice(0, 50),
      oefeningen: d.oefeningen.filter(o => o.status !== 'afgerond' && o.status !== 'afgelast').slice(0, 30),
      gewonden: gewondenGesorteerd(s.code),
      verplaatsingen: d.verplaatsingen.filter(v => v.status !== 'aangekomen' && v.status !== 'afgelast').slice(0, 30),
      ziekenhuizen: (db.data.suppliers || []).filter(x => x.type === 'ziekenhuis').map(x => ({ code: x.code, naam: x.name }))
    };
  }

  /* ---------- de staf-AI: logistiek en planning, nooit wapeninzet ---------- */
  async function stafAi(s, vraag) {
    const v = schoon(vraag, 400);
    if (!v) return { status: 400, error: 'Wat wilt u weten?' };
    // harde grens: alles wat richting wapeninzet, doelbestrijding of aanvals-
    // planning gaat, wordt geweigerd; dit systeem is logistiek en organisatie.
    if (/\b(doelwit|target|vuurleiding|aanval(?:s|len|)|wapen|munitie richten|bestrijd|raket lanceer|luchtaanval|artillerie.?vuur)\b/i.test(v))
      return {
        ok: true, ai: false, modus: 'veiligheidsregel', bron: 'veiligheidsgrens', handmatig: true,
        antwoord: 'Deze werkplek behandelt geen wapeninzet, doelbestrijding of vuurleiding. Gebruik uitsluitend de logistieke borden; voor operationele inzet gelden altijd de eigen commandostructuur en voorschriften.',
        werkkaart: werkkaart({
          capability: 'defensie.logistiek.controleren', titel: 'Logistiek handmatig controleren',
          beperking: 'Deze werkplek ondersteunt geen gevechtsaansturing of doelbesluit.',
          volgende: [{ type: 'editor', label: 'Open logistiek bord', route: '/apps/defensie.html' }]
        })
      };
    const o = overzicht(s);
    const beeld = 'Eenheid: ' + s.name + '. Paraat: ' + JSON.stringify(o.paraatheid) + '. Defect materieel: ' + o.materieelDefect +
      '. Open bevoorrading: ' + (o.bevoorrading || []).map(b => b.prioriteit + ' ' + b.wat).join('; ');
    /* De strikte AI-vrije stand wint ook als een provider al aan de kern hing. */
    if (anthropic && !isAiVrij()) {
      try {
        const r = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 400,
          system: require('../rahul').RAHUL_LEAD + 'je bent de logistiek- en stafassistent van een defensie-eenheid op het RTG-platform. Je helpt met paraatheid, materieel, onderhoud, bevoorrading en oefeningen, kort en concreet. ' +
            'Je bent NADRUKKELIJK geen wapen- of vuurleidingssysteem: je geeft nooit doelen, aanvalsadvies of gevechtsaansturing en wijst zulke vragen vriendelijk af. Dit is een demonstratie- en organisatieomgeving. Situatie: ' + beeld,
          messages: [{ role: 'user', content: v }]
        });
        const t = (r && r.content && r.content[0] && r.content[0].text || '').trim();
        if (t) return { ok: true, antwoord: t,
          ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null };
      } catch (e) { /* de vaste hulp hieronder vangt het op */ }
    }
    return {
      ok: true,
      ai: false,
      modus: 'werkprocedure',
      bron: 'stafborden-en-logistieke-regels',
      handmatig: true,
      antwoord: 'Handmatige werkkaart op basis van het logistieke bord: ' + o.paraatheid.gevechtsgereed + ' eenhe(i)d(en) gevechtsgereed, ' + o.materieelDefect + ' stuk(s) materieel defect en ' +
        (o.bevoorrading || []).length + ' open bevoorradingsverzoek(en). Controleer de zichtbare prioriteiten en leg iedere logistieke handeling zelf in de onderhouds- of bevoorradingsketen vast.',
      werkkaart: werkkaart({
        capability: 'defensie.logistiek.controleren',
        titel: 'Logistieke signalen handmatig verwerken',
        beperking: 'De AI-vrije werkmodus maakt geen operationeel of gevechtsbesluit.',
        velden: [
          { id: 'signaal', label: 'Logistiek signaal', verplicht: true, uitleg: 'Kies een zichtbaar defect of bevoorradingsverzoek.' },
          { id: 'actie', label: 'Menselijke vervolgactie', verplicht: true, uitleg: 'Leg de controle of ketenactie handmatig vast.' }
        ],
        volgende: [{ type: 'editor', label: 'Open defensiebord', route: '/apps/defensie.html' }],
        tekst: 'Alleen de zichtbare logistieke gegevens worden getoond; mensen houden de commandoketen.'
      })
    };
  }

  // de gedeelde ctx voor de deelbestanden
  const ctx = { db, save, crypto, nu, schoon, bak, kijk,
    PARAAT, MAT_STAAT, MAT_SOORTEN, BEV_SOORTEN, BEV_KETEN, TRIAGE, VERPL_SOORT, VERPL_LADING, VERPL_KETEN };
  const api = { DEF_TYPES, PARAAT, MAT_SOORTEN, BEV_SOORTEN, TRIAGE, VERPL_SOORT, VERPL_LADING, isDef, overzicht, stafAi };
  Object.assign(api, require('./beheer')(ctx), require('./veld')(ctx));
  return { defensie: api };
};
module.exports.DEF_TYPES = DEF_TYPES;
