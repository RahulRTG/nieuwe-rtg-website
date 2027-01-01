/* Kern-module "ledenbalie-klacht": DE KLACHT VAN HET LID ZELF, en wat er daarna
   mee gebeurt. Zelfde lijst als ./ledenbalie-zaken.js (balieKlachten); dit is de
   ingang die ontbrak. Een klacht bestond alleen als een medewerker hem intikte,
   het lid hoorde er nooit meer iets van, en tegen het besluit was geen weg.

   DE LUS: indienen bij een eigen bestelling, rit of boeking -> een mens aan de
   balie beslist, met uitleg -> het lid hoort elke stap -> is het lid het er niet
   mee eens, dan kan dat EEN keer, en kijkt een ANDERE medewerker opnieuw.

   DRIE REGELS.
   - Alleen over iets van het lid zelf. `eigenHandeling` zoekt het op in dezelfde
     lijst die het lid ziet; een ref van een ander bestaat hier niet.
   - Een besluit vraagt uitleg, want het lid leest hem. Wie besliste ziet het lid
     niet: een medewerker is voor hem RTG.
   - Er is geen klok die een klacht sluit. Blijft er een liggen, dan staat hij met
     zijn dagen bovenaan de rij van de balie (oudste eerst). */
'use strict';

const EINDE = ['opgelost', 'gesloten'];
const SOORT = { reis: 'reis', verblijf: 'reis', rit: 'reis' };
const LINK = id => '/apps/mijnmall.html?klacht=' + id + '#bestellingen';

const klaar = k => EINDE.includes(k.status);
/* Wat het lid van zijn klacht ziet. Veld voor veld: `door` staat er niet bij. */
const beeld = k => ({ id: k.id, tekst: k.tekst, status: k.status, at: k.at, over: k.over || null, zaak: k.zaak || null,
  besluit: k.besluit ? { status: k.besluit.status, uitleg: k.besluit.uitleg || '', at: k.besluit.at } : null,
  bezwaar: k.bezwaar ? { tekst: k.bezwaar.tekst, at: k.bezwaar.at } : null,
  magBezwaar: klaar(k) && !k.bezwaar });

module.exports = ({ Klees, save, meld, eigenHandeling, verblijfgeld, hulp, leg }) => {
  const { nu, kort, inhoud, wie, lidOf, REDEN_MIN } = hulp;
  const bericht = (k, body) => {
    if (typeof meld !== 'function' || k.lidId == null) return;
    try { meld('user-' + k.lidId, { icon: 'balans', title: 'Uw klacht', body, link: LINK(k.id) }); }
    catch (e) { console.warn('[ledenbalie] bericht over een klacht niet bezorgd:', e && e.message); }
  };
  const lidIdVan = key => (/^user-(\d+)$/.exec(String(key || '')) || [])[1] || null;
  const vanLid = (key) => { const id = lidIdVan(key); return id ? Klees().filter(k => k.lidId != null && String(k.lidId) === id) : []; };

  function lidKlachtOpen(sessie, { soort, ref, tekst } = {}) {
    const u = lidOf(lidIdVan(sessie && sessie.key));
    if (!u) return { status: 403, error: 'Een klacht indienen kan met uw eigen account.' };
    const t = kort(tekst, 1000);
    if (inhoud(t) < REDEN_MIN) return { status: 400, error: 'Schrijf op wat er misging.' };
    const h = typeof eigenHandeling === 'function' ? eigenHandeling(sessie, kort(soort, 20), kort(ref, 60)) : null;
    if (!h) return { status: 404, error: 'Deze bestelling, rit of boeking vinden wij niet bij u.' };
    // een tweede tik, of dezelfde klacht nog eens: er loopt er al een
    const loopt = vanLid(sessie.key).find(k => k.over && k.over.soort === h.soort && k.over.code === h.code && !klaar(k));
    if (loopt) return { ok: true, klacht: beeld(loopt), let: 'Over deze boeking loopt al een klacht.' };
    const k = leg(u, { tekst: t, soort: SOORT[h.soort] || 'partner', door: 'lid', bron: 'lid', over: h });
    bericht(k, 'Wij hebben uw klacht over ' + h.titel + ' ontvangen. Een medewerker bekijkt hem.');
    return { ok: true, klacht: beeld(k) };
  }

  function lidKlachtBezwaar(sessie, { id, tekst } = {}) {
    const k = vanLid(sessie && sessie.key).find(x => x.id === String(id || ''));
    if (!k) return { status: 404, error: 'Deze klacht kennen wij niet.' };
    if (k.bezwaar) return { status: 409, error: 'U heeft al laten weten dat u het er niet mee eens bent.' };
    if (!klaar(k)) return { status: 409, error: 'Er is nog geen besluit over deze klacht.' };
    const t = kort(tekst, 1000);
    if (inhoud(t) < REDEN_MIN) return { status: 400, error: 'Schrijf op waarom u het er niet mee eens bent.' };
    const laatste = k.log.filter(r => klaar({ status: r.status })).slice(-1)[0] || {};
    if (!k.besluit) k.besluit = { status: k.status, uitleg: '', door: laatste.door || null, at: laatste.at || nu() };
    k.bezwaar = { tekst: t, at: nu(), eerste: k.besluit };
    k.status = 'open';
    k.log.push({ status: 'open', door: 'lid', at: nu() });
    save();
    bericht(k, 'Wij hebben uw bezwaar ontvangen. Een andere medewerker kijkt opnieuw.');
    return { ok: true, klacht: beeld(k) };
  }

  /* De voorwaarden van een nieuwe stand; null = mag. Wie het eerste besluit nam,
     beoordeelt het bezwaar niet. Ook de boardroom niet: dan is het geen tweede blik. */
  function magStand(k, st, door, uitleg) {
    if (k.lidId != null && String(k.lidId) === lidIdVan(door))
      return { status: 403, error: 'Dit is uw eigen klacht. Een andere medewerker beslist erover.' };
    if (k.bezwaar && k.bezwaar.eerste && k.bezwaar.eerste.door === wie(door))
      return { status: 403, error: 'U nam het eerste besluit. Een andere medewerker bekijkt het bezwaar.' };
    if (EINDE.includes(st) && (k.bron === 'lid' || k.bezwaar) && inhoud(uitleg) < REDEN_MIN)
      return { status: 400, error: 'Leg uw besluit uit. Het lid leest dit.' };
    return null;
  }
  function naStand(k, st, door, uitleg) {
    if (EINDE.includes(st)) k.besluit = { status: st, uitleg, door: wie(door), at: nu() };
    const wat = k.over ? 'uw klacht over ' + k.over.titel : 'uw klacht';
    return { bericht: () => bericht(k,
      st === 'in behandeling' ? 'Een medewerker is bezig met ' + wat + '.'
        : st === 'open' ? 'Wij bekijken ' + wat + ' opnieuw.'
          : (k.bezwaar ? 'Een andere medewerker heeft opnieuw gekeken naar ' + wat + '. '
            : 'Er is een besluit over ' + wat + '. ') + (uitleg ? uitleg.slice(0, 160) : 'De stand is nu: ' + st + '.')) };
  }

  /* De rij van de balie: wat er openstaat, oudste eerst. Op codenaam. */
  function balieKlachtRij(door) {
    const open = Klees().filter(k => !klaar(k));
    const dag = at => Math.max(0, Math.floor((Date.parse(nu()) - Date.parse(at)) / 86400000)) || 0;
    const rij = open.map(k => ({ id: k.id, codenaam: k.codenaam, soort: k.soort, tekst: k.tekst, status: k.status, over: k.over || null,
      bron: k.bron || 'balie', zaak: k.zaak || null, geld: geldBij(k), dagen: dag(k.bezwaar ? k.bezwaar.at : k.at), sinds: k.bezwaar ? k.bezwaar.at : k.at,
      bezwaar: k.bezwaar ? { tekst: k.bezwaar.tekst, eersteBesluit: k.bezwaar.eerste.status, eersteUitleg: k.bezwaar.eerste.uitleg } : null,
      nietVoorU: !!(k.bezwaar && k.bezwaar.eerste.door === wie(door)) }))
      .sort((a, b) => String(a.sinds).localeCompare(String(b.sinds)));
    // geld van een verblijf waar niemand meer voor is om het naar over te boeken
    const geldTaken = (verblijfgeld && verblijfgeld.taken && verblijfgeld.taken()) || [];
    return { ok: true, open: rij.length, klachten: rij.slice(0, 200), geldTaken };
  }

  /* Loopt er nog een klacht van de GAST over deze boeking? Daar wacht het geld van RTG Thuis
     op. Een klacht van de verhuurder houdt niets vast en trekt niets af: er is geen borg. */
  const klachtLoopt = (soort, code) => Klees().some(k => k.over && k.over.soort === soort && k.over.code === code && k.over.kant !== 'host' && !klaar(k));

  /* EEN BESLUIT MET GELD: bij een verblijf dat via RTG is betaald kiest de medewerker
     hoeveel de gast terugkrijgt. Eerst het geld, dan het besluit; mislukt het geld, dan
     blijft de klacht open. De sleutel is de klacht en de hoeveelste keer, dus een dubbele
     klik betaalt niet dubbel. `sluit` is de gewone statusweg. */
  async function klachtGeld(id, { door, uitleg, terug } = {}, sluit) {
    const k = Klees().find(x => x.id === String(id || ''));
    if (!k) return { status: 404, error: 'Deze klacht kennen we niet.' };
    if (!k.over || k.over.soort !== 'verblijf' || k.over.kant === 'host' || !verblijfgeld) return { status: 409, error: 'Bij deze klacht staat er geen geld vast.' };
    if (klaar(k)) return { ok: true, herhaald: true, klacht: { id: k.id, status: k.status } };
    const tekst = kort(uitleg, 440), nee = magStand(k, 'opgelost', door, tekst);
    if (nee) return nee;
    const r = await verblijfgeld.besluit(k.over.code, terug, k.id + (k.bezwaar ? '-2' : ''));
    if (r.error) return r;
    if (klaar(k)) return { ok: true, herhaald: true, klacht: { id: k.id, status: k.status } };
    const bedrag = '\u20AC\u00A0' + (r.terugCenten / 100).toFixed(2).replace('.', ',');
    const s = sluit(k.id, 'opgelost', { door, uitleg: (r.terugCenten ? 'U krijgt ' + bedrag + ' terug. ' : 'U krijgt geen geld terug. ') + tekst });
    return s.error ? s : { ok: true, klacht: { id: k.id, status: k.status }, terug: r.terugCenten / 100, vast: r.vastCenten / 100, voorschot: (r.voorschotCenten || 0) / 100, zelfRegelen: !!r.zelfRegelen };
  }
  const geldBij = k => (k.over && k.over.soort === 'verblijf' && k.over.kant !== 'host' && verblijfgeld ? verblijfgeld.stand(k.over.code) : null);

  const lidKlachten = key => ({ ok: true, klachten: vanLid(key).slice(0, 50).map(beeld) });
  return { klachtLoopt, klachtGeld, lidKlachtOpen, lidKlachtBezwaar, lidKlachten, balieKlachtRij, magStand, naStand };
};
module.exports.klachtBeeld = beeld;
