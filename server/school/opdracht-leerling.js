/* School (deelmodule): inleveropdrachten, de kant van de LEERLING.

   Zelfde opdrachten als in ./opdracht.js, met de poort van het gezin. Een ouder
   kijkt mee maar levert niet in: het werk is van het kind.

   Een leerling ziet van een klasgenoot alleen de TEKST die hij moet lezen, en
   nooit een naam, foto of pdf. Van zijn eigen beoordeling ziet hij alles, de
   rubric al voordat hij begint. */
const { datumIn } = require('../kern/tijdzone');
const { datum } = require('../lib/klok');
const { inzendingVan, groepVan, deadlineVoor, kanInleveren } = require('../kern/opdracht');
const { toonbaar, klaargezet, kies, opnameVan, magIets, termijnVan, inWoorden, gesproken } = require('./bijlage-regels');
const { reactiesVoor } = require('./opdracht-reactie');

const MAX_TEKST = 20000;
const MAX_VERSIES = 10;

module.exports = (sctx) => {
  const { router, save, rid, nu, schoon, eigenVeld, klasLeerling, S } = sctx;
  const vandaag = () => datumIn(datum());

  const zoek = (k, id) => (k.opdrachten || []).find(x => x.id === String(id || '')) || null;

  function beeld(k, o, l) {
    const w = inzendingVan(o, l.sleutel);
    const kan = kanInleveren(o, l.sleutel, vandaag());
    const naam = (s) => ((k.leerlingen || []).find(x => x.sleutel === s) || {}).naam || 'oud-klasgenoot';
    const paren = (o.peer && o.peer.paren) || [];
    return { id: o.id, titel: o.titel, uitleg: o.uitleg, vak: o.vak, deadline: deadlineVoor(o, l.sleutel),
      rubric: o.rubric, kanInleveren: kan.mag, waaromNiet: kan.mag ? null : kan.waarom,
      groep: groepVan(o, l.sleutel).filter(s => s !== l.sleutel).map(naam),
      stand: w ? w.stand : 'nog-niet', versies: w ? w.versies.length : 0,
      tekst: w ? w.versies[w.versies.length - 1].tekst : '',
      magBijlagen: !!o.magBijlagen, magOpname: opnameVan(o), anoniem: !!o.anoniem, bijlagen: w ? toonbaar(o, w.versies[w.versies.length - 1].bijlagen) : [],
      bijlagenBlijven: inWoorden(termijnVan(k.schoolCode ? eigenVeld(S(), k.schoolCode) : null)),
      klaargezet: toonbaar(o, klaargezet(o, l.sleutel).map(b => b.id)),
      gesproken: w ? toonbaar(o, gesproken(o, w).filter(b => b.vrij).map(b => b.id)) : [],
      terug: w && w.stand === 'terug' ? w.terug.feedback : null,
      beoordeling: w && w.beoordeling ? { scores: w.beoordeling.scores, feedback: w.beoordeling.feedback, cijfer: w.beoordeling.cijfer } : null,
      teLezen: paren.filter(p => p.van === l.sleutel && !p.at).map(p => {
        const ander = eigenVeld(o.werk, p.voor);
        return { id: p.id, tekst: ander ? ander.versies[ander.versies.length - 1].tekst : '' };
      }),
      vanKlasgenoten: w ? paren.filter(p => p.voor === w.id && p.vrij).map(p => ({ sterk: p.sterk, tip: p.tip })) : [] };
  }

  router.post('/school/opdracht/mijn', (req, res) => {
    const v = klasLeerling(req, res, false); if (!v) return;
    res.json({ ok: true, opdrachten: (v.k.opdrachten || []).map(o => Object.assign(beeld(v.k, o, v.l), { reacties: reactiesVoor(v.k, o, v.l, !!req.body.profielId) })) });
  });

  router.post('/school/opdracht/inleveren', (req, res) => {
    const v = klasLeerling(req, res, true); if (!v) return;
    const { k, l } = v;
    const o = zoek(k, req.body.opdrachtId);
    if (!o) return res.status(404).json({ error: 'Opdracht niet gevonden.' });
    const kan = kanInleveren(o, l.sleutel, vandaag());
    if (!kan.mag) return res.status(409).json({ error: kan.waarom });
    /* Te lang wordt geweigerd en niet afgekapt: een verslag zonder slot
       inleveren zonder dat iemand het zegt, is het ergste wat hier kan. */
    const ruw = String(req.body.tekst == null ? '' : req.body.tekst);
    if (ruw.length > MAX_TEKST) return res.status(400).json({ error: 'Je werk is te lang (' + ruw.length + ' tekens; het mag tot ' + MAX_TEKST + ').' });
    const tekst = schoon(ruw, MAX_TEKST);
    let w = inzendingVan(o, l.sleutel);
    const mee = kies(o, w, l.sleutel, magIets(o) ? req.body.bijlagen : []);
    if (mee.error) return res.status(400).json({ error: mee.error });
    if (!tekst && !mee.ids.length) return res.status(400).json({ error: 'Er staat nog niets in je werk.' });
    const laatste = w && w.versies[w.versies.length - 1];
    if (laatste && laatste.tekst === tekst && (laatste.bijlagen || []).join() === mee.ids.join()) return res.json({ ok: true, ongewijzigd: true, opdracht: beeld(k, o, l) });
    if (w && w.versies.length >= MAX_VERSIES) return res.status(409).json({ error: 'Je hebt al ' + MAX_VERSIES + ' versies ingeleverd. Vraag je leraar om hulp.' });
    /* Klasgenoten lezen dit werk al. Een andere tekst eronder schuiven zou hun
       feedback over iets anders laten gaan; terugsturen door de leraar kan wel. */
    if (w && w.stand === 'ingeleverd' && o.peer) return res.status(409).json({ error: 'Je klasgenoten lezen je werk nu. Je leraar kan het naar je terugsturen.' });
    if (!w) {
      const id = rid(6);
      w = o.werk[id] = { id, leden: groepVan(o, l.sleutel).slice(), versies: [], stand: 'ingeleverd', beoordeling: null };
    }
    const dag = deadlineVoor(o, l.sleutel);
    w.versies.push({ tekst, bijlagen: mee.ids, at: nu(), naDeadline: !!(dag && vandaag() > dag) });
    w.stand = 'ingeleverd'; w.terug = null;
    save();
    res.json({ ok: true, opdracht: beeld(k, o, l) });
  });

  router.post('/school/opdracht/peer-geef', (req, res) => {
    const v = klasLeerling(req, res, true); if (!v) return;
    const o = zoek(v.k, req.body.opdrachtId);
    const p = o && o.peer && o.peer.paren.find(x => x.id === String(req.body.peerId || '') && x.van === v.l.sleutel);
    if (!p) return res.status(404).json({ error: 'Dit werk is niet aan jou gegeven om te lezen.' });
    if (p.at) return res.status(409).json({ error: 'Je hebt hier al feedback op gegeven.' });
    const sterk = schoon(req.body.sterk, 600), tip = schoon(req.body.tip, 600);
    if (!sterk || !tip) return res.status(400).json({ error: 'Schrijf op wat er sterk is en geef een tip. Allebei, want zo heeft de ander er iets aan.' });
    p.sterk = sterk; p.tip = tip; p.at = nu();
    save();
    res.json({ ok: true, uitleg: 'Dank je. Je leraar leest het eerst, en dan gaat het zonder jouw naam naar je klasgenoot.' });
  });
};
