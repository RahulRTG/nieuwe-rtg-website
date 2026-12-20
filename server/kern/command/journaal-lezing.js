'use strict';
/* Alleen projecties van het authoritative journaal. Deze laag kan niet
   toevoegen, wissen of opslaan; de schrijver levert de actuele lijst. */

/* Het merk waaronder een onveranderlijke auditprojectie haar afleiding per
   rij aanbiedt (server/db/audit-projectie.js). Via Symbol.for en niet via een
   require: de kern hoort de opslaglaag niet te kennen, alleen dit ene woord.

   Zo'n woord kan iedere code in het proces ook gebruiken: een functie onder
   dit merk aan een gewone lijst hangen, of aan Array.prototype. Het telt
   daarom alleen als de lijst het ZELF beantwoordt en het niet als eigenschap
   draagt. Zo antwoordt de projectie (uit haar leesval, terwijl `in` nee
   zegt), en zo kan een aangehangen functie het niet: die maakt `in` waar.
   Een journaal in gewoon geheugen houdt daarmee zijn volle controle, ook als
   iemand het met een functie die "alles klopt" antwoordt wil stilzetten. */
const AFGELEID = Symbol.for('rtg.audit.afgeleid');
const LOS = 'de verwijzing naar de vorige regel klopt niet';
const GEWIJZIGD = 'de regel is gewijzigd na het noteren';
/* Voorrekenen in stappen: zoveel pagina's (van 128 regels) per beurt van de
   lus, en hoogstens zoveel beurten. Een vol venster van 5000 regels is 40
   pagina's, dus tien beurten; de rest is ruimte voor wat er intussen bij komt.
   Vier pagina's is 512 regels narekenen: een paar milliseconden per beurt. */
const STAP = 4, BEURTEN = 24;
/* Per beurt een Immediate van Node, dat zijn velden met een gewone
   toewijzing zet: een haak ERBIJ daarop kan het voorrekenen ophouden. Het
   oordeel komt uit controleer() (zie rekenVoor). */
const adem = () => new Promise(r => setImmediate(r));

module.exports = (lijst, NIVEAUS, hash) => {
  function overObject(type, id) {
    const t = String(type), i = String(id);
    return lijst().filter(r => r.objectType === t && r.objectId === i);
  }

  /* DE NIEUWSTE EERST, EN NIET VERDER TERUG DAN GEVRAAGD. Hier stond
     lijst().slice().reverse(): het hele venster kopieren om er vijftig regels
     van te tonen. Op het API-spoor in SQLite-rijopslag is dat 5000 rijen door
     de leesprojectie, 39 pagina's uitpakken, bij iedere vraag (291 ms in de
     storm van 16 december 2026, naast de ketencontrole in hetzelfde verzoek).
     De uitkomst is dezelfde rij voor rij; alleen een regel die NA de gevraagde
     n komt, wordt niet meer gelezen. Een aantal dat geen positief getal is,
     volgt de oude weg: alles verzamelen en dan slice(0, n). */
  function recent(n, filter) {
    const rij = lijst(), f = filter || {}, max = n || 50;
    const grens = typeof max === 'number' && max > 0 ? Math.trunc(max) : null;
    // Zonder push: een index-setter op Array.prototype krijgt geen regel.
    const uit = { __proto__: null, length: 0 };
    for (let i = rij.length - 1; i >= 0 && (grens === null || uit.length < grens); i--) {
      const r = rij[i];
      if (f.actor && r.actor !== f.actor) continue;
      if (f.actie && !r.actie.includes(f.actie)) continue;
      if (f.niveau && r.niveau !== f.niveau) continue;
      uit[uit.length++] = r;
    }
    return grens === null ? Array.from(uit).slice(0, max) : Array.from(uit);
  }

  /* Reconstrueer de tijdlijn uit vastgelegde voor/na-toestanden. Er wordt
     geen historische toestand uit de huidige state afgeleid. */
  function herbeleef(van, tot, opties) {
    const v = String(van || ''), t = String(tot || '￿');
    const alles = lijst().filter(r => r.at >= v && r.at <= t);
    const gefilterd = opties && opties.objectType
      ? alles.filter(r => r.objectType === opties.objectType && (!opties.objectId || r.objectId === String(opties.objectId)))
      : alles;
    return {
      van: v, tot: t, stappen: gefilterd.length,
      actoren: [...new Set(gefilterd.map(r => r.actor))],
      automatisch: gefilterd.filter(r => r.niveau === NIVEAUS.auto).length,
      mislukt: gefilterd.filter(r => r.uitslag !== 'gedaan').length,
      lijn: gefilterd.map(r => ({ at: r.at, actor: r.actor, actie: r.actie, niveau: r.niveau,
        object: r.objectType ? r.objectType + ' ' + r.objectId : null,
        reden: r.reden, uitslag: r.uitslag, voor: r.voor, na: r.na, zegel: r.zegel }))
    };
  }

  /* DE KETEN NALOPEN. Geeft de eerste breuk terug, of null als hij heel is.
     Let op wat dit WEL en NIET bewijst: het bewijst dat de regels in het
     geheugen onderling kloppen. Het bewijst niet dat er niets vóór het venster
     is verdwenen -- daarvoor is `aantal` er, en die telt onafhankelijk.

     EEN REGEL DIE NIET KAN VERANDEREN, REKENEN WE EEN KEER NA. De controle is
     per regel een vaste functie van zijn inhoud: klopt zijn zegel, en naar wie
     verwijst hij. Staat het journaal in een onveranderlijke auditprojectie
     (SQLite-rijopslag), dan onthoudt die de uitkomst naast de tekst waar hij
     uit komt; een toevoeging, wissing of vervanging levert andere pagina's op
     en wordt dus nagerekend. Wat hier ELKE keer opnieuw gebeurt, is de keten
     zelf: iedere verwijzing van het hele venster tegen de zegel ervoor, in
     dezelfde volgorde als altijd.

     WAAR DAT OP LEUNT, EN WAT HET NIET MEER ZELF ZIET. De oude controle las de
     rijen die de lezer krijgt; deze rekent uit de tekst van de pagina. Dat is
     hetzelfde zolang de projectie twee dingen waarmaakt: een pagina verandert
     niet, en een uitgedeelde rij komt uit de tekst van haar eigen pagina
     (db/audit-projectie.js, invariant 1 en 2). De tweede was eerst NIET waar
     en is daar hersteld; test/sqlite-audit-rijen.test.js legt deze controle
     daarom na iedere soort bewerking naast de oude, over de lijst van de lezer
     zelf. Het geheugen hangt aan de functie `vat` van dit ene journaal, en
     die gaat alleen naar de afleiding: een ander kan het niet rechtstreeks
     vullen. Kan hij `vat` toch onderscheppen (een nagemaakte bundel in de
     auditmotor die als lijst antwoordt), dan kan hij het onthouden oordeel
     lezen maar niet bijstellen: hij krijgt een kopie van bevroren uitkomsten.

     WAT DE ONTHOUDEN CONTROLE NIET ZIET. `hash` is bij het maken van het
     journaal gebonden en is crypto.hash in een keer (geen hashobject met
     Node-prototypen). Hangt er iets bij aan een ingebouwd prototype voor het
     eerste narekenen, dan rekent de projectie niet en loopt controleer() de
     oude weg; komt het er tijdens dat narekenen bij, dan onthoudt zij die
     pagina niet (ongemoeid() in db/audit-vorm.js). Een sleutel of schakel
     erbij onder een bewaakt prototype kan zo het oordeel van die ene aanroep
     raken; onthouden wordt het dan niet. Wie een BESTAANDE ingebouwde functie
     of eigenschap vervangt (ook crypto.hash voor het maken), valt erbuiten:
     zie WAAR DE GRENS LIGT in db/audit-projectie.js.

     Een journaal in gewoon geheugen (het besluitjournaal, een zaakjournaal,
     PostgreSQL) heeft dat merk niet en wordt regel voor regel nagerekend zoals
     voorheen: daar kan een regel WEL onder ons vandaan veranderen, en precies
     dat moet deze controle blijven zien. */
  const afleiding = rij => (AFGELEID in rij ? undefined : rij[AFGELEID]);
  function schakel(r) {
    const { zegel, ...zonder } = r;
    return { vorig: zonder.vorig, zegel, zonder };
  }
  function vat(r) {
    if (r == null) return null;
    const s = schakel(r);
    return { vorig: s.vorig, zegel: s.zegel, klopt: hash(s.zonder) === s.zegel };
  }
  function vooraf(rij) {
    const leid = afleiding(rij);
    if (typeof leid !== 'function') return null;
    const vast = leid(vat);
    // Een lege rij laat de oude weg struikelen waar hij altijd struikelde.
    return vast && !vast.includes(null) ? vast : null;
  }
  function controleer() {
    const rij = lijst(), n = rij.length, vast = vooraf(rij);
    let vorig = n ? (vast ? vast[0] : rij[0]).vorig : null;
    for (let i = 0; i < n; i++) {
      const s = vast ? vast[i] : schakel(rij[i]);
      const breuk = s.vorig !== vorig ? LOS
        : (vast ? s.klopt : hash(s.zonder) === s.zegel) ? null : GEWIJZIGD;
      if (breuk) return { heel: false, bij: rij[i].id, waarom: breuk };
      vorig = s.zegel;
    }
    return { heel: true, regels: n };
  }
  /* HET KOUDE VENSTER IN STAPPEN VOORREKENEN, voor een route die kan wachten.
     Na een herstart of een wissing is er van 5000 regels nog niets onthouden,
     en dan rekent controleer() ze in een ruk na (25 tot 50 ms op de lus,
     gemeten op 17 december 2026 op een belaste machine). Dit doet hetzelfde
     rekenwerk STAP pagina's per beurt en geeft de lus ertussen vrij.

     HET OORDEEL KOMT HIER NIET VANDAAN. Deze functie vult alleen het geheugen
     naast onveranderlijke pagina's; wie daarna controleer() aanroept, krijgt
     zijn antwoord synchroon over het venster van DAT moment. Komt er tijdens
     het wachten een regel bij of wordt het spoor herschreven, dan zijn dat
     nieuwe pagina's die controleer() zelf nog narekent. Een journaal zonder
     projectie heeft niets voor te rekenen en keert meteen terug. */
  async function rekenVoor() {
    for (let beurt = 0; beurt < BEURTEN; beurt++) {
      const leid = afleiding(lijst());
      if (typeof leid !== 'function' || leid(vat, STAP)) return;
      await adem();
    }
  }
  return { overObject, recent, herbeleef, controleer, rekenVoor };
};
