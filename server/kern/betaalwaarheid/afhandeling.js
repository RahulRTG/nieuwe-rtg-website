/* De laatste naad van een inkomende betaling: de provider heeft het geld
   definitief bevestigd, maar het bijbehorende domein moet de bestelling nog
   vrijgeven. Een mislukking mag nooit als verwerkte webhook eindigen. De
   provider krijgt daarom een fout terug en deze ronde blijft de duurzame
   betaling ook na een herstart opnieuw aanbieden. */
'use strict';

const { stapVan } = require('./staten');
const WACHT_MS = Object.freeze([60 * 1000, 5 * 60 * 1000, 30 * 60 * 1000, 2 * 60 * 60 * 1000]);

module.exports = function maakAfhandeling(ctx) {
  const { d, doos, save, nuIso, gebeurtenis, STATUS, log, afhandelaars, vast, merken } = ctx;
  const anker = ctx.anker || require('./actueel')(doos);
  const beurt = require('./beurt')(log);
  const bezig = new Map();
  const tijdVan = waarde => {
    const n = typeof waarde === 'number' ? waarde : Date.parse(String(waarde || ''));
    return Number.isFinite(n) ? n : 0;
  };

  async function fout(r, oorzaak) {
    const pogingen = (Number(r.afhandelingPogingen) || 0) + 1;
    const bericht = String(oorzaak && oorzaak.message || oorzaak || 'onbekende fout').slice(0, 180);
    r.afhandelingPogingen = pogingen;
    r.afhandelingLaatsteFout = bericht;
    r.afhandelingVolgendeAt = new Date(tijdVan(nuIso()) + WACHT_MS[Math.min(pogingen - 1, WACHT_MS.length - 1)]).toISOString();
    gebeurtenis(r, 'AFHANDELING_MISLUKT', { fout: bericht, poging: pogingen });
    save();
    // de provider krijgt een fout terug, en de poging telt: ook waar een weigering niets bewaart (./start.js)
    if (vast) await Promise.resolve(vast(null, stapVan(r))).catch(() => {});
    const e = new Error('De bevestigde betaling kon nog niet veilig worden afgehandeld.');
    e.code = 'BETAAL_AFHANDELING_MISLUKT';
    e.cause = oorzaak;
    throw e;
  }

  /* Nog af te handelen: bevestigd geld. Of een oplading van wie zijn account wiste en die terug moet
     (../pay/oplaadwaarheid.js): daar verandert de stand al voordat de afhandeling klaar is. */
  const LOOPT_TERUG = [STATUS.TERUGBETALING_WACHT, STATUS.TERUGBETAALD, STATUS.CONTROLE_NODIG];
  const teDoen = r => !!r && !r.afgehandeldAt && (r.status === STATUS.BEVESTIGD ||
    !!(r.context && r.context.lidWeg && (r.terugbetaalOpdrachten || []).length && LOOPT_TERUG.includes(r.status)));

  async function handelAf(r) {
    if (!r) return false;
    const actueel = anker(r);
    r = actueel();
    if (!teDoen(r) || (merken && merken.isGemerkt(r.id))) return false;
    const eerder = bezig.get(r.id);
    if (eerder) return eerder;
    const werk = (async () => {
      const fn = afhandelaars.get(r.soort);
      if (!fn) return fout(r, new Error('Geen afhandelaar geregistreerd voor ' + r.soort + '.'));
      let uit;
      try { uit = await fn(r); } catch (e) { return fout(actueel(), e); }
      r = actueel();
      if (r.afgehandeldAt) return true;
      if (r.status !== STATUS.BEVESTIGD && !(uit && uit.terug))
        return fout(r, new Error('De betaalstand is gewijzigd tijdens de domeinafhandeling.'));

      const lengte = Array.isArray(r.gebeurtenissen) ? r.gebeurtenissen.length : 0;
      const bijgewerktAt = r.bijgewerktAt;
      r.afgehandeldAt = nuIso();
      delete r.afhandelingLaatsteFout;
      delete r.afhandelingVolgendeAt;
      gebeurtenis(r, 'DOMEIN_AFGEHANDELD', { bron: r.soort });
      try { save(); }
      catch (e) {
        r = actueel();
        delete r.afgehandeldAt;
        if (Array.isArray(r.gebeurtenissen)) r.gebeurtenissen.length = lengte;
        r.bijgewerktAt = bijgewerktAt;
        return fout(r, e);
      }
      if (merken) merken.onthoudAfgehandeld(r.id, r.afgehandeldAt); // ligt vast met het werk, niet ervoor (./merken.js)
      return true;
    })();
    bezig.set(r.id, werk);
    try { return await werk; }
    finally { bezig.delete(r.id); }
  }

  const teSluiten = m => m && !m.verwerktAt && m.soort !== 'terugbetaling';
  function sluitMeldingen(betalingId) {
    const meldingen = d().betaalWaarheidMeldingen || {};
    const geraakt = [];
    for (const m of Object.values(meldingen)) {
      if (teSluiten(m) && m.betalingId === betalingId) {
        geraakt.push(m); m.verwerktAt = nuIso();
      }
    }
    if (!geraakt.length) return 0;
    try { save(); }
    catch (e) { for (const m of geraakt) m.verwerktAt = null; throw e; }
    return geraakt.length;
  }

  async function ronde(opties) {
    const o = opties || {};
    const grens = Number.isFinite(o.tot) ? o.tot : tijdVan(o.tot || nuIso());
    const limiet = Math.min(100, Math.max(1, Number(o.limiet) || 25));
    const kandidaten = Object.values(doos()).filter(r => teDoen(r) &&
      tijdVan(r.afhandelingVolgendeAt) <= grens).slice(0, limiet);
    let gelukt = 0, mislukt = 0, meldingen = 0;
    for (const { id } of kandidaten) {
      // de fout wordt BINNEN de beurt gevangen: dat het misging, moet zelf ook bewaard blijven (fout() hierboven)
      const uit = await beurt(id, async () => {
        try { await handelAf(doos()[id]); return { gelukt: true, meldingen: sluitMeldingen(id) }; }
        catch (e) { return { oorzaak: e }; }
      });
      if (uit && uit.gelukt) { gelukt += 1; meldingen += uit.meldingen; continue; }
      mislukt += 1;
      if (uit && log && log.uitzondering) log.uitzondering(uit.oorzaak, { bron: 'betaalwaarheid-herstel', betaling: id });
    }
    /* Een proces kan precies na de domeinafhandeling en vóór het sluiten van
       de inbox stoppen. Ook die halve naad wordt zonder tweede domeinactie
       hersteld. */
    const open = new Set(Object.values(d().betaalWaarheidMeldingen || {}).filter(teSluiten).map(m => m.betalingId));
    for (const id of open) if (doos()[id]?.afgehandeldAt) meldingen += (await beurt(id, () => sluitMeldingen(id))) || 0;
    return { ok: mislukt === 0, bekeken: kandidaten.length, gelukt, mislukt, meldingen };
  }

  return { handelAf, ronde };
};

module.exports.WACHT_MS = WACHT_MS;
