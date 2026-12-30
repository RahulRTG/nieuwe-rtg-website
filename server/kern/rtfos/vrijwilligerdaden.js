/* Foundation OS, deel "vrijwilligerdaden": wat een vrijwilliger van zichzelf ziet en
   zelf bijwerkt, los van de DEUR waardoor hij binnenkomt. Twee deuren lezen dit: zijn
   code (./vrijwilligerportaal.js) en zijn eigen account (./vrijwilligeraanmelding.js).
   Afgesplitst zodat er een regel is en geen twee. */
'use strict';
const DAGDELEN = ['ma-o', 'ma-m', 'ma-a', 'di-o', 'di-m', 'di-a', 'wo-o', 'wo-m', 'wo-a',
  'do-o', 'do-m', 'do-a', 'vr-o', 'vr-m', 'vr-a', 'za', 'zo'];
const ALLEEN_AFDELING = ['vogGeldigTot', 'gedragscode', 'status'];

module.exports = (ctx) => {
  const { nu, schoon, S, audit, stadVanIn, vogGeldig } = ctx;
  const urenVan = v => (v.uren || []).reduce((s, u) => s + u.uren, 0);

  /* Het beeld voor de vrijwilliger zelf. Een eigen functie en niet het
     kantoorbeeld met een filter erover: een filter dat je vergeet, lekt alles,
     en hier zou dat een evaluatie zijn. */
  function eigenBeeld(v, inStaat) {
    const staat = inStaat || S();
    const stad = stadVanIn(v.stad, staat) || {};
    const projecten = (v.projecten || []).map(id => (staat.projecten || []).find(p => p.id === id))
      .filter(Boolean).map(p => ({ naam: p.naam, soort: p.soort, doelgroep: p.doelgroep, status: p.status }));
    const vandaag = nu().slice(0, 10);
    const komend = (staat.activiteiten || []).filter(a => (a.begeleiders || []).includes(v.id) &&
      (!a.wanneer || a.wanneer >= vandaag) && !['afgerond', 'afgelast'].includes(a.status))
      .map(a => ({ naam: a.naam, soort: a.soort, wanneer: a.wanneer, tijd: a.tijd, locatie: a.locatie,
        status: a.status, ingeschreven: (a.inschrijvingen || []).filter(i => i.status !== 'afgemeld').length,
        capaciteit: a.capaciteit }));
    const uitleen = (staat.uitleen || []).filter(u => u.vrijwilligerId === v.id && u.status === 'lopend' &&
      (!u.tot || Date.parse(u.tot) >= Date.now()))
      .map(u => ({ naarStad: (stadVanIn(u.naarStad, staat) || {}).naam || null, tot: u.tot, reden: u.reden }));
    return {
      naam: v.naam, stad: stad.naam || null, status: v.status,
      beschikbaar: v.beschikbaar || [], talen: v.talen || [], vaardigheden: v.vaardigheden || [],
      rijbewijs: !!v.rijbewijs, voertuig: !!v.voertuig, gekoppeld: !!v.account,
      gedragscode: !!v.gedragscode, vogGeldigTot: v.vogGeldigTot || null, vogGeldig: vogGeldig(v),
      trainingen: v.trainingen || [], urenTotaal: Math.round(urenVan(v) * 10) / 10,
      urenRecent: (v.uren || []).slice(-12).reverse().map(u => ({ datum: u.datum, uren: u.uren, km: u.km })),
      geweigerd: (v.geweigerdeUren || []).slice(-5).reverse().map(u => ({ datum: u.datum, uren: u.uren, reden: u.reden })),
      projecten, komend, uitleen, dagdelen: DAGDELEN,
      inzage: 'Wat de organisatie over u noteert (evaluaties) staat niet in dit scherm. ' +
        'U heeft daar wel recht op: vraag het bij uw coördinator, dan loopt het langs iemand die het kan toelichten.'
    };
  }

  /* Bijwerken. Alleen de drie dingen die van HEM zijn: wanneer hij kan, welke
     talen hij spreekt, wat hij kan. Niet zijn VOG, niet zijn gedragscode, niet
     zijn status -- die zijn van de organisatie, en een vrijwilliger die zijn
     eigen VOG-datum kan zetten, maakt van de VOG-controle een formaliteit. */
  function vrijwilligerWijzigt(staat, v, b) {
    b = b || {};
    if (v.status === 'gestopt') return { status: 403, error: 'Dit dossier is afgesloten.' };
    for (const veld of ALLEEN_AFDELING) {
      if (b[veld] !== undefined) {
        return { status: 403, error: 'Uw VOG, de gedragscode en uw status zet de afdeling, niet u zelf. ' +
          'Beschikbaarheid, talen en vaardigheden kunt u hier wel bijwerken.' };
      }
    }
    if (Array.isArray(b.beschikbaar)) {
      const on = b.beschikbaar.map(String).filter(x => !DAGDELEN.includes(x));
      if (on.length) return { status: 400, error: 'Onbekend dagdeel: ' + on.slice(0, 3).join(', ') + '.' };
      v.beschikbaar = [...new Set(b.beschikbaar.map(String))];
    }
    for (const veld of ['talen', 'vaardigheden']) {
      if (Array.isArray(b[veld])) v[veld] = b[veld].map(x => schoon(x, 40)).filter(Boolean).slice(0, 20);
    }
    if (b.rijbewijs !== undefined) v.rijbewijs = b.rijbewijs === true;
    if (b.voertuig !== undefined) v.voertuig = b.voertuig === true;
    audit('vrijwilliger:' + v.id, 'vrijwilliger.zelf-bijgewerkt', v.naam,
      'beschikbaarheid of vaardigheden', staat);
    return { ok: true, vrijwilliger: eigenBeeld(v, staat) };
  }

  /* Uren die hij zelf opgeeft. Ze komen binnen als GEMELD en niet als geboekt:
     de coördinator bevestigt ze. Dat is geen wantrouwen maar hetzelfde
     vierogenprincipe als bij geld -- uren dragen het jaarverslag en de
     subsidieverantwoording, en een getal dat niemand heeft gezien, draagt niets. */
  function urenDoor(staat, v, b) {
    b = b || {};
    if (v.status !== 'actief') return { status: 400, error: 'U staat op "' + v.status + '"; uren opgeven kan als u actief bent.' };
    const n = Number(b.uren);
    if (!Number.isFinite(n) || n <= 0 || n > 24) return { status: 400, error: 'Hoeveel uren? Meer dan nul, hoogstens 24 op een dag.' };
    const pid = schoon(b.projectId, 20);
    if (pid && !(v.projecten || []).includes(pid)) return { status: 400, error: 'U staat niet op dat project.' };
    if (!Array.isArray(v.gemeldeUren)) v.gemeldeUren = [];
    if (v.gemeldeUren.length >= 500) return { status: 400, error: 'Er staan te veel meldingen open; vraag uw coördinator ze te bevestigen.' };
    const dag = schoon(b.datum, 10) || nu().slice(0, 10), afgerond = Math.round(n * 100) / 100;
    // dezelfde melding die nog wacht is een dubbele tik, geen tweede dienst
    if (v.gemeldeUren.some(u => u.datum === dag && u.uren === afgerond && u.projectId === (pid || null)))
      return { ok: true, al: true, gemeld: v.gemeldeUren.length, melding: 'Deze uren staan al bij uw coördinator.' };
    v.gemeldeUren.push({ id: ctx.rid(), projectId: pid || null, uren: afgerond, datum: dag,
      km: Math.max(0, Math.min(2000, Math.round(Number(b.km) || 0))), at: nu() });
    audit('vrijwilliger:' + v.id, 'vrijwilliger.uren-gemeld', v.naam,
      v.gemeldeUren[v.gemeldeUren.length - 1].uren + ' uur', staat);
    return { ok: true, gemeld: v.gemeldeUren.length,
      melding: 'Doorgegeven. Uw coördinator bevestigt de uren; daarna tellen ze mee.' };
  }

  return { eigenBeeld, werkBij: vrijwilligerWijzigt, urenDoor, urenVan };
};
module.exports.DAGDELEN = DAGDELEN;
