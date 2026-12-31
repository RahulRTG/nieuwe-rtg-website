/* Foundation OS, deel "vrijwilligerportaal-kantoor": de andere kant van de deur.

   TWEE HANDELINGEN VAN DE COORDINATOR, en ze zijn allebei bewust een eigen
   besluit met een eigen auditregel:

   1. DE CODE UITGEVEN. Daarmee kan iemand van buiten in het systeem kijken --
      alleen naar zijn eigen planning en uren, maar toch. Dat hoort een moment
      te zijn waarop iemand ja zegt, en geen bijvangst van het aanmaken van een
      rij in het register. De code wordt persoonlijk overhandigd; er staan geen
      contactgegevens achter, juist omdat een code wordt meegelezen.

   2. DE GEMELDE UREN BEVESTIGEN. Uren die een vrijwilliger zelf opgeeft, komen
      binnen als MELDING en tellen pas mee als de coordinator ze bevestigt. Dat
      is geen wantrouwen maar hetzelfde vierogenprincipe als bij geld: uren
      dragen het jaarverslag, de subsidieverantwoording en het cijfer "kosten
      per geholpen persoon". Een getal dat niemand heeft gezien, draagt niets.

   Afgesplitst uit vrijwilligerportaal.js op de 10 KB van keuringsregel 13. */

module.exports = (ctx, eigen) => {
  const { S, audit, wie, poort, wieIn, poortIn, save, codelevenscyclus } = ctx;
  const { urenVan, DOEL, SOORT, SCOPE } = eigen;

  function deur(req, id) {
    const v = S().vrijwilligers.find(x => x.id === String(id || ''));
    if (!v) return { fout: { status: 404, error: 'Deze vrijwilliger staat niet in het register.' } };
    const w = wie(req);
    const g = poort(w, v.stad, 'vrijwilliger.beheren', 'volunteer_management');
    return g.ok ? { v, w } : { fout: g };
  }
  function deurIn(req, id, staat) {
    const v = ((staat && staat.vrijwilligers) || []).find(x => x.id === String(id || ''));
    if (!v) return { fout: { status: 404, error: 'Deze vrijwilliger staat niet in het register.' } };
    const w = wieIn(req, staat);
    const g = poortIn(w, v.stad, 'vrijwilliger.beheren', 'volunteer_management', staat);
    return g.ok ? { v, w } : { fout: g };
  }

  /* ---------- de kantoorkant: de code uitgeven en de gemelde uren ---------- */
  const { codeVoor, codeIntrekken, codeRoteren } = require('./persoonscode-kantoor')({
    S, audit, codelevenscyclus, doel: DOEL, soort: SOORT, scope: SCOPE,
    deur, deurIn, rijVan: d => d.v,
    prefix: 'RTFV', auditNaam: 'vrijwilliger', naamVan: v => v.naam,
    uitgifteMelding: v => 'Geef deze code persoonlijk aan ' + v.naam + '. Er staan geen contactgegevens achter, wel zijn planning en uren.',
    rotatieMelding: v => 'De vorige code is direct gesloten. Geef deze nieuwe code persoonlijk aan ' + v.naam + '.'
  });

  function bevestigUren(req, id, meldingId) {
    const v = S().vrijwilligers.find(x => x.id === String(id || ''));
    if (!v) return { status: 404, error: 'Deze vrijwilliger staat niet in het register.' };
    const w = wie(req);
    const g = poort(w, v.stad, 'vrijwilliger.beheren', 'volunteer_management');
    if (!g.ok) return g;
    const m = (v.gemeldeUren || []).find(x => x.id === String(meldingId || ''));
    if (!m) return { status: 404, error: 'Deze urenmelding bestaat niet (meer).' };
    if (!Array.isArray(v.uren)) v.uren = [];
    v.uren.push({ id: m.id, projectId: m.projectId, uren: m.uren, datum: m.datum, km: m.km });
    v.gemeldeUren = v.gemeldeUren.filter(x => x.id !== m.id);
    audit(w.key, 'vrijwilliger.uren-bevestigd', v.naam, m.uren + ' uur op ' + m.datum);
    save();
    return { ok: true, urenTotaal: Math.round(urenVan(v) * 10) / 10, open: v.gemeldeUren.length };
  }

  /* Nee zeggen tegen gemelde uren, met de reden erbij. Zonder deze knop bleef een foute
     melding eeuwig openstaan. */
  function weigerUren(req, id, meldingId, reden) {
    const d = deur(req, id);
    if (d.fout) return d.fout;
    const v = d.v, m = (v.gemeldeUren || []).find(x => x.id === String(meldingId || ''));
    if (!m) return { status: 404, error: 'Deze urenmelding bestaat niet (meer).' };
    const r = ctx.schoon(reden, 200);
    if (r.length < 5) return { status: 400, error: 'Schrijf waarom niet. De vrijwilliger leest dit.' };
    v.gemeldeUren = v.gemeldeUren.filter(x => x.id !== m.id);
    v.geweigerdeUren = (v.geweigerdeUren || []).concat({ datum: m.datum, uren: m.uren, reden: r, at: ctx.nu() }).slice(-20);
    audit(d.w.key, 'vrijwilliger.uren-geweigerd', v.id, m.uren + ' uur op ' + m.datum);
    if (v.account) ctx.meld(v.account, { icon: 'foundation', title: 'Uren niet overgenomen', body: m.uren + ' uur op ' + m.datum + ': ' + r + ' U kunt ze opnieuw doorgeven.',
      link: '/apps/foundation/os-vrijwilliger.html' });
    save();
    return { ok: true, open: v.gemeldeUren.length };
  }

  return { weigerUren, codeVoor, codeIntrekken, codeRoteren, bevestigUren, deurIn };
};
