/* Opslag, deel "merge": de drie-weg samenvoeging op item-niveau. Schrijven twee
   processen tegelijk naar DEZELFDE collectie (bijv. allebei een gezin toevoegen
   aan foundation.gezinnen, of allebei een sessie), dan voegen we hun wijzigingen
   per item samen in plaats van de hele collectie te overschrijven. base = onze
   laatst-gesynchroniseerde waarde, ours = ons geheugen, theirs = wat er nu in de
   store staat.
   - objecten (maps): sleutel voor sleutel; een kant die niet wijzigde geeft mee.
   - arrays met een id (of a+b bij connecties): als map op die sleutel mergen,
     zodat toevoegingen van beide kanten blijven en verwijderingen doorwerken.
   - overige arrays/scalars: de gewijzigde kant wint (anders de onze).
   Puur en zonder staat; gebruikt door zowel de SQLite- als de Postgres-opslag. */
const _j = x => JSON.stringify(x);
function itemSleutel(it) {
  if (!it || typeof it !== 'object') return null;
  if (it.id != null) return 'id:' + it.id;
  if (it.a != null && it.b != null) return 'ab:' + [it.a, it.b].sort().join('|');
  return null;
}
function soort(x) { return Array.isArray(x) ? 'array' : (x && typeof x === 'object' ? 'object' : 'scalar'); }
/* opBotsing (optioneel): wordt aangeroepen met het pad zodra BEIDE kanten
   hetzelfde blad anders wijzigden en de onze wint, of de ene kant verwijderde
   wat de andere wijzigde (dan blijft de wijziging en verdwijnt de verwijdering;
   de tweede herkeuring van C6). De uitkomst verandert er niet door -- merge3
   blijft puur -- maar een verloren update is dan niet meer stil. */
function merge3(base, ours, theirs, opBotsing, pad) {
  const botst = () => { if (opBotsing) { try { opBotsing(pad || ''); } catch (e) {} } };
  const dieper = (k) => (pad ? pad + '.' : '') + k;
  if (theirs === undefined || ours === undefined) {
    const blijft = theirs === undefined ? ours : theirs;
    if (base !== undefined && blijft !== undefined && _j(blijft) !== _j(base)) botst();
    return blijft;
  }
  if (soort(ours) !== soort(theirs) || (base !== undefined && soort(base) !== soort(ours))) {
    if (_j(ours) !== _j(base) && _j(theirs) !== _j(base) && _j(ours) !== _j(theirs)) botst();
    return _j(ours) !== _j(base) ? ours : theirs; // structuur veranderde: de gewijzigde kant
  }
  if (soort(ours) === 'scalar') {
    if (_j(ours) === _j(base)) return theirs;
    if (_j(theirs) === _j(base)) return ours;
    if (_j(ours) !== _j(theirs)) botst();
    return ours; // beide gewijzigd: de onze (laatste schrijver)
  }
  if (soort(ours) === 'object') {
    const res = {}, b = base || {};
    for (const k of new Set([...Object.keys(b), ...Object.keys(ours), ...Object.keys(theirs)])) {
      const bo = b[k], oo = ours[k], to = theirs[k];
      if (oo === undefined && bo !== undefined && _j(to) === _j(bo)) continue; // wij verwijderden
      if (to === undefined && bo !== undefined && _j(oo) === _j(bo)) continue; // zij verwijderden
      const m = merge3(bo, oo, to, opBotsing, dieper(k));
      if (m !== undefined) res[k] = m;
    }
    return res;
  }
  // arrays
  const b = base || [];
  const keybaar = [ours, theirs, b].every(arr => Array.isArray(arr) && arr.every(it => itemSleutel(it) != null));
  if (keybaar) {
    const mapVan = arr => { const m = new Map(); for (const it of arr) m.set(itemSleutel(it), it); return m; };
    const mb = mapVan(b), mo = mapVan(ours), mt = mapVan(theirs), res = new Map();
    for (const k of new Set([...mb.keys(), ...mo.keys(), ...mt.keys()])) {
      const bo = mb.get(k), oo = mo.get(k), to = mt.get(k);
      if (oo === undefined && mb.has(k) && _j(to) === _j(bo)) continue; // wij verwijderden
      if (to === undefined && mb.has(k) && _j(oo) === _j(bo)) continue; // zij verwijderden
      const m = merge3(bo, oo, to, opBotsing, dieper('[' + k + ']'));
      if (m !== undefined) res.set(k, m);
    }
    return volgorde(mb, mo, mt, res);
  }
  if (_j(ours) === _j(base)) return theirs;
  if (_j(theirs) === _j(base)) return ours;
  if (_j(ours) !== _j(theirs)) botst();
  return ours;
}
/* WAAR EEN RIJ HOORT als twee kanten dezelfde lijst veranderden. Wat vastligt (`vast`) houdt zijn volgorde, tenzij alleen de
   onze haar veranderde. Een rij die maar aan een kant staat, komt achter de buur die zij daar had; stond zij daar vooraan,
   dan vooraan, en achteraan, dan achteraan. Veel lijsten staan nieuwste vooraan en laten achteraan het oudste vallen
   (`unshift`, dan `slice(0, 300)`). Kwam een nieuwe rij hier achteraan, dan viel zij bij de volgende handeling van de
   lijst: een kassabon die nergens meer stond. Alle kanten zijn kaarten op eigen nummer; `uit` is wat er overblijft. */
function volgorde(basis, ons, vast, uit) {
  const samen = (a, b) => [...a.keys()].filter(k => b.has(k));
  const verzet = (nu) => { const toen = samen(basis, nu); return samen(nu, basis).some((k, i) => k !== toen[i]); };
  const [erbij, kern] = (verzet(ons) && !verzet(vast) ? [vast, ons] : [ons, vast]).map(m => samen(m, uit));
  const staat = new Set(kern), achter = new Map(), namen = [];
  let rij = namen;
  for (const k of erbij) { if (staat.has(k)) achter.set(k, rij = []); else rij.push(k); }
  const laatste = rij === namen ? [] : rij;
  for (const k of kern) { namen.push(k); if (achter.get(k) !== laatste) for (const x of achter.get(k) || []) namen.push(x); }
  return namen.concat(laatste).map(k => uit.get(k));
}
module.exports = { merge3, itemSleutel, soort, volgorde };
