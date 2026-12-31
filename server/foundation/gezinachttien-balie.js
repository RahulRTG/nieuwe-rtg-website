/* RTFoundation (deelmodule): DE LEDENBALIE BIJ EEN VRAAG OM EEN EIGEN INGANG. De vraag zelf en wat de
   jongere hoort staan in ./gezinachttien-hulp.js.

   WAT DE MEDEWERKER ZIET: is er een profiel, klopt de datum, en kan hij vrijgeven. NIETS uit het
   gezin: geen namen, geen datum, geen berichten, geen kaart.
   - De datum klopt: die van het document staat op het profiel, of stond er voordat de ouder hem
     veranderde (./gezinachttien-bewaak.js). Vrijgeven kan.
   - De datum wijkt af, maar ook volgens de ouder is dit kind 18: een typfout. Vrijgeven kan alleen
     als de voornaam in de naam van dit account staat.
   - De datum wijkt af en volgens het gezin is dit kind nog GEEN 18: niet vrij te geven. Dan zou een
     vreemde het profiel van een kind kunnen krijgen. Hier hoort een besluit van de eigenaar.

   Een medewerker op naam geeft vrij, met een reden en eerst een regel in het inzagejournaal: geen
   spoor, geen vrijgave. Dan komt de datum van het document op het profiel. */
'use strict';
const { zelfstandig } = require('../lib/leeftijd');
const GELDIG = 30 * 86400000;

module.exports = ({ G, F, save, nu, schoon, bewerkCollectie, volwassenAccount, vertel, meld }, { vragen, bij, isVrij, datumKlopt, document }) => {
  const nuMs = () => Date.parse(nu());
  const nietZelf = (h, s, door) => door === 'user-' + h.userId || (!!s && ((s.g.eigenaar && door === 'user-' + s.g.eigenaar.userId) ||
    Object.values(s.g.profielen).some(p => [p.account, p.koppel].some(a => a && door === 'user-' + a.userId))));
  // wat de vraag waard is, op dit moment gerekend
  function weeg(h, f = F()) {
    const s = bij(h, f.gezinnen || {}), datum = volwassenAccount(h.userId) ? document(h.userId) : null, klopt = !!s && datumKlopt(s.p, datum);
    const bezet = !!s && Object.values(vragen(f)).some(x => x !== h && isVrij(x) && x.code === h.code && x.profielId === h.profielId);
    return { s, datum, klopt, kan: !!s && !!datum && !bezet && (klopt || (zelfstandig(s.p) && h.naamKlopt === true)) };
  }
  // de rij van de Ledenbalie: geen gezinscode, geen naam, geen datum
  const rij = door => Object.values(vragen()).filter(h => h.stand === 'gevraagd').sort((a, b) => (a.at < b.at ? -1 : 1)).map(h => {
    const w = weeg(h);
    return { id: h.id, codenaam: h.codenaam, at: h.at, naamKlopt: h.naamKlopt === true, gecontroleerd: !!w.datum,
      gevonden: !!w.s, datumKlopt: w.klopt, kanVrij: w.kan, nietVoorU: !!nietZelf(h, w.s, door) };
  });

  async function beslis({ id, besluit, reden, door, noteer }) {
    const zoek = f => Object.values(vragen(f)).find(h => h.id === String(id || '')) || null;
    const waarom = schoon(reden, 300), vrijgeven = besluit === 'vrijgeven';
    if (!vrijgeven && besluit !== 'weigeren') return { status: 400, error: 'Kies vrijgeven of weigeren.' };
    if (String(waarom || '').length < 8) return { status: 400, error: 'Schrijf kort waarom. De jongere leest dit bij weigeren.' };
    const nee = (h, f) => {
      if (!h) return { status: 404, error: 'Deze vraag bestaat niet meer.' };
      if (h.stand !== 'gevraagd') return { status: 409, error: 'Deze vraag is al beslist.' };
      const w = weeg(h, f);
      if (nietZelf(h, w.s, door)) return { status: 403, error: 'U hoort bij dit gezin. Een andere medewerker beslist.' };
      if (!vrijgeven || w.kan) return null;
      return { status: 409, error: !w.datum ? 'De identiteitscontrole van dit account geldt niet meer.' : !w.s ? 'Er is geen profiel gevonden met deze gegevens.'
        : 'Dit profiel kan nu niet worden vrijgegeven: de gegevens kloppen niet genoeg met het document.' };
    };
    const h = zoek(), fout = nee(h);
    if (fout) return fout;
    const spoor = await noteer({ door, over: { id: h.userId, codenaam: h.codenaam },
      waarom: 'Eigen ingang ' + (vrijgeven ? 'vrijgegeven: ' : 'geweigerd: ') + waarom, bron: 'ledenbalie/ingang' });
    if (!spoor.ok) return { status: spoor.status || 503, error: spoor.error };
    const uit = await bewerkCollectie('foundation', f => {
      const t = zoek(f), weer = nee(t, f);
      if (weer) return weer;
      Object.assign(t, { stand: vrijgeven ? 'vrij' : 'geweigerd', door, beslistAt: nu(), reden: waarom },
        vrijgeven ? { verlooptAt: new Date(nuMs() + GELDIG).toISOString() } : { code: null, profielId: null }); // geweigerd wijst nergens meer heen
      if (vrijgeven) { // vanaf nu telt de datum van het document, en dus ook dat de ouder er niet meer in komt
        const w = weeg(t, f);
        w.s.p.geboren = w.datum; delete w.s.p.geborenWas; delete w.s.p.pin; delete w.s.p.passkey;
      }
      return { ok: true, code: t.code, profielId: t.profielId, userId: t.userId };
    });
    if (!uit.ok) return uit;
    if (vrijgeven) { const g = G()[uit.code]; vertel(g, g.profielen[uit.profielId], 'vrijgegeven'); save(); }
    meld(uit.userId, vrijgeven
      ? { title: 'Uw eigen ingang is vrijgegeven', body: 'Open Mijn gezin in FoundationOS en kies wat u wilt houden. Dit kan dertig dagen.' }
      : { title: 'Uw eigen ingang is niet vrijgegeven', body: 'De reden staat in Mijn gezin in FoundationOS. U kunt het daar opnieuw vragen.' });
    return { ok: true, stand: vrijgeven ? 'vrij' : 'geweigerd' };
  }

  return { rij, beslis, weeg };
};
