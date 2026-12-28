/* Media OS (deelmodule): SAMEN LUISTEREN EN KIJKEN.

   Een luisterkamer is een gedeelde AANWIJZER, geen gedeelde stroom. De
   gastheer zegt: dit stuk, op deze seconde, spelend of stil. Iedereen in de
   kamer krijgt dat over de live-lijn en speelt het af met zijn EIGEN middelen
   -- de klankmotor op zijn toestel, de stroom uit het Theater, of het
   datakanaal van Clips. Er gaan hier dus geen bytes doorheen.

   WAAROM DAT DE ENIGE EERLIJKE VORM IS. De vier vormen spelen op vier
   verschillende manieren af, en bij twee ervan is de bron niet RTG maar het
   toestel van de maker. Een kamer die zou beloven "u hoort allemaal hetzelfde
   geluid" zou dat voor een korte video niet kunnen waarmaken zodra de maker
   offline is. Wat de kamer WEL waarmaakt is: u wijst allemaal naar hetzelfde
   stuk op dezelfde plek. Kan iemand het niet spelen, dan staat dat er met de
   reden bij in plaats van dat zijn scherm stil zwart blijft (LAT.md regel 5).

   EN DE DEUR BLIJFT VAN HET DOMEIN. Elke deelnemer lost het stuk op met zijn
   eigen sessie. Een kamer is dus geen manier om iemand iets te laten horen wat
   hij zelf niet mag openen -- precies dezelfde regel als bij het delen in een
   gesprek (routes/social/leden.js) en bij een gedeelde lijst.

   WIE ERIN MAG: alleen wie de gastheer uitnodigt, en alleen als er een echte
   verbinding tussen die twee bestaat. Een open kamer waar vreemden bij kunnen
   is een publiek kanaal, en dat is het Podium -- daar staat het beleid voor
   publiek al, inclusief de goedkeuring door een mens. */
'use strict';
const { eigenVeld } = require('../util');

const KAMER_TTL_MS = 20 * 60 * 1000;   // een kamer zonder leven is na 20 minuten weg
const AANWEZIG_MS = 2 * 60 * 1000;     // wie zich twee minuten niet meldt, is weg
const MAX_KAMERS = 200;

module.exports = ({ db, save, crypto, catalogus, codenaamVan, keyVanCodenaam, zijnVrienden, sseToCustomer }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/mediaos/samen', bezit: { mediaKamers: 'kaart' } });
  const nuMs = () => Date.now();
  const nu = () => new Date().toISOString();
  const id = () => 'mk' + crypto.randomBytes(4).toString('hex');

  function tabel() {
    return eigen.bak('mediaKamers');
  }
  /* KIJKEN RUIMT NIETS OP. Een kamer waar twintig minuten niets gebeurde en iemand die twee minuten niets
     liet horen, tellen niet meer mee; anders bleef een uitnodiging eeuwig geldig. Weggooien doet alleen wie
     toch al bewaart: op PostgreSQL gaf anders juist het overzicht een fout, twee minuten na de laatste tik. */
  const leeft = (k) => nuMs() - new Date(k.leven || k.at).getTime() <= KAMER_TTL_MS;
  const kamerMet = (kid) => { const k = eigenVeld(eigen.kijk('mediaKamers'), String(kid || '')); return k && leeft(k) ? k : null; };
  const aanwezig = (k) => {
    const grens = nuMs() - AANWEZIG_MS;
    return Object.keys(k.mensen || {}).filter(key => new Date(k.mensen[key]).getTime() >= grens);
  };
  function ruim(k) {
    const t = tabel(), er = k ? aanwezig(k) : [];
    for (const kid of Object.keys(t)) if (!leeft(t[kid])) delete t[kid];
    for (const key of Object.keys((k && k.mensen) || {})) if (!er.includes(key)) delete k.mensen[key];
    return t;
  }
  const magErin = (k, key) => k.gastheer === key || (k.genodigd || []).includes(key);

  const { beeld } = require("./kamerbeeld")({ catalogus, codenaamVan, aanwezig });

  function rond(k, data) {
    const er = aanwezig(k);
    for (const key of er) sseToCustomer(key, 'mediasamen', data);
    if (!er.includes(k.gastheer)) sseToCustomer(k.gastheer, 'mediasamen', data);
  }

  /* ---- een kamer beginnen, uitnodigen, erin en eruit ---- */
  function start(sess, opdracht) {
    const o = opdracht || {};
    const t = ruim();
    if (Object.keys(t).length >= MAX_KAMERS) return { status: 429, error: 'Er lopen nu te veel luisterkamers. Probeer het zo nog eens.' };
    for (const kid of Object.keys(t)) if (t[kid].gastheer === sess.key) delete t[kid];   // een gastheer, een kamer
    const k = { id: id(), gastheer: sess.key, lijstId: o.lijstId ? String(o.lijstId) : null,
      stand: null, genodigd: [], mensen: { [sess.key]: nu() }, at: nu(), leven: nu() };
    t[k.id] = k; save();
    return { status: 200, ok: true, kamer: beeld(k, sess) };
  }
  async function nodig(sess, opdracht) {
    const o = opdracht || {};
    const k = kamerMet(o.id);
    if (!k) return { status: 404, error: 'Deze luisterkamer bestaat niet (meer).' };
    if (k.gastheer !== sess.key) return { status: 403, error: 'Alleen de gastheer nodigt uit.' };
    /* De gids is async en geeft een RIJ terug, geen sleutel. Wie dat vergeet,
       zet een Promise in de genodigdenlijst en nodigt daarmee niemand uit --
       dezelfde val als in ./hub.js en kern/podium/toegang.js. */
    const rij = keyVanCodenaam ? await keyVanCodenaam(String(o.codenaam || '')) : null;
    const doel = rij && rij.key ? rij.key : null;
    if (!doel) return { status: 404, error: 'Deze codenaam kent RTG niet.' };
    if (doel === sess.key) return { status: 400, error: 'Uzelf uitnodigen hoeft niet.' };
    /* Alleen wie u kent. Een kamer waar vreemden bij kunnen is een publiek
       kanaal, en daarvoor is het Podium -- met goedkeuring door een mens. */
    if (zijnVrienden && !zijnVrienden(sess.key, doel))
      return { status: 403, error: 'U kunt alleen mensen uitnodigen met wie u verbonden bent.' };
    k.genodigd = (k.genodigd || []).filter(x => x !== doel);
    if (o.aan !== false) k.genodigd.push(doel);
    k.leven = nu(); ruim(k); save();
    if (o.aan !== false) sseToCustomer(doel, 'mediasamen', { kind: 'uitnodiging', kamerId: k.id, van: codenaamVan(sess.key) });
    return { status: 200, ok: true, kamer: beeld(k, sess) };
  }
  function erin(sess, kid) {
    const k = kamerMet(kid);
    if (!k) return { status: 404, error: 'Deze luisterkamer bestaat niet (meer).' };
    if (!magErin(k, sess.key)) return { status: 403, error: 'De gastheer nodigt uit voor deze kamer.' };
    k.mensen = k.mensen || {};
    const nieuw = !aanwezig(k).includes(sess.key);
    k.mensen[sess.key] = nu(); k.leven = nu(); ruim(k); save();
    if (nieuw) rond(k, { kind: 'erbij', kamerId: k.id, codenaam: codenaamVan(sess.key) });
    return { status: 200, ok: true, kamer: beeld(k, sess) };
  }
  function eruit(sess, kid) {
    const k = kamerMet(kid);
    if (!k) return { status: 200, ok: true };
    delete (k.mensen || {})[sess.key];
    /* Gaat de GASTHEER weg, dan gaat de kamer dicht. Een kamer zonder gastheer
       heeft niemand die de aanwijzer verzet en zou als een lege wachtkamer
       blijven staan. */
    if (k.gastheer === sess.key) {
      rond(k, { kind: 'einde', kamerId: k.id });
      delete tabel()[k.id];
    } else {
      rond(k, { kind: 'weg', kamerId: k.id, codenaam: codenaamVan(sess.key) });
    }
    ruim(k); save();
    return { status: 200, ok: true };
  }

  /* ---- de aanwijzer verzetten (alleen de gastheer) ---- */
  function zet(sess, opdracht) {
    const o = opdracht || {};
    const k = kamerMet(o.id);
    if (!k) return { status: 404, error: 'Deze luisterkamer bestaat niet (meer).' };
    if (k.gastheer !== sess.key) return { status: 403, error: 'Alleen de gastheer bepaalt wat er speelt.' };
    const sid = o.stukId != null ? String(o.stukId) : (k.stand && k.stand.stukId);
    if (!sid || !catalogus.deelId(sid)) return { status: 400, error: 'Dit is geen geldig stuk-id.' };
    /* De gastheer kan alleen aanwijzen wat HIJ ziet. Anders zet hij de kamer op
       een id dat hij zelf niet kent, en staat er bij iedereen een reden zonder
       dat er iets te horen viel. */
    const eigen = catalogus.alles(sess).rijen.some(r => r.id === sid);
    if (!eigen) return { status: 404, error: 'Dit stuk staat niet in uw wereld.' };
    const positieS = Math.max(0, Math.round(Number(o.positieS) || 0));
    k.stand = { stukId: sid, positieS, spelend: o.spelend !== false, at: nu() };
    k.mensen = k.mensen || {}; k.mensen[sess.key] = nu(); k.leven = nu(); ruim(k); save();
    rond(k, { kind: 'stand', kamerId: k.id, stand: k.stand });
    return { status: 200, ok: true, kamer: beeld(k, sess) };
  }

  /* De kamers die voor MIJ bestaan: die van mij, en die waarvoor ik ben
     uitgenodigd. Een lijst van alle kamers zou een lijst van andermans avond
     zijn. */
  function mijn(sess) {
    const rijen = Object.values(eigen.kijk('mediaKamers')).filter(k => leeft(k) && magErin(k, sess.key)).map(k => ({
      id: k.id, gastheer: codenaamVan(k.gastheer), ikGastheer: k.gastheer === sess.key,
      mensen: aanwezig(k).length, at: k.at
    }));
    return { status: 200, kamers: rijen,
      uitleg: 'Een luisterkamer deelt de aanwijzer, niet het geluid. Alleen wie de gastheer uitnodigt komt erin.' };
  }

  return {
    mediaSamenStart: start, mediaSamenNodig: nodig, mediaSamenIn: erin,
    mediaSamenUit: eruit, mediaSamenZet: zet, mediaSamenMijn: mijn
  };
};
