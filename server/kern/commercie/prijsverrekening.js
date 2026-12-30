/* DE PRIJSGARANTIE: het verschil terug naar het lid.
   Het tweede deel van ./verrekening.js, dat de ronde aanstuurt.

   Pas als de melding op RECHTGEZET staat -- dat is het moment waarop iemand
   heeft gezegd dat het klopt. `boekingRef` is het stempel: staat hij er, dan
   is dit bedrag al bewogen.

   DE ZAAK BETAALT, van haar RTG Pay-saldo. Staat daar te weinig, dan weigert
   het grootboek en blijft de melding staan tot een volgende ronde. RTG schiet
   niets voor. Twee gevolgen van dat wachten staan hieronder: wat het langst
   niet is geprobeerd gaat voor, anders houden zaken zonder saldo de ronde
   bezet; en is de hele bestelling intussen teruggestort, dan vervalt het
   verschil, anders betaalt de zaak het twee keer.

   HET BETAALDE VERSCHIL STAAT OOK OP DE VERKOOP (./prijsverschil.js). Daar lezen
   drie anderen het: de commissie komt naar verhouding terug (./commissierekening.js),
   een latere terugbetaling van de hele bon trekt het eraf (../pay/bonterug.js) en de
   omzet daalt in de maand van betalen (../fiscaal/omzetposten.js). De factuur krijgt
   zijn eigen creditnota (./prijscredit.js). */
'use strict';
const { maakSleutel } = require('../../db/economische-identiteit');

function maakPrijsverrekening({ prijsmeldingen, save, boek, rekLid, rekPartner, teruggestort, verkoopVan, tijd }) {
  const open = () => (prijsmeldingen ? prijsmeldingen.teBetalen() : []);

  /* Alle betaalde meldingen op die bon opnieuw, dus dat telt nooit dubbel. */
  function opVerkoop(m) {
    const v = m.ref && verkoopVan ? verkoopVan(m) : null;
    if (v) v.prijsverschillen = prijsmeldingen.betaaldOp(m.ref);
  }

  async function verreken({ maxPerRonde = 100 } = {}) {
    if (!boek || !prijsmeldingen) return { ok: false, error: 'geen boekfunctie of meldingen' };
    const rijen = open()
      .sort((a, b) => (a.geprobeerdOp || 0) - (b.geprobeerdOp || 0)).slice(0, maxPerRonde);

    let gelukt = 0, mislukt = 0, vervallen = 0, centen = 0;
    for (const m of rijen) {
      m.geprobeerdOp = tijd();
      if (typeof teruggestort === 'function' && teruggestort(m.ref)) { m.vervallenOp = tijd(); vervallen++; continue; }
      let r;
      try {
        r = await boek({ van: rekPartner(m.supplierCode), naar: rekLid(m.codenaam), centen: m.rechtgezetCenten,
          soort: 'prijsgarantie', oms: 'Ledenprijsgarantie, verschil rechtgezet', ref: m.id,
          economischeSleutel: maakSleutel('pay-handeling', ['prijsgarantie', m.id]) });
      } catch (e) { r = { error: String((e && e.message) || e) }; }
      if (r && !r.error) {
        m.boekingRef = (r.boeking || {}).id || null;
        m.verrekendOp = tijd();
        m.laatsteFout = null;
        opVerkoop(m);
        gelukt++; centen += m.rechtgezetCenten;
      } else { m.laatsteFout = String((r && r.error) || 'onbekend').slice(0, 200); mislukt++; }
    }
    save();
    return { ok: true, geprobeerd: rijen.length, gelukt, mislukt, vervallen, centen };
  }

  return { open, verreken };
}

module.exports = { maakPrijsverrekening };
