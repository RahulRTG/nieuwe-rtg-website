/* RTFoundation (deelmodule): DE LEDENBALIE BIJ EEN VRAAG OM EEN EIGEN INGANG. De vraag zelf en wat de
   jongere hoort staan in ./gezinachttien-hulp.js.

   WAT DE MEDEWERKER ZIET: is er een profiel, klopt de datum, wat voor verschil is er, en kan hij
   vrijgeven. NIETS uit het gezin: geen namen, geen datum, geen berichten, geen kaart.
   - De datum klopt: die van het document staat op het profiel, of stond er voordat de ouder hem
     veranderde (./gezinachttien-bewaak.js). Vrijgeven kan.
   - De datum wijkt af als een TYPFOUT: precies een cijfer anders, of dag en maand omgewisseld. Vrijgeven
     kan alleen als dit kind ook volgens de ouder 18 is, de voornaam in de naam van dit account staat
     en geen volwassene in het gezin zo heet.
   - Elk ander verschil blijft dicht, ook met dezelfde voornaam: een vader heet soms als zijn zoon. Is het
     kind op papier nog GEEN 18, dan ook. De eigenaar koos daarvoor twee medewerkers en veertien dagen
     bezwaar; dat bestaat nog niet, dus tot dan geeft niemand het vrij.

   Een medewerker op naam geeft vrij, met een reden en eerst een regel in het inzagejournaal: geen
   spoor, geen vrijgave. Dan komt de datum van het document op het profiel. De oude datum blijft erbij
   staan (`geborenWas`) tot de jongere kiest: was de vrijgave verkeerd, dan is de echte nog te vinden. */
'use strict';
const { zelfstandig } = require('../lib/leeftijd');
const { accountInGezin } = require('./gezinsgezag');
const GELDIG = 30 * 86400000;

const VERSCHIL = { cijfer: 'Er is een cijfer anders.', dagmaand: 'Dag en maand zijn omgewisseld.', groot: 'Het verschil is groter dan een typfout.' };
/* Wat voor verschil: een typfout of iets anders. Beide als JJJJ-MM-DD. */
function soortVerschil(a, b) {
  if (!a || !b || a.length !== b.length) return 'groot';
  if ([...a].filter((c, i) => c !== b[i]).length === 1) return 'cijfer';
  const [j, m, d] = a.split('-');
  return j + '-' + d + '-' + m === b ? 'dagmaand' : 'groot';
}

module.exports = ({ G, F, save, nu, schoon, bewerkCollectie, volwassenAccount, vertel, meld }, { vragen, bij, isVrij, datumKlopt, document }) => {
  const nuMs = () => Date.parse(nu());
  const nietZelf = (h, s, door) => door === 'user-' + h.userId ||
    (!!s && /^user-\d+$/.test(String(door)) && accountInGezin(s.g, Number(door.slice(5))));
  // waarom vrijgeven niet kan, voor de medewerker; null als het wel kan
  function waaromDicht(h, s, datum, klopt, verschil, bezet) {
    if (!datum) return 'De identiteitscontrole van dit account geldt niet meer.';
    if (!s) return 'Er is geen profiel gevonden met deze gegevens.';
    if (accountInGezin(s.g, h.userId, s.p)) return 'Dit account hoort al bij dit gezin.';
    if (bezet) return 'Dit profiel is al vrijgegeven voor een ander account.';
    if (klopt) return null;
    if (!zelfstandig(s.p)) return 'Op papier is dit gezinslid nog geen 18. Dat kan nu niet worden vrijgegeven.';
    if (verschil === 'groot') return 'Alleen een typfout kan worden vrijgegeven: een cijfer anders, of dag en maand omgewisseld.';
    if (h.naamKlopt !== true) return 'De datum wijkt af en de voornaam staat niet in de naam van dit account.';
    return h.ookAnder ? 'De datum wijkt af en de gegevens passen ook bij een ander gezinslid.' : null;
  }
  // wat de vraag waard is, op dit moment gerekend
  function weeg(h, f = F()) {
    const s = bij(h, f.gezinnen || {}), datum = volwassenAccount(h.userId) ? document(h.userId) : null, klopt = !!s && datumKlopt(s.p, datum);
    const bezet = !!s && Object.values(vragen(f)).some(x => x !== h && isVrij(x) && x.code === h.code && x.profielId === h.profielId);
    const verschil = s && datum && !klopt ? soortVerschil(s.p.geboren, datum) : null;
    const dicht = waaromDicht(h, s, datum, klopt, verschil, bezet);
    return { s, datum, klopt, verschil, dicht, kan: !dicht };
  }
  // de rij van de Ledenbalie: geen gezinscode, geen naam, geen datum
  const rij = door => Object.values(vragen()).filter(h => h.stand === 'gevraagd').sort((a, b) => (a.at < b.at ? -1 : 1)).map(h => {
    const w = weeg(h);
    return Object.assign({ id: h.id, codenaam: h.codenaam, at: h.at, naamKlopt: h.naamKlopt === true, gecontroleerd: !!w.datum,
      gevonden: !!w.s, datumKlopt: w.klopt, kanVrij: w.kan, nietVoorU: !!nietZelf(h, w.s, door) },
      w.verschil ? { verschil: VERSCHIL[w.verschil] } : {}, w.dicht ? { dicht: w.dicht } : {});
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
      return { status: 409, error: w.dicht };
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
        const w = weeg(t, f), p = w.s.p;
        const was = [...new Set([...(p.geborenWas || []), p.geboren])].filter(d => d && d !== w.datum);
        p.geboren = w.datum; if (was.length) p.geborenWas = was; else delete p.geborenWas;
        delete p.pin; delete p.passkey;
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
