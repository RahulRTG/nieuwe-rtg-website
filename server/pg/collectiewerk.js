/* PostgreSQL-opslag, deel "collectiewerk": DE WERKKOPIE van een collectietransactie (./collectietransactie.js).

   `open` maakt, onder het slot en na alle database-I/O, wat de bewerker in handen krijgt: wat de database heeft,
   met wat hier in het geheugen verder nog klaarstond erop, en daarop wat dit verzoek zelf al veranderde. `sluit`
   zegt na de bewerker wat er vastgaat.

   Per stand: `jsonVoor` is wat er in de database staat, `zonder` hetzelfde met het geheugen erbij maar zonder het
   eigen werk van het verzoek, `vooraf` wat de bewerker zag, en `jsonNa` wat er vastgaat. */
'use strict';
const { merge3 } = require('../db/merge');
const { volg } = require('./verzoekbasis');
const vast = require('../db/collectie-vast');

module.exports = ({ uitStore, laatsteJson, toegepast }) => {
  function open({ contract, dataNu, rijen, eigen }) {
    const waarden = Object.create(null), standen = [];
    for (const k of contract.sleutels) {
      const rij = rijen.get(k), grafsteen = !!(rij && rij.weg);
      if (grafsteen) contract.verwijderd(k);
      // Stringcallers houden hun herscheppad; een typed contract weigerde hierboven al.
      const jsonVoor = rij && !grafsteen ? uitStore(rij.val)
        : JSON.stringify(grafsteen ? (Array.isArray(dataNu[k]) ? [] : {}) : (contract.getypeerd || dataNu[k] == null ? contract.leeg(k) : dataNu[k]));
      if (rij && !grafsteen && !eigen.heeft(k) && vast.begin({ contract, k, dataNu, laatsteJson, waarden, standen },
        { rij, grafsteen, jsonVoor, zonder: jsonVoor, vooraf: jsonVoor })) continue;
      // Bij een typed contract is lokale beginstand nog GEEN duurzame basis.
      // Merge en schrijf hem mee; anders wijst een receipt naar iets in RAM.
      const dbBasis = JSON.parse(jsonVoor);
      contract.controleer(k, dbBasis);
      if (contract.getypeerd && Object.hasOwn(dataNu, k)) contract.controleer(k, dataNu[k]);
      const liveVoor = dataNu[k] == null ? (Array.isArray(dbBasis) ? [] : contract.leeg(k)) : dataNu[k];
      const cacheBasis = laatsteJson.has(k)
        ? JSON.parse(laatsteJson.get(k)) : (Array.isArray(liveVoor) ? [] : contract.leeg(k));
      contract.controleer(k, cacheBasis);
      const publicatieBasisJson = JSON.stringify(liveVoor);
      // Geen cache EN geen lokale waarde is geen verwijdering.
      // Neem de DB als merge-invoer, onthoud de live-basis voor de
      // publicatie; anders wist een nieuwe worker de vorige.
      const liveMerge = dataNu[k] == null && !laatsteJson.has(k) ? dbBasis : liveVoor;
      /* Wat een ander vastlegde gaat voor (./verzoekbasis.js). Een boeking is een geheel: die houdt de top-level
         identiteit heel, en een tegenstrijdige lokale afspraak wordt voor de callback geweigerd (../db/merge.js). */
      const zonder = JSON.stringify(contract.vergelijk ? contract.vergelijk.basis(k, rij, dbBasis, dataNu, laatsteJson, toegepast)
        : contract.isTeller?.(k) ? contract.tellerSamen(k, cacheBasis, liveMerge, dbBasis)
        : k === 'boekingen' ? merge3(cacheBasis, liveMerge, dbBasis, undefined, undefined, k)
        : volg(cacheBasis, liveMerge, dbBasis));
      waarden[k] = eigen.bij(k, rij, JSON.parse(zonder), contract.leeg(k));
      contract.controleer(k, waarden[k]);
      const vooraf = JSON.stringify(waarden[k]);
      standen.push({ k, rij, grafsteen, jsonVoor, zonder, vooraf, vast: vast.verstevig(contract, k, waarden),
        publicatieBasisJson, versieNa: null });
    }
    return { waarden, standen };
  }

  /* Deed de bewerker niets, dan legt deze stap niets vast: geen eigen werk, en ook geen blik. `nuVast` zegt dat het
     eigen werk van het verzoek toch vastgaat (../db/blijvend.js). Geeft terug of er iets vastgaat. */
  function sluit({ contract, waarden, standen, eigen, nuVast }) {
    for (const s of standen) if (!vast.sluit(contract, s, waarden[s.k])) s.jsonNa = JSON.stringify(waarden[s.k]);
    const deed = nuVast || standen.some(s => s.jsonNa !== s.vooraf);
    for (const s of standen) {
      if (!contract.getypeerd) eigen.inHanden(s.k, waarden[s.k], deed ? s.jsonNa : s.vooraf);
      if (!deed) { s.jsonNa = s.jsonVoor; s.vastNa = null; }
      // Altijd een eigen kopie: een aanroeper houdt soms een rij uit de bewerker vast en zet er
      // later nog iets op. Dat hoort bij zijn verzoek, en niet zonder commit bij iedereen.
      if (!s.vastNa) s.waardeNa = JSON.parse(deed ? s.jsonNa : s.zonder);
    }
    return deed;
  }

  return { open, sluit };
};
