/* DE KLOK VAN DE PR-KAMER (./prplus.js): wat rijp is gaat naar De Salon, elke minuut en
   meteen als iemand het overzicht opent. Ook een post die de manager op de
   marketingbalie voor later goedkeurde staat in deze lijst (./salon/voorbalie.js).

   OP HET MOMENT ZELF WORDT ALLES OPNIEUW GEVRAAGD. Tussen inplannen en plaatsen kan de
   zaak zijn stilgezet, haar Salon-marketing hebben uitgezet of haar profiel hebben
   leeggehaald (./salon/mag.js), en kan het beeld zijn weggehaald, van de eigen pagina of
   door de zaak van wie het geleend was (kern/marketing/beeld.js). Ook de tekst telt: waar
   "(verwijderd)" staat, stond de naam van iemand die zijn gegevens liet verwijderen
   (kern/salon/vergeten.js). Dan gaat de post niet de deur uit, ook niet stil zonder beeld:
   hij blijft staan als 'tegengehouden', met de reden, en de manager beslist. Hij hoort het
   meteen in de bel van de zaak.

   EN HET MOMENT ZELF KAN VOORBIJ ZIJN. Stond de server stil, dan haalt de eerste ronde daarna
   in wat er lag. "Vanavond livemuziek" van drie dagen terug hoort daar niet bij: is een post
   meer dan zes uur te laat, dan beslist ook de manager. Tot die zes uur gaat hij alsnog, en
   zegt de balie dat hij later ging (kern/marketing/balie-stand.js).

   EEN KEER, OOK MET MEER SERVERS. De post en de stand van de campagne staan in een
   transactie (kern/salon/gepland.js). Een tweede server die dezelfde campagne pakt, ziet
   dat zij al geplaatst is. De ronde draait bovendien alleen op de leidende server.

   BUITEN EEN VERZOEK GEEN save(): die sluit met PostgreSQL de schrijfpoort van het hele
   platform (db/postgres-verzoeken.js). De meldingen aan de volgers en aan de zaak
   gaan daarom als een stapel (notify.stapel, notifySupplier.stapel), nadat de posts vaststaan. */
'use strict';
const klok = require('../../lib/klok');
const { alsDienst } = require('../../kern/dienstidentiteit');
const vorm = require('./salon/postvorm');

const { legePlek, NAAM_WEG } = require('../../kern/salon/vergeten');
const { nietGeplaatst } = require('../../kern/salon/gepland');
const GEEN_BEELD = 'het gekozen beeld staat er niet meer, of mag niet meer gebruikt worden';
const ONLEESBAAR = 'deze campagne is niet te plaatsen; plan hem opnieuw in';
const TE_LAAT = 'het gekozen moment was al meer dan zes uur voorbij; kies een nieuw moment als de post nog klopt';
const TE_LAAT_MS = 6 * 3600000;
const RONDE_MS = Math.max(200, Number(process.env.RTG_PRKLOK_MS) || 60000);

module.exports = (kern, kijk) => {
  const { db, findSupplier, salonNaarVolgers, broadcastSync, sseToOffice, notify, notifySupplier } = kern;
  const { salon, legGeplandVast } = kern.salonZaak;
  const mag = require('./salon/mag')(kern);
  const maakBeeld = require('../../kern/marketing/beeld');

  const rijp = (c) => !!c && c.status === 'gepland' && Date.parse(c.publiceerOp) <= klok.nu();

  /* Een plan van voor 22 december 2026 bewaarde alleen de PLEK in de fotolijst van de
     zaak. Haalde zij daarna een foto weg, dan wees die plek een andere foto aan; staat er
     op die plek niets meer, dan gaat de post niet stil zonder beeld weg. */
  const heeftBeeld = (c) => c.soort !== 'deal' && !!(c.photo || Number.isInteger(c.photoIndex));
  /* Het beeld zoals het er nu voor staat: { src, naam }, of null als het niet (meer) mag.
     `naam` is van de zaak van wie het geleend is. */
  function beeldNu(s, c, posts) {
    const foto = c.photo || (s.photos || [])[c.photoIndex];
    if (!foto) return null;
    if ((s.photos || []).includes(foto)) return { src: foto, naam: null };
    return maakBeeld({ posts: () => posts, fotos: (code) => (findSupplier(code) || {}).photos || [] }).kies(s.code, foto);
  }

  /* Rekent alleen: geeft de reden om hem tegen te houden, of de post. */
  function beoordeel(s, c, posts) {
    const nee = mag(s);
    if (nee) return { reden: nee.error };
    if (legePlek(c)) return { reden: NAAM_WEG };
    if (klok.nu() - Date.parse(c.publiceerOp) > TE_LAAT_MS) return { reden: TE_LAAT };
    const beeld = heeftBeeld(c) ? beeldNu(s, c, posts) : { src: null, naam: null };
    if (!beeld) return { reden: GEEN_BEELD };
    const tekst = String(c.tekst || '');
    return { post: c.soort === 'deal'
      ? vorm.aanbieding(s, posts, { tekst, titel: String(c.titel || ''), geldigTot: c.geldigTot })
      : vorm.bericht(s, posts, { tekst, foto: beeld.src, fotoVan: c.photoVan || beeld.naam }) };
  }

  /* Alles wat bij deze zaken rijp is. Geeft terug hoeveel campagnes een uitkomst kregen. */
  async function publiceerRijp(codes) {
    const aanDeBeurt = codes.filter((code) => kijk(code).some(rijp) && findSupplier(code));
    if (!aanDeBeurt.length) return 0;
    const { geplaatst, tegen, aantal, eraf } = await legGeplandVast((data) => {
      const uit = { geplaatst: [], tegen: [], aantal: 0, eraf: [] };
      for (const code of aanDeBeurt) {
        const s = findSupplier(code);
        for (const c of Array.isArray(data.campagnes[code]) ? data.campagnes[code].filter(rijp) : []) {
          let b;
          try { b = beoordeel(s, c, data.posts); } catch (e) { b = { reden: ONLEESBAAR }; }
          uit.aantal++;
          if (!b.post) { c.status = 'tegengehouden'; c.reden = b.reden; uit.tegen.push([code, nietGeplaatst(c, b.reden)]); continue; }
          data.posts.unshift(b.post);
          Object.assign(c, { status: 'geplaatst', geplaatstOp: b.post.at, postId: b.post.id });
          uit.geplaatst.push([s, c.soort === 'deal' ? c.titel : c.tekst]);
        }
      }
      uit.eraf = salon.kapLijst(data.posts);
      return uit;
    });
    salon.ruim(eraf);
    if (geplaatst.length) {
      const stapel = [];
      for (const [s, tekst] of geplaatst) salonNaarVolgers(s, tekst, stapel);
      broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
      sseToOffice('sync', { scope: 'salon' });
      // de posts staan er al: een melding die niet lukt maakt dat niet ongedaan
      try { await notify.stapel(stapel); } catch (e) { console.warn('[pr-klok] volgers kregen geen melding:', e.message); }
    }
    // de reden staat al bij de campagne; de bel zegt het meteen, en alleen tegen de leiding
    try { await notifySupplier.stapel(tegen); } catch (e) { console.warn('[pr-klok] de zaak kreeg geen melding:', e.message); }
    return aantal;
  }

  /* De stille ronde: ook zonder dat iemand het kantoor opent gaat een campagne live
     (unref: houdt het proces niet wakker). Mislukt hij, dan staat alles er nog en
     probeert de volgende ronde het opnieuw. */
  let bezig = false;
  async function ronde() {
    if (bezig || !db.leider) return;
    bezig = true;
    try { await publiceerRijp(Object.keys(db.data.campagnes || {})); }
    catch (e) { console.warn('[pr-klok] geplande posts wachten op de volgende ronde:', e.message); }
    finally { bezig = false; }
  }
  const tik = setInterval(() => alsDienst('prplus', ronde), RONDE_MS);
  if (tik.unref) tik.unref();

  return { publiceerRijp, ronde };
};
