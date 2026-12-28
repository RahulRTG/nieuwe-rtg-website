/* WAT NA EEN WISSING NOG EVEN MOEST BLIJVEN (AVG art. 17), voor ./vergeetrest.js.

   BESTELLINGEN, BOEKINGEN, RITTEN EN ZORGAFSPRAKEN houden na "verwijder mijn gegevens" de sleutel en
   de codenaam van het lid, zodat de zaak een klacht of een terugbetaling kan afhandelen. Na een vaste
   termijn gaan die eruit (besluit van de eigenaar, 28 december 2026). De administratie blijft:
   wat, wanneer, waar en voor hoeveel.

   DE TERMIJN STAAT NOG OPEN. Een jurist of accountant stelt hem vast; het antwoord wordt gevraagd in
   het papierwerkregister (`loskoppeltermijn`, server/papieren/vragen.js) en het getal komt in
   server/bewaarveger.js (`loskoppelDagen`). Zolang daar niets staat wordt er niets losgekoppeld en
   blijft de opdracht liggen. Een termijn verzinnen doet de code niet.

   HIJ LOOPT VANAF DE WISSING. Loopt een boeking dan nog (kern/vergeten/zaakrij.js), dan wacht alles
   van dit lid tot ook die voorbij is.

   DE VOLGORDE IS OM OPNIEUW TE KUNNEN: eerst het grootboek en het archief, daarna in een transactie
   het werkgeheugen. Die laatste rijen zijn waaraan de zoektocht begint; gaat er onderweg iets mis,
   dan vindt de volgende ronde ze nog.

   POST ONDER EEN JURIDISCHE BEWARING wacht op dezelfde manier (kern/rtmail-vergeten.js). */
'use strict';
const klok = require('../lib/klok');
const { loopt, los } = require('../kern/vergeten/zaakrij');
const { WACHT } = require('../kern/vergeten/rest');
const { STANDAARD } = require('../bewaarveger');

const DAG = 86400000;
const TAKKEN = { orders: 'lijst', boekingen: 'lijst', rides: 'lijst', careBoekingen: 'lijst' };
const vanLid = (key) => (r) => !!r && (r.customerKey === key || r.key === key);

module.exports = (kern, { opslag = require('../db'), dagen = STANDAARD.loskoppelDagen } = {}) => {
  const slot = (soorten, werk) => opslag.bewerkCollectie(soorten, werk, opslag.STORE === 'geheugen' ? undefined : { duurzaam: true });

  async function losMaken(key, sinds) {
    if (!(dagen > 0) || !(klok.nu() - Date.parse(sinds) >= dagen * DAG)) return WACHT;
    const transacties = require('./vergeettransacties')(kern, opslag), hoort = vanLid(key);
    const nu = Object.fromEntries(Object.keys(TAKKEN).map((t) => [t, (kern.db.data[t] || []).filter(hoort)]));
    const oud = await transacties.lees(key);
    const rijen = [...Object.values(nu).flat(), ...oud.orders, ...oud.boekingen];
    if (rijen.some((r) => loopt(r, r.at))) return WACHT;

    const nieuw = Object.fromEntries(['orders', 'boekingen'].map((t) => [t, JSON.parse(JSON.stringify(nu[t]))]));
    for (const r of [...nieuw.orders, ...nieuw.boekingen]) los(r, key);
    await transacties.oudLos(key, nieuw, (r) => los(r, key));
    // een nieuwe lijst en niet dezelfde: de index op de klant kijkt daarnaar (server/db/tx)
    await slot(TAKKEN, (w) => { for (const t of Object.keys(TAKKEN)) {
      if (w[t].some(hoort)) w[t] = w[t].map((r) => { if (hoort(r)) los(r, key); return r; });
    } });
  }

  async function post(codenaam) {
    let uit;
    await slot({ rtmail: 'kaart', rtmailBewaar: 'kaart', rtmailTeams: 'kaart' }, (data) => {
      uit = require('../kern/rtmail-vergeten')({ db: { data }, save() {}, rtmail: kern.rtmail })(codenaam);
    });
    return uit.wacht ? WACHT : undefined;
  }

  return { los: losMaken, post };
};
