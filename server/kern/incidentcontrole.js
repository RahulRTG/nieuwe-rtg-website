/* Centrale incidentbediening boven op de BESTAANDE functieschakelaars en
   onderhoudszekering. Er ontstaat dus geen tweede waarheid.

   Herstel vergelijkt de geraakte standen met de laatste incidentwijziging.
   Bij conflict of ontbrekend bewijs blijft alles staan, inclusief de audit. */
'use strict';

const crypto = require('crypto');
const { isDeepStrictEqual } = require('node:util');
const klok = require('../lib/klok');
const { maakBeschermstand } = require('./beschermstand');
const { maakBescherm } = require('./incidentcontrole-bescherm');

/* VIJF STANDEN, EN HET IS GEEN LADDER. `waakzaam`, `beperkt` en `isolatie`
   lopen van licht naar zwaar; `beschermd` staat er dwars op. Hij houdt MEER
   tegen dan `beperkt` (zes hele categorieën in plaats van genoemde functies) en
   MINDER dan `isolatie` (het lezen en tien categorieën lopen door). Wie er een
   getal van maakt -- "niveau 3" -- gaat op een dag `beschermd` overslaan omdat
   `isolatie` hoger klinkt, en dat is precies de keuze die grens 6.10 wil
   voorkomen. */
const MODI = ['normaal', 'waakzaam', 'beperkt', 'beschermd', 'isolatie'];

function kopie(v) { return JSON.parse(JSON.stringify(v)); }
function eigen(o, k) { return Object.prototype.hasOwnProperty.call(o || {}, k); }
function fout(status, tekst) { const e = new Error(tekst); e.status = status; throw e; }

/* DE ONTSLUITPOORT. `herstel` verlaagt de stand van het hele platform en vroeg
   alleen om eigenaar-only, een getypte zin en een reden -- sinds de dragers
   eronder een ceremonie hebben, was dat de zwakste schakel. De poort komt van
   BUITEN zodat deze module niet zelf kan besluiten dat er een ceremonie was.
   Zonder poort valt hij terug op de zin, en dat staat zichtbaar in de status als
   `ceremonieAfgedwongen: false`. */
module.exports = function maakIncidentcontrole({ db, save, functies, beveilig, journaal, ontsluitpoort }) {
  const beschermstand = maakBeschermstand({ functies });

  /* De opgeslagen stand lezen, inclusief de terugval bij een onleesbare waarde
     (SEC-LOCK-004). Staat in ./incidentcontrole-stand.js omdat het een besluit is
     en geen bedrading. */
  const techniek = require('./incidentcontrole-stand')({ db, MODI, beveilig });
  const status = require('./incidentcontrole-beeld')({ techniek, functies, beschermstand, ontsluitpoort });

  function actorVan(actor) {
    const id = actor && actor.id;
    return Number.isSafeInteger(id) || typeof id === 'string' ? 'user-' + String(id).slice(0, 40) : 'eigenaar';
  }

  function redenVan(v) {
    const reden = String(v || '').trim().replace(/\s+/g, ' ').slice(0, 240);
    if (reden.length < 8) fout(400, 'Geef een concrete reden van minimaal 8 tekens.');
    return reden;
  }

  function nieuwActief(s, reden, actor) {
    if (s.actief) return s.actief;
    s.actief = {
      id: crypto.randomBytes(8).toString('hex'),
      gestart: klok.datum().toISOString(),
      gestartDoor: actorVan(actor),
      reden,
      herstel: { functies: {}, onderhoud: null }
    };
    return s.actief;
  }

  function schrijfAudit(s, actie, actor, reden, ids) {
    s.revisie++;
    s.audit.push({ revisie: s.revisie, at: klok.datum().toISOString(), actor: actorVan(actor),
      actie, modus: s.modus, reden, functies: (ids || []).slice(0, functies.FUNCTIES.length) });
  }

  function onthoudFunctie(t, actief, id) {
    if (eigen(actief.herstel.functies, id)) return;
    actief.herstel.functies[id] = eigen(t.functies, id)
      ? { bestond: true, waarde: kopie(t.functies[id]) } : { bestond: false };
  }

  function zetUit(t, actief, ids) {
    controleerHerstel(t, actief);
    for (const id of ids) {
      onthoudFunctie(t, actief, id);
      const cur = t.functies[id] = t.functies[id] || {};
      cur.aan = false;
      cur.incident = actief.id;
      actief.herstel.functies[id].verwacht = kopie(cur);
    }
  }

  // Vergelijk alle geraakte standen voordat er ook maar één wordt teruggezet.
  // Oudere dossiers missen deze waarneming en vragen een menselijke beoordeling.
  function controleerHerstel(t, actief) {
    const h = actief.herstel;
    if (!h || !eigen(h, 'onderhoud') || !h.functies || typeof h.functies !== 'object' || Array.isArray(h.functies))
      fout(409, 'Herstelconflict; het oude hersteldossier is onvolledig.');
    const conflicten = Object.entries(h.functies)
      .filter(([id, oud]) => !eigen(oud, 'verwacht') || !isDeepStrictEqual(t.functies[id], oud.verwacht))
      .map(([id]) => id);
    const onderhoud = actief.herstel.onderhoud;
    if (onderhoud !== null && (!eigen(onderhoud, 'verwacht') ||
        !isDeepStrictEqual(t.zekeringen.onderhoud, onderhoud.verwacht))) conflicten.push('onderhoud');
    if (conflicten.length) fout(409, 'Herstelconflict; beoordeel de gewijzigde of onbewezen stand: ' + conflicten.join(', '));
  }

  function doelen(invoer) {
    invoer = invoer || {};
    let ids = [];
    if (Array.isArray(invoer.ids)) ids.push(...invoer.ids);
    if (invoer.id) ids.push(invoer.id);
    if (invoer.categorie) ids.push(...functies.FUNCTIES.filter(f => f.categorie === invoer.categorie).map(f => f.id));
    ids = [...new Set(ids.map(String))];
    const vreemd = ids.filter(id => !eigen(functies.OP_ID, id));
    if (vreemd.length) fout(404, 'Onbekende functie: ' + vreemd[0]);
    if (!ids.length) fout(400, 'Kies minstens één functie of categorie om te beperken.');
    return ids;
  }

  function meld(actie, reden, ids) {
    if (!beveilig) return;
    const kritiek = actie === 'isolatie';
    beveilig.meld('incidentcontrole', kritiek ? 'kritiek' : 'waarschuwing',
      'Incidentcontrole: ' + actie + '. Reden: ' + reden + (ids && ids.length ? ' Functies: ' + ids.join(', ') + '.' : ''),
      { bron: 'incidentcontrole:' + actie });
  }

  function waakzaam(redenIn, actor) {
    const reden = redenVan(redenIn);
    const { s } = techniek();
    if (s.modus !== 'normaal') fout(409, 'Er loopt al een incident; breid dat uit of herstel het eerst.');
    nieuwActief(s, reden, actor);
    s.modus = 'waakzaam';
    schrijfAudit(s, 'waakzaam', actor, reden, []);
    save(); meld('waakzaam', reden, []);
    return status();
  }

  function beperk(invoer, actor) {
    const reden = redenVan(invoer && invoer.reden);
    const ids = doelen(invoer);
    const { t, s } = techniek();
    const actief = nieuwActief(s, reden, actor);
    zetUit(t, actief, ids);
    if (s.modus !== 'isolatie') s.modus = 'beperkt';
    schrijfAudit(s, 'beperk', actor, reden, ids);
    save(); meld('beperk', reden, ids);
    return status();
  }

  function isoleer(redenIn, actor) {
    const reden = redenVan(redenIn);
    const { t, s } = techniek();
    const actief = nieuwActief(s, reden, actor);
    const ids = functies.FUNCTIES.map(f => f.id);
    zetUit(t, actief, ids);
    if (actief.herstel.onderhoud === null) {
      actief.herstel.onderhoud = eigen(t.zekeringen, 'onderhoud')
        ? { bestond: true, waarde: kopie(t.zekeringen.onderhoud) } : { bestond: false };
    }
    const z = t.zekeringen.onderhoud = t.zekeringen.onderhoud || {};
    z.aan = false; z.reden = 'incidentisolatie: ' + reden; z.sindsGesprongen = klok.nu();
    actief.herstel.onderhoud.verwacht = kopie(z);
    s.modus = 'isolatie';
    schrijfAudit(s, 'isolatie', actor, reden, ids);
    save(); meld('isolatie', reden, []);
    return status();
  }

  /* DE VEILIGE NOODSTAND, en waarom hij in een eigen bestand staat: hij is de
     enige van de vijf die GEEN enkele schakelaar omzet. Zie
     ./incidentcontrole-bescherm.js. */
  const bescherm = maakBescherm({ techniek, redenVan, nieuwActief, schrijfAudit,
    save, meld, status, fout, journaal });

  function herstel(redenIn, actor, ceremonie) {
    const reden = redenVan(redenIn);
    const { t, s } = techniek();
    if (!s.actief) fout(409, 'Er is geen actief incident om te herstellen.');
    controleerHerstel(t, s.actief);
    const beoordeeld = [s.modus, s.revisie, kopie(s.actief)];

    /* DE ENIGE VERLAGENDE HANDELING VAN HET HUIS, langs dezelfde ceremonie als de
       dragers eronder. Waarom er geen wachttijd bij zit: kern/isolatie/ceremonie-eisen.js. */
    let ceremoniebewijs = null;
    if (typeof ontsluitpoort === 'function') {
      ceremoniebewijs = ontsluitpoort({ id: ceremonie, actor, van: s.modus, naar: 'normaal' });
    }
    if (db.data.techniek !== t || t.incidentcontrole !== s ||
        !isDeepStrictEqual([s.modus, s.revisie, s.actief], beoordeeld))
      fout(409, 'Herstelconflict; het incident is tijdens de autorisatie gewijzigd.');
    controleerHerstel(t, s.actief);
    const geraakt = Object.keys(s.actief.herstel.functies || {});
    for (const id of geraakt) {
      const oud = s.actief.herstel.functies[id];
      if (oud.bestond) t.functies[id] = kopie(oud.waarde); else delete t.functies[id];
    }
    const oz = s.actief.herstel.onderhoud;
    if (oz) { if (oz.bestond) t.zekeringen.onderhoud = kopie(oz.waarde); else delete t.zekeringen.onderhoud; }
    const incidentId = s.actief.id;
    s.actief = null; s.modus = 'normaal';
    schrijfAudit(s, 'herstel', actor, reden, geraakt);
    s.laatstGesloten = { id: incidentId, at: klok.datum().toISOString(), reden, door: actorVan(actor),
      ceremonie: ceremoniebewijs || null };
    save(); meld('herstel', reden, geraakt);
    return status();
  }


  return { status, waakzaam, beperk, bescherm, isoleer, herstel, beschermstand, MODI };
};
