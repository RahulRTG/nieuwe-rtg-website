/* School (deelmodule): een vastgestelde leerlijn of cursus in een klas. Hoort bij
   ./leerlijn.js.

   1. DE LESSEN KOMEN ALS CONCEPT. De leraar kijkt ze na en zet ze zelf open; ook
      het meelezen van een collega blijft dan gelden.
   2. TWEE KEER STARTEN GEEFT GEEN DUBBELE LESSEN. Alleen wat er nog niet staat
      komt erbij. Is een les in een nieuwe versie veranderd, dan komt de nieuwe
      NAAST de oude: in de oude zit werk van kinderen, en de leraar kiest.
   3. DE KLAS HOUDT HAAR EIGEN AFSPRAAK. Naam, blokken en doelen worden
      overgenomen zoals ze waren; een latere wijziging verandert niet stil wat
      een leerling als leerlijn ziet.
   4. GEEN PERCENTAGE EN GEEN VERGELIJKING. Een leerling ziet zijn eigen blokken;
      de leraar ziet per les hoeveel leerlingen hem af hebben, niet wie. */
'use strict';
const { DOELEN } = require('../kern/leerstof');
const { moduleAf } = require('../kern/lesroute');
const { kopieerStukken } = require('./lesmateriaal-kopie');
const { huidig, lessenIn } = require('./leerlijn-regels');

const MAX_MODULES = 100, MAX_OPDRACHTEN = 200;
const DAG = /^\d{4}-\d{2}-\d{2}$/;
const plusWeken = (dag, n) => new Date(Date.parse(dag + 'T12:00:00Z') + n * 7 * 86400000).toISOString().slice(0, 10);
const echteDag = (d) => DAG.test(d) && !Number.isNaN(Date.parse(d + 'T12:00:00Z')) && plusWeken(d, 0) === d;

const inKlas = (k, lijnId) => (k.modules || []).filter(m => m.lijn && m.lijn.id === lijnId);

/* Wat de leerling ziet: zijn leerlijnen met blokken, en welke les waarin zit. */
function voorLeerling(k, isAf) {
  const zicht = (k.modules || []).filter(m => m.zichtbaar && m.lijn);
  return (k.leerlijnen || []).filter(x => zicht.some(m => m.lijn.id === x.id)).map(x => ({ id: x.id, naam: x.naam, soort: x.soort, eind: x.eind,
    blokken: x.blokken.map(y => { const lessen = zicht.filter(m => m.lijn.id === x.id && m.lijn.blok === y.id);
      return { titel: y.titel, tekst: y.tekst, leert: y.doelen.filter(d => DOELEN[d]).map(d => DOELEN[d].naam).concat(y.eigen),
        lessen: lessen.map(m => m.id), af: !!lessen.length && lessen.length >= y.lessen.length && lessen.every(isAf) }; }) }));
}

module.exports = (sctx, { lijnen }) => {
  const { router, save, rid, nu, S, eigenVeld, klasVan } = sctx;
  const schoolVanKlas = (k) => (k.schoolCode ? eigenVeld(S(), k.schoolCode) || null : null);
  const GEEN = 'Deze klas hoort niet bij een school, dus er zijn geen leerlijnen van de school.';

  router.post('/school/leerlijn/klas', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const sch = schoolVanKlas(k);
    if (!sch) return res.json({ ok: true, leerlijnen: [], uitleg: GEEN });
    const t = nu(), uit = [];
    for (const x of lijnen(sch)) {
      const v = huidig(x), hier = (k.leerlijnen || []).find(y => y.id === x.id) || null;
      if (!v || (x.gesloten && !hier)) continue;
      const mods = inKlas(k, x.id), staat = new Set(mods.map(m => m.lijn.les));
      uit.push({ id: x.id, naam: v.opzet.naam, soort: v.opzet.soort, voor: v.opzet.voor, vak: v.opzet.vak, eind: v.opzet.eind, versie: v.versie, gesloten: x.gesloten,
        gestart: hier ? { versie: hier.versie, at: hier.at } : null, nieuw: lessenIn(v.opzet.blokken).filter(id => !staat.has(id)).length,
        blokken: v.opzet.blokken.map(y => ({ id: y.id, titel: y.titel, weken: y.weken, lessen: y.lessen.length,
          inKlas: mods.filter(m => m.lijn.blok === y.id).map(m => ({ moduleId: m.id, titel: m.titel, zichtbaar: m.zichtbaar, eerdere: !y.lessen.includes(m.lijn.les),
            af: (k.leerlingen || []).filter(l => moduleAf(k, m, l.sleutel, t)).length })) })) });
    }
    res.json({ ok: true, leerlingen: (k.leerlingen || []).length, leerlijnen: uit.sort((p, q) => p.naam.localeCompare(q.naam)) });
  });

  router.post('/school/leerlijn/start', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const sch = schoolVanKlas(k);
    if (!sch) return res.status(400).json({ error: GEEN });
    const x = lijnen(sch).find(y => y.id === String(req.body.leerlijnId || '')), v = x && huidig(x);
    if (!v) return res.status(404).json({ error: 'Deze leerlijn is niet vastgesteld.' });
    if (x.gesloten) return res.status(409).json({ error: 'De directie heeft deze leerlijn gesloten.' });
    const blokId = String(req.body.blokId || '');
    if (blokId && !v.opzet.blokken.some(y => y.id === blokId)) return res.status(404).json({ error: 'Dit blok zit niet in de leerlijn.' });
    const start = String(req.body.start || '').trim();
    if (start && !echteDag(start)) return res.status(400).json({ error: 'Schrijf de eerste dag als JJJJ-MM-DD.' });

    const mods = [], opdrachten = [], koppel = [], hier = inKlas(k, x.id); let weken = 0, vernieuwd = 0, vorige = null;
    for (const y of v.opzet.blokken) {
      for (const lesId of y.lessen) {
        const staat = hier.find(m => m.lijn.les === lesId);
        if (staat) { vorige = staat.id; continue; }
        if (blokId && y.id !== blokId) continue;
        const les = x.lessen[lesId], plek = { id: x.id, blok: y.id, les: lesId, bron: les.bron, versie: v.versie };
        // de klas waar deze les vandaan komt, heeft hem al
        const zelf = (k.modules || []).find(m => m.id === les.bron && !m.lijn);
        if (zelf) { koppel.push([zelf, plek]); vorige = zelf.id; continue; }
        const c = kopieerStukken(les.stukken, les.opdrachten, sctx);
        // elke eerdere vorm van deze les, ook als de klas een versie oversloeg
        if (hier.some(m => m.lijn.bron === les.bron)) vernieuwd++;
        const m = { id: rid(5), at: nu(), gedaan: {}, titel: les.titel, intro: les.intro, vanaf: start ? plusWeken(start, weken) : null,
          na: req.body.volgorde === true ? vorige : null, zichtbaar: false, stukken: c.stukken, lijn: plek };
        mods.push(m); opdrachten.push(...c.opdrachten); vorige = m.id;
      }
      weken += y.weken || 0;
    }
    const oud = (k.leerlijnen || []).find(y => y.id === x.id);
    if (!mods.length && !koppel.length && oud && oud.versie === v.versie) return res.json({ ok: true, ongewijzigd: true, nieuw: 0, vernieuwd: 0, uitleg: 'Alle lessen van deze leerlijn staan al in de klas.' });
    if ((k.modules || []).length + mods.length > MAX_MODULES) return res.status(400).json({ error: 'Deze klas kan nog ' + Math.max(0, MAX_MODULES - (k.modules || []).length) + ' modules hebben. Kies een blok in plaats van de hele leerlijn.' });
    if ((k.opdrachten || []).length + opdrachten.length > MAX_OPDRACHTEN) return res.status(400).json({ error: 'Er is in deze klas geen plaats meer voor de opdrachten uit deze leerlijn. Kies een blok.' });
    for (const [m, plek] of koppel) m.lijn = plek;
    k.modules = (k.modules || []).concat(mods);
    k.opdrachten = opdrachten.concat(k.opdrachten || []);
    k.leerlijnen = (k.leerlijnen || []).filter(y => y.id !== x.id).concat([Object.assign(JSON.parse(JSON.stringify(v.opzet)), { id: x.id, versie: v.versie, at: oud ? oud.at : nu() })]);
    save();
    res.json({ ok: true, nieuw: mods.length, vernieuwd, uitleg: (koppel.length ? koppel.length + (koppel.length === 1 ? ' les was' : ' lessen waren') + ' al van deze klas en ' + (koppel.length === 1 ? 'hoort' : 'horen') + ' nu bij de leerlijn. ' : '') + (mods.length === 1 ? 'Er staat 1 les' : 'Er staan ' + mods.length + ' lessen') + ' als concept bij de modules van deze klas. De klas ziet ze pas als u ze zichtbaar maakt.' +
      (vernieuwd ? ' ' + vernieuwd + ' daarvan ' + (vernieuwd === 1 ? 'is een nieuwe versie van een les die er al stond' : 'zijn nieuwe versies van lessen die er al stonden') + '; de oude blijft staan tot u hem verwijdert.' : '') +
      (start && weken ? ' De dagen zijn geteld in schoolweken zonder vakanties; pas ze aan waar dat nodig is.' : '') });
  });
};
Object.assign(module.exports, { voorLeerling });
