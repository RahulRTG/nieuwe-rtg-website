/* ============================================================================
   De archiefkast: afgeronde tickets verhuizen uit de levende kast.

   Waarom: de levende datastore (db.data) wordt bij elke wijziging in zijn
   geheel geserialiseerd. De spitsuur-test bewees dat dat vlot blijft zolang
   de kast tienduizenden tickets bevat, maar bij honderdduizenden tot
   miljoenen levende tickets horen flush-pauzes van seconden. Tickets die
   afgerond EN ouder dan een afgesloten kwartaal zijn, verhuizen daarom naar
   een append-only archief op schijf (JSONL per maand). Zo blijft de levende
   kast klein en snel, terwijl niets ooit verloren gaat:

   - het archiefbestand is duurzaam (fsync) geschreven VOOR de levende kast
     wordt aangepast; crasht het daartussen, dan archiveert de volgende ronde
     opnieuw en staat een ticket hooguit dubbel in het archief (zelfde ref),
     nooit nergens;
   - met RTG_ENC_KEY is elke regel verzegeld (./archiefregels.js): er staan
     adressen en allergieen in, en een back-up bewaart ze jaren;
   - de boekhoud-export (export.csv) leest het archief gewoon mee;
   - de backoffice-totalen tellen het archief mee via de kleine tellerstaat
     in db.data.archief (aantallen en betaalde omzet, per zaak en per maand);
   - de maandboekhouding van de zaak (financeVoor) rekent alleen over de
     lopende maand en raakt het archief dus per definitie nooit: de grens
     staat standaard op 92 dagen, een afgesloten kwartaal plus marge.

   In vloot-modus (RTG_DOMAINS) archiveert alleen het office-domein, zodat
   niet twee processen tegelijk aan de orders-collectie trekken.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const regels = require('./archiefregels');

// De archiefgrens (dagen) is instelbaar: een runtime-waarde die de eigenaar
// op de technische pagina zet (db.data.techniek.archiefDagen) wint, anders de
// omgevingsvariabele, anders 92. Minimaal 1 dag, zodat de lopende dag altijd
// levend blijft. Zo kun je het live-venster bijstellen zonder herstart.
function dagenVan(data) {
  const t = data && data.techniek && Number(data.techniek.archiefDagen);
  return Number.isFinite(t) && t >= 1 ? Math.min(3650, Math.round(t))
    : Math.max(1, Number(process.env.RTG_ARCHIEF_DAGEN || 92));
}
/* Afgerond en ouder dan dit moment: in het archief. Ook wie het venster bijvult (db/tx/topup.js)
   leest de grens hier, want wat gearchiveerd is hoort niet terug te komen. */
const grensVan = (data) => Date.now() - dagenVan(data) * 86400000;

module.exports = function maakArchief({ db, save, DATA_DIR }) {
  const MAP = path.join(DATA_DIR, 'archief');
  const KLAAR = { geserveerd: 1, geweigerd: 1, terugbetaald: 1, bezorgd: 1, opgehaald: 1 };
  const NUL = { aantal: 0, omzetBetaald: 0, perZaak: {}, perMaand: {} };

  const dagen = () => dagenVan(db.data);
  function zetDagen(n) {
    const v = Math.min(3650, Math.max(1, Math.round(Number(n))));
    if (!Number.isFinite(v)) return dagen();
    db.data.techniek = db.data.techniek || {};
    db.data.techniek.archiefDagen = v;
    save();
    return v;
  }

  /* Alleen-lezen zicht op de tellerstaat: muteert db.data niet, zodat
     leesroutes (backoffice-totalen) geen schrijfwerk veroorzaken. */
  function stat() {
    return (db.data.archief && db.data.archief.orders) || NUL;
  }

  /* Wat al op schijf staat terwijl de levende kast het nog had. Botst het vastleggen
     hieronder, dan draait de ronde opnieuw (./lib/klokbeurt.js) en hoort hetzelfde ticket
     niet nog een keer in het maandbestand. */
  const opSchijf = new Set();

  function archiveerNu() {
    if (!db.writable) return { verplaatst: 0 };
    const grens = grensVan(db.data);
    const blijven = [], weg = [];
    for (const o of db.data.orders || []) {
      (KLAAR[o.status] && new Date(o.at).getTime() < grens ? weg : blijven).push(o);
    }
    if (!weg.length) { opSchijf.clear(); return { verplaatst: 0 }; }

    // 1) eerst duurzaam naar schijf, per maandbestand (append-only JSONL)
    fs.mkdirSync(MAP, { recursive: true, mode: 0o700 });
    const perBestand = new Map();
    for (const o of weg) {
      if (o.ref && opSchijf.has(o.ref)) continue;
      const m = String(o.at).slice(0, 7) || 'onbekend';
      if (!perBestand.has(m)) perBestand.set(m, []);
      perBestand.get(m).push(o);
    }
    for (const [m, orders] of perBestand) {
      regels.voegToe(path.join(MAP, 'orders-' + m + '.jsonl'), orders);
      for (const o of orders) if (o.ref) opSchijf.add(o.ref);
    }

    // 2) dan de tellerstaat bijwerken en de levende kast verkleinen
    const a = db.data.archief = db.data.archief || {};
    const s = a.orders = a.orders || { aantal: 0, omzetBetaald: 0, perZaak: {}, perMaand: {} };
    for (const o of weg) {
      const m = String(o.at).slice(0, 7);
      const z = s.perZaak[o.supplierCode] = s.perZaak[o.supplierCode] || { aantal: 0, omzetBetaald: 0 };
      const pm = s.perMaand[m] = s.perMaand[m] || { aantal: 0, omzetBetaald: 0 };
      s.aantal += 1; z.aantal += 1; pm.aantal += 1;
      if (o.paid && o.status !== 'geweigerd' && o.status !== 'terugbetaald') {
        const bedrag = o.total || 0;
        s.omzetBetaald += bedrag; z.omzetBetaald += bedrag; pm.omzetBetaald += bedrag;
      }
    }
    db.data.orders = blijven;
    save();
    console.log('[archief] ' + weg.length + ' afgeronde tickets (ouder dan ' + dagen() +
      ' dagen) verhuisd naar het archief; ' + blijven.length + ' levend, ' + s.aantal + ' totaal in het archief.');
    return { verplaatst: weg.length };
  }

  /* Alle gearchiveerde orders teruglezen, oudste maand eerst. Synchronous
     generator: bedoeld voor de (zeldzame, beheerders-)export, niet voor het
     verzoekpad van leden. Wat niet opengaat komt in het log; `ook` krijgt
     dezelfde zin, zodat een export kan zeggen dat hij niet compleet is. */
  function* leesAlles(ook) {
    const meld = zin => { console.warn('[archief] ' + zin); if (ook) ook(zin); };
    let bestanden = [];
    try { bestanden = fs.readdirSync(MAP).filter(f => /^orders-.*\.jsonl$/.test(f)).sort(); }
    catch (e) { if (e.code !== 'ENOENT') meld('de archiefmap is niet te lezen (' + e.code + ')'); return; }
    for (const f of bestanden) yield* regels.lees(path.join(MAP, f), meld);
  }

  return { archiveerNu, stat, leesAlles, MAP, dagen, zetDagen };
};
module.exports.grensVan = grensVan;
