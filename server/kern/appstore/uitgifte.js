/* ============================================================================
   DE UITGIFTE -- wat er van een app werkelijk NAAR BUITEN gaat, en wanneer.

   Afgesplitst van ./winkel.js toen die over de 10 KB-keuringsgrens ging, en niet
   langs een willekeurige lijn. Alles in winkel.js VERANDERT iets aan wat een lid
   heeft verleend of gekocht; deze twee functies veranderen niets en beslissen
   alleen of er code uitgeleverd mag worden en welke. Dat is een andere vraag met
   een andere lezer: hier staat de code die je nakijkt als je wilt weten waarom
   een bundel in een browser terechtkwam.

   BEIDE FUNCTIES BEANTWOORDEN DEZELFDE VRAAG VOOR EEN ANDERE POORT.
     open()   de vraag van het LID: mag ik deze app openen, en wat mag hij dan?
     magCel() de vraag van de CELROUTE: mag deze hash van deze app het pand uit?

   Ze staan met opzet naast elkaar in een bestand: ze lezen dezelfde toestand,
   en als ze uit elkaar lopen kan er een bundel uitgeleverd worden die het lid
   niet mag openen -- of andersom. Twee bestanden zouden dat verschil
   makkelijker maken, niet moeilijker.
   ========================================================================== */
'use strict';

const crypto = require('crypto');
const { toonbaar } = require('./machtigingen');
const { paspoort } = require('./paspoort');

/* DE CELNAAM. Een cel hoort een naam te hebben op het scherm waarop hij draait:
   wie ziet dat zijn app in CEL 0184 zit, begrijpt zonder uitleg dat het ding
   ergens IN staat en niet overal bij kan.

   Hij wordt AFGELEID uit het lid en de app, en niet uitgedeeld uit een teller.
   Een oplopend nummer zou over alle leden heen tellen en daarmee verklappen
   hoeveel apps er in dit huis geopend zijn; deze naam is voor dit lid en deze
   app stabiel en verder van niemand af te lezen. Vier tekens, want het is een
   naam en geen sleutel -- er hangt niets aan, en botsen mag. */
const celnaam = (key, sleutel) =>
  crypto.createHash('sha256').update(String(key) + '\u0000' + String(sleutel)).digest('hex').slice(0, 4).toUpperCase();

/* Krijgt de ETALAGE mee in plaats van hem zelf te maken. Twee keer
   require('./etalage')(kern) geeft twee objecten die dezelfde toestand lezen, en
   dat is precies de tweede plek met dezelfde waarheid die LAT-regel 4 verbiedt. */
function maakUitgifte(kern, E) {
  const { app, versie, uitgever } = kern;
  const { celPad, prijsVan, heeftGekocht, verleendeVan } = E;

  /* Wat de celpagina nodig heeft om een app te openen. Hier en nergens anders
     wordt bepaald WELKE bundel er draait: de celroute leest dit niet uit de URL
     maar controleert hem hiertegen. */
  function open(key, sleutel, metKaart = true) {
    const a = app(sleutel);
    if (!a || !a.live || !kern.distributie.mag(key, sleutel)) return { status: 404, error: 'Deze app is niet (meer) beschikbaar.' };
    const v = versie(a.live);
    if (!v || v.status !== 'gepubliceerd') return { status: 404, error: 'Deze app is niet (meer) beschikbaar.' };
    const verleend = verleendeVan(key, sleutel);
    if (!verleend) return { status: 403, error: 'Zet deze app eerst in de App Store op je startscherm; dan kies je ook wat hij mag.' };
    /* EEN TIJDELIJKE CEL DIE VERLOPEN IS, GAAT NIET MEER OPEN -- en hij wordt
       ook niet stilletjes opgeruimd. Wat de app voor dit lid bewaarde staat er
       nog, want dat is zijn inhoud (grens 5); pas "vernietig de cel" haalt het
       weg. Het antwoord zegt daarom allebei: dat hij verlopen is, en dat er nog
       iets staat. */
    if (require('./tijdelijk').isVerlopen(verleend.tot, kern.nu())) {
      return { status: 403, error: 'Deze app stond er tot en met ' + verleend.tot + '. Zet hem opnieuw op je startscherm om verder te gaan, of vernietig de cel.',
        verlopen: true, tot: verleend.tot, sleutel };
    }
    /* En hij blijft dicht als de aanschaf er niet (meer) is. Dat kan: een lid
       dat een app verwijderde en terugzet, komt langs installeer(); een lid dat
       hem hield terwijl de prijs van nul naar iets ging, komt hier. */
    if (prijsVan(v) > 0 && !heeftGekocht(key, sleutel)) {
      return { status: 402, error: 'Deze app kost geld; koop hem in de App Store.', prijsCenten: prijsVan(v), moetKopen: true };
    }
    const u = uitgever(a.org);
    const prive = kern.distributie.stand(a) === 'prive';
    const kaart = prive && metKaart ? kern.celkaart.geef(key, sleutel, v.id, verleend.celId || verleend.at, kern.distributie.bewijs(key, sleutel)) : null;
    const start = kaart ? '/appcel/api/prive/' + kaart + '/' + sleutel + '/' + v.hash + '/' + v.manifest.start : celPad(sleutel, v.hash, v.manifest.start);
    return { status: 200, ok: true, sleutel, hash: v.hash, start, publicatie: prive ? 'prive' : 'openbaar',
      naam: v.manifest.naam, versie: v.manifest.versie, taal: v.manifest.taal,
      uitgever: u ? { org: u.org, naam: u.naam } : null,
      verleend: toonbaar(verleend.machtigingen, verleend.doelen), machtigingen: verleend.machtigingen,
      doelen: verleend.doelen || {}, updateVraagt: E.diff(verleend, v),
      /* Wat de LIVE versie vraagt gaat ook mee, en alleen daarvoor: een
         weigering op de brug kan er dan bij zeggen of de app het niet vroeg of
         het lid het niet gaf. Het bepaalt nooit wat er mag -- dat doet
         `machtigingen` hierboven, en dat is wat het lid verleende. */
      vraagt: toonbaar(v.manifest.machtigingen, v.manifest.doelen),
      /* WAT HET LID PROBEERDE TE GEVEN EN NIET KON, als machtiging -> eissleutel.
         Gaat mee om precies één reden: zonder dit kan de brug een derde geval
         niet uit elkaar houden van "het lid gaf het niet", en stuurt hij een
         uitgever -- en daarmee het lid -- naar een knop die het niet oplost. Het
         bepaalt nooit wat er mag; dat blijft `machtigingen`. */
      versmald: verleend.versmald || null,
      /* DE CEL ZELF, ZICHTBAAR. De grenzen van dit kanaal zijn het sterkste wat
         er over deze app te zeggen valt, en ze stonden alleen in een dossier dat
         je apart moest opzoeken. Ze gaan nu mee met de opening, zodat het scherm
         eromheen kan tonen waar de app in zit -- afgeleid, niet getypt: het
         paspoort en de bereikklasse worden op een plek gerekend. */
      cel: { naam: celnaam(key, sleutel) },
      paspoort: paspoort({ app: a, versie: v, uitgever: u, verleend }) };
  }

  /* De poort van de celroute: mag deze hash van deze app uberhaupt uitgeleverd
     worden? Alleen de LIVE hash van een gepubliceerde app. Een ingetrokken versie
     is daarmee op hetzelfde moment onbereikbaar als hij uit de winkel valt -- dat
     is wat grens 5 in de praktijk betekent. */
  function magCel(sleutel, hash, token) {
    const a = app(sleutel);
    if (!a || !a.live) return false;
    const v = versie(a.live);
    if (!v || v.status !== 'gepubliceerd' || v.hash !== String(hash || '')) return false;
    if (kern.distributie.stand(a) === 'openbaar') return true;
    const k = kern.celkaart.lees(token);
    if (!k || k.app !== sleutel || k.versie !== v.id || k.toegang !== kern.distributie.bewijs(k.key, sleutel)) return false;
    const g = verleendeVan(k.key, sleutel);
    return !!g && (g.celId || g.at) === k.verlening && open(k.key, sleutel, false).ok === true;
  }

  return { open, magCel };
}

module.exports = { maakUitgifte };
