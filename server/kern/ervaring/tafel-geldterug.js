/* Ervaring-deel "tafel-geldterug": wat een gast vooraf betaalde GAAT TERUG OF BLIJFT BIJ
   DE ZAAK (./tafel-aanbetaling.js).

   EEN TERUGBETALING IS EERST EEN SCHULD. `terug` komt in dezelfde stap op de rij
   als het besluit; pas als RTG Pay heeft geboekt krijgt hij een `at`. Heeft de
   zaak te weinig saldo, dan blijft hij open staan en probeert de halfuurronde
   (opzet/kernlaag5.js) het opnieuw. Niemand hoeft dat te onthouden. */
'use strict';
const { klokbeurt } = require('../../lib/klokbeurt');
const { haakNaCommit } = require('../../db/verzoekcontext');
const regels = require('../reservering/aanbetaling');
const { euro } = regels;

module.exports = ({ reserveringen, save, vindTafel, pay, metGeld, moment, meldGeld, nu, notifySupplier, sseToSupplier, zaakVan, bezet }) => {
  /* Alles (of wat overbleef) terug. Alleen de schuld; het boeken doet werkTerugAf. */
  function zetTerug(r, reden, centen) {
    if (!metGeld(r) || r.aanbetaling.terug || r.aanbetaling.behouden) return false;
    if (centen == null && r.aanbetaling.verrekend && !r.aanbetaling.verrekend.bezig) return false;   // al van de rekening af
    if (centen == null) {   // er wordt nog mee afgerekend: de volgende ronde kijkt opnieuw
      if (bezet(r)) return false;
      delete r.aanbetaling.verrekend;
    }
    const c = centen == null ? r.aanbetaling.centen : centen;
    if (c > 0) r.aanbetaling.terug = { centen: c, reden };
    return c > 0;
  }
  function behoud(r, waarom) {
    if (!metGeld(r) || r.aanbetaling.terug || r.aanbetaling.behouden || r.aanbetaling.verrekend) return false;
    r.aanbetaling.behouden = { at: nu(), waarom };
    return true;
  }
  /* De gast annuleert: op tijd is terug, te laat is voor de zaak. */
  function naAfzegging(r) {
    vindBetaling(r);
    if (!metGeld(r)) return null;
    if (regels.opTijd(r, zaakVan(r.supplierCode))) { zetTerug(r, 'U annuleerde op tijd'); return 'terug'; }
    behoud(r, 'te-laat'); return 'behouden';
  }

  /* VIEL HET ANTWOORD VAN DE BETALING WEG, dan weet RTG Pay of het geld er is. Zolang er een
     poging openstaat blijven wij dat vragen, ook als de tafel intussen is afgezegd of vrijgegeven. */
  const bewezen = (r, p) => !!(p && pay() && pay().ontvangstZaak &&
    (pay().ontvangstZaak({ codenaam: p.codenaam, supplierCode: r.supplierCode, idem: 'tafelaanbetaling:' + r.id, ref: r.id }) || {}).ok);
  function vindBetaling(r, p = r.aanbetaling && r.aanbetaling.poging) {
    if (!r.aanbetaling || metGeld(r) || !bewezen(r, p)) return false;
    Object.assign(r.aanbetaling, { betaaldAt: p.at, codenaam: p.codenaam }); r.aanbetaald = true;
    return true;
  }

  // wat hij hoort voor hij zijn account wist (opzet/geldbijwissen.js)
  const onzeker = key => reserveringen().filter(r => key && r.customerKey === key && r.aanbetaling).flatMap(r => {
    const a = r.aanbetaling, wat = 'uw tafel bij ' + r.supplierName + ' op ' + moment(r);
    return a.terug && !a.terug.at && a.terug.gemeld ? [{ wat, tekort: true }] : a.poging && !metGeld(r) && !bewezen(r, a.poging) ? [{ wat }] : [];
  });

  const nogTerug = lijst => (lijst || reserveringen()).filter(r => r.aanbetaling && r.aanbetaling.terug && !r.aanbetaling.terug.at && !r.aanbetaling.terug.kanNiet).map(r => r.id);
  /* WIE ALLEEN LEEST WACHT HIER NIET OP. Het boeken krijgt een eigen beurt met een eigen
     vastlegging (lib/klokbeurt.js), en pas als de schuld van dit verzoek vaststaat. Liep het
     gewoon door na het antwoord, dan zette het op PostgreSQL de schrijfpoort voor iedereen dicht. */
  function werkTerugLater(lijst) {
    const ids = nogTerug(lijst);
    if (!ids.length) return;
    const beurt = () => klokbeurt('tafelgeld', () => werkTerugAf(ids.map(vindTafel).filter(Boolean)));
    if (!haakNaCommit(beurt)) beurt();
  }
  async function werkTerugAf(lijst) {
    for (const id of nogTerug(lijst)) {
      let r = vindTafel(id), t = r && r.aanbetaling.terug, uit;
      if (!t || t.at || !pay()) continue;
      if (!r.customerKey || !r.aanbetaling.codenaam) { t.kanNiet = true; save(); continue; }
      try {
        uit = await pay().terugZaak({ codenaam: r.aanbetaling.codenaam, supplierCode: r.supplierCode, centen: t.centen, bijlageCenten: 0,
          oms: 'Aanbetaling tafel terug', ref: r.id, idem: 'tafelaanbetaling-terug:' + r.id });
      } catch (e) { continue; }   // de volgende ronde vraagt het opnieuw, met dezelfde sleutel
      r = vindTafel(id); t = r && r.aanbetaling.terug;
      if (!t || t.at) continue;
      if (uit.error) {
        if (!t.gemeld) { t.gemeld = nu(); save();
          meldGeld(r, 'U krijgt ' + euro(t.centen) + ' terug voor uw tafel op ' + moment(r) + '. De zaak heeft nu te weinig saldo; RTG probeert het elk half uur opnieuw.');
          notifySupplier(r.supplierCode, { icon: 'betalen', title: 'Aanbetaling moet terug', over: { soort: 'reservering', id: r.id }, body: moment(r) + ': ' + euro(t.centen) + ' kon niet terug door te weinig saldo. Vul uw RTG Pay-saldo aan; RTG probeert het vanzelf opnieuw.' }); }
        continue;
      }
      t.at = nu(); save();
      meldGeld(r, euro(t.centen) + ' voor uw tafel op ' + moment(r) + ' staat terug op uw RTG-saldo. ' + t.reden + '.');
      sseToSupplier(r.supplierCode, 'sync', { scope: 'reserveringen' });
    }
  }

  /* De zaak geeft een behouden bedrag alsnog terug, bijvoorbeeld na een klacht. */
  async function zaakGeeftTerug(supplier, rid, redenIn) {
    const r = reserveringen().find(x => x.id === rid && x.supplierCode === supplier.code);
    if (!r) return { status: 404, error: 'Reservering niet gevonden.' };
    if (!metGeld(r)) return { status: 409, error: 'Voor deze tafel is niets vooraf betaald.' };
    if (r.aanbetaling.terug) return { ok: true, herhaald: true, aanbetaling: regels.beeld(r, supplier) };
    if (!r.aanbetaling.behouden) return { status: 409, error: 'Dit bedrag loopt nog mee met de tafel.' };
    const reden = String(redenIn || '').replace(/[<>]/g, '').trim().slice(0, 160);
    if (!reden) return { status: 400, error: 'Waarom geeft u het terug? Dat leest de gast.' };
    delete r.aanbetaling.behouden; zetTerug(r, 'De zaak schrijft: ' + reden); save();
    await werkTerugAf([r]);
    return { ok: true, aanbetaling: regels.beeld(vindTafel(rid), supplier) };
  }
  return { onzeker, bewezen, vindBetaling, zetTerug, behoud, naAfzegging, werkTerugAf, werkTerugLater, zaakGeeftTerug };
};
