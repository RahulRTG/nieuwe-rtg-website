/* RTG Eten (kern): EEN BESTELLING STOPPEN -- door de gast, door de zaak, of
   omdat niemand haar aannam.

   Er was een weg heen en geen weg terug: een bestelling kon worden geplaatst en
   betaald, en daarna alleen nog doorlopen. Dit is die weg, voor alle drie, zodat
   er niet drie antwoorden ontstaan op "waar is mijn geld".

   DE VOLGORDE IS EERST HET GELD, DAN DE STAND. De hele bestelling wordt een
   correctie met een teruggaverecht (een recht, want de bank neemt per betaling
   een terugbetaling tegelijk aan), en ./../horeca/teruggave.js voert het uit langs
   de weg waarlangs het binnenkwam. Pas als de bank of de bon het heeft
   aangenomen, heet de bestelling geannuleerd. Lukt dat niet, dan staat er
   `stopt` op de rekening: de keuken krijgt haar niet meer te zien, en dezelfde
   knop maakt dezelfde teruggave af. Nooit een tweede.

   WAT DE KEUKEN NIET HEEFT AANGERAAKT, KOMT TERUG: het keukenslot, de voorraad
   en de promotiecode. Is er al gekookt, dan blijft dat alle drie verbruikt.

   DE GAST MAG TOT DE KEUKEN BEGINT. Aannemen door de zaak is geen begin: er is
   dan nog niets gebruikt. Ging er geld over de toonbank (contant, pin), dan kan
   een knop op zijn telefoon dat niet teruggeven; dan moet hij bij de zaak zijn. */
'use strict';

const { OPEN_KANALEN } = require('./orderbeeld-basis');
const LOPEND = new Set(['bij-provider', 'controle', 'uitgevoerd']);
const rijen = l => (Array.isArray(l) ? l : []);
const gerechten = rek => rijen(rek.regels).filter(r => !r.bezorgkosten);
const keukenBegon = rek => gerechten(rek).some(r => r.stand && r.stand !== 'besteld');
const overHand = b => !b.waarheidId && !(b.bonId && b.bonRef);

module.exports = ({ horeca, save, werkStaat, voorraad, bezorglaag, korting, zaakVan }) => {
  const teruggave = require('../horeca/teruggave')({
    betaalWaarheid: horeca.terugbetaling, bonlaag: horeca.bonlaag, nu: horeca.nu });
  const bezig = new Set();
  const nee = (error, code, meer) => Object.assign({ status: 409, error, code }, meer);
  const som = l => l.reduce((n, x) => n + x.centen, 0);

  /* Een recht dat nog open staat, en de betalingen waarlangs het terug kan. */
  const openRecht = (rek, c) => c.teruggave.centen - som(rijen(rek.terugbetalingen)
    .filter(t => t.correctieId === c.id && LOPEND.has(t.stand)));
  const openBetaling = (rek, b) => b.centen - som(rijen(rek.terugbetalingen)
    .filter(t => t.betalingId === b.id && LOPEND.has(t.stand)));
  const rechten = rek => rijen(rek.correcties).filter(c => c.teruggave && openRecht(rek, c) > 0);

  function heleCorrectie(rek, { reden, wie }) {
    const voor = horeca.totaal(rek), over = Math.max(0, voor.betaald - voor.teBetalen);
    const c = { id: horeca.id(4), regelId: null, naam: 'Hele bestelling', aantal: 1, heleBestelling: true,
      grond: 'gestopt', grondLabel: 'Bestelling gestopt', meldingVan: 'zaak', reden, centen: voor.teBetalen,
      stand: null, door: wie, at: horeca.nu(), teruggave: null };
    for (const r of rijen(rek.regels)) { r.vrijAt = null; if (!r.gecorrigeerd) r.gecorrigeerd = c; }
    rek.fooiCenten = 0; rek.verdeling = null;
    const teveel = Math.max(0, voor.betaald) - over;
    if (teveel > 0) c.teruggave = { centen: teveel, uitgevoerd: false, let: 'Dit bedrag gaat terug langs de weg waarlangs het binnenkwam.' };
    (rek.correcties = rijen(rek.correcties)).push(c);
  }

  /* Betaalt elk open recht terug. Geeft null als alles is aangenomen, en anders de fout. */
  async function geldTerug(zaakcode, rek, { reden, wie }) {
    for (const c of rechten(rek)) for (const b of rijen(rek.betalingen)) {
      if (openRecht(rek, c) <= 0) break;
      if (openBetaling(rek, b) <= 0) continue;
      const uit = await teruggave.uitvoeren(rek, { correctieId: c.id, betalingId: b.id, reden: reden + ' (bestelling gestopt)',
        door: wie, zaak: zaakcode, idem: 'stop:' + c.id + ':' + b.id });
      if (!uit.ok) return uit;
    }
    return rechten(rek).length ? { status: 502, error: 'De teruggave is nog niet rond.' } : null;
  }

  function magStoppen(rek, door) {
    if (!OPEN_KANALEN.includes(rek.kanaal)) return nee('Dit is geen bestelling van RTG Eten.', 'kanaal');
    if (!['open', 'betaald', 'wacht-akkoord'].includes(rek.status)) return nee('Deze bestelling is al afgesloten.', 'afgesloten');
    if (rek.stopt) return null; // een begonnen stop mag altijd worden afgemaakt
    const f = (rek.fulfillment && rek.fulfillment.status) || null;
    if (door !== 'niet-thuis' && ['overgedragen', 'onderweg', 'geleverd', 'opgehaald', 'niet-thuis', 'retour'].includes(f))
      return nee('Deze bestelling is al uit handen gegeven. Gaat er iets mis, meld of behandel het dan als klacht.', 'al-weg');
    if (['gast', 'bedrijf'].includes(door) && keukenBegon(rek))
      return nee('De keuken is al begonnen. Annuleren kan niet meer; bel de zaak als er iets niet klopt.', 'keuken-begonnen');
    if (door === 'gast' && rijen(rek.betalingen).some(overHand))
      return nee('Je hebt bij de zaak zelf betaald. Vraag de zaak om te annuleren; zij geeft het geld terug.', 'bij-zaak-betaald');
    const elders = rijen(rek.betalingen).find(b => overHand(b) && teruggave.ELDERS[b.wijze]);
    if (elders) return nee('Deze betaling gaat niet hier terug.', 'elders', { hoe: teruggave.ELDERS[elders.wijze] });
    return null;
  }

  async function geefVrij(zaakcode, rek) {
    if (rek.slot) { bezorglaag.geefSlotTerug(zaakcode, rek.slot); delete rek.slot; }
    voorraad.zetRekeningTerug(rek, zaakVan(zaakcode), 'RTG Eten ' + rek.id);
    for (const k of rijen(rek.kortingen)) if (k.bron === 'kortingscode' && korting)
      await korting.laat({ zaak: zaakcode, code: k.code, rekeningId: rek.id });
  }

  /* `door`: gast, zaak, niet-thuis of verlopen. `wie` staat in het logboek. */
  async function stopBestelling(zaakcode, rek, { door, wie, reden }) {
    if (rek.status === 'geannuleerd') return { ok: true, herhaald: true, terug: terugVan(rek) };
    const dicht = magStoppen(rek, door);
    if (dicht) return dicht;
    if (bezig.has(rek.id)) return nee('Deze bestelling wordt al geannuleerd. Kijk over een ogenblik nog eens.', 'loopt');
    bezig.add(rek.id);
    try {
      if (!rek.stopt) {
        rek.stopt = { door, wie, reden, begonnen: keukenBegon(rek), at: horeca.nu() };
        heleCorrectie(rek, rek.stopt);
      }
      const fout = await geldTerug(zaakcode, rek, rek.stopt);
      if (fout) {
        save();
        if (werkStaat) werkStaat(); // een halve teruggave moet blijven staan, ook als het antwoord een nee is
        return { status: fout.status || 502, code: 'teruggave-mislukt', stopt: true,
          error: 'De bestelling gaat niet meer door, maar het geld is nog niet terug: ' + fout.error + ' Probeer het zo nog eens; er gaat niets dubbel terug.' };
      }
      const s = rek.stopt;
      if (!s.begonnen) await geefVrij(zaakcode, rek);
      rek.status = 'geannuleerd'; rek.geslotenAt = horeca.nu();
      rek.geannuleerd = { door: s.door, reden: s.reden, at: rek.geslotenAt };
      delete rek.stopt; delete rek.betaalSlot; delete rek.wachtOpZaak;
      if (rek.bezorg) { rek.bezorg.lat = null; rek.bezorg.lng = null; } // er wordt niets meer bezorgd (NAVIGATIE.md N20)
      rek.audit = rijen(rek.audit).concat([{ at: rek.geslotenAt, actor: s.wie, bron: 'eten-stop', apparaat: null,
        wat: 'geannuleerd', van: null, naar: s.door, reden: s.reden }]).slice(-400);
      save();
      return { ok: true, nieuw: true, terug: terugVan(rek) };
    } finally { bezig.delete(rek.id); }
  }

  /* Wat er terugging of nog onderweg is, in centen. */
  function terugVan(rek) {
    const l = rijen(rek.terugbetalingen).filter(t => LOPEND.has(t.stand));
    return { centen: som(l), onderweg: som(l.filter(t => t.stand !== 'uitgevoerd')),
      handmatig: l.some(t => t.soort === 'handmatig') };
  }

  /* Een betaling die pas binnenkwam NADAT de bestelling stopte: het hele bedrag gaat terug. */
  function laatGeld(rek, betaling) {
    (rek.correcties = rijen(rek.correcties)).push({ id: horeca.id(4), regelId: null, naam: 'Betaling na annulering', aantal: 1,
      heleBestelling: true, grond: 'gestopt', grondLabel: 'Bestelling gestopt', meldingVan: 'zaak', reden: 'De betaling kwam binnen nadat de bestelling was gestopt.',
      centen: betaling.centen, stand: null, door: 'systeem', at: horeca.nu(),
      teruggave: { centen: betaling.centen, uitgevoerd: false, let: 'Dit bedrag gaat terug langs de weg waarlangs het binnenkwam.' } });
  }

  const terugOpen = rek => rek.status === 'geannuleerd' && (rechten(rek).length > 0 ||
    rijen(rek.terugbetalingen).some(t => t.stand === 'bij-provider' || t.stand === 'controle'));
  /* Vraagt een teruggave die nog bij de bank ligt na, en maakt af wat bleef hangen. */
  async function maakTerugAf(zaakcode, rek) {
    if (!terugOpen(rek) || bezig.has(rek.id)) return false;
    bezig.add(rek.id);
    try {
      const voor = JSON.stringify(rijen(rek.terugbetalingen).map(t => t.stand));
      for (const t of rijen(rek.terugbetalingen).filter(x => x.idem && x.stand !== 'uitgevoerd'))
        await teruggave.uitvoeren(rek, { correctieId: t.correctieId, betalingId: t.betalingId, centen: t.centen,
          reden: t.reden, door: t.door, zaak: zaakcode, idem: t.idem });
      await geldTerug(zaakcode, rek, { reden: 'Bestelling gestopt', wie: 'systeem' });
      const anders = voor !== JSON.stringify(rijen(rek.terugbetalingen).map(t => t.stand));
      if (anders) save();
      return anders;
    } finally { bezig.delete(rek.id); }
  }

  return { stopBestelling, magStoppen, keukenBegon, terugVan, laatGeld, maakTerugAf, terugOpen };
};
