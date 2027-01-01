/* RTFoundation-basis: de gedeelde primitieven van de foundation-laag, als een
   context-object voor de submodules (onderwijs, gezin, enz.). Hier wonen de
   versleuteling van gevoelige gezinsdata, de rate-limiting tegen code/pin-raden,
   de foutgeisoleerde router, de foundation-datawortel F() en de kleine helpers.
   Alles staat onder db.data.foundation, zodat het meelift op het atomische
   wegschrijven en de dagelijkse back-up van de hoofdserver. */
const express = require('../web');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { db, save, DATA_DIR, bewerkCollectie } = require('./../db');
const { eigenVeld } = require('./../kern/util'); // veilige objecttoegang (geen prototype-pollution)
const foutisolatie = require('../lib/foutisolatie');
const klok = require('../lib/klok');
const { log } = require('../log');

module.exports = function maakBasis() {
  /* ---------- versleuteling van gevoelige gezinsdata ----------
     Locatie van kinderen, gezondheidsinfo (allergieen/medisch) en berichten liggen
     versleuteld op schijf (AES-256-GCM), zodat ze niet leesbaar zijn als het
     databasebestand ooit in verkeerde handen valt. De sleutel staat apart, buiten
     de database. Waarden krijgen een "enc:"-prefix; oude platte waarden blijven
     leesbaar (zachte migratie). */
  function laadSleutel() {
    const f = path.join(DATA_DIR, 'foundation.key');
    // lezen, of als eerste publiceren: nooit half, nooit twee sleutels (server/lib/sleutelbestand.js)
    fs.mkdirSync(DATA_DIR, { recursive: true });
    return require('../lib/sleutelbestand').uitOmgevingOfBestand(f, 'RTG_FOUNDATION_KEY');
  }
  const SLEUTEL = laadSleutel();
  function encS(text) {
    if (text == null || text === '') return text;
    try {
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', SLEUTEL, iv);
      const ct = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
      return 'enc:' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
    } catch (e) {
      /* Hier stond `return text`: viel de versleuteling uit, dan kwam de plek van
         een kind leesbaar op schijf en zei de route "ok". Nu gaat de schrijfactie
         niet door; elke aanroeper versleutelt voordat hij iets wegzet. */
      throw new Error('Het gezinsgegeven kon niet worden versleuteld; er is niets opgeslagen.');
    }
  }
  /* Een leeg veld is hier geen antwoord maar een storing: na een verloren of
     vervangen foundation.key leest ELK veld leeg, ook een allergie. Een keer
     gemeld en zonder inhoud; de rest van de pagina blijft staan. */
  let leesfoutGemeld = false;
  function meldLeesfout() {
    if (leesfoutGemeld) return;
    leesfoutGemeld = true;
    log.uitzondering(new Error('een versleuteld gezinsgegeven is niet te lezen en verschijnt nu leeg; ' +
      'klopt foundation.key bij deze database? Volgende leesfouten worden niet meer gemeld.'), { waar: 'foundation/basis' });
  }
  function decS(blob) {
    if (typeof blob !== 'string' || !blob.startsWith('enc:')) return blob; // oude/onversleutelde waarde
    try {
      const buf = Buffer.from(blob.slice(4), 'base64');
      const d = crypto.createDecipheriv('aes-256-gcm', SLEUTEL, buf.subarray(0, 12));
      d.setAuthTag(buf.subarray(12, 28));
      return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
    } catch (e) { meldLeesfout(); return ''; }
  }

  const { teVaak, misluktePoging, goedePoging, ipVan } = require('./rem');

  /* Foundation wordt vóór de hoofdkern gemount en kan diens client daarom niet
     lenen. Wel gebruikt hij exact dezelfde fabriek: lokaal eerst, dezelfde
     capabilitygrenzen en dezelfde externe-uit-stand. Geen eigen Anthropic-pad. */
  let anthropic = null;
  try { anthropic = require('../ai').maakAI(); }
  catch (e) { /* regelantwoorden blijven volledig bruikbaar */ }

  const router = express.Router();
  // Foundation wordt vóór de hoofdkern gemount. De gedeelde isolatie wikkelt
  // ook deze router en bewaart de naam van iedere routebewaker.
  foutisolatie.isoleer(router);
  router.use(express.json({ limit: '4mb' }));

  /* De kostenpoort van de RTFoundation: de derde, naast die van de leden en de
     zaken. In een eigen bestandje zoals kern/aipoort.js, zodat de beslissing te
     beproeven is zonder server. */
  router.use(require('./kostenpoort')({ db }));

  const opslag = require('./opslag')({ db });
  const F = opslag.wortel;

  /* ---------- helpers ---------- */
  /* DE TIJD VAN DE HELE FOUNDATION-LAAG LOOPT HIERDOORHEEN, en sinds 2 september
     2026 via de huisklok. Hier stond `new Date()`, en daarmee was er in deze hele
     tak niets om aan te draaien: elke vervaltijd -- de 48 uur van een
     gezinsuitnodiging, de 15 minuten van een schoolinloglink -- was alleen te
     toetsen door de opgeslagen datum met de hand te verzetten, en dat toetst de
     opslag en niet de regel. `../lib/klok` bestaat juist voor die vraag (zie zijn
     kop) en werd in deze map al gebruikt door ./rem.js.

     Zonder RTG_KLOK is dit dezelfde waarde als ervoor. Met RTG_KLOK weigert de
     module in productie te laden, dus een verzette klok kan hier niet in glippen. */
  const nu = () => klok.datum().toISOString();
  const rid = (n = 3) => crypto.randomBytes(n).toString('hex');
  const schoon = (v, n = 200) => String(v == null ? '' : v).replace(/[<>]/g, '').slice(0, n).trim();
  // het alfabet voor les- en gezinscodes: zonder verwarrende tekens (I/L/O/0/1)
  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

  /* ---------- AI-bijles: de gedeelde toon, demo-antwoorden en dagtips ----------
     Gebruikt door de les-AI (onderwijs.js) en de gezins-buddy (foundation.js). */
  const SYSTEM = 'Je bent een warme, geduldige bijleshulp voor leerlingen van elke leeftijd in de gratis onderwijs-app van de RTFoundation. ' +
    'Help met begrijpen, niet met spieken: leg stap voor stap uit, geef een hint en een klein voorbeeld, ' +
    'en laat de leerling de laatste stap zelf zetten. Schrijf kort, bemoedigend en in helder Nederlands (max ~110 woorden). Nooit betuttelend, altijd hoopvol.';
  const DEMO = [
    'Goeie vraag! Zet eerst op een rij wat je al weet. Welke stap snap je nog niet? Dan pakken we die er samen uit. Knip het probleem in kleine stukjes, dat maakt het makkelijker.',
    'Denk eerst: wat wordt gevraagd, en wat heb je nodig? Schrijf de gegevens op. Probeer daarna een voorbeeld met kleine getallen; werkt je aanpak daar, dan werkt hij meestal ook groot.',
    'Lees de vraag rustig nog een keer en streep de belangrijke woorden aan. Leg in je eigen woorden uit wat je moet doen. Lukt dat, dan is de helft al klaar. Je kunt dit!'
  ];
  const TIPS = [
    'Neem elk uur 2 minuten pauze: opstaan, water drinken, even uit het raam kijken. Je onthoudt daarna beter.',
    'Leer in blokjes van 20 minuten. Eén blokje starten is veel makkelijker dan "alles" in één keer.',
    'Slaap is je geheime studietruc: uitgerust leer je sneller en beter.',
    'Fouten maken hoort erbij. Een fout laat precies zien wat je nog kunt leren, dat is goud waard.',
    'Vraag om hulp als je vastloopt. Dat is niet zwak, dat is slim. Je buddy staat altijd voor je klaar.',
    'Beweeg elke dag even, al is het maar een rondje lopen. Je hersenen werken beter na wat beweging.',
    'Zet je telefoon tijdens het leren in een andere kamer. Je concentreert je zo veel makkelijker.',
    'Vier je kleine successen. Een som af? Een bladzijde klaar? Dat mag je best even goed voelen.',
    'Adem rustig in door je neus en langzaam uit als je zenuwachtig bent. Drie keer helpt echt.',
    'Geld of spullen zeggen niets over hoe knap je bent. Doorzetten en oefenen brengen je verder dan wat dan ook.'
  ];

  /* Het sessietoken uit een aanvraag: de Authorization-header, anders de body.
     NOOIT de query (B18): een token in een URL lekt via logs, proxies, de
     browsergeschiedenis en een Referer. De live-kanalen, die geen header kunnen
     sturen, openen met een eenmalig stroomticket (./gezinsstroom.js). */
  function tokenUit(req) {
    const h = ((req.get && req.get('authorization')) || '');
    return (h.startsWith('Bearer ') ? h.slice(7) : '') || (req.body && req.body.token) || '';
  }

  /* De context: alles wat de submodules delen. kiesBuddy/leeftijdInstr worden
     later door de gezinslaag op dit object gezet (aanroep gebeurt pas per
     aanvraag, dus die late binding is veilig). */
  // De commitbasis kan een oude verzoekkopie zijn; beoordeel de verse bron
  // afzonderlijk. De domeincontrole verandert de gedeelde bron niet.
  async function verversFoundation(controle) {
    if (typeof controle !== 'function' || typeof db.verversVerzoekCollectie !== 'function') return false;
    await db.verversVerzoekCollectie('foundation', { bewaarLezing: true });
    return require('../db/verzoekcontext').zonder(() => controle(opslag.kijk())) === true;
  }
  return { db, save, DATA_DIR, bewerkCollectie, verversFoundation, eigenVeld, crypto,
    encS, decS, teVaak, misluktePoging, goedePoging, ipVan, anthropic, tokenUit,
    router, F, nu, rid, schoon, LETTERS, SYSTEM, DEMO, TIPS };
};
