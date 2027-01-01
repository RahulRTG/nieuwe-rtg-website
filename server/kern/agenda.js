/* De persoonlijke, interactieve AI-agenda. Elke leverancier en elk lid heeft er
   een, in de boardroom/backoffice. Je zet er zelf afspraken op, of je typt het in
   gewone taal ("vergadering morgen om 15u over de zomerkaart") en de AI zet het
   op de juiste datum en tijd. Een ballon (badge) op de voorkant telt wat er nog
   aankomt.

   De opslag is per eigenaar-sleutel: 'sup:<code>' voor een leverancier,
   'lid:<key>' voor een lid en 'gezin:<code>' voor een RTFoundation-gezin. maakAgenda(state) volgt het vaste kern-patroon. */

const { afspraakVoorBron } = require('./agenda-idempotentie');
const tijdzone = require('./tijdzone');
const { datumUit, tijdUit, titelUit } = require('./agenda-taal');
const { isAiVrij, werkkaart } = require('../lib/ai-vrij');

function maakAgenda({ db, save, bewerkCollectie, bijeen, inBundel, crypto, anthropic, schoon }) {
  /* De agenda van een lid is werk van een lid: bevestigd is vastgelegd. Zie
     server/lib/duurzaam.js en GELDLAT.md; de aanroepplek staat met reden op de
     lijst van check.js regel 47. */
  const vastleggen = require('../lib/duurzaam')({ bijeen, save: save.bind(null, ['agendas']), inBundel, bron: 'agenda' });
  const id = () => 'ag' + crypto.randomBytes(4).toString('hex');
  const nu = () => new Date().toISOString();
  const vandaagStr = () => tijdzone.datumIn();
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n || 200));
  const { agendaWortel: store, agendaItems, agendaLees } = require('./agenda-opslag')({ db });

  function ruw(ownerKey) { return agendaItems(ownerKey); }

  /* `bron` zegt waar deze afspraak vandaan komt: leeg als iemand hem zelf
     intypte, 'post:<berichtid>' als hij uit een voorstel uit de eigen post is
     aangenomen (kern/postdatum.js). Dat veld is meteen het antwoord op "welke
     voorstellen zijn al gedaan" -- daardoor hoeft er geen tweede lijst naast de
     agenda te bestaan die precies zolang klopt tot iemand een afspraak weggooit
     (lat, regel 4). Vandaar dat hij ook naar buiten gaat en niet alleen intern
     staat. */
  function itemPubliek(i) { return { id: i.id, revisie: i.revisie || 0, titel: i.titel, datum: i.datum, tijd: i.tijd || null, notitie: i.notitie || null, gedaan: !!i.gedaan, bron: i.bron || null }; }
  function lijst(ownerKey) {
    return agendaLees(ownerKey).slice().sort((a, b) =>
      (a.gedaan - b.gedaan) || String(a.datum).localeCompare(String(b.datum)) || String(a.tijd || '').localeCompare(String(b.tijd || ''))
    ).map(itemPubliek);
  }
  // Reconciliatie leest via dezelfde duurzame collectiepoort, niet uit een
  // mogelijk achterlopende lijst in het geheugen van deze worker.
  async function bewijsBron(ownerKey, bron) {
    if (!bron || typeof bewerkCollectie !== 'function') return { verified: false };
    return bewerkCollectie({ agendas: 'kaart' }, v => {
      const items = Array.isArray(v.agendas[ownerKey]) ? v.agendas[ownerKey].filter(i => i.bron === bron) : [];
      return items.length === 1 ? { verified: true, owner: 'agenda', id: items[0].id, bron, titel: items[0].titel } : { verified: false };
    }, { duurzaam: true });
  }
  // Voor de badge: hoeveel niet-afgeronde items er vandaag of later staan.
  function telling(ownerKey) {
    const t = vandaagStr();
    return agendaLees(ownerKey).filter(i => !i.gedaan && String(i.datum) >= t).length;
  }

  function geldigeDatum(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')); }
  function geldigeTijd(t) { return /^\d{2}:\d{2}$/.test(String(t || '')); }

  async function voegToe(ownerKey, data) {
    const titel = scho(data.titel, 120);
    if (!titel) return { error: 'Geef de afspraak een titel.' };
    if (!geldigeDatum(data.datum)) return { error: 'Kies een geldige datum.' };
    const bron = scho(data.bron, 60) || null;
    const plaats = arr => {
      const bestaand = afspraakVoorBron(arr, bron);
      if (bestaand) return { ok: true, item: itemPubliek(bestaand), hergebruikt: true };
      if (arr.length >= 2000) return { error: 'Uw agenda zit vol; ruim eerst wat op.' };
    const item = { id: id(), revisie: 1, titel, datum: data.datum, tijd: geldigeTijd(data.tijd) ? data.tijd : null, notitie: scho(data.notitie, 300) || null, gedaan: false, at: nu(), bron };
      arr.push(item);
      return { ok: true, item: itemPubliek(item) };
    };
    if (typeof bewerkCollectie === 'function') {
      try {
        return await bewerkCollectie({ agendas: 'kaart' }, v => {
          if (!Array.isArray(v.agendas[ownerKey])) v.agendas[ownerKey] = [];
          return plaats(v.agendas[ownerKey]);
        }, { duurzaam: true });
      } catch (e) {
        return { status: 503, error: 'De opslag van uw afspraak is niet bevestigd. Controleer uw agenda voordat u opnieuw probeert.' };
      }
    }
    let resultaat;
    const mis = await vastleggen(() => { resultaat = plaats(ruw(ownerKey)); });
    return mis || resultaat;
  }

  async function wijzig(ownerKey, data) {
    const arr = ruw(ownerKey);
    const i = arr.find(x => x.id === data.id);
    if (!i) return { error: 'Afspraak niet gevonden.' };
    const mis = await vastleggen(() => {
      i.revisie = (i.revisie || 0) + 1;
      if (data.titel != null) i.titel = scho(data.titel, 120) || i.titel;
      if (geldigeDatum(data.datum)) i.datum = data.datum;
      if (data.tijd != null) i.tijd = geldigeTijd(data.tijd) ? data.tijd : null;
      if (data.notitie != null) i.notitie = scho(data.notitie, 300) || null;
      if (data.gedaan != null) i.gedaan = !!data.gedaan;
    });
    return mis || { ok: true };
  }
  async function verwijder(ownerKey, itemId) {
    if (typeof bewerkCollectie === 'function') return bewerkCollectie({ agendas: 'kaart' }, v => {
      const items = Array.isArray(v.agendas[ownerKey]) ? v.agendas[ownerKey] : [];
      v.agendas[ownerKey] = items.filter(x => x.id !== itemId);
      return { ok: true };
    }, { duurzaam: true });
    const s = store();
    const mis = await vastleggen(() => { s[ownerKey] = ruw(ownerKey).filter(x => x.id !== itemId); });
    return mis || { ok: true };
  }

  async function aiVoegToe(ownerKey, opdracht, aiAan) {
    opdracht = scho(opdracht, 300);
    if (!opdracht) return { antwoord: 'Vertel welke afspraak ik moet inplannen.' };
    const handmatig = () => {
      const antwoord = 'Ik kan zonder model geen betrouwbare datum uit deze vrije opdracht halen. ' +
        'Kies datum en tijd zelf in de agenda, of formuleer bijvoorbeeld: "vergadering morgen om 15u".';
      return {
        antwoord, gedaan: false, ai: false, modus: 'handmatig', handmatig: true,
        bron: 'handmatige-invoer',
        werkkaart: werkkaart({
          capability: 'agenda.plannen',
          titel: 'Afspraak handmatig afronden',
          beperking: 'De vrije opdracht is zonder model niet betrouwbaar naar een datum om te zetten.',
          velden: [
            { id: 'titel', label: 'Afspraak', verplicht: true, uitleg: 'Wat wilt u plannen?' },
            { id: 'datum', label: 'Datum', verplicht: true, uitleg: 'Kies de datum zelf.' },
            { id: 'tijd', label: 'Tijd', verplicht: false, uitleg: 'Vul een tijd in als die bekend is.' }
          ],
          volgende: [{ type: 'form', label: 'Vul de afspraak handmatig in', route: null }],
          tekst: antwoord
        })
      };
    };
    const q = opdracht.toLowerCase();
    // Eerst de controleerbare parser. Een herkenbare afspraak hoeft het apparaat
    // niet te verlaten, ook niet wanneer er toevallig een model beschikbaar is.
    let titel = titelUit(opdracht), datum = datumUit(q), tijd = tijdUit(q);
    let modelGebruikt = false;
    if (!datum && aiAan && anthropic && !isAiVrij()) {
      try {
        const sys = 'Je zet een afspraak om in JSON. Antwoord ALLEEN met een JSON-object {"titel":"...","datum":"YYYY-MM-DD","tijd":"HH:MM of null"}. Vandaag is ' + vandaagStr() + '. Reken relatieve dagen (morgen, volgende week) uit naar een datum.';
        const r = await anthropic.messages.create({ model: 'claude-haiku-4-5', max_tokens: 200, system: sys, messages: [{ role: 'user', content: opdracht }] });
        const tekst = (r && r.content && r.content[0] && r.content[0].text || '');
        const jm = tekst.match(/\{[\s\S]*\}/);
        if (jm) {
          const o = JSON.parse(jm[0]);
          if (scho(o.titel, 120)) titel = scho(o.titel, 120);
          if (geldigeDatum(o.datum)) { datum = o.datum; modelGebruikt = true; }
          if (!tijd && geldigeTijd(o.tijd)) tijd = o.tijd;
        }
      } catch (e) { /* val terug op de parser */ }
    }
    if (!datum) return handmatig();
    const r = await voegToe(ownerKey, { titel, datum, tijd });
    if (r.error) return { antwoord: r.error };
    return { antwoord: 'Ingepland: ' + titel + ' op ' + datum + (tijd ? ' om ' + tijd : '') + '.',
      gedaan: true, item: r.item, ai: modelGebruikt, modus: modelGebruikt ? 'model' : 'regels',
      handmatig: false, werkkaart: null, bron: modelGebruikt ? 'model' : 'lokale-parser' };
  }

  return { lijst, bewijsBron, telling, voegToe, wijzig, verwijder, aiVoegToe };
}

/* DE SLEUTELREGEL, op EEN plek.

   De opslag is per eigenaar-sleutel ('lid:<key>', 'sup:<code>'), en die regel
   stond tot nu toe alleen als een pijltje in routes/agenda.js. Toen het
   Privekantoor de agenda van een lid in zijn levensgraaf wilde lezen, moest het
   die regel overschrijven -- en dan staat dezelfde waarheid op twee plekken. Bij
   de eerste wijziging van het voorvoegsel leest de graaf een lege lijst en valt
   de agenda stil uit het kantoor, zonder dat iets klaagt. Regel 4 van de lat.

   Vandaar hier, naast de opslag die hem gebruikt. */
const agendaLidSleutel = key => 'lid:' + key;
const agendaZaakSleutel = code => 'sup:' + code;
/* De gezinsagenda van de RTFoundation draait op dezelfde motor, onder een
   derde voorvoegsel. Dat was eerst een eigen lijst in het gezinsrecord met een
   eigen herhaalregel ernaast (SCHERMEIGENAAR.json, consolidatieronde van 23
   september 2026); nu is het EEN agenda met drie soorten eigenaar. */
const agendaGezinSleutel = code => 'gezin:' + code;

module.exports = { maakAgenda, agendaLidSleutel, agendaZaakSleutel, agendaGezinSleutel };
