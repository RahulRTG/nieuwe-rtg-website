/* Beveiligingsmeldingen ("inbraakdetectie") voor het technische Backoffice-bord.

   Vangt de hoog-signaal-gebeurtenissen op die op "we worden aangevallen" wijzen
   en zet ze op het beveiligde bord van de eigenaar:
   - brute force: te veel mislukte inlogpogingen (de rate-limit sloeg aan);
   - iemand die aan de eigenaar-deur morrelt: mislukte login op de technische
     pagina, of een geldig account dat toegang tot de technische pagina probeert
     zonder recht (mogelijke rechten-escalatie);
   - massale noodschakelingen (bijv. "alles uit") en andere verdachte patronen.

   Meldingen worden samengevoegd (dezelfde soort + bron binnen twee minuten telt
   op i.p.v. een nieuwe regel), begrensd bewaard als audit-spoor, en bij ernst
   'kritiek' krijgt de eigenaar meteen een melding (push + e-mail), met een
   ingebouwde rem zodat één aanval geen honderd meldingen stuurt.

   Automatische noodrem: houdt een aanval aan (brute force vanaf meerdere
   bronnen binnen tien minuten), dan laat het systeem zelf de zekeringen
   springen: eerst de registratie (geen nieuwe accounts meer), en bij een nog
   bredere aanval de onderhoudsstand (de hele app op slot, alleen de eigenaar
   komt er nog in). Alleen de eigenaar doet de zekeringen er weer in, op de
   technische pagina; daar kan hij de noodrem ook aan- of uitzetten.

   Zuiver en testbaar: alle afhankelijkheden komen via ctx binnen. */
const crypto = require('crypto');
const { standaardZekeringen } = require('./techniek');
const { aanHetEind } = require('./db/blijvend');
const { zetVolgend } = require('./db/terugdraaien');

const ERNST = { info: 0, waarschuwing: 1, kritiek: 2 };
const MAX = 200;                 // audit-staart: hoeveel regels we bewaren
const SAMENVOEG_MS = 2 * 60000;  // zelfde soort+bron hierbinnen -> tellen
const ESCALATIE_MS = 5 * 60000;  // niet vaker dan 1x per 5 min per soort escaleren

module.exports = (ctx) => {
  const { db, save, notifyOwner } = ctx;
  /* Trede 1 van de noodrem-ladder. De Wacht bestaat nog niet als dit object
     gebouwd wordt (die krijgt juist ONS mee); daarom een zetter, gezet in
     opzet/diensten2.js zodra hij er is. Zonder haak vallen trede 2 en 3 niet
     weg -- er is dan alleen geen per-bron-quarantaine. */
  let isoleerBron = null;
  const laatstGemeld = new Map(); // sleutel -> ts van laatste escalatie (in geheugen)

  function lijst() {
    if (!db.data.techniek) db.data.techniek = {};
    if (!Array.isArray(db.data.techniek.beveiliging)) db.data.techniek.beveiliging = [];
    return db.data.techniek.beveiliging;
  }
  // Kijken legt niets klaar in het gedeelde geheugen (pg/verzoekbasis.js); alleen wie iets meldt, maakt de lijst.
  const kijk = () => { const l = (db.data.techniek || {}).beveiliging; return Array.isArray(l) ? l : []; };
  /* Eigen sleutels alleen: 'constructor' of 'toString' komen anders via het
     prototype binnen als ernst, en dan geeft score() een functie terug. */
  const geldig = e => Object.prototype.hasOwnProperty.call(ERNST, e);
  const score = e => geldig(e) ? ERNST[e] : 0;
  function zekeringen() {
    if (!db.data.techniek) db.data.techniek = {};
    if (!db.data.techniek.zekeringen) db.data.techniek.zekeringen = standaardZekeringen();
    return db.data.techniek.zekeringen;
  }
  // de noodrem staat standaard AAN; de eigenaar kan hem uitzetten
  function autoStaat() {
    if (!db.data.techniek) db.data.techniek = {};
    if (!db.data.techniek.autoReactie) db.data.techniek.autoReactie = { aan: true };
    return db.data.techniek.autoReactie;
  }
  // lezen of hij aanstaat legt de schakelaar niet vast: zonder rij geldt de standaard
  const autoAan = () => { const a = (db.data.techniek || {}).autoReactie; return a ? a.aan : true; };
  require('./kern/command/sensorstilte').koppelNoodrem(autoAan);
  function zetAuto(aan) { autoStaat().aan = !!aan; save(); return autoStaat().aan; }

  /* Meld een gebeurtenis. ernst: 'info' | 'waarschuwing' | 'kritiek'.
     meta.bron identificeert de bron (bijv. IP of bucket) voor het samenvoegen.
     De meeste meldingen horen bij een weigering (een foute code, een geweigerde deur), en
     blijven ook dan staan, met wat de noodrem erop doet: ./db/blijvend.js. */
  function meld(...melding) { return aanHetEind(() => legVast(...melding)); }
  function legVast(type, ernst, tekst, meta) {
    ernst = geldig(ernst) ? ernst : 'waarschuwing';
    const arr = lijst();
    const nu = Date.now();
    const bron = (meta && meta.bron) || '';
    const sleutel = type + '|' + bron;
    const kop = arr[0];
    if (kop && kop.sleutel === sleutel && !kop.afgehandeld && (nu - kop.atMs) < SAMENVOEG_MS) {
      kop.aantal = (kop.aantal || 1) + 1;
      kop.atMs = nu; kop.at = new Date(nu).toISOString();
      kop.tekst = tekst;
      if (score(ernst) > score(kop.ernst)) kop.ernst = ernst;
    } else {
      arr.unshift({ id: crypto.randomBytes(4).toString('hex'), sleutel, type, ernst,
        tekst, meta: meta || {}, aantal: 1, afgehandeld: false, at: new Date(nu).toISOString(), atMs: nu });
      if (arr.length > MAX) arr.length = MAX;
    }
    /* Een melding die niet kan worden bewaard, is een verloren melding en geen
       stille: kern/command/sensorstilte.js telt hem, en pas een volgende
       geslaagde bewaring bewijst dat het journaal terug is. */
    /* En een opslag die faalt, houdt de eigenaar en de noodrem niet tegen:
       geen van beide heeft de schijf nodig, en een volle schijf tijdens een
       aanval is precies het moment waarop ze er moeten zijn (WEERBAARHEID.md
       par. 9b: automatische inperking wacht niet). De fout gaat daarna alsnog
       naar de aanroeper. */
    const stilte = require('./kern/command/sensorstilte');
    let bewaarFout = null;
    try { save(); } catch (e) { stilte.verloren('beveiligingsjournaal'); bewaarFout = e; }
    if (!bewaarFout) stilte.aangekomen('beveiligingsjournaal');
    try {
      if (ernst === 'kritiek') escaleer(sleutel, tekst);
      if (type === 'brute-force') noodrem();
    } finally { if (bewaarFout) throw bewaarFout; }   // eslint-disable-line no-unsafe-finally
    return arr[0];
  }

  /* De automatische noodrem-ladder staat in ./beveiliging-noodrem.js -- zie de
     kop daar voor de naad en voor wat elke trede doet. isoleerBron wordt LAAT
     gebonden (opzet/diensten2.js hangt hem er pas in), dus hij gaat als een
     functie mee die hem elke keer opnieuw opzoekt. */
  const { noodrem } = require('./beveiliging-noodrem')({
    lijst, zekeringen, autoStaat, save, meld, isoleer: (b, r) => isoleerBron && isoleerBron(b, r) });

  /* Bij een kritieke gebeurtenis de eigenaar waarschuwen, met een rem per soort. De rem telt pas als het alarm
     ook is vastgelegd: anders houdt een melding die nooit wegging de volgende tegen. */
  function escaleer(sleutel, tekst) {
    const nu = Date.now();
    if ((nu - (laatstGemeld.get(sleutel) || 0)) < ESCALATIE_MS) return;
    zetVolgend(laatstGemeld, sleutel, nu);
    if (typeof notifyOwner === 'function') {
      try { notifyOwner({ title: 'Beveiligingsalarm', body: tekst }); } catch (e) {}
    }
  }

  // Overzicht voor het bord: open (onafgehandelde) meldingen, tellers per ernst.
  function samenvatting(limiet = 40) {
    const arr = kijk();
    const open = arr.filter(m => !m.afgehandeld);
    return {
      open: open.length,
      kritiek: open.filter(m => m.ernst === 'kritiek').length,
      waarschuwing: open.filter(m => m.ernst === 'waarschuwing').length,
      autoReactie: autoAan(),
      recent: arr.slice(0, limiet).map(m => ({ id: m.id, type: m.type, ernst: m.ernst,
        tekst: m.tekst, aantal: m.aantal, at: m.at, afgehandeld: m.afgehandeld }))
    };
  }

  // Aantal open kritieke meldingen (voor het actiecentrum van de Backoffice).
  function openKritiek() { return kijk().filter(m => !m.afgehandeld && m.ernst === 'kritiek').length; }
  function openTotaal() { return kijk().filter(m => !m.afgehandeld).length; }

  // De eigenaar handelt een melding af (of alles ineens).
  function handelAf(id) {
    const arr = kijk();
    let n = 0;
    for (const m of arr) if ((!id || m.id === id) && !m.afgehandeld) { m.afgehandeld = true; m.afgehandeldAt = new Date().toISOString(); n++; }
    if (n) save();
    return n;
  }

  return { meld, samenvatting, handelAf, openKritiek, openTotaal, zetAuto, autoAan, zetIsoleer: (fn) => { isoleerBron = fn; } };
};
