/* Vergeten (AVG art. 17), het horecadeel: WAT EEN GAST ZELF OPSCHREEF.

   ../horeca.js bezit de collectie en geeft `dozen` mee, een functie die de zaken
   LEEST zonder iets aan te maken. De rekening en haar regels blijven, want dat is
   de administratie van de zaak; de allergie, de notitie, de opmerking bij afhalen
   of bezorgen en de tekst van een verzoek gaan eruit. Aan een gedeelde tafel alleen
   op de regels van DEZE gast: die van een tafelgenoot zijn niet van hem.

   Geeft per rekening of aankomst terug of er iets stond, zodat ../vergeten/zaken.js
   de zaak kan vragen het opnieuw na te gaan. */
'use strict';

const WENSEN = ['toegankelijk', 'allergie', 'moment'];
const VERVALLEN = ['geannuleerd', 'oninbaar', 'samengevoegd', 'gesplitst'];

module.exports = ({ dozen }) => {
  const leeg = (rij, velden) => velden.filter(v => rij && rij[v]).map(v => { rij[v] = null; }).length > 0;
  function leegRegel(r) {
    // routes/supplier/horeca/rahul-doen.js schrijft de allergie ook in de uitleg
    if (r.bevestigingUitleg && /allergie/i.test(r.bevestigingUitleg)) r.bevestigingUitleg = 'Vraag de gast zelf naar allergieën.';
    return leeg(r, ['allergie', 'notitie']);
  }

  function vergeetGast(handle, standen) {
    const uit = [];
    if (!handle) return uit;
    for (const [code, doos] of Object.entries(dozen())) {
      const geraakt = new Set();   // de regels en rekeningen waar iets van hem uit ging
      for (const rek of Object.values((doos && doos.rekeningen) || {})) {
        if (!rek) continue;
        /* Of er nog gekookt moet worden staat op de REGEL. Niet op de rekening: een
           afhaalbestelling is vaak al betaald voordat de keuken begint. */
        const teDoen = r => r && r.stand !== 'uitgegeven';
        let open = false, stond = false;
        for (const r of rek.regels || []) if (r && r.door === handle && leegRegel(r)) {
          geraakt.add(r.id); stond = true; open = open || teDoen(r);
        }
        if (rek.gastId === handle) for (const plek of [rek.afhaal, rek.bezorg]) if (leeg(plek, ['opmerking'])) {
          geraakt.add(rek.id); stond = true; open = open || (rek.regels || []).some(teDoen);
        }
        if (!stond) continue;
        const tijd = rek.afhaal || rek.bezorg || {};
        uit.push({ supplierCode: code, wat: 'de rekening' + (rek.tafel ? ' van tafel ' + rek.tafel : tijd.code ? ' met afhaalcode ' + tijd.code : ' ' + rek.id),
          status: open && !VERVALLEN.includes(rek.status) ? 'open' : 'afgerond', datum: tijd.datum || String(rek.at || '').slice(0, 10), stond });
      }
      /* Het bewaarde antwoord op een dubbele tik draagt dezelfde tekst nog eens.
         De sleutel blijft, dus een herhaling bestelt niet dubbel. */
      for (const i of Object.values((doos && doos.idem) || {})) {
        const kopie = i && i.uit && i.uit.rekening;
        if (!kopie) continue;
        for (const r of kopie.regels || []) if (geraakt.has(r.id)) leegRegel(r);
        if (geraakt.has(kopie.rekeningId || kopie.id)) { leeg(kopie.afhaal, ['opmerking']); leeg(kopie.bezorg, ['opmerking']); }
      }
      // wat hij aan tafel vroeg (../gast/verzoek.js): de vraag blijft, zijn woorden niet
      for (const v of (doos && doos.verzoeken) || []) if (v && v.door === handle) { v.tekst = null; v.door = 'Gast'; }
      /* De aankomst naast een tafel (routes/supplier/horeca/invisible-arrival.js).
         Voor de beloften over zijn wensen komt er een terug: opnieuw vragen. Zonder
         open belofte zou niemand de aankomst nog kunnen afronden. De stand komt van
         de RESERVERING (`standen`, per id): de aankomst zelf loopt daar niet in mee,
         en een afgezegde tafel mag niet weer opengaan. */
      for (const a of Object.values((doos && doos.arrivals) || {})) {
        if (!a || !standen.has(a.reserveringId)) continue;
        const beloften = a.beloften || [], stond = beloften.some(b => WENSEN.includes(b.id));
        a.wensen = { toegankelijk: false, allergie: false, gelegenheid: null, zone: (a.wensen || {}).zone || null };
        const stand = standen.get(a.reserveringId);
        if (stond) a.beloften = beloften.filter(b => !WENSEN.includes(b.id));
        if (stond && ['aangevraagd', 'bevestigd'].includes(stand)) a.beloften.push({ id: 'wensen', label: 'Wensen opnieuw vragen', status: 'wacht-op-mens', bewijs: null });
        uit.push({ supplierCode: code, wat: 'de aankomst van ' + a.datum + ' om ' + a.tijd, datum: a.datum, status: stand, stond });
      }
    }
    return uit;
  }

  return { vergeetGast };
};
