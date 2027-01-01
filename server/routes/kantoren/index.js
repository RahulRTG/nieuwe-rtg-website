/* Domein "kantoren": de afdelingskamers en de boardroom van RTG zelf.
   Alles achter de office-inlog (dezelfde als de backoffice); het schakelen
   van functies raakt het hele platform en hoort dus bij het kantoor. De
   ontwerpbureaus staan in ./bureaus, de boardroom-/geld-/paniek-/wereldregie in
   ./regie, de Salon-curatie in ./salon; hier de kamers zelf, de kluis-inzage, de
   kantine, het rampbeeld, het reisbureau, de doos-regie, de diensten en de
   interne chat. */
module.exports = (kern) => {
  const { app, officeAuth, afdelingen, sseToOffice, db, save, geldOverzicht, geldPasprijzen, geldInstellingen } = kern;
  const MIS = 'Er ging iets mis. Probeer het opnieuw.';
  /* Wie het deed komt uit de sessie en nooit uit het verzoek (als in ./stad.js). */
  const naam = req => require('../../opzet/envelop').wie(req) || 'kantoor (gedeelde code)';
  const stuur = (res, r) => r.error ? res.status(r.status).json({ error: r.error, code: r.code, tegoed: r.tegoed }) : res.json(r);
  const veilig = async (res, werk) => { try { stuur(res, await werk()); } catch (e) { console.error('[kantoren]', e); res.status(500).json({ error: MIS }); } };

  app.post('/api/office/kamers', officeAuth, (req, res) => veilig(res, () => afdelingen.kamers()));
  app.post('/api/office/kamer', officeAuth, (req, res) => veilig(res, () => afdelingen.kamer(String(req.body.id || ''))));
  app.post('/api/office/kamer/taak', officeAuth, (req, res) => veilig(res, () => afdelingen.taakMaak(String(req.body.id || ''), req.body.tekst)));
  app.post('/api/office/kamer/taak-zet', officeAuth, (req, res) => veilig(res, () => afdelingen.taakZet(String(req.body.id || ''), String(req.body.taakId || ''), req.body.af)));
  // Rahul denkt mee in deze kamer: adviserend, uit de echte cijfers van de kamer
  app.post('/api/office/kamer/ai', officeAuth, async (req, res) => {
    try { const r = await afdelingen.kamerAdvies(String(req.body.id || ''), req.body.q); r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r); }
    catch (e) { console.error('[kantoren]', e); res.status(500).json({ error: 'Rahul kon nu even niet meedenken.' }); }
  });

  /* De identiteitskluis-inzage: kamers met naamInzage (en de boardroom)
     vragen de echte naam bij een codenaam op; elke opvraging komt in het
     auditlog, ook zonder treffer. */
  /* WIE KIJKT ER? Uit de sessie, niet uit de body. Hier ging `req.body.naam`
     ongecontroleerd het auditspoor in, dus je schreef de naam van een ander
     onder je eigen inzage in de identiteitskluis -- het zwaarste dat de
     backoffice kan: de echte naam achter een codenaam. Een auditspoor dat je
     zelf kunt invullen is geen auditspoor.

     Kwam iemand via zijn eigen RTG-account binnen, dan is er een echte
     identiteit (req.boardroomKey ontstaat pas achter boardroomAuth, maar de
     sessie draagt de lidKey al). Anders is het de gedeelde code, en dan zeggen
     we dat -- precies wat routes/office/werk.js met wieKijkt() al deed. */
  app.post('/api/office/inzage', officeAuth, async (req, res) => {
    const wie = kern.boardroomWie(req) || 'backoffice (gedeelde code)';
    try { stuur(res, await afdelingen.naamInzage(String(req.body.kamer || ''), req.body.codenaam, wie,
      kern.zwaarRecht, { authority: req.officeAuthority })); }
    catch (e) { console.error('[kantoren]', e); res.status(500).json({ error: MIS }); }
  });
  // de kantine: de kaart van vandaag lezen en zetten
  app.post('/api/office/kantine/menu', officeAuth, (req, res) => veilig(res, () => afdelingen.kantineMenu()));
  app.post('/api/office/kantine/menu-zet', officeAuth, (req, res) => veilig(res, () => afdelingen.kantineMenuZet(req.body.items, req.body.naam)));

  // het gezamenlijke rampbeeld: de boardroom ziet alle korpsen, zorg en defensie
  app.post('/api/office/rampbeeld', officeAuth, (req, res) => veilig(res, () => kern.rampbeeld.beeld(null)));
  app.post('/api/office/rampbeeld/schaal', officeAuth, (req, res) => veilig(res, () => kern.rampbeeld.schaal(String(req.body.niveau || ''), naam(req))));
  app.post('/api/office/rampbeeld/evaluatie', officeAuth, (req, res) => veilig(res, () => kern.rampbeeld.evaluatie(null)));
  app.post('/api/office/rampbeeld/ai', officeAuth, async (req, res) => {
    try { const r = await kern.rampbeeld.coordinatorAi(null, req.body.q, req.body.opdracht); r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r); }
    catch (e) { console.error('[rampbeeld]', e); res.status(500).json({ error: MIS }); }
  });

  // het reisbureau (aanvragen, het besluit, en de klaargezette reizen): ./reisbureau.js
  require('./reisbureau')({ app, officeAuth, veilig, stuur, afdelingen, kern });
  require('./reisketen')(kern);

  /* Het vraagbeeld van de Mall: waar wordt naar gezocht en niets gevonden. Per
     WOORD geteld en nooit per persoon, en pas zichtbaar boven een drempel; zie
     de kop van kern/mall/vraagbeeld.js. Dit is de invoer voor de Kansenlaag van
     het stadsweefsel: een tekort hier is daar een ondernemerskans. */
  app.post('/api/office/mall/kansen', officeAuth, (req, res) => veilig(res, () => kern.mall.mallVraagbeeld.kansen(req.body && req.body.plek)));

  /* RTG-collecties: samengesteld aanbod dat OVER de zaken heen gaat ("Een dag
     op Ibiza"). Alleen het kantoor mag dat; een zaak bundelt haar eigen aanbod.
     Zie de kop van kern/mall/collecties.js. */
  app.post('/api/office/mall/collecties', officeAuth, (req, res) => veilig(res, () => kern.mall.mallCollecties.vanZaak('rtg')));
  app.post('/api/office/mall/collectie/zet', officeAuth, (req, res) => veilig(res, () => kern.mall.mallCollecties.zet('rtg', 'Rahul Travel Group', req.body || {})));
  app.post('/api/office/mall/collectie/weg', officeAuth, (req, res) => veilig(res, () => kern.mall.mallCollecties.verwijder('rtg', (req.body || {}).id)));

  /* De doos-regie: beheer op afstand van de Zaakdoos-vloot. Het kantoor zet
     de doelversie en per doos een netwerkrol; de doos haalt beide zelf op
     bij zijn eigen melding (de cloud duwt nooit iets naar binnen). */
  app.post('/api/office/doos/regie', officeAuth, (req, res) => veilig(res, () => afdelingen.doosRegie()));
  app.post('/api/office/doos/update-zet', officeAuth, (req, res) => veilig(res, () => afdelingen.doosUpdateZet(req.body.versie, req.body.notities, naam(req))));
  app.post('/api/office/doos/netwerk-zet', officeAuth, (req, res) => veilig(res, () => afdelingen.doosNetwerkZet(String(req.body.doos || ''), req.body.instellingen || {}, naam(req))));

  // aanmelden: vanuit de kantoor-app of de RTG Kantoor PDA (ook thuis)
  app.post('/api/office/dienst/in', officeAuth, (req, res) => veilig(res, () => afdelingen.dienstIn(req.body.naam, String(req.body.kamer || ''), String(req.body.waar || ''))));
  app.post('/api/office/dienst/uit', officeAuth, (req, res) => veilig(res, () => afdelingen.dienstUit(String(req.body.id || ''))));
  app.post('/api/office/dienst', officeAuth, (req, res) => veilig(res, () => afdelingen.dienstNu()));
  // platformbrede statistieken, interne chat met snaps, en onboarding per kamer
  app.post('/api/office/stats', officeAuth, (req, res) => veilig(res, () => afdelingen.platformStats()));
  app.post('/api/office/kachat', officeAuth, (req, res) => veilig(res, () => afdelingen.chatLijst(String(req.body.kamer || ''))));
  app.post('/api/office/kachat/stuur', officeAuth, (req, res) => veilig(res, () => afdelingen.chatStuur(String(req.body.kamer || ''), req.body.naam, req.body.tekst, req.body.foto)));
  app.post('/api/office/onboarding', officeAuth, (req, res) => veilig(res, () => afdelingen.onboarding(String(req.body.kamer || ''))));

  // de vier ontwerpbureaus + de Ideeenkamer, en de platformbrede regie
  /* DE ZWARE POORT voor het hele kantoor (kern/zwaarbewijs.js), één keer
     gebouwd. Twee delen gebruiken hem -- ./regie.js voor boardroom-toegang en
     ./bank-bevoegd.js voor de terugstortstand -- en twee eigen exemplaren zouden
     twee bindingen betekenen die er hetzelfde uitzien.

     `boardroomUser` mag zo kort zijn omdat de boardroom-poort het zware werk al
     deed: een anonieme kantoorcode komt daar niet doorheen, dus `boardroomKey`
     draagt hier altijd een account. */
  const zwaar = kern.zwaarbewijs;
  const boardroomUser = zwaar.boardroomUser;

  /* Deze ctx wordt met de HAND samengesteld: een bewaker die er niet in staat
     komt als `undefined` aan en verdwijnt dan ZONDER EEN WOORD -- tien zware
     bankroutes stonden zo even onbewaakt (HANDLERWACHT.json ving het). Een
     bewaker erbij hoort ook in GRENZEN.json bij "kantoren". */
  /* De tweede handtekening: EEN exemplaar, want twee zouden elkaars openstaande
     aanvragen niet zien. Zie kern/kantoor/tweedehandtekening.js. */
  const tweedeHand = require('../../kern/kantoor/tweedehandtekening')({ db, save, bewerkCollectie: require('../../db').bewerkCollectie });

  const ctx = { app, officeAuth, kluisAuth: kern.kluisAuth, boardroomAuth: kern.boardroomAuth, boardroomLijst: kern.boardroomLijst, keyVanCodenaam: kern.keyVanCodenaam, veilig, stuur, afdelingen, sseToOffice, db, save, kern, zwaar, boardroomUser, tweedeHand, geldOverzicht, geldPasprijzen, geldInstellingen };
  require('./bureaus')(ctx);
  require('./regie')(ctx);
  const { posts: salonPosts } = require('./salon')(ctx);
  require('./moderatie')(ctx, { salonPosts });
  require('./bank')(ctx);
  require('./stad')(ctx);
  require('./weefsel')(ctx);
  require('./weefsel2')(ctx);
  require('./weefsel3')(ctx);
  require('./techniek')(ctx);
  require('./betaalproviders')(ctx);
  require('./zelfzorg')(ctx);
  require('./magnaat-leren')(ctx);
  require('./reizen')(ctx);       // de reisbalie: het aanbod en de aanvragen
  require('./reisteruggave')(ctx); require('./assets')(ctx); require('./factuurcorrectie')(ctx); require('./rtgfactuur')(ctx);
  require('./rahul')(ctx);        // Rahul op het kantoor: alleen tonen (besluit C2)
  require('./vrijgave')(ctx);     // de schakelkast van de vrijgavepoort (kern/vrijgave)
  require('./connect')(ctx);      // partnerafrekeningen over Stripe Connect (betaal/connect)
};
