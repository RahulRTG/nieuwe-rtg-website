/* RTFoundation (deelmodule): 18 OP HET DOCUMENT, JONGER OP PAPIER (besluit eigenaar, 30 december 2026).

   De ouder vulde een latere geboortedatum in dan er op het document van de jongere staat. Dan geeft een
   medewerker niet alleen vrij:
   1. de eerste medewerker vindt de vraag in orde. De ouder krijgt bericht en heeft VEERTIEN DAGEN om
      bezwaar te maken, met een reden;
   2. daarna beslist een ANDERE medewerker. Die leest het bezwaar en geeft vrij of weigert. Een bezwaar
      houdt dus niets vanzelf tegen: dan zou de ouder die de datum invulde ook het laatste woord hebben.
   Weigeren kan altijd meteen.

   HET BEGINT NIET als er geen ouder met een account is (niemand kan dan bezwaar maken), als de voornaam
   niet past, of als de twee datums meer dan vijf jaar verschillen: dat is geen jongere van 18 met een
   verkeerde datum. Is het begonnen, dan telt wat de ouder daarna nog aan de datum verandert niet meer, en
   verwijdert hij het profiel niet (./gezinachttien-bewaak.js).

   De jongere leest onderweg alleen dat zijn vraag bij RTG ligt, net als iedereen die iets vraagt. */
'use strict';
const TERMIJN = 14 * 86400000, HOOGUIT = 5 * 366 * 86400000;

module.exports = ({ F, nu, schoon, bewerkCollectie }, { vragen, bij }) => {
  const nuMs = () => Date.parse(nu());
  const loopt = h => !!h && h.stand === 'bezwaar';
  const wacht = h => loopt(h) && Date.parse(h.bezwaarTot) > nuMs();
  const ouderVan = g => (g.eigenaar && g.eigenaar.userId != null && g.eigenaar.via !== 'zelfstandig' ? g.eigenaar.userId : null);

  // waarom deze weg niet begint; null als hij kan
  function waaromNiet(h, s, datum) {
    if (ouderVan(s.g) == null) return 'Op papier is dit gezinslid nog geen 18, en er is geen ouder met een account die bezwaar kan maken.';
    if (Math.abs(Date.parse(s.p.geboren) - Date.parse(datum)) > HOOGUIT || !s.p.geboren) return 'Op papier is dit gezinslid nog geen 18, en de datums liggen meer dan vijf jaar uit elkaar.';
    if (h.naamKlopt !== true) return 'De datum wijkt af en de voornaam staat niet in de naam van dit account.';
    return h.ookAnder ? 'De datum wijkt af en de gegevens passen ook bij een ander gezinslid.' : null;
  }
  const begin = (h, door, reden) => Object.assign(h, { stand: 'bezwaar', eersteDoor: door, eersteReden: reden, eersteAt: nu(), bezwaarTot: new Date(nuMs() + TERMIJN).toISOString() });
  const sluit = h => { delete h.bezwaar; delete h.bezwaarTot; };

  // wat de ouder in Mijn gezin ziet
  const voorOuder = userId => Object.values(vragen()).filter(loopt).map(h => ({ h, s: bij(h) }))
    .filter(x => x.s && userId != null && ouderVan(x.s.g) === userId)
    .map(({ h, s }) => ({ id: h.id, naam: s.p.naam, tot: h.bezwaarTot, kan: wacht(h), bezwaar: h.bezwaar ? h.bezwaar.reden : null }));

  async function maak({ userId, id, reden }) {
    const tekst = schoon(reden, 300);
    if (String(tekst || '').length < 8) return { status: 400, error: 'Schrijf kort waarom u bezwaar maakt.' };
    const uit = await bewerkCollectie('foundation', f => {
      const h = Object.values(vragen(f)).find(x => x.id === String(id || '')), s = loopt(h) && bij(h, f.gezinnen || {});
      if (!s || userId == null || ouderVan(s.g) !== userId) return { status: 404, error: 'Deze vraag bestaat niet meer.' };
      if (!wacht(h)) return { status: 409, error: 'De termijn voor bezwaar is voorbij.' };
      h.bezwaar = { reden: tekst, at: h.bezwaar ? h.bezwaar.at : nu() };
      return { ok: true };
    });
    return uit.ok ? { ok: true, vragen: voorOuder(userId) } : uit;
  }
  const over = (g, p) => Object.values(vragen(F())).some(h => loopt(h) && h.code === g.code && h.profielId === p.id);
  return { loopt, wacht, waaromNiet, begin, sluit, voorOuder, maak, over };
};
