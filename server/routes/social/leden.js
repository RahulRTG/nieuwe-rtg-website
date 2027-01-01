/* Sociale laag (deelmodule): de RTG-ledenkant: zoeken en verbinden op
   codenaam, DM en (video)bellen. Snaps en 24-uurs verhalen staan in
   ./snaps.js. Gemount vanuit routes/social.js op de gedeelde kern. */
module.exports = (sctx) => {
  const { kern, isKindVanGezin, rtfOnbSess, rtfSociaal, dmPost } = sctx;
  const { app, auth, geenGast, db, liveCodename, codenaamVan, sseToCustomer } = kern;
  const { gemisteOproepen, socialConnecties, connectieTussen, verbActief, isGeblokkeerd, mijnBlokkades } = kern.sociaalRoutes;

  require('./verbinden')(kern); // zoeken, verbinden en weer loslaten

  // Een nieuwe verbinding of sessie mag een wachtend oud verzoek niet hervatten.
  function gesprekToegang(req, ander) {
    const sessie = req.session, key = sessie.key, authority = req.documentAuthority;
    const verbinding = connectieTussen(key, ander), relatie = verbinding?.naamRelatieId;
    let dicht = false;
    return () => {
      if (dicht) return false;
      try {
        const nu = connectieTussen(key, ander);
        dicht = req.session !== sessie || req.session.key !== key || req.documentAuthority !== authority ||
          typeof authority !== 'function' || authority() !== true ||
          !(relatie ? nu?.naamRelatieId === relatie : nu === verbinding) ||
          !verbActief(nu) || isGeblokkeerd(key, ander);
      } catch (_) { dicht = true; }
      return !dicht;
    };
  }
  const gesprekDicht = res => res.status(403).json({ error: 'Dit gesprek is niet meer beschikbaar.' });

// mijn vrienden + openstaande verzoeken + ongelezen tellers
app.post('/api/member/connections', auth, (req, res) => {
  if (geenGast(req, res)) return;
  for (const n of gemisteOproepen(req.session.key)) kern.notify(req.session.key, n); // de beller sloot zijn app zonder op te hangen
  const sc = socialConnecties(req.session.key);
  // de eigen naamlaag: elk contact draagt (alleen hier) het eigen etiket mee
  const eigen = l => kern.naamlaag ? kern.naamlaag.verrijk(req.session.key, l, 'codename') : l;
  res.json({ me: req.session.key, codename: liveCodename(req.session), connections: eigen(sc.connections), requests: eigen(sc.requests), blokkades: mijnBlokkades(req.session.key) });
});

// gesprek ophalen (en als gelezen markeren). Moedertaal: heeft de lezer een
// vaste taal (db.data.memberTaal), dan komen de berichten van de ander
// vertaald binnen -- iedereen praat de eigen taal, iedereen leest de zijne.
app.post('/api/member/dm', auth, async (req, res) => {
  if (geenGast(req, res)) return;
  const ander = String(req.body.withKey || '');
  const toegang = gesprekToegang(req, ander);
  if (!toegang()) return gesprekDicht(res);
  /* Uit de communicatiekern (kern/comm/dm), niet meer uit een eigen voorraad.
     De vorm die hieronder de deur uitgaat is ongewijzigd -- schermen die er al
     waren merken niets -- maar er is nog maar EEN plek waar deze berichten
     staan. */
  const brug = kern.commDm;
  if (!brug) return res.status(503).json({ error: 'De communicatiekern is niet beschikbaar.' });
  let uit = brug.berichten(req.session.key, ander, 80);
  const mijnTaal = (db.data.memberTaal || {})[req.session.key];
  if (mijnTaal) {
    const vertaler = require('../../translate');
    uit = await require('../../lib/hoogstens')(8, uit, async m => {
      if (m.from === req.session.key || !m.text) return m;
      try {
        const t = await vertaler.translate(m.text, mijnTaal, m.lang || undefined);
        return t.translated ? { ...m, text: t.text, vertaaldUit: t.from } : m;
      } catch (e) { return m; }
    });
  }
  /* mij: is dit bericht van mij? De client kent zijn eigen sessiesleutel niet
     (en hoort die niet te kennen), maar moet wel weten welke kant de bel op
     staat. Een extra veld, dus bestaande lezers merken er niets van. */
  if (!toegang()) return gesprekDicht(res);
  brug.markeerGelezen(req.session.key, ander);
  uit = uit.map(m => m.post ? { ...m, post: dmPost().voorLezer(req.session, m.post) } : m);
  res.json({ messages: uit.map(m => ({ ...m, mij: m.from === req.session.key })),
    codename: codenaamVan(ander), taal: mijnTaal || null });
});

/* bericht sturen; optioneel met een gedeelde Salon-post of een stuk uit de
   Media OS erbij.

   HET STUK GAAT MEE ALS ID EN NIET ALS KOPIE, en dat is hier meer dan
   zuinigheid. De ontvanger lost het op met ZIJN EIGEN sessie (/api/mediaos/
   stuk), dus zijn eigen deuren gelden: wat achter de 18+-deur staat of door de
   maker is weggehaald, is via een gesprek niet alsnog binnen te halen. Een
   bevroren kopie in het bericht zou precies dat wel doen -- en zou bovendien
   blijven staan nadat de maker hem had weggehaald.

   Aan de verzendkant staat dezelfde controle: je deelt alleen wat je zelf op
   dit moment kunt zien. Anders is een gesprek een manier om te toetsen welke
   id's bestaan. */
app.post('/api/member/dm/send', auth, async (req, res) => {
  if (geenGast(req, res)) return;
  const ander = String(req.body.toKey || '');
  const toegang = gesprekToegang(req, ander);
  if (!toegang()) return gesprekDicht(res);
  const text = String(req.body.text || '').slice(0, 500).trim();
  // de 9+-poort: de vriendenchat deelt de leeftijdsgrens met de rest van de socials
  if (text) { const keur9 = require('../../kern/veilig').keur(text); if (!keur9.ok) return res.status(400).json({ error: keur9.reden }); }
  // een post reist als ID; de lezer lost hem op met zijn eigen sessie (kern/sociaal/dmpost.js)
  const postId = req.body.postId;
  /* Een gedeeld mediastuk (uit de Media OS-tak) reist NET ALS een gedeelde
     post als bijlage mee -- maar sinds de DM's in de communicatiekern wonen,
     gaat hij daar doorheen en niet meer rechtstreeks in memberChats. Alleen
     het id plus de vorm, zodat het gesprek een leesbare regel heeft ook als
     de ontvanger er niet bij kan; titel en maker komen bij het OPENEN uit de
     Media OS -- dan klopt het ook nog als de maker de naam verandert of het
     stuk weghaalt. */
  let stukDeel = null;
  if (req.body.stukId != null) {
    if (!kern.mediaStuk) return res.status(409).json({ error: 'De Media OS draait hier niet.' });
    const sid = String(req.body.stukId || '');
    const bij = await kern.mediaStuk(req.session, sid);
    if (!bij || bij.error) return res.status(bij && bij.status === 404 ? 404 : 403).json({ error: (bij && bij.error) || 'Dit stuk kunt u niet delen.' });
    stukDeel = { id: sid, vorm: (bij.stuk || {}).vorm || null };
  }
  if (!toegang()) return gesprekDicht(res);
  const postDeel = dmPost().deel(req.session, postId);
  if (!text && !postDeel && !stukDeel) return res.status(400).json({ error: 'Leeg bericht.' });
  /* Het bericht draagt zijn brontaal mee (de moedertaal van de schrijver),
     zodat de leeskant precies weet waarvandaan te vertalen. Bewaren doet de
     communicatiekern; de controles hierboven -- verbonden, 9+-poort, lengte --
     blijven hier, want die gaan over vriendschap en veiligheid en niet over
     berichten. */
  const brug = kern.commDm;
  if (!brug) return res.status(503).json({ error: 'De communicatiekern is niet beschikbaar.' });
  const sleutel = require('../../lib/dubbeltik').sleutelUit(req);
  const idem = sleutel ? 'lid-dm:' + require('node:crypto').createHash('sha256').update(sleutel).digest('hex') : null;
  const msg = brug.stuur(req.session.key, ander, { tekst: text, post: postDeel, stuk: stukDeel, idem,
    lang: (db.data.memberTaal || {})[req.session.key] || null });
  if (msg.herhaald && (msg.text !== text || (msg.post?.id ?? null) !== (postDeel?.id ?? null) ||
      (msg.stuk?.id ?? null) !== (stukDeel?.id ?? null)))
    return res.status(409).json({ error: 'Deze herhaalsleutel hoort bij een ander bericht.', code: 'IDEM_ANDER_VERZOEK' });
  const mijnNaam = liveCodename(req.session);
  /* Het live-seintje draagt de post NIET, alleen zijn id: hier is geen sessie
     van de ontvanger, en een nagemaakte (zonder pas) telde een gratis vriend als
     vriend. De ontvanger haalt het gesprek op met zijn eigen sessie. */
  if (!msg.herhaald) sseToCustomer(ander, 'social', { kind: 'dm', from: req.session.key, codename: mijnNaam, text: msg.text,
    post: null, postId: msg.post ? msg.post.id : null, stuk: msg.stuk, at: msg.at });
  res.json({ ok: true, message: Object.assign({}, msg, { post: dmPost().voorLezer(req.session, msg.post) }) });
});

require('./bellen')(kern);

/* Snaps en 24-uurs verhalen staan in ./snaps.js (uitgeknipt op de 10 kB-grens,
   op de naad van het onderwerp). */
};
