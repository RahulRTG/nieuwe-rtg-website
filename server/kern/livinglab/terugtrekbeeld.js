/* Vooruitblik op onderzoeksintrekking met het bestaande bewijsplafond.
   Berekening verwijdert niets en houdt momentopnamen apart van losse bijdragen. */
'use strict';
const graden = require('./graden');
module.exports = ({ vindStudie, schoon, van, rangVan }) => {
  /* WAT ER GEBEURT ALS DEZE DEELNEMER ZICH TERUGTREKT -- gerekend, niet gewist.

     De conclusies worden nagerekend met het bewijs dat OVERBLIJFT: elke
     bewijsdrager die naar een observatie van deze deelnemer wijst, valt weg, en
     daarna zegt ./graden.js wat het plafond dan nog is. Dat is dezelfde
     rekensom die na het wissen echt loopt -- niet een schatting ernaast. */
  function gevolg(studieId, alias) {
    const s = vindStudie(studieId); if (!s) return { status: 404, error: 'Dit onderzoek bestaat niet.' };
    const a = schoon(alias, 40);
    const deelnemer = s.dossier.deelnemers.find(x => x.alias === a);
    if (!deelnemer) return { status: 404, error: 'Deze deelnemer staat niet op dit onderzoek.' };
    const mijn = van(s, a);
    const ids = new Set(mijn.observaties.map(o => o.id));

    const conclusies = s.dossier.conclusies.map(c => {
      const weg = (c.bewijs || []).filter(w => w.soort === 'observatie' && ids.has(w.ref));
      const na = Object.assign({}, c, { bewijs: (c.bewijs || []).filter(w => !weg.includes(w)) });
      const nu_ = graden.plafond(s, c).graad;
      const straks = graden.plafond(s, na).graad;
      /* De HUIDIGE graad van de conclusie telt ook mee: een conclusie die al
         lager staat dan haar plafond, zakt niet verder door dit vertrek. */
      const staat = c.graad || 'aanname';
      /* Zakt hij ECHT? Alleen als het nieuwe plafond onder de graad ligt die er
         nu staat. Een conclusie die al lager staat dan haar plafond, zakt niet
         door dit vertrek -- en dan hoort er ook niet te staan dat het gebeurt. */
      const zakt = !!(weg.length && straks.rang < rangVan(staat));
      return { id: c.id, tekst: c.tekst, graad: staat,
        dragersWeg: weg.length,
        graadNa: zakt ? straks.graad : staat,
        zakt,
        reden: weg.length ? graden.plafond(s, na).reden : null };
    });

    return { ok: true, alias: a, studie: { id: s.id, nummer: s.nummer || null, titel: s.titel },
      verdwijnt: {
        observaties: mijn.observaties.length,
        metingen: mijn.metingen.length,
        metingenPerVersie: mijn.metingen.reduce((o, m) => { o[m.protocolversie] = (o[m.protocolversie] || 0) + 1; return o; }, {}),
        deelname: 'uw plek in dit onderzoek en de koppeling met uw labpas'
      },
      conclusies: conclusies.filter(c => c.dragersWeg > 0),
      conclusiesTotaal: conclusies.length,
      blijft: {
        datasets: s.dossier.datasets.length,
        datasetUitleg: s.dossier.datasets.length
          ? 'Een dataset is een momentopname. Wat daarin is opgegaan, is er niet meer los uit te halen; uw bijdrage aan die ' + s.dossier.datasets.length + ' dataset(s) verdwijnt dus niet.'
          : 'Er zijn nog geen datasets gemaakt, dus er is niets waarin uw bijdrage al is opgegaan.',
        spoor: 'Er blijft een regel staan DAT u zich heeft teruggetrokken, met aantallen en zonder inhoud. Zonder die regel is een intrekking niet te controleren; mét inhoud zou hij de intrekking ongedaan maken.'
      },
      nietTeZeggen: 'Wat dit met de statistiek van het onderzoek doet -- steekproef, effectgrootte, betrouwbaarheid -- rekent RTG niet uit. Die analyse gebeurt buiten dit systeem, en een getal verzinnen dat wetenschappelijk klinkt is erger dan geen getal.',
      let: 'Dit is een vooruitblik. Er is nog niets weggehaald.' };
  }

  return { gevolg };
};
