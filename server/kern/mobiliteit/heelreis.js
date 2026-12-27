/* DE HELE REIS IN EEN KEER: vlucht, ritten en vervoerbewijzen van losse
   vervoerders, vastgelegd als een geheel.

   HEEL OF NIETS. De volgorde is een besluit: eerst de vlucht en de ritten (daar
   beweegt nog geen geld), dan pas de kaartjes. Mislukt er een, dan gaat alles
   wat er al was weer los, ook een kaartje dat net was betaald.

   HET WERK STAAT OPGESCHREVEN VOOR HET BEGINT. De reis bestaat eerst met de
   stand `bezig` en al zijn onderdelen; daarna krijgt elk onderdeel zijn stand
   zodra het vastligt. Valt de server halverwege uit, dan staat er precies wat er
   nog los moet, en `heelHerstel` maakt dat af. Lukt loslaten niet, dan heet de
   reis `herstel` en niet "mislukt": er staat dan nog iets open.

   GEBOEKT IS NIET HETZELFDE ALS BEVESTIGD. Een rit is een aanvraag tot een
   chauffeur hem aanneemt; het beeld (./heelreis-beeld) zegt dat per onderdeel. */
'use strict';

const BEZIG_MS = 2 * 60 * 1000;
const bevestigd = uit => uit?.ok === true && !uit.error;
const vastgelegd = uit => bevestigd(uit) && typeof uit.ref === 'string' && !!uit.ref.trim();
// Alleen een directe, inhoudelijke weigering vóór een onzekere uitkomst.
const geweigerd = uit => uit?.error && uit.ok !== true && !uit.ref &&
  Number.isInteger(uit.status) && uit.status >= 400 && uit.status < 500 && ![408, 429].includes(uit.status);

module.exports = (ctx) => {
  const { bewerkCollectie, heelPlan, heelKeuze, heelStap, id, nu, klok, notify, schoon, codenaamVan } = ctx;
  const inzet = werk => bewerkCollectie({ mobHeleReizen: 'lijst' }, data => werk(data.mobHeleReizen));
  const zet = (rid, werk) => inzet(lijst => { const r = lijst.find(x => x.id === rid); if (r) werk(r); return r ? structuredClone(r) : null; });
  const zetDeel = (rid, did, velden) => zet(rid, r => Object.assign(r.onderdelen.find(d => d.id === did), velden));

  /* Van een gekozen plan naar losse onderdelen, in de volgorde van vastleggen. */
  function onderdelenVan(plan, delen) {
    const uit = [{ id: 'vlucht', soort: 'vlucht', stand: 'open', perStuk: plan.vlucht.prijs, titel: plan.vlucht.nummer + ' naar ' + plan.vlucht.bestemming }];
    const punten = {}, kaartjes = [], zelf = [];
    for (const e of delen.flatMap(o => o.etappes)) {
      const basis = { kant: e.kant, anker: e.anker || null, van: e.van, naar: e.naar, vertrekAt: e.vertrekAt, minuten: e.minuten };
      if (e.wijze === 'taxi') for (let i = 1; i <= e.aantal; i++) {
        const d = Object.assign({ id: e.id + '-t' + i, soort: 'taxi', stand: 'open', titel: 'Taxi', prijs: e.perStuk,
          reizigers: Math.min(4, plan.aantal - (i - 1) * 4) }, basis);
        punten[d.id] = e.punten; uit.push(d);
      } else if (e.wijze === 'ov' && e.vooraf) for (let i = 1; i <= e.aantal; i++)
        kaartjes.push(Object.assign({ id: e.id + '-k' + i, soort: 'kaartje', stand: 'open', titel: e.lijn, vervoerder: e.vervoerder,
          lijnId: e.lijnId, halteVan: e.punten.van.id, halteNaar: e.punten.naar.id, prijs: e.perStuk }, basis));
      else zelf.push(Object.assign({ id: e.id, soort: 'zelf', stand: 'zelf', titel: e.wijze === 'ov' ? e.lijn : 'Lopen',
        prijs: e.wijze === 'ov' ? e.perStuk * e.aantal : 0, doe: e.wijze === 'ov' ? 'Check zelf in; u betaalt onderweg.' : '' }, basis));
    }
    return { onderdelen: uit.concat(kaartjes, zelf), punten };
  }

  /* Alles loslaten wat vastligt, achterstevoren. Een onderdeel dat op `bezig`
     bleef staan (een uitval) wordt eerst herhaald: dan weten we of het er is. */
  async function terug(session, r, punten) {
    let open = 0;
    for (const d of r.onderdelen.slice().reverse()) {
      if (!['klaar', 'bezig', 'vast'].includes(d.stand)) continue;
      if (d.stand === 'bezig') {
        const p = punten && punten[d.id];
        const alleenZoeken = d.soort === 'taxi' && !p;
        let uit;
        try { uit = alleenZoeken ? heelStap.zoekRit(r, d) : await heelStap.legVast(session, r, d, p); } catch (_) { uit = null; }
        if (alleenZoeken && bevestigd(uit) && uit.afwezig === true && !d.ref) {
          await zetDeel(r.id, d.id, { stand: 'los' }); continue;
        }
        // Een latere weigering of verloren ontvangst bewijst niet dat de
        // oorspronkelijke poging niets heeft vastgelegd. Dezelfde opdracht blijft open.
        if (!vastgelegd(uit)) { open++; continue; }
        d.ref = uit.ref;
      }
      let uit;
      try { uit = await heelStap.laatLos(session, r, d); } catch (e) { uit = { error: 'loslaten lukte niet' }; }
      if (!bevestigd(uit)) open++;
      await zetDeel(r.id, d.id, { ref: d.ref, stand: bevestigd(uit) ? 'los' : 'vast' });
    }
    return zet(r.id, x => { x.status = open ? 'herstel' : 'mislukt'; });
  }

  async function heelBoek(session, body = {}) {
    const idem = schoon(body.idem, 80);
    if (!idem) return { status: 400, error: 'De herhaalsleutel ontbreekt; laad het scherm opnieuw.' };
    const afdruk = JSON.stringify([body.vluchtId, body.aantal, body.voor || null, body.na || null, body.totaal].concat(Object.keys(body).filter(k => /^over-\d$/.test(k)).sort().map(k => k + '=' + body[k])));
    const eerder = lijst => lijst.find(x => x.key === session.key && x.idem === idem);
    const antwoord = r => r.afdruk !== afdruk ? { status: 409, error: 'Deze herhaalsleutel hoort bij een andere reis.' }
      : r.status === 'geboekt' ? { ok: true, herhaald: true, id: r.id }
        : r.status === 'bezig' ? { status: 409, error: 'Deze reis wordt al geboekt. Kijk zo bij Mijn reizen.' }
          : { status: 409, error: 'Deze boeking ging niet door. Bekijk de reis opnieuw.' };
    const al = await inzet(lijst => { const r = eerder(lijst); return r ? structuredClone(r) : null; });
    if (al) return antwoord(al);

    const plan = heelPlan(session, body);
    if (plan.error) return plan;
    const keuze = heelKeuze(plan, body);
    if (keuze.error) return keuze;
    if (Number(body.totaal) !== keuze.totaal) return { status: 409, error: 'De prijs is intussen veranderd. Er is niets geboekt; bekijk de reis opnieuw.' };

    const { onderdelen, punten } = onderdelenVan(plan, keuze.delen);
    const v = plan.vlucht;
    const nieuw = { id: id('hr'), key: session.key, codenaam: codenaamVan(session.key), idem, afdruk, status: 'bezig', sinds: klok(), gemaakt: nu(),
      vluchtId: v.id, aantal: plan.aantal, totaal: keuze.totaal, vertrekAt: v.vertrekAt, aankomstAt: v.aankomstAt || null, onderdelen };
    const geclaimd = await inzet(lijst => { const r = eerder(lijst); if (r) return structuredClone(r); lijst.unshift(nieuw); return null; });
    if (geclaimd) return antwoord(geclaimd);

    for (const d of onderdelen.filter(x => x.soort !== 'zelf')) {
      await zetDeel(nieuw.id, d.id, { stand: 'bezig' });
      let uit;
      try { uit = await heelStap.legVast(session, nieuw, d, punten[d.id]); } catch (e) { uit = null; }
      if (vastgelegd(uit)) { await zetDeel(nieuw.id, d.id, { stand: 'klaar', ref: uit.ref }); continue; }
      // Een onzekere uitkomst blijft bezig totdat dezelfde eigenaar bewijs geeft.
      if (geweigerd(uit)) await zetDeel(nieuw.id, d.id, { stand: 'los' });
      const r = await terug(session, await zet(nieuw.id, () => {}), punten);
      return { status: r.status === 'herstel' ? 503 : 409, id: nieuw.id, onderdeel: d.titel,
        error: d.titel + ' lukte niet' + (uit?.error ? ': ' + uit.error : '.') + (r.status === 'herstel'
          ? ' Nog niet alles is teruggedraaid. Kijk bij Mijn reizen en kies Afronden.' : ' Alles is teruggedraaid; er is niets geboekt.') };
    }
    await zet(nieuw.id, r => { r.status = 'geboekt'; });
    notify(session.key, { icon: 'vluchten', title: 'RTG Reizen', body: 'Uw hele reis naar ' + v.bestemming + ' ligt vast in RTG.', scope: 'mobiliteit' });
    return { ok: true, id: nieuw.id };
  }

  /* Een boeking die bleef hangen alsnog netjes loslaten. */
  async function heelLoslaten(session, rid) {
    const r = await zet(rid, () => {});
    if (!r || r.key !== session.key) return { status: 404, error: 'Reis niet gevonden.' };
    if (r.status === 'bezig' && klok() - r.sinds < BEZIG_MS) return { status: 409, error: 'Deze reis wordt nog geboekt. Probeer het over twee minuten opnieuw.' };
    if (!['bezig', 'herstel'].includes(r.status)) return { status: 409, error: 'Bij deze reis valt niets los te laten.' };
    const na = await terug(session, r, null);
    return na.status === 'herstel' ? { status: 503, error: 'Nog niet alles is teruggedraaid. Probeer het later opnieuw.' } : { ok: true, id: rid };
  }
  return { heelBoek, heelLoslaten, heelZet: zet, heelZetDeel: zetDeel, heelInzet: inzet };
};
