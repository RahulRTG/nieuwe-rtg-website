'use strict';

/* Het leesgezag van de Academy: eigen vragen blijven bij de lezer, het
   organisatiebeeld vraagt een bestuursrol. Schrijven staat in leerhuis.js. */
const { relatieActief } = require('../kern/leerhuis/oordeel');
const { metNamen } = require('../kern/leerhuis/namen');
const { eigenVeld } = require('../kern/util');

/* Wat een LID mag vragen, en wat alleen het bestuur van de organisatie mag
   lezen. Een lezer zonder relatie met de organisatie leest niets: ook dat is
   isolatie (grondwet 16). */
const WERK = ['trainerCockpit', 'managerCockpit', 'assessorWerk', 'kennisWerk', 'curriculumWerk', 'eigenaarWerk', 'certificaatWerk', 'trainerWerk', 'kwaliteitWerk'];
const EIGEN_VRAGEN = ['mijn', 'vakstaat', ...WERK, 'waaromLeren', 'waaromVerversen',
  'waaromNietGereed', 'geschiktheid', 'loopbaan', 'waaromTrainer', 'grond', 'uitkomst'];
const BESTUURSVRAGEN = ['gereedheid', 'eenheid', 'wieGeraakt', 'reconstrueer', 'certStand', 'schaduw', 'startpakket'];
const LEESROLLEN = ['ACADEMY_OWNER', 'QUALITY_AUTHORITY', 'KNOWLEDGE_OWNER', 'ASSESSMENT_AUTHORITY'];

module.exports = ({ actor, leerhuis, volwassenLid, naamVan, schaduw }) =>
  (req, res) => {
    const door = actor(req, res); if (!door) return;
    const b = req.body || {};
    const org = String(b.org || '');
    const vraag = String(b.vraag || '');
    const st = leerhuis.stand(org);
    if (!st.org) return res.status(404).json({ error: 'Deze organisatie heeft geen leerhuis.' });
    /* De regel uit de kern, geen kopie (routetoets 8). */
    if (!relatieActief(st, door)) return res.status(403).json({ error: 'U heeft geen lopende relatie met deze organisatie.' });
    const l = leerhuis.lees;
    if (EIGEN_VRAGEN.includes(vraag)) {
      /* Altijd over DE LEZER zelf; wie niet aantoonbaar 18+ is, ziet geen niveaulabel (B5). */
      const zonderNiveau = (v) => (volwassenLid(door) || !v) ? v
        : Object.assign({}, v, { vaardigheden: (v.vaardigheden || []).map(x => Object.assign({}, x, { niveau: null })) });
      const a = { mijn: () => { const m = l.mijn(org, door); return Object.assign({}, m, { VAARDIGHEDEN: zonderNiveau(m.VAARDIGHEDEN) }); },
        vakstaat: () => zonderNiveau(l.vakstaat(org, door)),
        /* Het werk per rol, met mensen op codenaam (namen.js). */
        ...Object.fromEntries(WERK.map(w => [w, () => metNamen(l[w](org, door), naamVan)])),
        waaromLeren: () => l.waaromLeren(org, door, String(b.curriculum || '')), waaromVerversen: () => l.waaromVerversen(org, door),
        waaromNietGereed: () => l.waaromNietGereed(org, door, String(b.rol || '')),
        geschiktheid: () => l.geschiktheid(org, door, String(b.handeling || '')), loopbaan: () => l.loopbaan(org, door, String(b.rol || '')),
        waaromTrainer: () => l.waaromTrainer(org, String(b.trainer || door), String(b.curriculum || '')),
        grond: () => l.grond(org, String(b.tekst || '')),
        /* Navragen voor opnieuw proberen, maar alleen over de EIGEN sleutels. */
        uitkomst: () => { const r = eigenVeld(st.sleutels, b.sleutel);
          return r && r.door === door ? leerhuis.uitkomst(org, String(b.sleutel)) : { bekend: false }; } }[vraag];
      return res.json({ ok: true, vraag, antwoord: a() });
    }
    if (BESTUURSVRAGEN.includes(vraag)) {
      if (!LEESROLLEN.some(r => (st.bestuur[door] || []).includes(r)))
        return res.status(403).json({ error: 'Het organisatiebrede beeld is voor het bestuur van de Academy.' });
      const a = { gereedheid: () => l.gereedheid(org, b.eisen || {}), eenheid: () => l.eenheid(org),
        wieGeraakt: () => l.wieGeraakt(org, String(b.kennis || ''), b.klasse || null),
        reconstrueer: () => l.reconstrueer(org, String(b.certificaat || '')), certStand: () => l.certStand(org, String(b.certificaat || '')), schaduw: () => schaduw.stand(),
        startpakket: () => l.startpakket(org, b.pakket) }[vraag];
      return res.json({ ok: true, vraag, antwoord: a() });
    }
    res.status(400).json({ error: 'Onbekende vraag.', vragen: EIGEN_VRAGEN.concat(BESTUURSVRAGEN) });
   };
