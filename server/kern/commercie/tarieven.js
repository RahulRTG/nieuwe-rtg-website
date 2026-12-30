/* CENTRALE DIENSTTARIEVEN: een bron voor aanpasbare bedragen, standaard 0.

   WAAROM DIT BESTAAT, EN WAT HET NIET IS.
   RTG's productbelofte staat in ./vergoeding.js: `PARTNER_COMMISSIE = 0`.
   Dat is geen instelling en die staat hier dus OOK niet in -- wie hier
   `partner_commissie` probeert te zetten krijgt een eerlijke 409 met
   `vergoeding.waaromGeenCommissie()`.

   Wat hier WEL staat, zijn de benoemde dienstvergoedingen en toekomstig
   aanpasbare bedragen uit het ecosysteem. Elke waarde staat standaard op 0
   (op een na, die de eigenaar vaststelde), zodat vandaag niets onbedoeld in rekening wordt
   gebracht, terwijl de eigenaar elk bedrag in de toekomst op een centrale plek
   kan aanpassen -- altijd met:
   - vaste bovengrens en typecontrole (integer voor centen/promille, eindig >= 0);
   - verplichte reden en actor (`door`);
   - optionele ingangsdatum in het heden of de toekomst (nooit terugwerkend);
   - append-only auditlog en versienummer.

   Lezen via `kijk()` raakt de opslag niet aan; pas `zet()` maakt de collectie
   aan via eigencollectie. */
'use strict';

const klok = require('../../lib/klok');
const vergoeding = require('./vergoeding');

const LOG_MAX = 500;

const DEFINITIES = Object.freeze({
  'thuis.servicekosten_lid_pct': Object.freeze({
    label: 'RTG Thuis servicekosten (leden)',
    eenheid: 'pct',
    soort: 'servicekosten',
    max: 50,
    defaultWaarde: 0,
    omschrijving: 'Percentage servicekosten dat een lid betaalt bovenop een RTG Thuis-boeking (standaard 0%).'
  }),
  'payment_service.vast_centen': Object.freeze({
    label: 'Betaaldienst vast bedrag',
    eenheid: 'centen',
    soort: 'payment_service',
    max: 10000,
    defaultWaarde: 0,
    omschrijving: 'Vaste voet in eurocenten per afgehandelde betaling via RTG Pay.'
  }),
  'payment_service.pct': Object.freeze({
    label: 'Betaaldienst percentage',
    eenheid: 'pct',
    soort: 'payment_service',
    max: 15,
    defaultWaarde: 0,
    omschrijving: 'Percentage per afgehandelde betaling voor betaaldienstverlening (geen omzetcommissie).'
  }),
  'marketplace_service.promille': Object.freeze({
    label: 'Bemiddelingsdienst (niet-leden)',
    eenheid: 'promille',
    soort: 'marketplace_service',
    max: 500,
    defaultWaarde: 0,
    omschrijving: 'Promillage over de service bij boekingen via het partnerkanaal voor niet-leden.'
  }),
  'ticketing_service.vast_centen': Object.freeze({
    label: 'Ticketdienst per ticket',
    eenheid: 'centen',
    soort: 'ticketing_service',
    max: 5000,
    defaultWaarde: 0,
    omschrijving: 'Vast bedrag in eurocenten per verkocht of gescand ticket.'
  }),
  'implementation.eenmalig_centen': Object.freeze({
    label: 'Inrichting en koppeling',
    eenheid: 'centen',
    soort: 'implementation',
    max: 10000000,
    defaultWaarde: 0,
    omschrijving: 'Standaard eenmalig bedrag in eurocenten voor inrichting of migratie.'
  }),
  'rtg_operating_service.maand_centen': Object.freeze({
    label: 'Operating network (exploitant)',
    eenheid: 'centen',
    soort: 'rtg_operating_service',
    max: 50000000,
    defaultWaarde: 0,
    omschrijving: 'Maandelijks richtbedrag in eurocenten voor een RTG-exploitant (niet voor partners).'
  }),
  /* De enige met een eigen startbedrag: € 5 is door de eigenaar vastgesteld (30 december 2026). */
  'payroll.handtekening_centen': Object.freeze({
    label: 'Loonrun tekenen namens een zaak',
    eenheid: 'centen',
    soort: 'payroll_service',
    max: 10000,
    defaultWaarde: 500,
    omschrijving: 'Per loonrun die een medewerker van RTG tekent omdat de enige manager er zelf in staat, zonder btw.'
  })
});

function rondWaarde(def, raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return { ok: false, error: 'Vul een geldig getal in.' };
  if (n < 0) return { ok: false, error: 'Een tarief kan niet negatief zijn.' };
  if (n > def.max) return { ok: false, error: 'Waarde ligt boven het maximum van ' + def.max + ' (' + def.eenheid + ').' };
  if (def.eenheid === 'centen' || def.eenheid === 'promille') {
    if (!Number.isSafeInteger(n)) return { ok: false, error: 'Gebruik een geheel getal voor ' + def.eenheid + '.' };
    return { ok: true, waarde: n };
  }
  return { ok: true, waarde: Math.round(n * 100) / 100 };
}

function maakDienstTarieven({ db, save, nu }) {
  const tijd = nu || klok.nu;
  const eigen = require('../eigencollectie')({ db, domein: 'kern/commercie/tarieven', bezit: { dienstTarieven: 'kaart' } });

  function leesStaat() {
    const k = eigen.kijk('dienstTarieven');
    return (k && typeof k === 'object') ? k : {};
  }

  function schrijfStaat() {
    const s = eigen.bak('dienstTarieven');
    if (!s.waarden || typeof s.waarden !== 'object') s.waarden = {};
    if (!Array.isArray(s.log)) s.log = [];
    if (!Number.isSafeInteger(s.versie)) s.versie = 0;
    return s;
  }

  function actiefEnGepland(staat, sleutel, opTijd) {
    const def = DEFINITIES[sleutel];
    const post = (staat.waarden && staat.waarden[sleutel]) || null;
    if (!post) return { actief: def.defaultWaarde, gepland: null, actiefSinds: null, versie: 0, door: null, reden: null };
    const nuMs = Date.parse(opTijd);
    const gepland = post.gepland || null;
    if (gepland && Date.parse(gepland.ingangsDatum) <= nuMs) {
      return {
        actief: gepland.waarde,
        gepland: null,
        actiefSinds: gepland.ingangsDatum,
        versie: gepland.versie || post.versie || 0,
        door: gepland.door || post.door || null,
        reden: gepland.reden || post.reden || null
      };
    }
    return {
      actief: Number.isFinite(post.actief) ? post.actief : def.defaultWaarde,
      gepland,
      actiefSinds: post.actiefSinds || null,
      versie: post.versie || 0,
      door: post.door || null,
      reden: post.reden || null
    };
  }

  function waarde(sleutel) {
    if (!Object.hasOwn(DEFINITIES, sleutel)) return 0;
    return actiefEnGepland(leesStaat(), sleutel, tijd()).actief;
  }

  function overzicht() {
    const opTijd = tijd();
    const staat = leesStaat();
    const tarieven = Object.entries(DEFINITIES).map(([sleutel, def]) => {
      const stand = actiefEnGepland(staat, sleutel, opTijd);
      return {
        sleutel,
        label: def.label,
        eenheid: def.eenheid,
        soort: def.soort,
        max: def.max,
        standaard: def.defaultWaarde,
        omschrijving: def.omschrijving,
        ...stand
      };
    });
    const log = Array.isArray(staat.log) ? staat.log.slice(-100).reverse() : [];
    return {
      ok: true,
      peiltijd: opTijd,
      versie: Number.isSafeInteger(staat.versie) ? staat.versie : 0,
      partnerCommissiePct: vergoeding.PARTNER_COMMISSIE * 100,
      partnerCommissieUitleg: vergoeding.waaromGeenCommissie(),
      tarieven,
      log
    };
  }

  function zet({ sleutel, waarde: rawWaarde, reden, ingangsDatum, door } = {}) {
    const key = String(sleutel || '').trim();
    if (/commissie/i.test(key) && key !== 'marketplace_service.promille') {
      return { status: 409, error: vergoeding.waaromGeenCommissie() };
    }
    if (!Object.hasOwn(DEFINITIES, key)) {
      return { status: 400, error: 'Onbekende tariefsleutel.' };
    }
    const def = DEFINITIES[key];
    const check = rondWaarde(def, rawWaarde);
    if (!check.ok) return { status: 400, error: check.error };

    const schoneReden = String(reden || '').replace(/[<>]/g, '').trim().slice(0, 240);
    if (schoneReden.length < 3) {
      return { status: 400, error: 'Geef een korte reden op (minstens 3 tekens).' };
    }
    const actor = String(door || '').replace(/[<>]/g, '').trim().slice(0, 80) || 'onbekend';
    const nuIso = tijd();
    const nuMs = Date.parse(nuIso);
    let ingangIso = nuIso;
    if (ingangsDatum != null && String(ingangsDatum).trim() !== '') {
      const parsed = Date.parse(String(ingangsDatum).trim());
      if (!Number.isFinite(parsed)) {
        return { status: 400, error: 'Ongeldige ingangsdatum (gebruik ISO-formaat).' };
      }
      if (parsed < nuMs) {
        return { status: 400, error: 'Een tariefwijziging kan niet met terugwerkende kracht ingaan.' };
      }
      ingangIso = new Date(parsed).toISOString();
    }

    const staat = schrijfStaat();
    const huidig = actiefEnGepland(staat, key, nuIso);
    const nieuweVersie = staat.versie + 1;
    const toekomstig = Date.parse(ingangIso) > nuMs;

    staat.versie = nieuweVersie;
    const basis = {
      actief: huidig.actief,
      actiefSinds: huidig.actiefSinds,
      versie: huidig.versie,
      door: huidig.door,
      reden: huidig.reden
    };
    if (toekomstig) {
      staat.waarden[key] = {
        ...basis,
        gepland: {
          waarde: check.waarde,
          ingangsDatum: ingangIso,
          versie: nieuweVersie,
          door: actor,
          reden: schoneReden,
          vastgelegdAt: nuIso
        }
      };
    } else {
      staat.waarden[key] = {
        actief: check.waarde,
        actiefSinds: ingangIso,
        gepland: null,
        versie: nieuweVersie,
        door: actor,
        reden: schoneReden
      };
    }

    const entry = {
      versie: nieuweVersie,
      sleutel: key,
      vorige: huidig.actief,
      nieuwe: check.waarde,
      eenheid: def.eenheid,
      toekomstig,
      ingangsDatum: ingangIso,
      gewijzigdAt: nuIso,
      door: actor,
      reden: schoneReden
    };
    staat.log.push(entry);
    if (staat.log.length > LOG_MAX) staat.log.splice(0, staat.log.length - LOG_MAX);
    save();
    return { ok: true, entry, overzicht: overzicht() };
  }

  return { DEFINITIES, waarde, overzicht, zet };
}

module.exports = { maakDienstTarieven, DEFINITIES };
