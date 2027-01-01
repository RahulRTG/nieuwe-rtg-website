/* De WERKVORMEN: een zaak is niet één hokje. Een zzp'er die taxi rijdt is
   allebei -- hij hoort de vervoerstools EN de zzp-tools te krijgen, zonder
   dat iemand iets aanzet. Deze module leidt de werkvormen van een zaak af
   uit wat de zaak IS (haar type) en wat de zaak DOET (voertuigen, kamers,
   menu, diensten, producten, activiteiten), en telt de bijbehorende
   capaciteiten bij elkaar op.

   Waarom afgeleid en niet opgeslagen? Omdat het dan altijd klopt: zet een
   eenmanszaak vandaag een auto in de vloot, dan staan morgen de rittools
   er gewoon. Zet zij de laatste auto weg, dan verdwijnen ze weer. Geen
   migratie, geen schakelaar die iemand vergeet.

   capsVan(db, s) is de enige waarheid over "wat mag deze zaak gebruiken":
   de caps van het type PLUS de caps van elke afgeleide werkvorm PLUS wat
   het kantoor handmatig heeft bijgezet (settings.extraVormen). De functie
   hangt aan db (db.capsVan) zodat elke laag hem heeft zonder extra import;
   de leesplekken door het hele systeem gebruiken hem. */

const { createHash } = require('node:crypto');
/* Selectie en uitleg delen dezelfde regels. Ook selectie leest alle regels
   in dezelfde volgorde; alleen de uitleg bouwt een lijst met bronnamen. */
function maakWerkvormRegels(...regels) {
  return {
    bronnen(s, t, hulp) {
      const uit = [];
      for (const [bron, toets] of regels) if (toets(s, t, hulp)) uit.push(bron);
      return uit;
    },
    wanneer(s, t, hulp) {
      let aan = false;
      for (const [, toets] of regels) if (toets(s, t, hulp)) aan = true;
      return aan;
    }
  };
}
const VORMEN = {
  vervoer: { label: 'Vervoer & ritten', caps: ['rides', 'fleet'], app: 'Vervoer + RTG OV',
    ...maakWerkvormRegels(['genre:rides', (s, t) => t.includes('rides')], ['zaak:fleet', s => (s.fleet || []).length > 0], ['zaak:ovLijnen', s => (s.ovLijnen || []).length > 0]) },
  zelfstandig: { label: 'Zelfstandig (zzp)', caps: ['services', 'agenda'], app: 'Zzp-tools + belastingtool',
    ...maakWerkvormRegels(['genre:services', (s, t) => t.includes('services')], ['zaak:zzp', s => s.zzp === true], ['instelling:zzp', s => s.settings && s.settings.zzp === true], ['afleiding:maximaal-een-medewerker', (s, t, hulp) => hulp.eenmanszaak]) },
  horeca: { label: 'Eten & drinken', caps: ['menu', 'orders', 'reservations'], app: 'Keuken, bar en bediening',
    ...maakWerkvormRegels(['genre:menu', (s, t) => t.includes('menu')], ['zaak:menu', s => (s.menu || []).length > 0]) },
  verblijf: { label: 'Overnachten', caps: ['bookings', 'doors'], app: 'Kamers, receptie en keyless',
    ...maakWerkvormRegels(['genre:bookings', (s, t) => t.includes('bookings')], ['zaak:rooms', s => (s.rooms || []).length > 0], ['relatie:thuisHuizen', (s, t, hulp) => hulp.thuisHuizen > 0]) },
  bezorgen: { label: 'Bezorgen & afhalen', caps: ['bezorgen'], app: 'Bezorgketen en bezorgers-PDA',
    ...maakWerkvormRegels(['instelling:bezorg', s => s.bezorg && s.bezorg.aan], ['zaak:bezorgproducten', s => s.bezorg && (s.bezorg.producten || []).length]) },
  tickets: { label: 'Tickets & entree', caps: ['tickets'], app: 'Programma, scan en deurverkoop',
    ...maakWerkvormRegels(['genre:tickets', (s, t) => t.includes('tickets')], ['zaak:activiteiten', s => (s.activiteiten || []).length > 0]) },
  winkel: { label: 'Winkel & voorraad', caps: ['retail'], app: 'Winkelvloer en collecties',
    ...maakWerkvormRegels(['genre:retail', (s, t) => t.includes('retail')], ['zaak:collecties', s => (s.collecties || []).length > 0]) },
  kassa: { label: 'Kassa', caps: ['kassa'], app: 'De Kassa (elke sector)',
    ...maakWerkvormRegels(['platform:alle-zaken', () => true]) },
  werkgever: { label: 'Werkgever', caps: ['personeel', 'payroll'], app: 'Rooster, klok en loonrun',
    ...maakWerkvormRegels(['afleiding:meerdere-medewerkers', s => (s.staff || []).length > 1]) }
};
for (const v of Object.values(VORMEN)) {
  Object.freeze(v.caps); Object.freeze(v);
}
Object.freeze(VORMEN);
const VORMEN_RIJEN = Object.entries(VORMEN);

/* De hulpsignalen die niet uit het type of een lijstje op de zaak komen. */
function hulpSignalen(db, s) {
  const staf = (s.staff || []).length;
  let thuisHuizen = 0;
  try {
    const vlag = 'zaak:' + s.code;
    thuisHuizen = Object.values((db.data && db.data.thuisHuizen) || {}).filter(h => h.host === vlag).length;
  } catch (e) { thuisHuizen = 0; }
  return { eenmanszaak: staf <= 1, thuisHuizen };
}

const typeCaps = (db, s) => (((db.data || {}).supplierTypes || {})[s && s.type] || {}).caps || [];

/* De werkvormen van een zaak, met per vorm waarom hij meetelt. */
function vormenVan(db, s) {
  if (!s) return [];
  const t = typeCaps(db, s);
  const hulp = hulpSignalen(db, s);
  const extra = (s.settings && Array.isArray(s.settings.extraVormen)) ? s.settings.extraVormen : [];
  return Object.entries(VORMEN).map(([id, v]) => ({ id, label: v.label, app: v.app,
    caps: [...v.caps], handmatig: extra.includes(id),
    bronnen: [...v.bronnen(s, t, hulp), ...(extra.includes(id) ? ['instelling:extraVormen'] : [])]
  })).filter(v => v.bronnen.length > 0);
}

/* Business DNA is een versievaste PROJECTIE van dezelfde regels, geen
   bedrijfsdossier, vergunning of sessierecht. Geen klanten/staf/objecten kopiëren. */
function werkvormProfielVan(db, s) {
  if (!s) return null;
  const vormen = vormenVan(db, s);
  return profielUit(db, s, vormen, capsUit(db, s, vormen));
}
function profielUit(db, s, vormen, caps) {
  if (!s) return null;
  const basis = { schemaVersie: 1, type: s.type || null,
    typeBekend: Object.hasOwn((db.data || {}).supplierTypes || {}, s.type),
    activiteiten: vormen.map(v => ({ id: v.id, label: v.label, bronnen: v.bronnen, caps: v.caps })),
    kandidaatCaps: [...caps].sort(), bevoegdheidsclaim: false, operationeelBewezen: false };
  const binding = JSON.stringify([s.org || null, s.code || null, basis]);
  return { ...basis, versie: 'bedrijf_' + createHash('sha256').update(binding).digest('hex') };
}

/* Alles wat deze zaak mag gebruiken: type + werkvormen, zonder dubbelen. */
function capsVan(db, s) {
  if (!s) return [];
  // Dezelfde bronregels, zonder labels, appnamen of gekopieerde vormkaarten.
  // Elke vraag leest de actuele zaak; er is geen capabilitycache.
  const t = typeCaps(db, s), hulp = hulpSignalen(db, s);
  const extra = (s.settings && Array.isArray(s.settings.extraVormen)) ? s.settings.extraVormen : [];
  const uit = new Set(t);
  for (const [id, v] of VORMEN_RIJEN) {
    if (v.wanneer(s, t, hulp) || extra.includes(id)) for (const cap of v.caps) uit.add(cap);
  }
  uit.add('location'); uit.add('pricing');
  return [...uit];
}
function capsUit(db, s, vormen) {
  if (!s) return [];
  const uit = new Set(typeCaps(db, s));
  for (const v of vormen) for (const c of v.caps) uit.add(c);
  // location en pricing horen bij elke zaak; ze zeggen alleen "sta op de kaart"
  uit.add('location'); uit.add('pricing');
  return [...uit];
}

const heeft = (db, s, cap) => capsVan(db, s).includes(cap);

/* Aanhaken op db, zodat elke laag db.capsVan(s) heeft zonder eigen import.
   Wordt aangeroepen door server/db/index.js bij het maken van de db. */
function haakAan(db) {
  if (typeof db.capsVan === 'function') return db;
  db.capsVan = (s) => capsVan(db, s);
  db.vormenVan = (s) => vormenVan(db, s);
  return db;
}

/* De kern-fabriek voor de routes: het overzicht dat een zaak van zichzelf
   ziet -- welke werkvormen we herkennen, en welke apps daarbij horen. */
module.exports = ({ db }) => ({
  werkvormen: {
    VORMEN,
    voorstel: require('./werkvormen-voorstel')({ db, VORMEN, profielVan: werkvormProfielVan }),
    vormen: (s) => vormenVan(db, s),
    caps: (s) => capsVan(db, s),
    heeft: (s, cap) => heeft(db, s, cap),
    overzicht(s) {
      const vormen = vormenVan(db, s);
      const caps = capsUit(db, s, vormen);
      return { ok: true, zaak: s ? s.name : null, type: s ? s.type : null,
        vormen, caps, profiel: profielUit(db, s, vormen, caps),
        voorstelKeuzes: Object.entries(VORMEN).map(([id, v]) => ({ id, label: v.label })),
        uitleg: 'Uw werkvormen worden automatisch herkend aan wat u bent en wat u doet. Rijdt u ritten en werkt u als zelfstandige, dan krijgt u allebei de gereedschapskisten -- zonder iets aan te zetten.' };
    }
  }
});

module.exports.VORMEN = VORMEN;
module.exports.vormenVan = vormenVan;
module.exports.capsVan = capsVan;
/* Hoe een zaak heet, voor wie alleen haar code kent. */
module.exports.naamBijCode = (db, code) => (((db.data && db.data.suppliers) || []).find(x => x && x.code === code) || {}).name || null;
module.exports.heeft = heeft;
module.exports.haakAan = haakAan;
module.exports.profielVan = werkvormProfielVan;
