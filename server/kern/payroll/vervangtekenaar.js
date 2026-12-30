/* Payroll OS: WIE TEKENT ALS ER GEEN VRIJE MANAGER IS (eigenaarsbesluit 30 december 2026).

   Niemand keurt zijn eigen loon goed. Staat de enige manager zelf in de loonrun, dan
   kon niemand bij de zaak tekenen en bleef het loon van iedereen liggen. De
   handtekening van de zaak mag dan van een ander mens komen:

     eigenaar     een ander mens dan de manager
     accountant   door de zaak aangewezen
     rtg          een medewerker van RTG op naam, tegen het tarief uit het register
                  (../commercie/tarieven.js), vooraf getoond en door de zaak bevestigd

   EEN CODE PER RUN. Eigenaar en accountant hebben geen plek in het team. Zij krijgen
   een bearercode (../bearercode.js) die precies deze run opent, om te lezen en een keer
   te tekenen. Zij melden zich aan met hun eigen RTG-account; onder de handtekening staat
   hun codenaam. Op de run staat alleen de afdruk van de code.

   WIE IN DE RUN STAAT TEKENT NOOIT, ook niet met een code. Daarom moet het RTG-account
   van elke manager in de run bekend zijn voordat er een code komt: anders is niet te
   zien dat iemand zijn eigen loon tekent.

   EN HIJ TEKENT NIET MET EEN TWEEDE ACCOUNT: zie ./vervangtekenaar-mens.js.

   DE TWEEDE HANDTEKENING BLIJFT. Dit vervangt alleen de handtekening van de zaak; de
   administrateur is een ander mens, ook als RTG voor de zaak tekent. */
'use strict';
const klok = require('../../lib/klok');
const btw = require('../commercie/btw');

const TARIEF = 'payroll.handtekening_centen';
const DOEL = 'loonrun-tekenen', SCOPE = ['lezen', 'tekenen'];
const GELDIG_MS = 14 * 86400000;
const VIA_CODE = ['eigenaar', 'accountant'];

function maakVervangtekenaar({ opslag, save, bewerkCollectie, crypto, run, accounts, tarieven, nu }) {
  const tijd = nu || (() => klok.datum().toISOString());
  const codes = require('../bearercode')({ crypto, namespace: 'loonrun', nu: tijd });
  const fout = (status, error, code) => ({ status, error, ...(code ? { code } : {}) });
  const managers = code => accounts.listStaff(code).filter(s => s.role === 'manager');
  const inRun = (r, staffId) => r.stroken.some(s => String(s.staffId) === String(staffId));
  const { ikZelfInRun, bezwaarTegen, managersGekeurd } = require('./vervangtekenaar-mens')({ accounts, fout });
  const wachtOpZaak = r => ['concept', 'administrateur'].includes(r.stand) && !r.goedkeuringen.some(g => g.rol === 'manager');
  const vrijeManager = r => managers(r.code).some(m => !inRun(r, m.id));

  /* Wat RTG hiervoor rekent. Zakelijke bedragen zijn zonder btw (PRIJZEN.md). */
  function tekenprijs(profiel) {
    const netto = tarieven.waarde(TARIEF);
    if (!profiel) return null;
    const o = btw.overNetto(netto, profiel);
    return { centen: o.nettoCenten, btwCenten: o.btwCenten, totaalCenten: o.brutoCenten, btwPct: o.pct };
  }

  /* De aanwijzing zoals een scherm hem mag zien: nooit de afdruk van de code. */
  function beeld(r) {
    const v = r.vervanger;
    if (!v) return null;
    return { soort: v.soort, door: v.door, at: v.at, prijs: v.prijs || null,
      tot: v.toegang ? v.toegang.expires_at : null,
      verlopen: !!(v.toegang && codes.reden(v.toegang, { doel: DOEL, scope: SCOPE })) };
  }

  /* `actor` is de manager die kijkt. Staat hij zelf niet in de run, dan tekent hij gewoon. */
  function tekenstand(r, actor, profiel) {
    const nodig = wachtOpZaak(r) && inRun(r, actor.staffId) && !vrijeManager(r);
    return { zelfInRun: inRun(r, actor.staffId), nodig, vervanger: beeld(r), prijs: nodig ? tekenprijs(profiel) : null };
  }

  function wijsAan(r, { soort, akkoordCenten, door, staffId, profiel }) {
    if (!wachtOpZaak(r)) return fout(409, 'Deze loonrun wacht niet op een handtekening van de zaak.');
    if (!inRun(r, staffId)) return fout(409, 'U staat niet in deze loonrun en kunt zelf tekenen.');
    if (vrijeManager(r)) return fout(409, 'Een andere manager van uw zaak kan deze loonrun tekenen.');
    if (soort === 'rtg') {
      const prijs = tekenprijs(profiel);
      if (!prijs) return fout(409, 'Voor uw land moet RTG eerst vaststellen welke btw geldt. Kies nu de eigenaar of een accountant.', 'BTW_ONBEKEND');
      if (akkoordCenten !== prijs.totaalCenten)
        return fout(409, 'Het bedrag is gewijzigd. Bekijk het nieuwe bedrag en bevestig opnieuw.', 'TARIEF_GEWIJZIGD');
      if (r.vervanger && r.vervanger.soort === 'rtg') return { ok: true, herhaald: true, vervanger: beeld(r) };
      r.vervanger = { soort, door, at: tijd(), prijs };
      save();
      return { ok: true, vervanger: beeld(r) };
    }
    if (!VIA_CODE.includes(soort)) return fout(400, 'Kies de eigenaar, een accountant of RTG.');
    if (managers(r.code).some(m => inRun(r, m.id) && m.member_id == null))
      return fout(409, 'Koppel eerst het RTG-account van elke manager in deze loonrun aan het team. Zo zien wij dat niemand zijn eigen loon tekent.', 'ACCOUNT_ONTBREEKT');
    if (!managersGekeurd(r))
      return fout(409, 'RTG heeft de identiteit van de manager in deze loonrun nog niet gekeurd. Doe dat eerst in de RTG-app, of laat RTG tekenen.', 'KEURING_ONTBREEKT');
    const { code, toegang } = codes.maak({ prefix: 'LOON', issuer: r.code, doel: DOEL, scope: SCOPE,
      onderwerp: { runId: r.id }, geldigMs: GELDIG_MS });
    r.vervanger = { soort, door, at: tijd(), toegang };   // een nieuwe code maakt de vorige ongeldig
    save();
    return { ok: true, code, vervanger: beeld(r) };
  }

  function trekAanwijzingIn(r) {
    if (!r.vervanger) return { ok: true, herhaald: true };
    if (!wachtOpZaak(r)) return fout(409, 'Deze loonrun is al getekend.');
    r.vervanger = null;
    save();
    return { ok: true };
  }

  /* De run achter een code, of een weigering die niet verklapt of de code ooit bestond. */
  function metCode(code, lid, bron) {
    const rijen = (bron || opslag.bak('payrollRunsV2')).filter(r => r.vervanger && r.vervanger.toegang);
    const r = codes.vind(rijen, code, x => x.vervanger.toegang.code_hash);
    if (!r || codes.reden(r.vervanger.toegang, { doel: DOEL, scope: SCOPE }) || !wachtOpZaak(r))
      return fout(404, 'Deze code werkt niet (meer). Vraag de zaak om een nieuwe.');
    return bezwaarTegen(r, lid) || { ok: true, r };
  }

  /* Wat de vervanger ziet voor hij tekent: deze run en verder niets van de zaak. */
  const leesbeeld = (r, bevindingen) => ({ zaak: r.zaak, periode: r.periode, correctie: !!r.correctieVan,
    als: r.vervanger.soort, tot: r.vervanger.toegang.expires_at, opDemoTabellen: !!r.opDemoTabellen,
    valuta: ((r.stroken[0] || {}).strook || {}).valuta ? r.stroken[0].strook.valuta.code : 'EUR',
    totaalNettoCenten: r.totaalNettoCenten, totaalKostenCenten: r.totaalKostenCenten,
    stroken: r.stroken.map(s => ({ naam: s.naam, brutoCenten: s.strook.brutoCenten, nettoCenten: s.strook.nettoCenten,
      regels: (s.strook.regels || []).map(x => ({ naam: x.naam, aantal: x.aantal, centen: x.centen })) })),
    bevindingen: (bevindingen || []).map(b => ({ ernst: b.ernst, uitleg: b.uitleg, status: b.status, verklaring: b.verklaring || null })) });

  /* Handtekening en gebruik van de code leggen samen vast: van twee tegelijk tekent er een. */
  function tekenMetCode({ code, lid, door }) {
    return bewerkCollectie('payrollRunsV2', rijen => {
      const g = metCode(code, lid, rijen);
      if (g.error) return g;
      const als = g.r.vervanger.soort, u = run.zetHandtekening(g.r, 'manager', door, null, als);
      if (u.error) return u;
      codes.gebruik(g.r.vervanger.toegang);
      return { ok: true, als, run: g.r };
    });
  }

  function stuurTerugMetCode({ code, lid, door, reden }) {
    const g = metCode(code, lid);
    if (g.error) return g;
    const u = run.laatVervallen({ runId: g.r.id, door, rol: g.r.vervanger.soort, reden });
    return u.error ? u : { ok: true, run: g.r };
  }

  /* RTG tekent voor de zaak. Handtekening en factuur leggen samen vast: geen factuur
     zonder handtekening, en een tweede druk vindt een run die al getekend is. */
  async function tekenAlsRtg(runId, { door, lid, facturatie, zaaknaam }) {
    const keur = (w) => {
      const r = w.find(x => x.id === runId);
      if (!r) return fout(404, 'Deze loonrun kennen we niet.');
      if (!wachtOpZaak(r) || !r.vervanger || r.vervanger.soort !== 'rtg')
        return fout(409, 'De zaak heeft RTG niet gevraagd om deze loonrun te tekenen.');
      if (ikZelfInRun(r, lid)) return fout(403, 'U staat zelf in deze loonrun. Een collega moet tekenen.');
      return { r };
    };
    const vooraf = keur(opslag.bak('payrollRunsV2'));
    if (vooraf.error) return vooraf;
    const prijs = vooraf.r.vervanger.prijs;
    if (!(prijs.totaalCenten > 0)) return run.keurGoed(runId, 'manager', door, null, 'rtg');
    if (!facturatie || !facturatie.metCollecties) return fout(503, 'De facturen zijn nu niet beschikbaar. Er is niets getekend.');
    return facturatie.metCollecties({ payrollRunsV2: 'lijst' }, {}, (w, motor, naCommit) => {
      const g = keur(w.payrollRunsV2);
      if (g.error) return g;
      const uit = run.zetHandtekening(g.r, 'manager', door, null, 'rtg');
      if (uit.error) return uit;
      const f = motor.boekInBundel({ soort: 'dienst', verkoperCode: 'rtg:loonrun', verkoperNaam: require('../factuur').RTG.naam,
        koper: { supplierCode: g.r.code, naam: zaaknaam || g.r.zaak }, classificatie: 'zakelijk', methode: 'factuur', betaald: false,
        ref: 'loonrun ' + g.r.periode,
        regels: [{ omschrijving: 'Loonrun ' + g.r.periode + ' getekend namens de zaak', aantal: 1, stuk: prijs.totaalCenten / 100, btw: prijs.btwPct }] });
      if (f.uit.error) return f.uit;
      g.r.vervanger = { ...g.r.vervanger, factuur: { id: f.uit.factuur.id, nummer: f.uit.factuur.nummer } };
      naCommit(f.seinen);
      return { ...uit, factuur: g.r.vervanger.factuur };
    });
  }

  return { vrijeManager, tekenstand, beeld, wijsAan, trekAanwijzingIn, metCode, leesbeeld, tekenMetCode, stuurTerugMetCode, tekenAlsRtg };
}

module.exports = { maakVervangtekenaar, TARIEF };
