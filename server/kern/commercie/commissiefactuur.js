/* DE FACTUUR VAN RTG VOOR DE COMMISSIE (PRIJZEN.md par. 9.3).

   Een zaak die commissie betaalt, krijgt per maand een genummerde factuur en bij
   een teruggave een creditnota. De nummering, de opslag en de btw per regel zijn van
   de gewone factuurmotor (../facturatie.js); hier staat alleen welke verkopen erop horen.

   WELKE. Alles wat in een afgesloten maand is ingehouden en nog op geen factuur staat.
   Dat wordt binnen de factuurcommit nagekeken op de facturen zelf. Het nummer op de
   verkoop is een verwijzing: valt de server tussen die twee stappen uit, dan vindt de
   volgende ronde de bestaande factuur en maakt hij geen tweede.

   NIET ZONDER DE WETTELIJKE GEGEVENS. Zonder naam en adres van de zaak, of bij
   verlegde btw zonder haar btw-nummer, wacht de factuur en zien zaak en kantoor dat.

   HET GELD IS AL VERREKEND. De factuur vraagt niets en staat op betaald. */
'use strict';
const klok = require('../../lib/klok');
const { datumVan, datumIn } = require('../tijdzone');
const { saldo } = require('../facturatie/afwikkeling');
const { creditruimte } = require('../facturatie/creditnota');
const { RTG } = require('../factuur');

const VERKOPER = 'rtg:commissie';
const ACTOR = 'RTG commissieronde';
const PER_FACTUUR = 60;
const VERMELDING = { 'nl-21': null, 'eu-b2b-verlegd': 'Btw verlegd',
  'buiten-eu': 'Geen Nederlandse btw: de dienst is belast in het land van de afnemer.' };
const maandOp = ms => datumVan(new Date(ms).toISOString()).slice(0, 7);

/* Mist er iets dat op een factuur hoort te staan? null = compleet. */
function ontbreekt(afspraak, profiel) {
  const g = afspraak.factuurgegevens;
  if (!g || !g.naam || !g.adres || !g.plaats) return 'factuurgegevens';
  return profiel === 'eu-b2b-verlegd' && !g.btwNummer ? 'btw-nummer' : null;
}

function maakCommissiefactuur({ facturatie, verkopen, afspraken, seinZaak, nu }) {
  const tijd = nu || klok.nu;
  const eigenFacturen = (rijen, zaak) => rijen.filter(f => f.commissie && f.commissie.zaak === zaak && f.documentSoort !== 'creditnota');
  const metVerkoop = (rijen, ref) => rijen.find(f => f.commissie.verkopen.includes(ref));

  /* Pakketjes van ten hoogste zestig verkopen: een maand, een btw-behandeling. */
  function pakketten(code) {
    const dezeMaand = maandOp(tijd()), per = new Map();
    for (const { soort, v } of verkopen(code)) {
      const c = v.verkoopcommissie;
      if (!c || c.status !== 'verrekend' || c.factuur || !(c.inhoudingCenten > 0)) continue;
      const maand = maandOp(c.verrekendOp);
      if (maand >= dezeMaand) continue;
      const k = maand + '|' + c.btwProfiel;
      if (!per.has(k)) per.set(k, { maand, btwProfiel: c.btwProfiel, rijen: [] });
      per.get(k).rijen.push({ ref: v.ref, soort, op: c.verrekendOp, pct: c.pct, btw: c.btwPct,
        centen: c.inhoudingCenten, grondslagCenten: c.grondslagCenten });
    }
    return [...per.values()].sort((a, b) => a.maand.localeCompare(b.maand)).flatMap(p => {
      const rijen = p.rijen.sort((a, b) => a.op - b.op || a.ref.localeCompare(b.ref)), uit = [];
      for (let i = 0; i < rijen.length; i += PER_FACTUUR) uit.push({ ...p, rijen: rijen.slice(i, i + PER_FACTUUR) });
      return uit;
    });
  }

  const stempel = (code, facturen) => {
    for (const { v } of verkopen(code)) {
      const c = v.verkoopcommissie, f = c && !c.factuur && c.status === 'verrekend' ? metVerkoop(facturen, v.ref) : null;
      if (f) c.factuur = { id: f.id, nummer: f.nummer };
    }
  };

  function factureer(a, p) {
    const g = a.factuurgegevens;
    return facturatie().metCollecties({}, {}, (w, motor) => {
      const al = eigenFacturen(w.facturen, a.code), rijen = p.rijen.filter(r => !metVerkoop(al, r.ref));
      if (!rijen.length) return { ok: true, nieuw: false, facturen: al.map(f => ({ id: f.id, nummer: f.nummer, commissie: { verkopen: [...f.commissie.verkopen] } })) };
      const r = motor.boekInBundel({ soort: 'dienst', verkoperCode: VERKOPER, verkoperNaam: RTG.naam,
        koper: { supplierCode: a.code, naam: g.naam }, methode: 'verrekend', betaald: true, classificatie: 'zakelijk',
        ref: 'commissie ' + p.maand,
        regels: rijen.map(x => ({ omschrijving: 'Commissie ' + x.pct + '% over EUR ' + (x.grondslagCenten / 100).toFixed(2).replace('.', ',') +
          ' zonder btw, ' + (x.soort === 'reis' ? 'eigen deel van reis' : x.soort) + ' ' + x.ref, aantal: 1, stuk: x.centen / 100, btw: x.btw })) }).uit;
      if (r.error) return r;
      const f = w.facturen.find(x => x.id === r.factuur.id);
      f.commissie = { zaak: a.code, maand: p.maand, btwProfiel: p.btwProfiel, vermelding: VERMELDING[p.btwProfiel] || null,
        verkopen: rijen.map(x => x.ref), koper: { ...g, land: a.land } };
      return { ok: true, nieuw: true, facturen: [...al, f].map(x => ({ id: x.id, nummer: x.nummer, commissie: { verkopen: [...x.commissie.verkopen] } })) };
    }, { alleenBoeken: true });
  }

  /* Wat RTG teruggaf en nog niet gecrediteerd is, per factuur in een creditnota. */
  function crediteer(code) {
    const nodig = verkopen(code).filter(({ v }) => { const c = v.verkoopcommissie;
      return c && c.factuur && c.terug && c.terug.inhoudingCenten > (c.gecrediteerdCenten || 0); })
      .map(({ v }) => ({ ref: v.ref, centen: v.verkoopcommissie.terug.inhoudingCenten, boeking: v.verkoopcommissie.terug.boekingRef }));
    if (!nodig.length) return null;
    const vandaag = datumIn(new Date(tijd()).toISOString());
    return facturatie().metCollecties({}, {}, (w, motor) => {
      const klaar = [];
      let aantal = 0;
      for (const f of eigenFacturen(w.facturen, code)) {
        const mijn = nodig.filter(n => f.commissie.verkopen.includes(n.ref)), ruimte = mijn.length ? creditruimte(f) : [];
        const creditregels = mijn.map(n => { const i = f.commissie.verkopen.indexOf(n.ref);
          return { bronRegel: i, bedragMinor: n.centen - ruimte[i].gecrediteerdMinor }; }).filter(r => r.bedragMinor > 0);
        klaar.push(...mijn);
        if (!creditregels.length) continue;
        const vraag = { factuurId: f.id, verkoperCode: VERKOPER, actor: ACTOR, creditregels, terugbetaalDatum: vandaag,
          reden: 'Commissie teruggegeven omdat de zaak de verkoop heeft terugbetaald.' };
        const voorbeeld = motor.creditnotaVoorbeeld(vraag);
        if (voorbeeld.error) return voorbeeld;
        const r = motor.crediteerInBundel({ ...vraag, akkoord: true, bronVersie: voorbeeld.bronVersie });
        if (r.error) return r;
        w.facturen.find(x => x.id === r.factuur.id).commissie = { ...f.commissie, verkopen: [] };
        /* Het geld ging al terug voordat dit stuk er was; de boeking staat erbij. */
        const t = motor.afwikkelInBundel({ factuurId: f.id, verkoperCode: VERKOPER, actor: ACTOR, soort: 'terugbetaling',
          versie: saldo(f).versie, bedragMinor: voorbeeld.terugTeBetalenMinor, datum: vandaag, reden: 'Bijgeschreven op het tegoed van de zaak.',
          referentie: [...new Set(mijn.map(n => n.boeking || n.ref))].join(', ').slice(0, 100) + ' #' + (f.afwikkelingen || []).length });
        if (t.error) return t;
        aantal++;
      }
      return { ok: true, aantal, klaar };
    });
  }

  /* Wat wacht er, en waarop? Leest alleen; voor de zaak en het kantoor. */
  const wachtOp = code => { const a = afspraken.afspraakVan(code);
    return a ? pakketten(a.code).map(p => ontbreekt(a, p.btwProfiel)).find(Boolean) || null : null; };

  async function factureerCommissie({ maxPerRonde = 25 } = {}) {
    const uit = { facturen: 0, creditnotas: 0, wachten: 0, mislukt: 0 };
    let werk = 0;
    const doe = async fn => { try { return await fn(); } catch (e) { return { error: String((e && e.message) || e) }; } };
    for (const { code } of afspraken.alleAfspraken()) {
      const a = afspraken.afspraakVan(code);
      for (const p of pakketten(code)) {
        if (werk >= maxPerRonde) return uit;
        if (ontbreekt(a, p.btwProfiel)) { uit.wachten++; continue; }
        werk++;
        const r = await doe(() => factureer(a, p));
        if (!r || r.error) { uit.mislukt++; continue; }
        stempel(code, r.facturen);
        if (r.nieuw) { uit.facturen++; if (seinZaak) seinZaak(code, p.maand); }
      }
      const c = await doe(() => crediteer(code));
      if (c && c.error) uit.mislukt++;
      else if (c) {
        uit.creditnotas += c.aantal;
        for (const { v } of verkopen(code)) { const k = c.klaar.find(n => n.ref === v.ref);
          if (k) v.verkoopcommissie.gecrediteerdCenten = k.centen; }
      }
    }
    return uit;
  }

  return { factureerCommissie, wachtOp };
}

module.exports = { maakCommissiefactuur, ontbreekt, VERKOPER };
