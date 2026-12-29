/* School (deelmodule): een collega leest een lesmodule mee voordat de klas hem
   ziet. Hoort bij ./lesmateriaal.js.

   1. VIER OGEN ZIJN VAN TWEE MENSEN. Wie het vraagt of de klas zelf geeft, kan
      niet het oordeel geven.
   2. HET OORDEEL HOORT BIJ DEZE TEKST. Verandert er daarna iets in de module,
      dan geldt het niet meer; een akkoord op iets anders is geen akkoord.
   3. DE SCHOOL KIEST OF HET MOET. Standaard is het een aanbod. Zet de directie
      het aan, dan wordt een module pas zichtbaar na een akkoord. Wat al
      zichtbaar was, blijft staan tot iemand het wijzigt.
   4. HET GAAT OVER DE LES EN NIET OVER DE LERAAR. Er is geen telling per leraar
      en geen score. */
'use strict';
const { createHash } = require('node:crypto');

/* Wat de klas te zien krijgt, in een merk. De dag en de volgorde horen er niet
   bij: die veranderen de inhoud niet. */
const merkVan = (m) => createHash('sha256').update(JSON.stringify([m.titel, m.intro || '',
  (m.stukken || []).map(s => [s.soort, s.titel, s.tekst, s.url, s.ref, s.doel, s.gebruik])])).digest('hex').slice(0, 24);

const geldt = (m) => !!(m.meelees && m.meelees.oordeel && m.meelees.oordeel.merk === merkVan(m));
const akkoord = (m) => geldt(m) && m.meelees.oordeel.akkoord;

/* Wat het scherm van de leraar mag weten. */
function standVan(m) {
  const x = m.meelees;
  if (!x) return null;
  if (x.oordeel) return { stand: !geldt(m) ? 'verouderd' : x.oordeel.akkoord ? 'akkoord' : 'aanpassen', naam: x.oordeel.naam, opmerking: x.oordeel.opmerking, at: x.oordeel.at };
  return x.vraag ? { stand: 'gevraagd', at: x.vraag.at } : null;
}

const MOET = 'Uw school laat een collega meelezen voordat de klas een module ziet. Bewaar hem als concept en vraag een collega.';

module.exports = (sctx, { zoek }) => {
  const { router, save, nu, schoon, eigenVeld, klasVan, schoolVan, personeelVan, K, S } = sctx;
  const schoolVanKlas = (k) => (k.schoolCode ? eigenVeld(S(), k.schoolCode) || null : null);

  router.post('/school/module/meelees-vraag', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const sch = schoolVanKlas(k);
    if (!sch) return res.status(400).json({ error: 'Deze klas hoort niet bij een school, dus er is geen collega om te vragen.' });
    const m = zoek(k, req.body.moduleId);
    if (!m) return res.status(404).json({ error: 'Module niet gevonden.' });
    if (!m.stukken.length) return res.status(400).json({ error: 'Er zit nog niets in deze module.' });
    if (geldt(m)) return res.json({ ok: true, ongewijzigd: true, meelees: standVan(m) });
    const tok = String(req.body.leraarToken || req.body.personeelToken || req.body.beheerToken || '');
    const p = Object.values(sch.personeel || {}).find(x => x.token === tok);
    if (m.meelees && !m.meelees.oordeel) return res.json({ ok: true, ongewijzigd: true, meelees: standVan(m) });
    m.meelees = { vraag: { door: p ? p.id : null, naam: p ? p.naam : k.leraar || 'Directie', at: nu() }, oordeel: null };
    save();
    res.json({ ok: true, meelees: standVan(m) });
  });

  // de collega: actief op deze school
  function collega(req, res) {
    const v = personeelVan(req, res); if (!v) return null;
    if (v.p.status !== 'actief') { res.status(403).json({ error: 'De school moet je aanmelding eerst goedkeuren.' }); return null; }
    return v;
  }
  // de eigen klas, en wat je zelf vroeg, leest een ander
  const vanJezelf = (k, m, p) => k.leraarId === p.id || (k.leraren || []).some(x => x.id === p.id) || (m.meelees && m.meelees.vraag && m.meelees.vraag.door === p.id);
  const open = (m) => !!(m.meelees && m.meelees.vraag && !m.meelees.oordeel);

  router.post('/school/module/meelees-lijst', (req, res) => {
    const v = collega(req, res); if (!v) return;
    const uit = [];
    for (const k of Object.values(K())) if (k.schoolCode === v.sch.code) for (const m of k.modules || [])
      if (open(m) && !vanJezelf(k, m, v.p)) uit.push({ klasCode: k.code, klas: k.naam, moduleId: m.id, titel: m.titel, intro: m.intro, merk: merkVan(m),
        gevraagdDoor: m.meelees.vraag.naam, at: m.meelees.vraag.at,
        stukken: m.stukken.map(s => ({ soort: s.soort, titel: s.titel, tekst: s.tekst, url: s.url, gebruik: s.gebruik })) });
    uit.sort((a, b) => String(a.at).localeCompare(String(b.at)));
    res.json({ ok: true, modules: uit.slice(0, 50), aantal: uit.length });
  });

  router.post('/school/module/meelees-oordeel', (req, res) => {
    const v = collega(req, res); if (!v) return;
    const k = eigenVeld(K(), String(req.body.klasCode || '').trim().toUpperCase());
    const m = k && k.schoolCode === v.sch.code ? zoek(k, req.body.moduleId) : null;
    if (!m || !m.meelees) return res.status(404).json({ error: 'Deze module staat niet meer klaar om mee te lezen.' });
    if (vanJezelf(k, m, v.p)) return res.status(403).json({ error: 'Dit is uw eigen les. Een collega leest mee.' });
    if (typeof req.body.akkoord !== 'boolean') return res.status(400).json({ error: 'Kies: akkoord, of eerst aanpassen.' });
    const opmerking = schoon(req.body.opmerking, 1000);
    if (!req.body.akkoord && !opmerking) return res.status(400).json({ error: 'Schrijf erbij wat er beter kan.' });
    if (req.body.merk !== merkVan(m)) return res.status(409).json({ error: 'De module is intussen gewijzigd. Lees hem opnieuw.' });
    const oud = m.meelees.oordeel;
    if (oud && geldt(m)) {
      if (oud.door === v.p.id && oud.akkoord === req.body.akkoord && oud.opmerking === opmerking) return res.json({ ok: true, ongewijzigd: true });
      if (oud.door !== v.p.id) return res.status(409).json({ error: 'Een andere collega heeft al meegelezen.' });
    }
    m.meelees.oordeel = { door: v.p.id, naam: v.p.naam, akkoord: req.body.akkoord, opmerking, at: nu(), merk: merkVan(m) };
    save();
    res.json({ ok: true });
  });

  router.post('/school/directie/meelezen', (req, res) => {
    const sch = schoolVan(req, res); if (!sch) return;
    if (typeof req.body.verplicht !== 'boolean') return res.status(400).json({ error: 'Kies: verplicht of niet verplicht.' });
    if (!!sch.meelezenVerplicht === req.body.verplicht) return res.json({ ok: true, verplicht: req.body.verplicht, ongewijzigd: true });
    sch.meelezenVerplicht = req.body.verplicht;
    sctx.log(sch, { naam: 'Directie', rollen: ['directie'] }, 'meelezen', req.body.verplicht ? 'verplicht' : 'niet verplicht', 'lesmodules laten meelezen');
    save();
    res.json({ ok: true, verplicht: req.body.verplicht });
  });

  /* De poort voor ./lesmateriaal.js: een fout, of null als hij open mag. */
  function magOpen(k, oud, velden) {
    const sch = schoolVanKlas(k);
    if (!velden.zichtbaar || !sch || !sch.meelezenVerplicht) return null;
    const straks = Object.assign({}, oud, velden);
    if (oud && oud.zichtbaar && merkVan(oud) === merkVan(straks)) return null; // stond al open en verandert niet
    return akkoord(straks) ? null : MOET;
  }
  return { magOpen, moet: (k) => !!(schoolVanKlas(k) || {}).meelezenVerplicht };
};
Object.assign(module.exports, { merkVan, standVan, akkoord });
