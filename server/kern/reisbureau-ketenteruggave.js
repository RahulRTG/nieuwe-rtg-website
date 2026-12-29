/* EEN ONDERDEEL ANNULEREN EN HET GELD TERUGBETALEN, binnen de reisketen.

   De reiziger vraagt annulering (./reisbureau-ketennazorg.js). De verkoper kan daarop
   een voorstel doen dat hij wil laten uitvoeren: per onderdeel wat de reiziger
   terugkrijgt en hoeveel lager het leveranciersbedrag moet worden. Pas als de reiziger
   dat voorstel aanvaardt, vervalt het onderdeel en gaat het geld terug.

   WIE BETAALT. Bij een ander reisbureau gaat het bedrag van zijn tegoed bij RTG naar
   de rekening waarvan de reis is betaald. Zijn voorstel is daarvoor de opdracht; hij
   hoeft niet nog eens te tekenen. Is het tegoed te laag, dan blijft de terugbetaling
   open staan en probeert de ronde het opnieuw. Bij een reis van RTG zelf ontstaat het
   bestaande teruggaverecht (./reisbureau-teruggave.js): dat voert een mens van het
   kantoor uit, met passkey en zo nodig een tweede mens.

   De regels staan in ./reisbureau-ketenannulering.js. */
'use strict';
const C = require('./reisbureau-ketencontract');

module.exports = ({ O, payVan, nu, teruggaveVan = () => null, meld = {} }) => {
  const aanvaard = require('./reisbureau-ketenannulering').aanvaard({ O, nu });
  const sein = (naar, ...args) => { try { if (meld[naar]) meld[naar](...args); } catch (_) { /* het besluit staat al vast */ } };

  /* Een poging. Mag altijd opnieuw: de economische sleutel boekt een keer. */
  async function betaalTerug(ref, nazorgId) {
    const vind = lijst => { const a = lijst.find(x => x.keten && x.ref === ref);
      return { a, v: a && (a.keten.nazorg || []).find(x => x.id === nazorgId) }; };
    const eerst = await O.schrijf(lijst => { const { a, v } = vind(lijst);
      return v && v.teruggave ? { a: C.kopie(a), t: C.kopie(v.teruggave) } : C.fout(404, 'Bij deze vraag hoort geen terugbetaling.'); });
    if (eerst.error) return eerst;
    const { a, t } = eerst;
    if (t.status === 'terugbetaald') return { ok: true, klaar: true };
    if (t.status === 'kantoor') {
      const laag = teruggaveVan();
      if (!laag) return C.fout(503, 'De teruggaven van het kantoor zijn niet beschikbaar.');
      return laag.teruggaveKlaarzetten({ ref, bron: nazorgId, centen: t.centen, codenaam: String(t.naar).replace(/^lid:/, ''),
        grond: 'Geannuleerd in overleg met de reiziger: ' + a.titel });
    }
    const boeking = { van: t.van, naar: t.naar, centen: t.centen, soort: 'reisteruggave', oms: 'Terugbetaling reis ' + a.titel,
      ref, economischeSleutel: t.sleutel };
    let r;
    try { r = await payVan().boekAsync(boeking); } catch (_) { r = null; }
    const b = r && r.ok === true && !r.error && r.boeking;
    const goed = b && typeof b.id === 'string' && ['van', 'naar', 'centen', 'soort', 'ref'].every(k => b[k] === boeking[k]);
    const uit = await O.schrijf(lijst => {
      const { a: nuA, v } = vind(lijst);
      if (!v || !v.teruggave || v.teruggave.sleutel !== t.sleutel) return C.fout(409, 'De terugbetaling is veranderd; menselijk herstel is nodig.');
      if (v.teruggave.status === 'terugbetaald') return { ok: true, klaar: true };
      if (!goed) {
        v.teruggave.wacht = r && r.status === 402 ? 'tegoed' : 'betaling';
        return r && r.status === 402 ? C.fout(402, 'Uw tegoed bij RTG is te laag voor deze terugbetaling. Zodra er genoeg staat, betaalt RTG de reiziger terug.')
          : C.fout(503, 'De terugbetaling is nog niet bevestigd. RTG probeert het opnieuw; er wordt niet dubbel betaald.');
      }
      const { wacht, ...rest } = v.teruggave;
      v.teruggave = { ...rest, status: 'terugbetaald', boekingRef: b.id, at: b.at || nu() };
      v.financieleUitvoering = 'terugbetaald';
      O.gebeurtenis(nuA, 'teruggave-bevestigd', 'rtg-pay');
      return { ok: true };
    });
    if (uit.ok && !uit.klaar) sein('lid', a.customerKey, { icon: 'reisboek', scope: 'orders', title: 'Uw geld is terug',
      body: 'De terugbetaling voor ' + a.titel + ' staat op uw RTG Pay-tegoed.' });
    return uit;
  }

  /* De reiziger zegt ja: eerst ligt de annulering vast, dan pas beweegt het geld. */
  async function accepteer(actor, b, lees) {
    const r = await aanvaard(actor, b);
    if (r.error) return r;
    const v = r.reis.nazorg.find(x => x.id === b.nazorgId);
    if (!r.herhaald) {
      const { wie } = await O.schrijf(lijst => { const a = lijst.find(x => x.keten && x.ref === b.ref);
        return { wie: { titel: a.titel, verkoper: a.keten.verkoper.supplierCode, delen: a.keten.leveringen
          .filter(p => p.annulering && p.annulering.nazorgId === v.id).map(p => [p.supplierCode, p.wat]) } }; });
      if (wie.verkoper) sein('zaak', wie.verkoper, { icon: 'reisboek', title: 'Reiziger akkoord met annulering', body: wie.titel + ': uw voorstel wordt uitgevoerd.' });
      for (const [code, wat] of wie.delen) sein('zaak', code, { icon: 'reisboek', title: 'Reisopdracht geannuleerd', body: wat + ' gaat niet door. Bekijk uw reisopdrachten.' });
    }
    if (v.teruggave) await betaalTerug(b.ref, v.id);
    const na = await lees(actor, b.ref);
    return { ok: true, ...(r.herhaald ? { herhaald: true } : {}), reis: na.reizen[0] };
  }

  /* De verkoper probeert een open terugbetaling nog eens. */
  async function opnieuw(actor, b, lees) {
    const mag = await O.schrijf(lijst => (lijst.some(x => x.keten && x.ref === b.ref && O.eigenaar(x, actor)) ? { ok: true }
      : C.fout(404, 'Reis niet gevonden in deze werkruimte.')));
    if (mag.error) return mag;
    const r = await betaalTerug(b.ref, b.nazorgId);
    return r.error ? r : { ok: true, reis: (await lees(actor, b.ref)).reizen[0] };
  }

  /* Voor de ronde: alles wat nog openstaat. Kijkt naar de stand, dus herhalen is veilig. */
  async function nalopen({ max = 50 } = {}) {
    const open = (await O.schrijf(lijst => ({ open: lijst.filter(a => a.keten).flatMap(a => (a.keten.nazorg || [])
      .filter(v => v.teruggave && (v.teruggave.status === 'open' || (v.teruggave.status === 'kantoor' && !recht(a.ref, v.id))))
      .map(v => [a.ref, v.id])) }))).open;
    const uit = { open: open.length, gelukt: 0 };
    for (const [ref, id] of open.slice(0, max)) if (!(await betaalTerug(ref, id)).error) uit.gelukt++;
    return uit;
  }

  const recht = (ref, nazorgId) => { const laag = teruggaveVan();
    return laag ? laag.teruggavenVan(ref).find(r => r.bron === nazorgId) || null : null; };

  /* Bij een reis van RTG zelf staat de uitkomst op het recht; hier komt hij in beeld. */
  function metKantoor(reis) {
    for (const v of reis.nazorg || []) {
      if (!v.teruggave || v.teruggave.status !== 'kantoor') continue;
      const r = recht(reis.ref, v.id), stand = r && r.uitgevoerd ? 'terugbetaald' : r && r.besluit ? 'afgewezen' : 'kantoor';
      Object.assign(v.teruggave, { status: stand, ...(r && r.besluit ? { at: r.besluit.at, ...(r.besluit.reden ? { reden: r.besluit.reden } : {}) } : {}) });
      if (stand !== 'kantoor') v.financieleUitvoering = stand;
    }
    return reis;
  }
  const inBeeld = async werk => { const r = await werk; if (r.reizen) r.reizen.forEach(metKantoor); return r; };

  return { accepteer, opnieuw, nalopen, inBeeld, metKantoor };
};
