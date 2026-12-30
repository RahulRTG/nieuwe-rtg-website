/* Routes "aanmeldgesprek": Rahuls gesprek in plaats van het aanmeldformulier.
   Bewust VOOR de inlog (wie zich aanmeldt, heeft nog geen account), daarom
   met een eigen, strak slot per IP: het gesprek is goedkoop, maar niet gratis
   te bestoken. Het gesprek levert aan het eind de velden voor de ene echte
   registratieroute (/api/auth/register); registreren zelf blijft daar.

   Rahul spreekt in de TAAL VAN HET TOESTEL: de motor denkt in het Nederlands
   (een bron, testbaar), en hier vertalen we zijn antwoord naar de taal die de
   app meestuurt. Lukt die taal niet, dan Engels als terugval, en anders het
   Nederlandse origineel (nooit een kapot scherm). Het begrijpen van niet-
   Nederlandse invoer blijft aan de motor zelf. */
const vertaler = require('../translate');
const { NL2EN } = require('../translate/woordenboek');

const { legInlogVast } = require('../kern/identiteit/inlogherkomst');
const { eenTel } = require('../db/terugdraaien');   // een verzoek telt een keer, ook als de server het zelf opnieuw begint

module.exports = (kern) => {
  const { app, intakeStart, intakeZeg, accounts, stateFor, tweefactor, logInlog } = kern;
  /* Zonder inlogpoort kan dit gesprek de tweede factor niet vragen, en dan zou
     het stil terugvallen op een sessie op alleen de sleutelwoorden. Liever niet
     starten dan zo openstaan (zelfde regel als ./techniek/inlog.js). */
  if (!tweefactor || typeof tweefactor.inlogPoort !== 'function') {
    throw new Error('aanmeldgesprek: zonder tweefactor.inlogPoort kan dit gesprek de tweede factor niet vragen');
  }
  // en zonder inlogspoor zou een gok op de sleutelwoorden nergens te zien zijn (N24)
  if (typeof logInlog !== 'function') throw new Error('aanmeldgesprek: zonder logInlog laat deze inlog geen spoor na');

  // klein slot per IP: hooguit 40 berichten per minuut (een mens haalt dat niet)
  const tempo = new Map();
  const teSnel = ip => eenTel(tempo, ip, () => {
    const nu = Date.now();
    const t = tempo.get(ip) || { n: 0, tot: nu + 60000 };
    if (nu > t.tot) { t.n = 0; t.tot = nu + 60000; }
    t.n++;
    tempo.set(ip, t);
    if (tempo.size > 5000) tempo.clear(); // vangnet tegen geheugengroei
    return t.n > 40;
  });

  /* Rahuls zin naar het Engels, met de zorg die de poort verdient: eerst de
     hele tekst exact in het woordenboek (de vaste ballotage- en entreezinnen
     staan daar verzorgd in), anders per zin -- zo blijft in een
     gepersonaliseerde regel ('Aangenaam, Edward. Je e-mailadres?') het vaste
     deel woordenboek-Engels en gaat alleen het naamdeel door de vertaler. */
  async function naarEngels(tekst) {
    if (NL2EN[tekst]) return NL2EN[tekst];
    const delen = String(tekst).split(/(?<=[.!?])\s+/);
    if (delen.length > 1 && delen.some(z => NL2EN[z])) {
      const uit = [];
      for (const z of delen) uit.push(NL2EN[z] || (await vertaler.translate(z, 'en', 'nl')).text);
      return uit.join(' ');
    }
    return (await vertaler.translate(tekst, 'en', 'nl')).text;
  }

  // Rahuls Nederlandse zin naar de toesteltaal; anders Engels, anders NL.
  async function naarTaal(tekst, lang) {
    if (!tekst || !lang || lang === 'nl') return tekst;
    try {
      const en = await naarEngels(tekst);
      if (lang === 'en') return en;
      const loc = await vertaler.translate(tekst, lang, 'nl');
      return loc.translated ? loc.text : en; // toesteltaal, anders Engels
    } catch (e) { return tekst; }
  }

  app.post('/api/aanmeld/start', async (req, res) => {
    if (teSnel(req.ip)) return res.status(429).json({ error: 'Rustig aan; probeer het over een minuut opnieuw.' });
    const r = intakeStart();
    r.tekst = await naarTaal(r.tekst, (req.body || {}).lang);
    res.json(r);
  });

  app.post('/api/aanmeld/zeg', async (req, res) => {
    if (teSnel(req.ip)) return res.status(429).json({ error: 'Rustig aan; probeer het over een minuut opnieuw.' });
    const lang = (req.body || {}).lang;
    /* HET INLOGSPOOR (N24 van de V1-audit). Elke poging met sleutelwoorden staat
       erin, zoals bij /api/auth/login: het account-id (niets bij een onbekende naam),
       het adres en de tijd. Nooit een woord, nooit de ingetikte naam. De opening
       krijgt een eigen regel ('sleutelwoorden-opening', altijd niet gelukt), en die
       zegt niet of ze klopte; de afloop staat in de regel erna. Een opening zonder
       vervolg is iemand die ophing. Waarom elke opening schrijft en niet alleen een
       foute: ../kern/sleutelwoorden-uitdaging.js, bij swZeg. */
    const spoor = (ok, wie, deel) => logInlog(deel === 'opening' ? 'sleutelwoorden-opening' : 'sleutelwoorden', ok, wie, req);
    const r = await intakeZeg(String((req.body || {}).id || ''), (req.body || {}).tekst, (deel, lid) => spoor(false, lid, deel));
    if (r.error) return res.status(r.status || 400).json({ error: await naarTaal(r.error, lang) });
    // de sleutelwoorden-inlog is server-side geverifieerd; hier munten we de
    // echte sessie (dezelfde token als /api/auth/login zou geven). Het
    // wachtwoord-pad blijft bij de client, die roept /auth/login zelf aan.
    if (r.inlog && accounts && stateFor) {
      const user = accounts.getUserById(r.inlog.userId);
      if (!user) {
        spoor(false, r.inlog.userId);
        return res.status(401).json({ error: await naarTaal('Inloggen lukte net niet; probeer het opnieuw.', lang) });
      }
      /* DEZELFDE POORTEN ALS /api/auth/login (N3 van de V1-audit). Hier werd na
         de sleutelwoorden meteen een sessie van dertig dagen gemunt, zonder
         tweede factor en zonder te kijken of het account nog actief is. Met de
         sleutelwoorden van de eigenaar kwam je zo langs zijn authenticator, en
         met dat token op de techniekpagina waar N1 de tweede factor juist eist.

         Uit dienst gemeld door de organisatie (SCIM) is dicht, met de tekst van
         ./auth/inlog.js. De pas-app-controle van die route hoort hier niet: dit
         verzoek draagt geen pasApp, en zonder pasApp laat pasAppOk elke pas door.
         Hij houdt een lid in de app van zijn eigen pas en is geen slot. */
      if (!accounts.isActief(user)) {
        spoor(false, user.id);
        return res.status(403).json({ error: await naarTaal('Dit account is door uw organisatie op non-actief gezet. Neem contact op met uw beheerder.', lang) });
      }
      /* Staat de tweede factor aan, dan komt hier het antwoord van de inlogpoort
         en geen token: een kort bewijs (doel `inlog2`) dat /api/auth/tweede met
         een code omruilt, met de gedeelde rem op die code
         (../kern/identiteit/tweedestap-rem.js). Geen eigen codestap in dit
         gesprek: elke deur die codes toetst is een plek om die rem te vergeten.
         De uitleg van de poort zegt "uw wachtwoord klopt", en hier waren het
         sleutelwoorden; die zin vervangen we, de rest blijft van de poort.

         KANTTEKENING (herkeuring N3, bewust niet gerepareerd). Na de code legt
         /api/auth/tweede deze inlog vast als 'wachtwoord+totp' (of
         'wachtwoord+herstelcode'), bron 'auth/tweede': het bewijs zegt niet met
         welke eerste factor het verdiend is. De vertrouwensstand klopt
         (tweefactor, kennis+bezit), maar het sessiescherm zegt "wachtwoord en
         authenticator" terwijl er geen wachtwoord is gebruikt -- wat het MIJN
         RTG-blok hieronder voor het pad zonder tweede factor juist voorkomt.
         De eerste factor in het bewijs laten meereizen is een nieuw veld en een
         besluit van de eigenaar. Toets 8 van test/aanmeldgesprek-tweede.test.js
         zakt zodra deze alinea niet meer klopt. */
      const tweedeStap = tweefactor.inlogPoort(user);
      if (tweedeStap) {
        spoor(true, user.id);
        const zin = await naarTaal('Je sleutelwoorden kloppen. Typ nu de code uit je authenticator, of een van je herstelcodes.', lang);
        return res.json({ ...tweedeStap, tekst: zin, uitleg: zin });
      }
      spoor(true, user.id);
      const token = accounts.issueToken(user.id);
      const sess = { tier: user.tier, key: 'user-' + user.id, account: user };
      /* MIJN RTG blok 1. Dit pad logt in met SLEUTELWOORDEN (zie de sw-stappen in
         kern/aanmeldgesprek-inlog.js) en niet met een wachtwoord. Die twee als
         hetzelfde opschrijven zou het sessiescherm laten zeggen dat iemand een
         wachtwoord gebruikte terwijl dat niet zo is -- en juist bij een melding
         "dit was ik niet" is dat het eerste wat een mens narekent. */
      legInlogVast({ sessieregister: kern.sessieregister, accounts, token, lidKey: sess.key,
        type: 'sleutelwoorden', assurance: 'kennis', methode: 'gemeten', bron: 'aanmeldgesprek' });
      return res.json({ tekst: await naarTaal(r.tekst, lang), ingelogd: true, token, state: stateFor(sess, lang) });
    }
    r.tekst = await naarTaal(r.tekst, lang);
    res.json(r);
  });
};
