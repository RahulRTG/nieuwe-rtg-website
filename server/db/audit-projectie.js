'use strict';
// Een projectie bezit de bytes van haar SQLite-snapshot, nooit een latere query.
// Gesloten pagina's (OMVANG rijen) zijn gecomprimeerd en onveranderlijk; alleen de staart groeit.
// Hoogstens vier pagina's tegelijk als objecten in RAM.
const { deflateRawSync, inflateRawSync } = process.getBuiltinModule('node:zlib');
const { hash } = process.getBuiltinModule('node:crypto');
const { parse } = JSON, { freeze, setPrototypeOf } = Object, sha = x => hash('sha256', x, 'base64'), utf8 = new TextDecoder();
const { ongemoeid, abVan, heel, zet, Waarde } = require('./audit-vorm');
const { Lijstval } = require('./audit-vallen');
const OMVANG = 128, CACHE = 4;
/* DE AFLEIDING PER RIJ, EEN KEER PER PAGINA (lijst[AFGELEID]).

   WAAR HET ONTHOUDEN OP RUST.
   1. De tekst van een pagina verandert nooit: toevoeging, nieuw epoch en een
      voorlopig beeld in een bundel zijn ANDERE pagina's, en retentie
      verschuift alleen het begin van de eerste pagina. Toch telt een uitkomst
      alleen zolang de sha256 van de inhoud gelijk is: beschadigd of vervangen
      geheugen valt dan op.
   2. De rij die de lijst uitdeelt, komt uit de tekst van haar EIGEN pagina:
      twee beelden kunnen onder een nummer een andere regel dragen, dus een
      staart die rijen erbij krijgt, krijgt een eigen kopie van de rijkaart;
      wat al was uitgedeeld, blijft dezelfde rij.
   Sneuvelt er een, dan keurt een onthouden controle iets anders goed dan de
   lezer ziet (test/sqlite-audit-snapshot, -rijen).

   WAT NAAR BUITEN GAAT, IS BEVROREN. Een pagina draagt alleen haar bevroren
   nummers, een beeld paginas, staart en lengte; bytes, som, staarttekst,
   rijkaart en het begin van een beeld staan in WeakMaps van deze instantie;
   een beeld van elders wordt geweigerd. `bereken` krijgt een VERSE rij; wat
   hij teruggeeft, wordt bevroren; gooit hij, dan wordt van die pagina niets
   onthouden.

   WAAR DE GRENS LIGT (DE GRENS VAN DE LAAG in ./audit-vorm.js). Tegen een
   haak ERBIJ, op een prototype of op een object van de laag: de ontvanger
   gaat mee; handlers en inhoud zonder prototype; descriptors zonder geerfde
   get of set; geen push; parse, hash, freeze en buffer-getter bij het laden
   gebonden; som en parse alleen over een goed gevormde string. Getoetst per
   vorm (test/audit-haakpunten), geen belofte over iedere haak. Wie decoder of
   zlib bijstuurt, ook voor het laden, ziet de tekst; in de toetsen gooit de
   lezing dan of geeft ze de echte rij. Buiten die grens en met RTG_ENC_KEY
   (./audit-sqlite.js) geldt dit niet.

   `hoogstens` begrenst de onbekende pagina's per aanroep. Is dat op, of is
   het voor het eerste uitpakken niet ongemoeid: null; wat gedaan is, blijft
   onthouden. */
const AFGELEID = Symbol.for('rtg.audit.afgeleid');
const PROEF = process.env.NODE_ENV === 'test' ? new WeakMap() : null;

module.exports = () => {
  const gelezen = new Map(), afleidingen = new WeakMap();
  const rijRefs = require('./audit-rijreferenties')();
  const inhoud = new WeakMap(), kaarten = new WeakMap(), eigen = { inhoud, kaarten };
  const begins = new WeakMap(); // beeld -> begin in zijn eerste pagina
  const beginVan = beeld => { const b = begins.get(beeld); if (b === undefined) throw new TypeError('Vreemd beeld.'); return b; };
  const vers = pagina => { const c = inhoud.get(pagina); // elke regel is geldige JSON
    if (!c.bytes) return parse('[' + c.tekst.join(',') + ']');
    const t = utf8.decode(inflateRawSync(new Uint8Array(c.bytes)));
    if (typeof t !== 'string' || !heel(t) || sha(t) !== c.som) throw new Error('Auditpagina wijkt af van haar som.');
    return parse(t); };
  // JSON kent geen kale regelovergang: de naad is eenduidig.
  const afdruk = pagina => { const c = inhoud.get(pagina); return sha(c.bytes || c.tekst.join('\n')); };
  function waarden(pagina) {
    let lijst = gelezen.get(pagina);
    if (lijst) gelezen.delete(pagina);
    else {
      // Een vastgehouden rij blijft dezelfde, ook na cacheverdringing.
      const refs = kaarten.get(pagina);
      lijst = vers(pagina);
      for (let i = 0; i < lijst.length; i++) {
        const v = lijst[i]; if (!v || typeof v !== 'object') continue;
        const nr = pagina.nummers[i], oud = refs.get(nr)?.deref();
        if (oud) lijst[i] = oud;
        else {
          const ref = new WeakRef(v); refs.set(nr, ref);
          if (inhoud.get(pagina).bytes) rijRefs.volg(v, refs, nr, ref);
        }
      }
    }
    gelezen.set(pagina, lijst);
    if (gelezen.size > CACHE) gelezen.delete(gelezen.keys().next().value);
    return lijst;
  }
  function pagina(nummers, tekst, dicht, kaart) {
    let c = { __proto__: null, tekst: freeze(tekst) };
    if (dicht) {
      const ruw = '[' + tekst.join(',') + ']', geperst = deflateRawSync(ruw);
      // Eigen kopie; geen methode van geperst opgezocht.
      const bytes = Buffer.from(abVan(new Uint8Array(geperst)));
      c = { __proto__: null, bytes, som: sha(ruw) };
    }
    const p = freeze({ nummers: freeze(nummers) });
    inhoud.set(p, c); kaarten.set(p, kaart || new Map());
    if (dicht) rijRefs.sluit(kaarten.get(p));
    PROEF?.set(p, eigen);
    return p;
  }
  function volgende(oud, nieuw, minimum) {
    if (minimum === null) { oud = null; nieuw = []; }
    if (oud) beginVan(oud); else gelezen.clear();
    // Nummers lopen op.
    const op = oud?.paginas || [], blijft = p => p.nummers.at(-1) >= minimum;
    let paginas = !op.length || blijft(op[0]) ? op : op.filter(blijft);
    const staart = oud?.staart, kaart = staart && kaarten.get(staart), kort = staart && !(staart.nummers[0] >= minimum);
    // Een door retentie korte staart houdt geen verdwenen nummers vast; met
    // rijen erbij een eigen kopie (invariant 2). Alleen de eerste pagina draagt
    // rijen van de oude staart: zij krijgt de kaart.
    let refs = kort ? new Map([...kaart].filter(([nr]) => nr >= minimum)) : staart && nieuw.length ? new Map(kaart) : kaart;
    // Per kolom, geen object per rij.
    let nrs = staart?.nummers || [], tk = staart ? inhoud.get(staart).tekst : [];
    if (kort) { const houd = (_, i) => staart.nummers[i] >= minimum; nrs = nrs.filter(houd); tk = tk.filter(houd); }
    if (!nrs.length) refs = null;
    nrs = [...nrs, ...nieuw.map(r => r.nr)]; tk = [...tk, ...nieuw.map(r => r.tekst)]; // geen push
    while (nrs.length >= OMVANG) { paginas = [...paginas, pagina(nrs.splice(0, OMVANG), tk.splice(0, OMVANG), true, refs)]; refs = null; }
    const over = nrs.length ? pagina(nrs, tk, false, refs) : null;
    const eerste = paginas.length ? paginas[0].nummers : nrs;
    let begin = 0;
    while (begin < eerste.length && eerste[begin] < minimum) begin++;
    const beeld = freeze({ paginas: freeze(paginas), staart: over, lengte: paginas.length * OMVANG + nrs.length - begin });
    begins.set(beeld, begin);
    return beeld;
  }
  function afgeleid(alle, begin, omgekeerd, bereken, hoogstens) {
    if (typeof bereken !== 'function') throw new TypeError('Een afleiding vraagt een functie per rij.');
    let kaart = afleidingen.get(bereken);
    if (!kaart) afleidingen.set(bereken, kaart = new WeakMap());
    let erbij = 0, af = false, mocht;
    const pers = Array.from({ __proto__: null, length: alle.length }, (_, j) => {
      if (af) return null;
      const p = alle[j], nu = afdruk(p), oud = kaart.get(p);
      let per = oud && oud.afdruk === nu ? oud.per : null;
      if (!per) {
        if (erbij++ >= hoogstens || !(mocht ||= ongemoeid())) { af = true; return null; }
        per = vers(p);
        const schoon = ongemoeid();
        for (let i = 0; i < per.length; i++) per[i] = freeze(bereken(per[i]));
        if (schoon && ongemoeid()) kaart.set(p, { afdruk: nu, per });
      }
      return per;
    });
    if (af) return null;
    const uit = setPrototypeOf([], null); // tot zij vol is: geen index-setter
    let k = 0;
    for (let j = 0; j < pers.length; j++) for (let i = j ? 0 : begin; i < pers[j].length; i++) uit[k++] = pers[j][i];
    setPrototypeOf(uit, Array.prototype);
    return omgekeerd ? uit.reverse() : uit;
  }
  function lijst(beeld, omgekeerd) {
    const begin = beginVan(beeld);
    const { paginas, staart, lengte } = beeld;
    const leid = (bereken, hoogstens) => afgeleid(staart ? [...paginas, staart] : paginas, begin, omgekeerd, bereken, hoogstens);
    const index = k => typeof k === 'string' && /^(0|[1-9][0-9]*)$/.test(k)
      && Number(k) < lengte ? Number(k) : -1;
    function lees(i) {
      const a = begin + (omgekeerd ? lengte - 1 - i : i), j = (a - a % OMVANG) / OMVANG;
      return waarden(j < paginas.length ? paginas[j] : staart)[a % OMVANG];
    }
    return new Proxy([], new Lijstval( // erft van GEEN
      (o, k, r) => k === 'length' ? lengte : k === AFGELEID ? leid
        : index(k) < 0 ? Reflect.get(o, k, r) : lees(index(k)),
      (o, k) => index(k) >= 0 || Reflect.has(o, k),
      () => [...Array.from({ __proto__: null, length: lengte }, (_, i) => String(i)), 'length'],
      (o, k) => { const d = Reflect.getOwnPropertyDescriptor(o, k);
        if (k !== 'length') return index(k) < 0 ? d : new Waarde(lees(index(k)), false, true, true);
        // Erft d geen get of set: d zelf (sneller in V8).
        if ('get' in d || 'set' in d) return new Waarde(lengte, d.writable, d.enumerable, d.configurable);
        d.value = lengte; return d; }));
  }
  return { volgende, lijst, vers, afdruk, beginVan }; // de laatste drie: ./audit-stukken.js
};
zet(module.exports, 'AFGELEID', AFGELEID);
if (PROEF) zet(module.exports, 'proef', { kaart: p => PROEF.get(p)?.kaarten.get(p), inhoud: p => PROEF.get(p)?.inhoud.get(p) });
