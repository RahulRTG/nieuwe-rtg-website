/* Foundation OS, deel "vrijwilligeraanmelding-kantoor": de mens die beslist, en wat er
   gebeurt als niemand beslist. De andere kant van ./vrijwilligeraanmelding.js. */
'use strict';
const klok = require('../../lib/klok');
const DAG = 86400000, HERINNER = 14, SLUIT = 60, WEG = 90;
const KEUZES = ['aannemen', 'kennismaking', 'afwijzen'];

module.exports = (ctx, { inBehandeling, bericht, coordinatoren, stadNaam, ouderRonde }) => {
  const nu = () => new Date(klok.nu()).toISOString();
  const { schoon, S, audit, wie, poort, save, vogGeldig } = ctx;

  function besluit(req, id, b) {
    const v = S().vrijwilligers.find(x => x.id === String(id || ''));
    if (!v) return { status: 404, error: 'Deze vrijwilliger staat niet in het register.' };
    const w = wie(req), g = poort(w, v.stad, 'vrijwilliger.beheren', 'volunteer_management');
    if (!g.ok) return g;
    b = b || {};
    if (ctx.leeftijd.wachtOpOuder(v)) return { status: 409, error: 'Deze aanmelding wacht nog op toestemming van een ouder.' };
    const keuze = String(b.besluit || ''), uitleg = schoon(b.uitleg, 400);
    if (!KEUZES.includes(keuze)) return { status: 400, error: 'Kies: ' + KEUZES.join(', ') + '.' };
    if (!inBehandeling(v)) return { status: 409, error: 'Over deze aanmelding is al beslist, of hij is ingetrokken.' };
    if (v.account === w.key) return { status: 403, error: 'Dit is uw eigen aanmelding. Laat een collega beslissen.' };
    if (keuze === 'kennismaking' && v.status === 'kennismaking') return { status: 409, error: 'De uitnodiging is al verstuurd.' };
    if (keuze !== 'aannemen' && uitleg.length < 10)
      return { status: 400, error: keuze === 'afwijzen' ? 'Schrijf waarom niet. De aanmelder leest dit.' : 'Schrijf waar en wanneer. De aanmelder leest dit.' };
    v.status = { aannemen: 'actief', kennismaking: 'kennismaking', afwijzen: 'gestopt' }[keuze];
    v.besluit = { uitslag: { aannemen: 'aangenomen', kennismaking: 'uitgenodigd', afwijzen: 'afgewezen' }[keuze], uitleg, door: w.key, at: nu() };
    delete v.herinnerdAt;
    audit(w.key, 'vrijwilliger.' + keuze, v.id, '');
    const stad = stadNaam(v.stad), erbij = uitleg ? ' ' + uitleg : '';
    if (keuze === 'aannemen') bericht(v, 'U bent vrijwilliger bij RTF ' + stad, 'Uw aanmelding is aangenomen.' + erbij +
      (vogGeldig(v) && v.gedragscode ? '' : ' Voor uw eerste project regelt de afdeling met u de gedragscode, en voor werk met kinderen en ouderen een VOG.'));
    if (keuze === 'kennismaking') bericht(v, 'Uitnodiging van RTF ' + stad, 'De afdeling wil graag kennismaken.' + erbij);
    if (keuze === 'afwijzen') bericht(v, 'Uw aanmelding bij RTF ' + stad, 'De afdeling neemt uw aanmelding niet aan.' + erbij + ' U kunt zich in een andere stad aanmelden, of later opnieuw.');
    save();
    return { ok: true, status: v.status };
  }

  /* De ronde (server/opzet/verloopronde.js). */
  function verloop() {
    const s = S(), oud = at => (Date.parse(nu()) - Date.parse(at)) / DAG;
    let gedaan = ouderRonde();
    for (const v of s.vrijwilligers.filter(v => inBehandeling(v) && !ctx.leeftijd.wachtOpOuder(v))) {
      const dagen = oud(v.besluit ? v.besluit.at : v.at);
      if (dagen >= SLUIT) {
        v.status = 'gestopt'; v.besluit = { uitslag: 'verlopen', uitleg: '', door: 'ronde', at: nu() }; gedaan++;
        audit('ronde', 'vrijwilliger.verlopen', v.id, 'niemand besliste binnen ' + SLUIT + ' dagen');
        bericht(v, 'Uw aanmelding is gesloten', 'Niemand van RTF ' + stadNaam(v.stad) + ' heeft over uw aanmelding beslist. Dat spijt ons. U kunt zich opnieuw aanmelden.');
      } else if (dagen >= HERINNER && !v.herinnerdAt) {
        v.herinnerdAt = nu(); gedaan++;
        coordinatoren(v.stad, 'Een aanmelding wacht', 'Bij RTF ' + stadNaam(v.stad) + ' wacht een vrijwilliger al ' + HERINNER + ' dagen op uw antwoord.');
      }
    }
    const weg = v => v.via === 'zelf' && v.status === 'gestopt' && !(v.uren || []).length &&
      oud((v.gestopt || v.besluit || {}).at || v.at) >= WEG && !(v.besluit && v.besluit.uitslag === 'aangenomen');
    const blijft = s.vrijwilligers.filter(v => !weg(v));
    if (blijft.length !== s.vrijwilligers.length) { gedaan += s.vrijwilligers.length - blijft.length; s.vrijwilligers = blijft; }
    if (gedaan) save();
    return { gedaan };
  }

  return { besluit, verloop };
};
