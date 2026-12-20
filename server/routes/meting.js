/* ============================================================================
   Het metrics-endpoint. Dit is de deur waar de monitoring doorheen kijkt.

   WAAROM HIJ NIET OPEN STAAT

   Een metrics-endpoint lijkt onschuldig -- het zijn immers alleen getallen.
   Maar die getallen vertellen een buitenstaander precies hoeveel verkeer je
   hebt, welke routes bestaan, waar het traag is en wanneer het misgaat. Dat is
   verkenningswerk dat je hem niet cadeau hoeft te doen. Bij vrijwel elk lek dat
   met een open /metrics begon, was dat de eerste stap en niet de laatste.

   Twee sloten, en de strengste die van toepassing is wint:

   - RTG_METRICS_TOKEN gezet: dan MOET dat token mee. Dit is de normale opzet
     als de scraper buiten het cluster staat.
   - Geen token gezet: dan alleen vanaf een intern adres. Dat is de gewone
     situatie waarin Prometheus naast de app draait, en het voorkomt dat een
     vergeten token het endpoint per ongeluk publiek maakt.

   Er staat nooit iets persoonsgebonden in; zie de kop van server/meting.js.

   DE POORT ZELF STAAT IN server/meetpoort.js. Hij stond hier, tot de sonde een
   tweede endpoint met dezelfde eis kreeg (routes/command/meten.js). Twee keer
   dezelfde deur bouwen is precies hoe er één van de twee losser wordt.
   ========================================================================== */
const meting = require('../meting');
const rem = require('../rem');
const { magMeten } = require('../meetpoort');

/* IS HET ANTWOORD NOG VAN IEMAND? Drie motoren (server/web/index.js kiest er
   een), drie vormen van "af" en "weg". node:http zet `writableEnded` en
   `destroyed`; de eigen HTTP/1-motor (lib/http1-res.js) kent geen van beide,
   wel `finished` en zijn socket; een HTTP/2-antwoord heeft geen `destroyed` en
   na een afgebroken stroom ook geen socket meer, maar zijn stroom staat dan op
   closed. Alleen de vorm van node:http lezen liet een verlaten scrape op de
   andere twee helemaal bouwen en naar een dichte verbinding schrijven.

   Waar `destroyed` bestaat blijft hij de maat, zoals tot nu toe: node:http
   zet hem bij de 'close' van de verbinding, en zo sluit de route daar niet
   eerder af dan voorheen. */
const afgesloten = (res) => !!(res.writableEnded || res.finished);
const verbindingWeg = (res) => (typeof res.destroyed === 'boolean' ? res.destroyed
  : !!((res.socket && res.socket.destroyed) || (res.stream && (res.stream.closed || res.stream.destroyed))));
const weg = (res) => afgesloten(res) || verbindingWeg(res);

module.exports = (kern) => {
  const { app } = kern;

  app.get('/api/metrics', rem({ windowMs: 60000, limit: 120 }), (req, res, next) => {
    if (!magMeten(req)) {
      /* 404 en niet 403: een 403 bevestigt dat het endpoint bestaat. */
      return res.status(404).json({ error: 'Onbekend eindpunt.' });
    }
    /* ALS BUFFER, EN EEN GROTE STAND IN PLAKKEN (server/meting-lijf.js). De
       tellers worden gelezen op het moment van dit verzoek; alleen het
       uitschrijven is verdeeld over lusrondes. Het antwoord blijft EEN
       res.end met het hele lijf, dus de koppen (Content-Length incluis) en
       elke laag die aan res.end hangt zien hetzelfde als voorheen. De
       terugroep gooit niet: in een latere lusronde staat de foutwikkel van
       de router er niet meer omheen.

       IS DE VRAGER WEG, DAN STOPT HET WERK (het tweede argument; een lijf
       van null). Het antwoord wordt dan nog wel afgesloten, zonder lijf: aan
       res.end hangen lagen die per verzoek iets afronden (de effectbon, de
       eindstatus), en die hebben tot nu toe van elk verzoek een einde
       gezien. Een antwoord dat al door een ander is afgesloten krijgt geen
       tweede einde: een lijf achter een einde aan is een fout op de stroom
       waar in die lusronde niemand meer op luistert. */
    meting.lijf((fout, lijf) => {
      if (fout) return next(fout);
      try {
        if (lijf === null) { if (!afgesloten(res)) res.end(); return; }
        res.set('content-type', 'text/plain; version=0.0.4; charset=utf-8').send(lijf);
      } catch (e) { next(e); }
    }, () => !weg(res));
  });

  /* De korte versie in JSON, voor het techniekbord van de eigenaar. Zelfde
     poort, zodat er niet per ongeluk een tweede, lossere deur ontstaat. */
  app.get('/api/metrics/kort', rem({ windowMs: 60000, limit: 120 }), (req, res) => {
    if (!magMeten(req)) return res.status(404).json({ error: 'Onbekend eindpunt.' });
    /* `bewaking` is wat scripts/sonde.js van BUITENAF leest: draaien de
       sensoren nog, het alarm zelf incluis. Achter dezelfde poort, want "de
       bewaking ligt nu stil" is precies wat een aanvaller wil weten. */
    res.json(Object.assign({}, meting.samenvatting(), { bewaking: require('../kern/command/sensorstilte').stand() }));
  });
};
