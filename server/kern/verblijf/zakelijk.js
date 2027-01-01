/* Verblijf (deelmodule): EEN KAMER OP REKENING VAN EEN BEDRIJF. Het verblijf blijft van
   deze keten; of het mag en van wie het akkoord moet komen, zegt de gedeelde laag
   (kern/aankoop). Hier staat wat dat voor een kamer betekent:

   - tot het akkoord heet het verblijf `wacht-akkoord`: het hotel weet van niets, de kamer is
     nog vrij voor een ander, en bij het ja kijken we of hij er nog is;
   - het hotel leest bij de aanvraag naar welk bedrijf de factuur gaat, en zegt daar ja of nee op;
   - de logies komen niet op de kamerrekening van de gast. Wat hij verder op de kamer zet, is
     van hemzelf; zijn bedrijf ziet daar niets van;
   - bij het uitchecken boekt het hotel de factuur, eerst de factuur en dan pas de status. Een
     no-show of een annulering geeft er geen. */
'use strict';

module.exports = (ctx) => {
  const { save, crypto, sseToCustomer, lijst, vandaag, overlapt, findSupplier, nu } = ctx;
  const kas = () => ctx.kamerlade;   // de bonnen van het huis (./receptie.js)
  let laag = null;
  const STAND = { 'wacht-akkoord': 'nog niet aangevraagd', aangevraagd: 'aangevraagd bij het hotel', bevestigd: 'bevestigd', ingecheckt: 'ingecheckt', uitgecheckt: 'verblijf afgerond', geweigerd: 'het hotel kon niet', geannuleerd: 'geannuleerd', 'no-show': 'niet verschenen' };
  const LOOPT = ['aangevraagd', 'bevestigd', 'ingecheckt', 'uitgecheckt'];

  const bron = {
    soort: 'verblijf', naam: 'Hotel', lijst, id: v => v.id, ref: v => v.ref, key: v => v.customerKey, verkoper: v => v.supplierCode,
    titel: v => v.supplierName + ', ' + v.roomName, wanneer: v => v.aankomst + ' tot ' + v.vertrek, stand: v => STAND[v.status] || v.status,
    telt: v => LOOPT.includes(v.status), kanIntrekken: v => ['aangevraagd', 'bevestigd'].includes(v.status) && v.aankomst > vandaag(findSupplier(v.supplierCode)),
    teLaat: v => v.aankomst < vandaag(findSupplier(v.supplierCode)),
    vrijgeven(v) {
      const s = findSupplier(v.supplierCode), kamer = s && (s.rooms || []).find(r => r.id === v.roomId && r.available);
      if (!kamer || (s.settings && s.settings.ordersOpen === false)) return { status: 409, error: 'Deze kamer is niet meer te boeken. Wijs de aanvraag af; uw medewerker kan een andere kiezen.' };
      if (v.aankomst < vandaag(s)) return { status: 409, error: 'De aankomstdag is al voorbij. Wijs de aanvraag af.' };
      if (overlapt(s.code, v.roomId, v.aankomst, v.vertrek, v.id)) return { status: 409, error: v.roomName + ' is intussen bezet in die periode. Wijs de aanvraag af.' };
      // vanaf nu loopt de reactietijd van het hotel
      Object.assign(v, { status: 'aangevraagd', at: nu() });
      ctx.meldAanvraag(v);
      sein(v);
      return { ok: true };
    },
    stoppen(v, waarom) { if (v.status === 'wacht-akkoord') { v.status = 'geannuleerd'; v.reden = waarom === 'verlopen' ? 'Uw bedrijf gaf op tijd geen akkoord.' : 'Uw bedrijf gaf geen akkoord.'; sein(v); } },
    intrekken(v) {
      if (!bron.kanIntrekken(v)) return { status: 409, error: 'Dit verblijf kan niet meer worden ingetrokken.' };
      const reden = v.zakelijk.status; v.zakelijk.status = 'geannuleerd';
      const uit = ctx.annuleer ? ctx.annuleer(v.customerKey, v.id) : { status: 503, error: 'Annuleren kan nu niet.' };
      if (uit.error) v.zakelijk.status = reden;
      return uit;
    },
    gecrediteerd(v, centen, reden) { bon(v, -centen / 100, 'Creditnota ' + v.ref + ': ' + reden, 'factuur'); }
  };
  const sein = v => { if (v.customerKey) sseToCustomer(v.customerKey, 'sync', { scope: 'verblijf' }); };
  /* De omzet van het hotel (dagrapport) telt bonnen; de btw telt facturen. */
  function bon(v, total, desc, method) {
    kas().erbij(v.supplierCode, { id: crypto.randomBytes(4).toString('hex'), bon: 'V' + crypto.randomBytes(2).toString('hex').toUpperCase(),
      actor: 'Receptie', desc, room: v.roomName, items: null, total, method, betaler: null, factuur: v.zakelijk.factuur ? v.zakelijk.factuur.id : null, at: nu() });
  }

  /* Bij het inchecken gaan de logies als kamerlast op de rekening: de kassa-check-out int
     straks alles in een keer (logies plus minibar plus roomservice). Zakelijk niet. */
  function logies(v, actorName) {
    if (v.zakelijk) return;
    kas().erbij(v.supplierCode, { id: crypto.randomBytes(4).toString('hex'), bon: 'V' + crypto.randomBytes(2).toString('hex').toUpperCase(),
      actor: actorName || 'Receptie', desc: 'Logies ' + v.roomName + ', ' + v.nachten + ' nacht(en) (' + v.ref + ')',
      room: v.roomName, items: null, total: v.totaal, method: 'kamer', betaler: null, at: nu() });
  }

  /* Het akkoord van de oude kamer. Zei dat HOTEL nee, dan is de aankoop gestopt maar het
     akkoord van het bedrijf niet: dat gaat mee. Anders wordt de nieuwe kamer bevestigd en
     ingecheckt, en kan er nooit een factuur uit. Zei het BEDRIJF nee, dan is het op. */
  function akkoordMee(oud, centen) {
    const { factuur, bon: _b, bezwaar, creditnotas, at, ...z } = oud.zakelijk;
    if (z.status === 'geannuleerd' && oud.status === 'geweigerd') z.status = z.besluitDoor ? 'akkoord' : 'vrij';
    if (!['wacht', 'vrij', 'akkoord'].includes(z.status)) return { status: 409, error: 'Uw bedrijf geeft hier geen akkoord meer op. Vraag de kamer opnieuw aan.' };
    return { kenmerk: { ...z, centen, sinds: nu() } };
  }

  /* Bij het boeken. Null: een gewone, prive boeking. */
  function vraag(sess, body, { leverancier, roomId, aankomst, vertrek, totaal, vervangt }) {
    /* Verschuift de reis (./vervang.js), dan geldt het akkoord ook voor de andere kamer, zolang die niet duurder is. */
    const oud = vervangt && lijst().find(v => v.id === vervangt);
    if (oud) return !oud.zakelijk ? null : totaal > oud.totaal ? { status: 409, error: 'Deze kamer is duurder dan waar uw bedrijf akkoord op gaf. Vraag hem opnieuw aan.' }
      : akkoordMee(oud, Math.round(totaal * 100));
    const z = body && body.zakelijk;
    if (!z) return null;
    if (!laag || typeof z !== 'object') return { status: 400, error: 'Zakelijk boeken kan nu niet. U kunt dit prive boeken.' };
    // dezelfde kamer op dezelfde dagen voor hetzelfde bedrijf is een dubbele tik, geen tweede kamer
    const al = lijst().find(v => v.zakelijk && v.customerKey === sess.key && v.supplierCode === leverancier && v.roomId === roomId && v.aankomst === aankomst && v.vertrek === vertrek &&
      v.zakelijk.org === String(z.org || '').toUpperCase() && ['wacht-akkoord', 'aangevraagd', 'bevestigd'].includes(v.status));
    if (al) return { ok: true, herhaald: true, verblijf: al };
    return laag.voorstel(sess.key, { org: z.org, kostenplaats: z.kostenplaats, reden: z.reden, centen: Math.round(totaal * 100), leverancier });
  }

  async function uitchecken(supplier, vid, checkOut, balie) {
    const v = lijst().find(x => x.id === vid && x.supplierCode === supplier.code);
    if (!v || !v.zakelijk || v.status !== 'ingecheckt' || kas().open(supplier.code, v.roomName).length) return checkOut(supplier, vid, balie);
    const f = await laag.factureer('verblijf', v.id, [{ omschrijving: 'Logies ' + v.roomName + ', ' + v.aankomst + ' tot ' + v.vertrek + ' (' + v.ref + ')', aantal: 1, stuk: v.totaal }], true);
    if (f.error) return { status: f.status || 409, error: 'De factuur aan ' + v.zakelijk.orgNaam + ' is niet gemaakt: ' + f.error };
    const uit = checkOut(supplier, vid), na = lijst().find(x => x.id === vid);
    if (uit.ok && !na.zakelijk.bon) { na.zakelijk.bon = true; bon(na, na.totaal, 'Logies ' + na.roomName + ' (' + na.ref + '), op factuur ' + f.factuur.nummer, 'factuur'); save(); }
    return uit.ok ? { ...uit, factuur: f.factuur } : uit;
  }

  return {
    vraag, logies, uitchecken,
    gemaakt: v => laag.gemaakt('verblijf', v.id),
    gestopt: (v, door) => { if (v.zakelijk && laag) laag.gestopt('verblijf', v.id, door); },
    // wat het hotel ziet: wie er betaalt en op welke factuur, niet waarvoor of op welke kostenplaats
    voorHuis: v => (v.zakelijk ? { bedrijf: v.zakelijk.orgNaam, factuur: v.zakelijk.factuur ? v.zakelijk.factuur.nummer : null } : null),
    vergeet: v => { if (v.zakelijk && laag) laag.vergeet(v.zakelijk); },
    koppel(aankoop) { laag = aankoop; aankoop.bron(bron); }
  };
};
