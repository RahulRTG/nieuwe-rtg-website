/* De personeelslaag: geklokte uren (klok), de vertrouwelijke lijn naar de
   RTG-vertrouwenspersoon (trust) en het weekrooster. SHIFT_NAMES is pure data;
   de functies dragen db + accounts en komen uit maakPersoneel(state).

   De vertrouwenslijn is strikt vertrouwelijk: de werkgever ziet er niets van
   (geen activiteit, geen melding); alleen de backoffice leest en antwoordt. */

const { maakInplanbaar } = require('./payroll/inplanbaar');
const tijdzone = require('./tijdzone');
const klok = require('../lib/klok');
const SHIFT_NAMES = ['Ochtend 07:00-15:00', 'Avond 15:00-23:00', 'Vrij'];

function maakPersoneel({ db, accounts, afwezigOp }) {
  const inplanbaar = maakInplanbaar(afwezigOp);
  const urenVan = ms => Math.round(ms / 360000) / 10; // uren met een decimaal

  function klokVan(code, staffId) {
    const nu = klok.datum();
    const vandaag = tijdzone.datumIn(nu);
    const week = tijdzone.plusDagen(vandaag, -6);
    // String aan beide kanten: een staffId komt als getal uit de sessie en als tekst uit een leen
    const mijn = (db.data.klok[code] || []).filter(e => e && e.in && String(e.staffId) === String(staffId) && !(e.keur && e.keur.stand === 'afgewezen'));
    const duur = e => (e.out ? new Date(e.out) : nu) - new Date(e.in);
    const uit = mijn.filter(e => e.out).map(e => e.out).sort();
    return {
      open: !!mijn.find(e => !e.out),
      /* de laatste uitklok, zodat de horecavloer kan zien of de drager van een
         geleende tafel al weg is (kern/horeca/wijk-leen.js) zonder zelf in het
         klokboek te lezen. NIET `laatsteUit`: routes/staff/collega.js zet dat
         veld al en spreidt dit antwoord eroverheen, en daar betekent het de
         uitklok van de NIEUWSTE regel (null = nu binnen). */
      laatsteUitklok: uit.length ? uit[uit.length - 1] : null,
      vandaagUren: urenVan(mijn.filter(e => tijdzone.datumVan(e.in) === vandaag).reduce((s, e) => s + duur(e), 0)),
      weekUren: urenVan(mijn.filter(e => tijdzone.datumVan(e.in) >= week).reduce((s, e) => s + duur(e), 0))
    };
  }

  function trustVan(code, staffId) {
    const t = db.data.trustLine.find(x => x.code === code && x.staffId === staffId);
    return t ? { anon: t.anon, messages: t.messages.slice(-30) } : { anon: false, messages: [] };
  }

  function scheduleFor(code) {
    const staff = accounts.listStaff(code).map(accounts.publicStaff);
    // een door de gemachtigde vastgesteld AI-weekrooster (kern/agent.js) wint
    // van het standaardpatroon
    const sup = db.data.suppliers.find(x => x.code === code);
    const vast = (sup && sup.roosterVast) || {};
    const days = [];
    const vandaag = tijdzone.datumIn(null, tijdzone.zaakZoneOfHuis(sup)); // het rooster loopt op de kalender van de zaak
    const dayNames = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
    for (let d = 0; d < 7; d++) {
      const dstr = tijdzone.plusDagen(vandaag, d);
      const doy = Math.round((Date.parse(dstr) - Date.UTC(Number(dstr.slice(0, 4)), 0, 0)) / 86400000);
      days.push({
        date: dstr,
        label: (d === 0 ? 'Vandaag' : d === 1 ? 'Morgen' : dayNames[tijdzone.weekdagVan(dstr)]),
        staff: staff.map((m, i) => {
          // managers vaker overdag; iedereen om de paar dagen vrij
          const shift = (vast[dstr] && vast[dstr][m.id]) || SHIFT_NAMES[(m.id * 3 + doy + (m.role === 'manager' ? 0 : i)) % 3];
          /* Wie afwezig is, staat hier VRIJ -- met alleen DAT hij afwezig is:
             dit rooster ziet het hele team, dus geen verlofsoort (die ziet de
             leidinggevende in /api/supplier/verzuim/planning). */
          const ip = inplanbaar(code, m.id, dstr);
          return ip.plan ? { id: m.id, name: m.name, role: m.role, shift }
            : { id: m.id, name: m.name, role: m.role, shift: SHIFT_NAMES[2], afwezig: true };
        })
      });
    }
    return { days, shifts: SHIFT_NAMES };
  }

  return { urenVan, klokVan, trustVan, scheduleFor };
}

module.exports = { SHIFT_NAMES, maakPersoneel };
