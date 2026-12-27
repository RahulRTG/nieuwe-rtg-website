/* DE HELE REIS IN EEN KEER: vlucht, ritten en vervoerbewijzen van losse
   vervoerders, vastgelegd als een geheel.

   HEEL OF NIETS. De volgorde is een besluit: eerst de vlucht en de ritten (daar
   beweegt nog geen geld), dan pas de kaartjes. Mislukt er een, dan gaat alles
   wat er al was weer los, ook een kaartje dat net was betaald.

   HET WERK STAAT OPGESCHREVEN VOOR HET BEGINT. De reis bestaat eerst met de
   stand `bezig` en al zijn onderdelen; daarna krijgt elk onderdeel zijn stand
   zodra het er is. Valt de server halverwege uit, dan staat er precies wat er
   nog los moet, en `heelLoslaten` maakt dat af. Lukt loslaten niet, dan heet de
   reis `herstel` en niet "mislukt": er staat dan nog iets open.

   DE LAATSTE STAP IS EEN VASTLEGGING (rondAf). De order en het geld liggen
   meteen vast, een rit en een kaartje op PostgreSQL pas aan het eind van het
   verzoek. Daarom gaan die samen met `geboekt` de opslag in: alles staat er, of
   (ook als er een ontbreekt) de reis blijft `bezig` en het geld komt terug.

   GEBOEKT IS NIET HETZELFDE ALS BEVESTIGD. Een rit is een aanvraag tot een
   chauffeur hem aanneemt; het beeld (./heelreis-beeld) zegt dat per onderdeel. */
'use strict';

const { PER_WAGEN } = require('./heelreis-plan');
const BEZIG_MS = 2 * 60 * 1000;

module.exports = (ctx) => {
  const { bewerkCollectie, heelPlan, heelKeuze, heelStap, id, nu, klok, notify, schoon, codenaamVan, opslag, save, opdrachtMet, kaartMet } = ctx;
  const inzet = werk => bewerkCollectie({ mobHeleReizen: 'lijst' }, data => werk(data.mobHeleReizen));
  const zet = (rid, werk) => inzet(lijst => { const r = lijst.find(x => x.id === rid); if (r) werk(r); return r ? structuredClone(r) : null; });
  const zetDeel = (rid, did, velden) => zet(rid, r => Object.assign(r.onderdelen.find(d => d.id === did), velden));
  /* Een wijziging die met het antwoord mee vastligt, samen met de ritten die
     hetzelfde verzoek maakt of annuleert (./heelreis-volg). Los vastleggen zou na
     een uitval een reis geven die naar een rit wijst die er nooit kwam. */
  function meeZet(rid, werk) {
    const r = opslag.bak('mobHeleReizen').find(x => x.id === rid);
    if (r) { werk(r); save(); }
  }
  const kopie = x => JSON.parse(JSON.stringify(x));
  function rondAf(r) {
    const van = (soort, met) => r.onderdelen.filter(d => d.soort === soort).map(d => kopie(met(d.ref)));
    const ritten = van('taxi', opdrachtMet), kaartjes = van('kaartje', kaartMet);
    return bewerkCollectie({ mobHeleReizen: 'lijst', mobKaartjes: 'lijst', mobOpdrachten: 'lijst' }, data => {
      for (const o of ritten) if (!data.mobOpdrachten.some(x => x.ref === o.ref)) data.mobOpdrachten.unshift(o);
      for (const k of kaartjes) if (!data.mobKaartjes.some(x => x.id === k.id)) data.mobKaartjes.push(k);
      data.mobHeleReizen.find(x => x.id === r.id).status = 'geboekt';
    });
  }

  /* Van een gekozen plan naar losse onderdelen, in de volgorde van vastleggen.
     Elk bedrag draagt zijn `bron`. Eerst is dat waar het plan mee rekende: de
     verkoop van de vlucht, het tarief of de lijn. Zodra een onderdeel vastligt,
     wijst hij naar de order, de rit of het kaartje zelf (./heelreis-stappen).
     Beide komen van de server en nooit uit het verzoek. */
  function onderdelenVan(plan, delen) {
    const uit = [{ id: 'vlucht', soort: 'vlucht', stand: 'open', perStuk: plan.vlucht.prijs, bron: plan.vlucht.bron, kenmerk: plan.vlucht.kenmerk, titel: plan.vlucht.nummer + ' naar ' + plan.vlucht.bestemming }];
    const punten = {}, kaartjes = [], zelf = [];
    for (const o of delen) for (const e of o.etappes) {
      const basis = { kant: e.kant, anker: e.anker || null, wissel: e.wissel || null, landing: e.landing || null, van: e.van, naar: e.naar, vertrekAt: e.vertrekAt, minuten: e.minuten };
      if (e.wijze === 'taxi') for (let i = 1; i <= e.aantal; i++) {
        const d = Object.assign({ id: e.id + '-t' + i, soort: 'taxi', stand: 'open', titel: 'Taxi', prijs: e.perStuk, bron: e.bron,
          reizigers: Math.min(PER_WAGEN, plan.aantal - (i - 1) * PER_WAGEN) }, basis);
        punten[d.id] = e.punten; uit.push(d);
      } else if (e.wijze === 'ov' && e.vooraf) for (let i = 1; i <= e.aantal; i++)
        kaartjes.push(Object.assign({ id: e.id + '-k' + i, soort: 'kaartje', stand: 'open', titel: e.lijn, vervoerder: e.vervoerder,
          lijnId: e.lijnId, halteVan: e.punten.van.id, halteNaar: e.punten.naar.id, prijs: e.perStuk, bron: e.bron }, basis));
      else zelf.push(Object.assign({ id: e.id, soort: 'zelf', stand: 'zelf', titel: e.wijze === 'ov' ? e.lijn : 'Lopen',
        prijs: e.wijze === 'ov' ? e.perStuk * e.aantal : 0, bron: e.bron, doe: e.wijze === 'ov' ? 'Check zelf in; u betaalt onderweg.' : '' }, basis));
    }
    return { onderdelen: uit.concat(kaartjes, zelf), punten };
  }

  /* Alles loslaten wat vastligt, achterstevoren. Van een onderdeel dat op `bezig`
     bleef staan (een uitval) vragen we eerst of het er is. Weten we dat niet zeker,
     dan blijft het `bezig` en heet de reis `herstel`. */
  async function terug(session, r) {
    let open = 0;
    for (const d of r.onderdelen.slice().reverse()) {
      if (!['klaar', 'bezig', 'vast'].includes(d.stand)) continue;
      let er = {}, uit;
      try {
        if (d.stand === 'bezig') er = await heelStap.zoek(session, r, d);
        uit = er.niets ? { ok: true } : er.error ? er : await heelStap.laatLos(session, r, Object.assign(d, er.vast));
      } catch (e) { uit = { error: 'loslaten lukte niet' }; }
      if (uit.error) open++;
      if (!uit.error || d.ref) await zetDeel(r.id, d.id, Object.assign({}, er.vast, { stand: uit.error ? 'vast' : 'los' }));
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
    /* Dezelfde prijs maar andere tijden of voorwaarden is ook een andere vlucht. */
    if (body.kenmerk !== plan.vlucht.kenmerk) return { status: 409, error: 'De tijden of voorwaarden van deze vlucht zijn intussen veranderd. Er is niets geboekt; bekijk de reis opnieuw.' };
    if (Number(body.totaal) !== keuze.totaal) return { status: 409, error: 'De prijs is intussen veranderd. Er is niets geboekt; bekijk de reis opnieuw.' };

    const { onderdelen, punten } = onderdelenVan(plan, keuze.delen);
    const v = plan.vlucht;
    const nieuw = { id: id('hr'), key: session.key, codenaam: codenaamVan(session.key), idem, afdruk, status: 'bezig', sinds: klok(), gemaakt: nu(),
      vluchtId: v.id, aantal: plan.aantal, totaal: keuze.totaal, bron: 'som:onderdelen', vertrekAt: v.vertrekAt, aankomstAt: v.aankomstAt || null, onderdelen };
    const geclaimd = await inzet(lijst => { const r = eerder(lijst); if (r) return structuredClone(r); lijst.unshift(nieuw); return null; });
    if (geclaimd) return antwoord(geclaimd);

    let stand = nieuw;
    for (const d of onderdelen.filter(x => x.soort !== 'zelf')) {
      await zetDeel(nieuw.id, d.id, { stand: 'bezig' });
      let uit;
      try { uit = await heelStap.legVast(session, nieuw, d, punten[d.id]); } catch (e) { uit = null; }
      if (uit && uit.ok) { stand = await zetDeel(nieuw.id, d.id, Object.assign({ stand: 'klaar' }, uit.vast)); continue; }
      // een nette weigering liet niets achter; na een fout weten we dat niet
      if (uit) await zetDeel(nieuw.id, d.id, { stand: 'los' });
      const r = await terug(session, await zet(nieuw.id, () => {}));
      return { status: r.status === 'herstel' ? 503 : 409, id: nieuw.id, onderdeel: d.titel,
        error: d.titel + ' lukte niet' + (uit ? ': ' + uit.error : '.') + (r.status === 'herstel'
          ? ' Nog niet alles is teruggedraaid. Kijk bij Mijn reizen en kies Afronden.' : ' Alles is teruggedraaid; er is niets geboekt.') };
    }
    await rondAf(stand);
    notify(session.key, { icon: 'vluchten', title: 'RTG Reizen', body: 'Uw hele reis naar ' + v.bestemming + ' staat in RTG.' + (onderdelen.some(d => d.soort === 'taxi') ? ' Uw ritten wachten nog op een chauffeur.' : ''), scope: 'mobiliteit' });
    return { ok: true, id: nieuw.id };
  }

  /* Een boeking die bleef hangen alsnog netjes loslaten. */
  async function heelLoslaten(session, rid) {
    const r = await zet(rid, () => {});
    if (!r || r.key !== session.key) return { status: 404, error: 'Reis niet gevonden.' };
    if (r.status === 'bezig' && klok() - r.sinds < BEZIG_MS) return { status: 409, error: 'Deze reis wordt nog geboekt. Probeer het over twee minuten opnieuw.' };
    if (!['bezig', 'herstel'].includes(r.status)) return { status: 409, error: 'Bij deze reis valt niets los te laten.' };
    const na = await terug(session, r);
    return na.status === 'herstel' ? { status: 503, error: 'Nog niet alles is teruggedraaid. Probeer het later opnieuw.' } : { ok: true, id: rid };
  }
  return { heelBoek, heelLoslaten, heelMeeZet: meeZet };
};
