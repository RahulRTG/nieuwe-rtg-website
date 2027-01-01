/* RTG Mall, deelbestand "winkelmaand": HET MAANDBEDRAG VAN HET EIGEN MERK.

   Besluit van de eigenaar, 31 december 2026: het lid kiest zelf tussen een
   betaalverzoek per maand en automatisch afschrijven van zijn RTG Pay, en kan
   altijd opzeggen. RTG heeft er geen werk aan: alles loopt in de uurronde.

   DE AFSPRAAK staat op de bestelling (`o.maand`), met het bedrag van die dag.
   Automatisch kan alleen als het lid dat bedrag heeft bevestigd; zonder keuze is
   het een verzoek. Een bestelling van voor deze laag heeft geen afspraak, en dan
   schrijft hier niets iets af.

   DE EERSTE MAAND BEGINT BIJ AFRONDEN. Opgezegd loopt de betaalde maand gewoon af.
   Een maand die 30 dagen openstaat stopt het maandbedrag: er stapelt niets op, en
   er volgt geen kosten of incasso.

   EEN SLEUTEL PER MAAND: `mall-maand:<id>:<nr>`. Een tweede tik of een herstart
   halverwege is dezelfde boeking. */
'use strict';
const huisklok = require('../../lib/klok').nu;
const { plusMaanden } = require('../commercie/contract');
const DAG = 86400000, HERKANS_DAGEN = 3, POGINGEN = 3, HERINNER_DAGEN = 7, STOP_DAGEN = 30;
const WIJZEN = ['verzoek', 'automatisch'];

module.exports = ({ rijen, vind, save, op, wat, betaling, payVan, aanKoper }) => {
  const poging = require('../../lib/betaalpoging')({ vind: s => { const [id, nr] = s.split(':'), o = vind(id); return o && termijn(o, nr); }, save });
  const termijn = (o, nr) => ((o.maand && o.maand.termijnen) || []).find(t => t.nr === Number(nr));
  const open = o => o.maand.termijnen.filter(t => !t.betaaldOp && !t.vervallenOp);
  const sleutel = (o, t) => ({ codenaam: o.codenaam, idem: 'mall-maand:' + o.id + ':' + t.nr });
  const euro = betaling.euro;
  const pay = () => { try { return (payVan && payVan()) || null; } catch (e) { return null; } };
  const bewijs = (o, t) => { const p = pay(); return !!(p && (p.ontvangstHuis(sleutel(o, t)) || {}).ok); };
  const iso = ms => new Date(ms).toISOString();
  const volgende = o => plusMaanden(o.maand.startAt, o.maand.termijnen.length);
  const loopt = o => !!o.maand && !o.maand.eindigtOp;

  // bij het plaatsen; een fout als het lid automatisch koos zonder het bedrag te bevestigen
  function afspraak(teBetalen, data) {
    if (!(teBetalen.perMaandCenten > 0)) return null;
    const automatisch = data.maandwijze === 'automatisch';
    return { centen: teBetalen.perMaandCenten, wijze: automatisch ? 'automatisch' : 'verzoek', akkoordOp: automatisch ? op() : null, startAt: null, eindigtOp: null, termijnen: [] };
  }
  // het artikel is bij de koper
  function begin(o) { if (loopt(o) && !o.maand.startAt) o.maand.startAt = op(); }

  function legVast(id, nr) {
    const o = vind(id), t = o && termijn(o, nr);
    if (!t || t.betaaldOp) return false;
    t.betaaldOp = op(); delete t.poging; delete t.vervallenOp; save();
    return true;
  }
  async function int(o, t) {
    const id = o.id, nr = t.nr, p = pay();
    if (!p || typeof p.huisIn !== 'function') return { status: 503, error: 'RTG Pay is niet bereikbaar. Probeer het later opnieuw.' };
    poging.begin(id + ':' + nr, { at: op() });
    let r;
    try { r = bewijs(o, t) ? { ok: true } : await p.huisIn({ vanCodenaam: o.codenaam, centen: t.centen, oms: 'Maandbedrag ' + o.productNaam, idem: sleutel(o, t).idem }); }
    catch (e) { r = { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; u betaalt nooit dubbel.' }; }
    if (r.error) {
      if (r.status >= 400 && r.status < 500 && !bewijs(o, t)) poging.einde(id + ':' + nr);
      return { status: r.status || 402, error: r.error, code: r.code };
    }
    if (legVast(id, nr)) await betaling.boekMaandfactuur(vind(id), t);
    return { ok: true };
  }

  const stuk = o => 'Maandbedrag van ' + euro(o.maand.centen) + ' voor ' + wat(o);
  function stop(o, reden, wanneer) { o.maand.eindigtOp = wanneer || op(); o.maand.reden = reden; }

  async function beurt(id, nu) {
    let o = vind(id), n = 0;
    for (const { nr } of open(o)) {
      o = vind(id); let t = termijn(o, nr);
      if (t.poging) { if ((await int(o, t)).ok) n++; continue; } // het antwoord viel weg: eerst uitsluitsel
      const oud = nu - Date.parse(t.vervalt);
      if (oud >= STOP_DAGEN * DAG && loopt(o)) {
        stop(o, 'niet betaald', iso(nu)); save(); n++;
        aanKoper(o, stuk(o) + ' staat een maand open. Het maandbedrag is daarom gestopt; er komt niets meer bij.');
        continue;
      }
      if (t.automatisch && o.maand.wijze === 'automatisch' && t.keren < POGINGEN && (!t.laatst || nu - Date.parse(t.laatst) >= HERKANS_DAGEN * DAG)) {
        t.keren++; t.laatst = iso(nu); save();
        const r = await int(o, t); o = vind(id); t = termijn(o, nr); n++;
        if (r.ok) aanKoper(o, stuk(o) + ' is afgeschreven van uw RTG Pay. De factuur staat bij uw facturen. Opzeggen kan altijd in Mijn Mall.');
        else if (r.status < 500) aanKoper(o, stuk(o) + ' kon niet worden afgeschreven. ' + (t.keren < POGINGEN ? 'Wij proberen het over ' + HERKANS_DAGEN + ' dagen opnieuw, of u betaalt zelf in Mijn Mall.' : 'U kunt het zelf betalen in Mijn Mall.'));
        else { t.keren--; delete t.laatst; save(); }
        continue;
      }
      if (!t.gevraagd && !t.automatisch) { t.gevraagd = true; save(); n++; aanKoper(o, stuk(o) + ' staat klaar. U betaalt het in Mijn Mall.'); }
      else if (!t.herinnerd && oud >= HERINNER_DAGEN * DAG) { t.herinnerd = true; save(); n++; aanKoper(o, stuk(o) + ' staat nog open. U betaalt het in Mijn Mall, of zegt daar op.'); }
    }
    return n;
  }
  // de uurronde
  async function maandRonde(tijd) {
    const nu = tijd || huisklok(); let n = 0;
    for (const { id } of rijen().slice()) {
      const o = vind(id); if (!o || !o.maand || !o.maand.startAt || !o.customerKey) continue;
      n += await beurt(id, nu);
      const nieuw = vind(id); if (!nieuw || !loopt(nieuw)) continue;
      if (Date.parse(volgende(nieuw)) > nu) continue;
      const m = nieuw.maand;
      m.termijnen.push({ nr: m.termijnen.length + 1, vervalt: volgende(nieuw), centen: m.centen, automatisch: m.wijze === 'automatisch', keren: 0 });
      // stond de ronde lang stil, dan begint het tellen nu: niemand krijgt ineens een oude maand te laat
      const t = m.termijnen[m.termijnen.length - 1]; if (nu - Date.parse(t.vervalt) > DAG) t.vervalt = iso(nu);
      save(); n += 1 + await beurt(id, nu);
    }
    return n;
  }

  // het geld van een retour is terug, of het lid vertrekt: er komt niets meer bij
  function eindig(o, reden) {
    if (!o || !o.maand) return;
    if (loopt(o) || Date.parse(o.maand.eindigtOp) > huisklok()) stop(o, reden);
    for (const t of open(o)) if (!t.poging) t.vervallenOp = op();
  }

  /* Wat het lid zelf doet: een open maand betalen, van wijze wisselen of opzeggen. */
  async function lidStap(key, { id, actie, nr, bedrag } = {}) {
    const o = vind(id);
    if (!o || !key || o.customerKey !== key || !o.maand) return { status: 404, error: 'Dit maandbedrag is er niet.' };
    const uit = extra => ({ ok: true, ...extra, maand: maandBeeld(vind(id)) });
    const klopt = Math.round(Number(bedrag) * 100) === o.maand.centen;
    const vraag = () => ({ status: 409, code: 'BEVESTIG_BEDRAG', perMaand: o.maand.centen / 100, error: 'Het maandbedrag is ' + euro(o.maand.centen) + '. Bevestig dit bedrag.' });
    if (actie === 'betaal') {
      const t = termijn(o, nr);
      if (!t || t.vervallenOp) return { status: 404, error: 'Deze maand staat niet open.' };
      if (t.betaaldOp) return uit({ herhaald: true });
      if (!klopt) return vraag();
      const r = await int(o, t); return r.error ? r : uit();
    }
    if (actie === 'opzeggen') {
      if (!loopt(o)) return uit({ herhaald: true });
      stop(o, 'opgezegd', o.maand.startAt ? volgende(o) : op()); save();
      return uit();
    }
    if (!WIJZEN.includes(actie)) return { status: 400, error: 'Deze stap bestaat niet.' };
    if (!loopt(o)) return { status: 409, error: 'Dit maandbedrag is gestopt.' };
    if (o.maand.wijze === actie) return uit({ herhaald: true });
    if (actie === 'automatisch' && !klopt) return vraag();
    o.maand.wijze = actie; o.maand.akkoordOp = actie === 'automatisch' ? op() : null; save();
    return uit();
  }

  function maandBeeld(o) {
    const m = o.maand; if (!m || ['geannuleerd', 'geweigerd', 'vervallen'].includes(o.status)) return null;
    return { bedrag: m.centen / 100, wijze: m.wijze, begonnen: !!m.startAt, eindigtOp: m.eindigtOp || null, volgende: loopt(o) && m.startAt ? volgende(o) : null,
      open: open(o).map(t => ({ nr: t.nr, vervalt: t.vervalt, bedrag: t.centen / 100, onzeker: !!t.poging })), kanOpzeggen: loopt(o) };
  }
  const onzekereMaand = o => !!o.maand && open(o).some(t => t.poging && !bewijs(o, t));
  return { afspraak, begin, maandRonde, eindig, lidStap, maandBeeld, onzekereMaand };
};
