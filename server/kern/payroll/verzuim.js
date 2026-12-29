/* Payroll OS: VERLOF EN ZIEKTE.

   DE SCHEIDING IS HET ONTWERP, NIET EEN INSTELLING. Een leidinggevende mag
   weten DAT iemand er niet is en WAT hij nog kan; hij mag niet weten WAT
   iemand heeft. Dat is geen beleefdheid maar de lijn die de Autoriteit
   Persoonsgegevens trekt rond gezondheidsgegevens van werknemers, en de
   makkelijkste manier om hem te overtreden is een vrij tekstveld "reden" op
   een ziekmelding.

   Daarom kent een ziekmelding hier GEEN reden-veld. Wat er wel is:

     afwezig       ja/nee, met datums -- dat is wat het rooster nodig heeft
     inzetbaarheid wat iemand nog wel kan (niets / aangepast / deels / volledig)
                   -- dat is wat de planning nodig heeft
     percentage    voor de loondoorbetaling -- dat is wat de payroll nodig heeft

   Medische gegevens horen bij de arbodienst en komen hier niet binnen. Er is
   geen veld om ze in te zetten, want een veld dat er is wordt gevuld.

   TWEE LAGEN, EEN WAARHEID. `voorPlanning()` en `voorPayroll()` lezen dezelfde
   melding maar leveren verschillende dingen. Met opzet geen twee opslagen: die
   lopen uit elkaar, en dan klopt de loondoorbetaling niet met het rooster.

   VERLOFSOORTEN. De wet kent er meer dan "vakantie of ziek", en ze betalen
   niet hetzelfde uit. Ze staan hier met naam, niet als vrije tekst, want een
   soort die de payroll niet kent kan hij ook niet doorbetalen. */
'use strict';

const SOORTEN = { __proto__: null,
  vakantie:        { betaald: 1.0, opbouwend: false, naam: 'Vakantie' },
  ziek:            { betaald: 0.7, opbouwend: true,  naam: 'Ziek', medisch: true },
  ouderschap:      { betaald: 0.7, opbouwend: true,  naam: 'Ouderschapsverlof' },
  zwangerschap:    { betaald: 1.0, opbouwend: true,  naam: 'Zwangerschaps- en bevallingsverlof', uwv: true },
  geboorte:        { betaald: 1.0, opbouwend: true,  naam: 'Geboorteverlof' },
  zorg:            { betaald: 0.7, opbouwend: true,  naam: 'Zorgverlof' },
  onbetaald:       { betaald: 0.0, opbouwend: false, naam: 'Onbetaald verlof' },
  bijzonder:       { betaald: 1.0, opbouwend: true,  naam: 'Bijzonder verlof' },
  /* Twee betaalde dagen uit RTG Vrijheid (kern/vrijheid/verzuimbrug.js). Eigen
     soorten en geen `vakantie`: ze gaan van geen enkel saldo af, en op de strook
     hoort te staan WAAROM iemand betaald vrij was. */
  rtgdag:          { betaald: 1.0, opbouwend: true,  naam: 'RTG Day' },
  verjaardag:      { betaald: 1.0, opbouwend: true,  naam: 'Verjaardag' }
};
const INZETBAARHEID = ['niets', 'aangepast', 'deels', 'volledig'];
const isDatum = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

function keur(m) {
  const bez = [];
  if (!m || typeof m !== 'object') return ['Geen melding ontvangen.'];
  if (!SOORTEN[m.soort]) bez.push('soort moet een van ' + Object.keys(SOORTEN).join(', ') + ' zijn.');
  if (!isDatum(m.van)) bez.push('van ontbreekt of is geen datum (JJJJ-MM-DD).');
  if (m.tot && !isDatum(m.tot)) bez.push('tot is geen datum (JJJJ-MM-DD).');
  if (m.tot && m.van && m.tot < m.van) bez.push('tot ligt voor van.');
  if (m.inzetbaarheid && !INZETBAARHEID.includes(m.inzetbaarheid))
    bez.push('inzetbaarheid moet een van ' + INZETBAARHEID.join(', ') + ' zijn.');
  /* HIER ZIT DE HELE REGEL. Een ziekmelding met een omschrijving is een
     medisch gegeven in een personeelssysteem. Weigeren, niet opschonen: wie
     het veld stilzwijgend leegmaakt, laat de invoerder denken dat het is
     aangekomen en de volgende keer probeert hij het opnieuw. */
  const vrij = m.toelichting || m.reden || m.diagnose || m.klachten;
  if (SOORTEN[m.soort] && SOORTEN[m.soort].medisch && vrij)
    bez.push('Een ziekmelding draagt geen omschrijving. Wat iemand heeft, hoort bij de arbodienst; hier staat alleen of hij er is en wat hij nog kan.');
  return bez;
}

function maakVerzuim({ opslag, save, nu }) {
  const tijd = nu || (() => new Date().toISOString());
  const sleutel = (code, staffId) => String(code).toUpperCase() + ':' + staffId;

  const bak = () => opslag.bak('payrollVerzuim');
  const rijVan = (code, staffId) => {
    const b = bak(); const k = sleutel(code, staffId);
    if (!Array.isArray(b[k])) b[k] = [];
    return b[k];
  };

  function meld(code, staffId, melding, door) {
    const bez = keur(melding);
    if (bez.length) return { status: 422, error: 'Deze melding is afgekeurd.', bezwaren: bez };
    if (!door) return { status: 400, error: 'Noteer wie deze melding vastlegt.' };
    /* `bron` zegt welk besluit deze afwezigheid neerzette (een verzoek in RTG
       Vrijheid). Hij zit in het id, zodat een melding uit een andere weg op
       dezelfde dag nooit wordt overschreven -- en nooit door `bronWeg` wordt
       weggehaald. */
    const bron = melding.bron ? String(melding.bron).slice(0, 80) : null;
    const m = {
      id: 'vz_' + String(staffId) + '-' + String(melding.van).replace(/-/g, '') + '-' + melding.soort + (bron ? '-' + bron : ''),
      ...(bron ? { bron } : {}),
      soort: melding.soort, van: melding.van, tot: melding.tot || null,
      inzetbaarheid: melding.inzetbaarheid || (SOORTEN[melding.soort].medisch ? 'niets' : null),
      door, at: tijd()
    };
    const rij = rijVan(code, staffId);
    const idx = rij.findIndex(x => x.id === m.id);
    if (idx >= 0) rij[idx] = m; else rij.push(m);
    rij.sort((a, b) => (a.van < b.van ? -1 : a.van > b.van ? 1 : 0));
    save();
    return { ok: true, melding: m };
  }

  /* BETER MELDEN. Een ziekmelding komt binnen zonder einddatum, en er was geen
     enkele weg om er een op te zetten: wie een keer ziek was gemeld, bleef dat
     voor de loonrun elke volgende maand, met doorbetaling in plaats van loon.
     `tot` is de LAATSTE ziektedag. Alleen een open medische melding sluit
     hier; verlof heeft zijn einddatum al. */
  function sluit(code, staffId, tot, door) {
    if (!isDatum(tot)) return { status: 400, error: 'tot is geen datum (JJJJ-MM-DD).' };
    if (!door) return { status: 400, error: 'Noteer wie de melding afsluit.' };
    const m = rijVan(code, staffId).slice().reverse()
      .find(x => !x.tot && SOORTEN[x.soort] && SOORTEN[x.soort].medisch);
    if (!m) return { status: 404, error: 'Er loopt geen ziekmelding om af te sluiten.' };
    if (tot < m.van) return { status: 400, error: 'De laatste ziektedag ligt voor het begin van de melding.' };
    m.tot = tot; m.hersteldDoor = door; m.hersteldOp = tijd();
    save();
    return { ok: true, melding: { van: m.van, tot: m.tot, soort: m.soort } };
  }

  const inPeriode = (code, staffId, van, tot) => rijVan(code, staffId)
    .filter(m => m.van <= tot && (!m.tot || m.tot >= van));

  /* Wat iemand nog wel kan, bijgesteld terwijl het verzuim loopt. Ziek zijn is
     geen toestand die op dag een vaststaat: na een week kan iemand aangepast
     werk doen, en dat is precies wat een rooster moet weten.

     ALLEEN DEZE VIER STANDEN, en nog steeds geen veld voor waarom. De melding
     zelf verandert niet -- soort, van en tot blijven staan -- want dit is een
     bijstelling en geen nieuwe melding. */
  function zetInzetbaarheid(code, staffId, van, stand, door) {
    if (!INZETBAARHEID.includes(stand))
      return { status: 400, error: 'inzetbaarheid moet een van ' + INZETBAARHEID.join(', ') + ' zijn.' };
    if (!door) return { status: 400, error: 'Noteer wie dit bijstelt.' };
    const rij = rijVan(code, staffId);
    /* Zonder datum: de melding die vandaag loopt. Met een datum: die ene. Wie
       niets meegeeft bedoelt "waar ik nu in zit", en dat is bijna altijd zo. */
    const m = van ? rij.find(x => x.van === van)
      : rij.slice().reverse().find(x => !x.tot || x.tot >= (van || ''));
    if (!m) return { status: 404, error: 'Er loopt geen verzuimmelding om bij te stellen.' };
    m.inzetbaarheid = stand;
    m.inzetbaarheidDoor = door;
    m.inzetbaarheidOp = tijd();
    save();
    return { ok: true, melding: { van: m.van, tot: m.tot, inzetbaarheid: m.inzetbaarheid } };
  }

  /* Een afwezigheid die een besluit neerzette, haalt dat besluit weer weg.
     Alleen op `bron`: een melding zonder bron raakt deze functie nooit. */
  function bronWeg(code, staffId, bron) {
    if (!bron) return { status: 400, error: 'Zonder bron wordt er niets ingetrokken.' };
    const rij = rijVan(code, staffId);
    const voor = rij.length;
    for (let i = rij.length - 1; i >= 0; i--) if (rij[i].bron === String(bron)) rij.splice(i, 1);
    if (rij.length === voor) return { status: 404, error: 'Er staat geen afwezigheid met deze bron.' };
    save();
    return { ok: true, weg: voor - rij.length };
  }
  // alleen lezen; zie vrijheid/saldobron.js
  const zonderBron = (c, s, v, t) => inPeriode(c, s, v, t).filter(m => !m.bron).map(({ van, tot, soort }) => ({ van, tot, soort }));
  const heeftBron = (code, staffId, bron) => !!bron && rijVan(code, staffId).some(m => m.bron === String(bron));

  /* Wat een leidinggevende ziet: er is afwezigheid, en dit kan iemand nog.
     Geen soort bij ziekte -- "ziek" is al een gezondheidsgegeven, dus dat wordt
     "afwezig". Bij verlof mag de soort er wel bij: dat is geen medisch gegeven
     en de planning heeft er wat aan. */
  function voorPlanning(code, staffId, van, tot) {
    return inPeriode(code, staffId, van, tot).map(m => {
      const s = SOORTEN[m.soort];
      return { van: m.van, tot: m.tot,
        wat: s.medisch ? 'afwezig' : s.naam,
        inzetbaarheid: m.inzetbaarheid || null };
    });
  }

  /* EEN dag voor een planner, in de vorm van voorPlanning. null = er staat
     niets; een register dat er niet IS meldt de aanroeper (server.js). */
  function afwezigOp(code, staffId, datum) {
    const r = voorPlanning(code, staffId, datum, datum)[0];
    return r ? { wat: r.wat, inzetbaarheid: r.inzetbaarheid } : null;
  }

  /* Wat de payroll nodig heeft: de soort (voor het doorbetalingspercentage) en
     of het UWV eraan te pas komt. De payroll rekent, hij toont niets aan een
     leidinggevende, dus hier mag de soort wel staan. */
  function voorPayroll(code, staffId, van, tot) {
    return inPeriode(code, staffId, van, tot).map(m => {
      const s = SOORTEN[m.soort];
      return { van: m.van, tot: m.tot, soort: m.soort, naam: s.naam,
        betaaldDeel: s.betaald, viaUwv: !!s.uwv };
    });
  }

  return { meld, sluit, bronWeg, heeftBron, zonderBron, zetInzetbaarheid, voorPlanning, afwezigOp, voorPayroll, keur, SOORTEN, INZETBAARHEID };
}

module.exports = { maakVerzuim, keur, SOORTEN, INZETBAARHEID };
