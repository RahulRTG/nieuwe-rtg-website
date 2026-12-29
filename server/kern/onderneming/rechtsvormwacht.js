/* DE RECHTSVORMWACHT: rechtsvormen worden bijgewerkt, niet overgetypt.

   Hetzelfde ontwerp als de Regelwacht (kern/fiscaal/regelwacht.js), en met
   opzet hetzelfde -- dit huis heeft er al een die werkt, en twee verschillende
   manieren om hetzelfde te doen lopen uiteen (lat-regel 4):

   - de ingebouwde tabellen (./rechtsvorm.js voor Nederland,
     ./rechtsvorm-landen.js voor de rest) blijven de veilige basis: zonder bron
     draait alles gewoon door;
   - een update wordt streng gevalideerd en dan IN PLACE op het gedeelde
     register gezet, zodat elke lezer -- het scherm, het oprichtingsproject, de
     capslijst -- per direct met de nieuwe stand rekent;
   - de overlay wordt bewaard (collectie rechtsvormRegels) en bij het opstarten
     opnieuw toegepast: een herstart verliest nooit een update;
   - met RECHTSVORM_BRON_URL gezet haalt de dagelijkse controle de nieuwste
     tabel op; zonder bron meldt de status eerlijk dat de ingebouwde tabel geldt.

   DRIE GRENDELS DIE EEN BRON NOOIT MAG OPENEN. Een rechtsvorm is geen getal:
   hier hangen aansprakelijkheid en belastingplicht aan, en een bron die van
   alles mag, kan die stilletjes uitzetten.

   1. VERBODEN GROEIT ALLEEN. Een bron mag een verbod TOEVOEGEN en er nooit een
      weghalen. Zou dat wel mogen, dan is één regel in een bestand genoeg om een
      stichting winst te laten uitkeren -- precies de grendel waarvoor `verboden`
      apart van `caps` bestaat (zie de kop van ./rechtsvorm.js).
   2. CAPS KOMEN UIT HET WOORDENBOEK. Alleen namen die in dit huis al bestaan.
      Een verzonnen cap vult geen scherm maar kan wel een knop laten opduiken
      die niemand heeft ontworpen.
   3. RECHTSPERSOON EN NOTARIEEL LIGGEN VAST ZODRA EEN VORM BESTAAT. Ze mogen
      alleen worden gezet bij een NIEUWE vorm. `rechtspersoon` stuurt de
      belastinggrendel in ./belasting.js aan; hem omzetten op een bestaande B.V.
      zou daar een inkomstenbelastingsommetje op een rechtspersoon laten los.

   En wat een bron al helemaal niet kan: een rechtsvorm VERWIJDEREN. Er kan een
   onderneming aan hangen, en die zou dan een juridische vorm hebben die het
   systeem niet meer kent. */
'use strict';

const RV = require('./rechtsvorm');
const { werkBij, maakNieuw, maakProjectie } = require('./rechtsvormregister');
const { alsNietVast } = require('../../db/terugdraaien');

module.exports = ({ db, save, fetchImpl }) => {
  const haal = fetchImpl || require('../../lib/haal').extern;

  const eigen = require('../eigencollectie')({ db, domein: 'kern/onderneming/rechtsvormwacht', bezit: { rechtsvormRegels: 'kaart' } });
  const staat = () => eigen.bak('rechtsvormRegels',
    b => Object.assign(b, { versie: null, bron: null, at: null, wijzigingen: {} }));
  const projecteer = maakProjectie();
  const herstelOverlay = (ook) => projecteer(eigen.kijk('rechtsvormRegels').wijzigingen, ook);

  function pasToe(update, bron, versie) {
    const inkomend = (update && update.rechtsvormen) || update || {};
    const gedaan = {};
    for (const [id, velden] of Object.entries(inkomend)) {
      if (!velden || typeof velden !== 'object') continue;
      if (RV.isRechtsvorm(id)) {
        const wijz = werkBij(RV.RECHTSVORMEN[id], velden);
        if (Object.keys(wijz).length) gedaan[id] = wijz;
      } else {
        const vorm = maakNieuw(id, velden);
        if (vorm) { RV.RECHTSVORMEN[id] = vorm; gedaan[id] = Object.assign({}, vorm); }
      }
    }
    // wordt dit niet vastgelegd, dan staat het register weer op wat er wel is bewaard
    if (Object.keys(gedaan).length) alsNietVast(() => herstelOverlay(Object.keys(gedaan)));
    const st = staat();
    /* De overlay stapelt: latere updates winnen per veld, zodat een herstart op
       de laatste stand uitkomt. Precies zoals de Regelwacht het doet. */
    for (const [id, wijz] of Object.entries(gedaan)) {
      st.wijzigingen[id] = Object.assign(st.wijzigingen[id] || {}, JSON.parse(JSON.stringify(wijz)));
    }
    if (Object.keys(gedaan).length || versie) {
      st.versie = versie || st.versie;
      st.bron = bron || st.bron || 'kantoor';
      st.at = new Date().toISOString();
      save();
    }
    return { ok: true, gedaan, vormen: Object.keys(gedaan).length };
  }

  /* Bij het opstarten staat de bewaarde overlay zo weer op het register (herstelOverlay), en een klok kijkt of een
     andere server er intussen een wijziging bij zette. */
  let gezien = null;
  function volg() {
    const st = eigen.kijk('rechtsvormRegels'), merk = String(st.at || '') + '|' + Object.keys(st.wijzigingen || {}).join(',');
    if (merk === gezien) return false;
    herstelOverlay(); gezien = merk;
    return true;
  }

  /* De dagelijkse controle. Nooit een crash: een onbereikbare of rare bron laat
     de huidige tabel gewoon staan -- dat is het hele punt van een ingebouwde
     basis. */
  async function check() {
    const url = process.env.RECHTSVORM_BRON_URL || '';
    const st = staat();
    st.laatsteCheck = new Date().toISOString();
    if (!url) {
      st.checkUitslag = 'geen externe bron gekoppeld; de ingebouwde tabel geldt (' +
        RV.LANDEN_MET_VORMEN().length + ' landen) plus doorgevoerde updates';
      save();
      return { ok: true, bron: null };
    }
    try {
      const r = await haal(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
      if (!r.ok) throw new Error('bron gaf ' + r.status);
      const data = await r.json();
      const uit = pasToe(data, url, data.versie);
      st.checkUitslag = 'bron opgehaald; ' + uit.vormen + ' rechtsvorm(en) bijgewerkt';
      save();
      return { ok: true, bron: url, bijgewerkt: uit.vormen };
    } catch (e) {
      st.checkUitslag = 'bron niet bereikbaar (' + String(e.message).slice(0, 80) + '); de huidige tabel blijft gelden';
      save();
      return { ok: false, fout: st.checkUitslag };
    }
  }

  function status() {
    const st = staat();
    const landen = RV.LANDEN_MET_VORMEN();
    return {
      versie: st.versie, bron: st.bron, laatsteUpdate: st.at,
      laatsteCheck: st.laatsteCheck || null, checkUitslag: st.checkUitslag || null,
      vormenMetUpdates: Object.keys(st.wijzigingen || {}),
      landen: landen.map(cc => {
        const l = RV.rechtsvormenVanLand(cc);
        return { land: cc, naam: l.naam, vormen: l.vormen.length };
      }),
      totaal: Object.keys(RV.RECHTSVORMEN).length,
      grendels: [
        'Een bron kan een verbod toevoegen en er nooit een weghalen.',
        'Caps komen uit het woordenboek van dit huis; verzonnen namen worden genegeerd.',
        'Rechtspersoon en notarieel liggen vast zodra een vorm bestaat.',
        'Een rechtsvorm kan nooit verdwijnen: er kan een onderneming aan hangen.'
      ]
    };
  }

  return { rechtsvormwacht: { pasToe, herstelOverlay, volg, check, status } };
};
