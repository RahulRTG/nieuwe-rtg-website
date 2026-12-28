/* CONCERN (deelmodule): DE VESTIGING, EN DE ZAAK ALS OPERATING UNIT. Stap 2.

   ZES BEGRIPPEN, EN DIT BESTAND DRAAGT ER TWEE. CONCERN.md legt vast dat
   concern, entiteit, registratie, vestiging, merk en operating unit zes
   verschillende dingen zijn. Hier staan de laatste twee:

     Establishment   de vestiging: een plek waar gewerkt wordt
     Operating Unit  wat daar draait: het restaurant, het hotel, de garage

   Waarom dat niet hetzelfde is: op één adres kan een hotel MET een restaurant
   zitten. Dat zijn twee operating units op één vestiging, met twee genres, twee
   sets caps en mogelijk twee menu's -- maar één huurcontract, één vergunning en
   één brandveiligheidsdossier. Zou dit één begrip zijn, dan moet je kiezen
   welke van de twee je kapotmaakt.

   DE BESTAANDE `supplier` WORDT DE OPERATING UNIT. Hij verdwijnt niet en hij
   verhuist niet: de vestiging WIJST hem aan, precies zoals de onderneming de
   zaak aanwijst en de entiteit de onderneming. Dat is in dit huis inmiddels een
   patroon met een reden -- wie overschrijft, verliest wat de andere laag wist.
   Al het bestaande blijft dus werken: het menu, de vloot, het personeel, de
   PDA, de kassa.

   EN DIT IS DE PLEK WAAR EEN ACTIVITEIT KAN SLUITEN ZONDER DAT DE ENTITEIT
   VERDWIJNT. Een hotelgroep die stopt met haar restaurant sluit één operating
   unit. De caps van dat restaurant vallen weg (kern/werkvormen.js rekent dat
   vanzelf uit zodra de zaak geen menu meer voert), de vestiging blijft, de
   entiteit blijft, en het personeel houdt zijn dienstverband bij de entiteit.
   Dat is precies wat CONCERN.md §4 belooft. */
'use strict';
const { eigenVeld } = require('../util');
const bedrijfsprofiel = require('./bedrijfsprofiel');

module.exports = (ctx) => {
  const { db, save, crypto, schoon, findSupplier, tijdVandaag, opslag, entiteitVind, beheertZaak } = ctx;

  const nu = () => new Date().toISOString();

  const bak = () => opslag.leesTak('vestigingen');
  /* Staat de koppeling tussen een vestiging en een zaak NU nog? Zie die kop. */
  const plek = require('./vestigingzaak')({ findSupplier, beheertZaak, entiteitVind, bak });

  const vind = (id) => eigenVeld(bak(), String(id || '')) || null;
  const vanEntiteit = (entiteitId) => Object.values(bak()).filter(v => v.entiteit === entiteitId && !v.gesloten);
  const alleVanEntiteit = (entiteitId) => Object.values(bak()).filter(v => v.entiteit === entiteitId);

  /* ---- een vestiging openen ---- */
  function vestigingNieuw(e, body) {
    const b = body || {};
    const naam = schoon(b.naam, 120);
    if (!naam) return { status: 400, error: 'Hoe heet deze vestiging? (bijvoorbeeld de plaats)' };
    const v = {
      id: 'ves_' + crypto.randomBytes(6).toString('hex'),
      entiteit: e.id,
      naam,
      plaats: schoon(b.plaats, 80) || null,
      adres: schoon(b.adres, 200) || null,
      land: String(b.land || e.land).trim().toUpperCase().slice(0, 2),
      vestigingsnummer: schoon(b.vestigingsnummer, 40) || null,
      units: [],
      geopend: b.geopend && /^\d{4}-\d{2}-\d{2}$/.test(b.geopend) ? b.geopend : tijdVandaag(),
      gesloten: null,
      gemaakt: nu()
    };
    opslag.tak('vestigingen')[v.id] = v;
    save();
    return { ok: true, vestiging: vestigingBeeld(v) };
  }

  /* ---- de operating unit: de bestaande zaak aanwijzen ----

     EEN ZAAK HOORT BIJ PRECIES EEN VESTIGING. Zou dezelfde zaakcode op twee
     vestigingen staan, dan is niet meer te zeggen waar het personeel werkt,
     welke vergunning geldt en welk adres op de factuur hoort. Dat is dezelfde
     regel die ondernemingKoppel() hanteert, en om dezelfde reden.

     Het bewijs komt van de aanroeper: die weet WIE er klopt. Deze module weet
     WELK bewijs nodig is. Zonder bewijsfunctie gaat de deur niet open -- een
     ontbrekende controle is geen reden om iets toe te staan.

     Hangt zij elders nog aan een VERVALLEN koppeling (./vestigingzaak.js), dan gaat
     zij daar af: kwam die beheerder terug, dan stond de zaak anders op twee plekken. */
  function vestigingUnit(v, code, magKoppelen) {
    const fout = koppelFout(v, code, magKoppelen);
    if (fout) return fout;
    const s = findSupplier(code);
    if ((v.units || []).includes(s.code)) return { ok: true, vestiging: vestigingBeeld(v) };
    for (const x of Object.values(bak())) if ((x.units || []).includes(s.code)) x.units = x.units.filter(c => c !== s.code);
    v.units = (v.units || []).concat(s.code);
    save();
    return { ok: true, vestiging: vestigingBeeld(v) };
  }

  const { koppelFout, vestigingZaakVoorstel } = require('./vestiging-voorstel')({ findSupplier, plek, entiteitVind, bedrijfsprofiel, db });

  function vestigingUnitLos(v, code) {
    const c = String(code || '').toUpperCase();
    if (!(v.units || []).includes(c)) return { status: 404, error: 'Deze zaak hangt niet aan deze vestiging.' };
    v.units = v.units.filter(x => x !== c);
    save();
    return { ok: true, vestiging: vestigingBeeld(v) };
  }

  /* Sluiten en niet verwijderen: een vestiging die dicht is, is geen vestiging
     die er nooit was. Het personeel dat er werkte hoort terug te vinden zijn.
     De zaken gaan er WEL af -- die draaien niet meer op een gesloten plek --
     maar de zaken zelf blijven bestaan en kunnen elders worden aangewezen. */
  function vestigingSluit(v, per) {
    if (v.gesloten) return { status: 409, error: 'Deze vestiging is al gesloten.' };
    const d = per && /^\d{4}-\d{2}-\d{2}$/.test(per) ? per : tijdVandaag();
    if (d < String(v.geopend)) return { status: 400, error: 'De sluitingsdatum ligt voor de opening.' };
    v.gesloten = d;
    v.losgemaakt = v.units || [];
    v.units = [];
    save();
    return { ok: true, vestiging: vestigingBeeld(v),
      uitleg: (v.losgemaakt.length ? v.losgemaakt.length + ' zaak/zaken zijn losgemaakt; ze bestaan nog en kunnen elders worden aangewezen. ' : '') +
        'Dienstverbanden op deze vestiging blijven staan en horen apart te worden overgezet of beëindigd.' };
  }

  /* ---- lezen ---- */
  function vestigingBeeld(v) {
    const units = (v.units || []).map(code => {
      const s = findSupplier(code);
      if (!s) return { code, naam: null, genre: null, weg: true };
      const uit = plek.vervallen(v, code);
      return uit ? { code: s.code, naam: s.name, genre: null, vervallen: uit } : { code: s.code, naam: s.name, genre: s.type };
    });
    const profiel = bedrijfsprofiel({ db, findSupplier: plek.bron(v) }, v);
    return {
      id: v.id, entiteit: v.entiteit, naam: v.naam, plaats: v.plaats, adres: v.adres,
      land: v.land, vestigingsnummer: v.vestigingsnummer,
      units, aantalUnits: units.filter(u => !u.vervallen).length,
      bedrijfsprofiel: profiel,
      geopend: v.geopend, gesloten: v.gesloten || null, open: !v.gesloten
    };
  }

  /* Waar draait deze zaak? De vraag andersom, die de bestaande lagen nodig
     hebben zodra zij willen weten bij welke entiteit een zaak hoort. Alleen een
     koppeling die NU staat, wijst een werkgever aan. */
  const vestigingVanUnit = (code) => plek.vanUnit(code);

  // De aanroeper levert uitsluitend zaakcodes uit de actuele beheerrelatie.
  // Geen namen of locaties van reeds elders gekoppelde zaken teruggeven.
  function vestigingKoppelkeuzes(codes) {
    return [...new Set(codes)].sort().filter(code => !vestigingVanUnit(code)).map(code => {
      const s = findSupplier(code);
      return s ? { code: s.code, naam: s.name, genre: s.type } : null;
    }).filter(Boolean);
  }

  return { vestigingVind: vind, vestigingVanEntiteit: vanEntiteit,
    vestigingAlleVanEntiteit: alleVanEntiteit, vestigingNieuw, vestigingUnit,
    vestigingUnitLos, vestigingSluit, vestigingBeeld, vestigingVanUnit, vestigingKoppelkeuzes,
    vestigingZaakVoorstel, vestigingZaken: plek.zaken, vestigingVervallen: plek.vervallen };
};
