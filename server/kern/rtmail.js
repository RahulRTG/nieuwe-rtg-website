/* Intern RTG-postsysteem. Vertrouwde systeem-, lid-, zaak- en schoolpost loopt
   gescheiden van externe post. Externe links openen niet en bijlagen bestaan
   hier niet. Een geld- of toegangsactie blijft altijd bij de bestaande poort. */
const adresLaag = require('./rtmail-adres');
const { datum: klokDatum } = require('../lib/klok');

module.exports = ({ db, save, crypto, integriteitSleutel, max }) => {
  const SYSTEEM = 'rtg@rtmail';
  const MAX = max || 20000; // bovengrens voor het hele huis, zodat het geheugen begrensd blijft
  // De bronnen die het vertrouwen bepalen. Alleen deze drie zijn vertrouwd;
  // alles daarbuiten valt terug op 'extern' en is dus geblokkeerd.
  const VERTROUWDE_BRONNEN = ['systeem', 'lid', 'zaak', 'school'];
  const veiligheid = require('./rtmail-veiligheid')({ crypto, sleutel:integriteitSleutel });

  const kap = (s, n) => String(s == null ? '' : s).slice(0, n);
  // adres normaliseren: kleine letters, geen rare tekens, en "@rtmail" erachter
  // als er nog geen domein staat. Zo is "SAKURA" hetzelfde als "sakura@rtmail".
  function normAdres(a) {
    let s = String(a == null ? '' : a).trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '');
    if (!s) return '';
    if (!s.includes('@')) s = s + '@rtmail';
    return s.slice(0, 80);
  }

  // Binnen RTG blijft het linkerdeel leidend, zodat een paswissel geen post breekt.
  const zelfdeBus = adresLaag.zelfdeBus;

  /* De veiligheidsscan op de tekst staat in ./rtmail-links.js: dat is
     tekstanalyse zonder database en zonder netwerk, en hoort dus niet in een
     bestand dat over bezorgen gaat. */
  const { scanLinks } = require('./rtmail-links');

  // De bron opschonen tot een van de bekende waarden; onbekend -> 'extern'.
  function schoonBron(bron, van) {
    if (van === SYSTEEM) return 'systeem';
    const b = String(bron || '').trim().toLowerCase();
    return VERTROUWDE_BRONNEN.includes(b) ? b : 'extern';
  }

  const opslag = require('./rtmail-opslag')({ db, save }); // de enige deur naar db.data
  const ruw = opslag.ruw;
  function store() { leiding.migreer(); return ruw(); }

  /* Het bezorgen zelf, los of als mailing: ./rtmail-bezorg.js. Wat er gebeurt als de
     opslag vol is: ./rtmail-ruimte.js. */
  const { bezorg, mailing, zetNaBezorging, zetAdresOplosser } = require('./rtmail-bezorg')({ crypto, store, save,
    ruimte: require('./rtmail-ruimte')({ opslag, max: MAX, nu: () => klokDatum().toISOString() }),
    zegel: veiligheid.zegel, scanLinks, normAdres, zelfdeBus, schoonBron, vertrouwd: (b) => VERTROUWDE_BRONNEN.includes(b), kap, SYSTEEM, klokDatum });
  const stuur = input => bezorg(input);
  const stuurConcept = (input, nummer) => bezorg(input, save, null, nummer); // houdt het nummer van zijn concept
  const stuurEenmaal = require('./rtmail-eenmaal')({ store, crypto, bezorg: (input, ontvangst) => bezorg(input, save, ontvangst) });

  // De rail voor de automatiseringen: het platform stuurt vanuit "rtg@rtmail"
  // (bron 'systeem', altijd vertrouwd).
  function systeemStuur(naar, onderwerp, tekst, soort) {
    // Een systeemseintje bezit alleen rtmail. Gewone bezorging behoudt save():
    // een afwezigheidsantwoord legt ook de lus-rem in rtmailSchrijf vast.
    const bewaar = () => typeof save.sleutels === 'function' ? save.sleutels(['rtmail']) : save();
    // beperkt: naar de leidingsplek
    const beperkt = leiding.beperking(soort);
    if (beperkt) return leiding.leg({ naar, onderwerp, tekst, soort, beperkt });
    return bezorg({ van: SYSTEEM, naar, onderwerp, tekst, soort: soort || 'systeem', bron: 'systeem' }, bewaar);
  }

  const pub = m => {
    const veilig = veiligheid.publiek(m), stuk = veilig.inhoudGeblokkeerd;
    return ({
    id: m.id, van: m.van, naar: m.naar,
    onderwerp:stuk ? '[Geblokkeerd: integriteitscontrole mislukt]' : m.onderwerp,
    tekst:stuk ? 'De opgeslagen inhoud wijkt af van het cryptografische RTG-zegel. Open of beantwoord dit bericht niet; meld het bij de beheerder.' : m.tekst,
    soort: m.soort,
    bron: m.bron || (m.van === SYSTEEM ? 'systeem' : 'extern'),
    vertrouwd:stuk ? false : (m.vertrouwd != null ? !!m.vertrouwd : (m.van === SYSTEEM)),
    links:stuk ? { externeLinks:[], aantal:0, gevaarlijk:true } : (m.links || scanLinks(m.tekst)),
    bijlagen: [],
    draad: m.draad || m.id, antwoordOp: m.antwoordOp || null, viaAlias: m.viaAlias || null,
    workflow: Array.isArray(m.workflow) ? m.workflow.slice(-20) : [],
    at: m.at, gelezen: !!m.gelezen, veiligheid:veilig, ...(m.beperkt ? { beperkt: m.beperkt } : {})
  }); };

  /* Alleen voor een legitieme naverwerking binnen dezelfde bezorgketen, zoals
     het toevoegen van de uitkomst van de bijlagescanner. `bewaar` staat daar
     aan, zodat inhoud en nieuw zegel atomisch in dezelfde opslagronde landen. */
  const leiding = require('./rtmail-leiding')({ ruw, heeft: opslag.heeft, save, crypto, klokDatum, normAdres, zelfdeBus,
    zegel: veiligheid.zegel, scanLinks, pub: (m) => pub(m), kap, MAX });
  try { leiding.migreer(); } catch (e) { /* later */ }

  function herzegel(m, bewaar) { veiligheid.zegel(m); if (bewaar) save(); return m; }

  const { postvak, verzonden, wachtend, ongelezen, lees, zendingVan } = require("./rtmail-postvak")({ normAdres, store: opslag.kijk, zelfdeBus, pub, save });

  /* Een actie uit RTMAIL blijft aan het bronbericht vastzitten. Zo kan de
     werkstroom later aantonen waar een agenda-item of project vandaan kwam,
     zonder dat RTMAIL zelf geld of toegang aanraakt. */
  function workflow(adres, id, stap) {
    const a = normAdres(adres);
    const m = opslag.kijk().berichten.find(x => x.id === id && zelfdeBus(x.naar, a));
    if (!m) return { error: 'Dit bericht staat niet in dit postvak.' };
    const s = stap || {};
    if (!Array.isArray(m.workflow)) m.workflow = [];
    m.workflow.push({ id: crypto.randomBytes(4).toString('hex'),
      soort: kap(s.soort, 24) || 'actie', label: kap(s.label, 120) || 'Actie uitgevoerd',
      ref: kap(s.ref, 100) || null, at: klokDatum().toISOString() });
    if (m.workflow.length > 50) m.workflow = m.workflow.slice(-50);
    m.gelezen = true;
    save();
    return Object.assign(pub(m), { workflow: m.workflow.slice(-20) });
  }

  return { SYSTEEM, VERTROUWDE_BRONNEN, normAdres, scanLinks, stuur, stuurConcept, stuurEenmaal, mailing, systeemStuur, postvak, verzonden, wachtend, ongelezen, lees, zendingVan, workflow,
    publiek:pub, herzegel, controleerIntegriteit:veiligheid.controleer,
    zetNaBezorging, zetAdresOplosser, leiding,
    // de adreslaag doorgeven, zodat routes en tests er maar een bron voor hebben
    DOMEINEN: adresLaag.DOMEINEN, adresVoor: adresLaag.adresVoor, ontleed: adresLaag.ontleed,
    soortVoor: adresLaag.soortVoor, zelfdeBus };
};
