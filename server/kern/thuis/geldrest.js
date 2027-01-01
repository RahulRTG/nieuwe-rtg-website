/* RTG Thuis, deel "geldrest": GELD DAT VASTSTAAT TERWIJL IEMAND WEGGAAT. Wie zijn account
   wist, heeft geen rekening meer om iets naar terug te boeken.

   VOORAF (`thuisGeldBijWissen`) hoort hij wat er nog voor hem vaststaat, zodat hij eerst kan
   annuleren of afronden. Hij mag toch weg: dat recht houdt niemand tegen.

   DAARNA (`thuisGeldTaken`) staat wat overbleef als taak bij het kantoor: het bedrag, het
   verblijf en van welke kant het is. Nooit van wie, want dat weten wij dan niet meer. De
   software geeft het niet aan een ander; dat besluit is van een mens.

   EN DE KLACHT VAN DE VERHUURDER (`thuisHostVerblijf`): over welk verblijf bij hem. */
'use strict';
const { terugPctVoor, beleidVan, nogOpen } = require('./annuleren');

module.exports = ({ geld, voorschot, geldvrij, boekingen, huizen, magBeheren }) => {
  const { vast, deel, euro, vandaag } = geld;
  const metGeld = () => boekingen().filter(b => b && b.geld && vast(b) > 0);
  const verblijf = b => b.plaats + ', ' + b.van + ' tot ' + b.tot;

  function thuisGeldBijWissen(codenaam) {
    if (!codenaam) return null;
    const zinnen = [];
    for (const b of boekingen()) if (b && b.poging && b.gast === codenaam && !(geld.ontvangst(b) || {}).ok)
      zinnen.push('De betaling voor uw verblijf in ' + verblijf(b) + ' is niet bevestigd. Blijkt later toch dat er is afgeschreven, dan kunnen wij dat zonder account niet terugboeken. Wacht liever tot dit duidelijk is.');
    for (const b of metGeld()) {
      const komt = nogOpen(b) && b.van > vandaag();
      if (b.gast === codenaam && komt) {
        const terug = deel(b, terugPctVoor(b, beleidVan(huizen()[b.huisId])));
        zinnen.push('Uw verblijf in ' + verblijf(b) + ' vervalt. ' + (terug ? 'U heeft recht op ' + euro(terug) + ' terug, maar zonder account kunnen wij dat niet vanzelf boeken. Annuleer dit verblijf liever eerst zelf.' : 'Volgens de voorwaarden krijgt u niets terug.'));
      } else if (b.gast === codenaam && geld.klachtOpen(b)) zinnen.push('Er loopt nog een klacht over uw verblijf in ' + verblijf(b) + '. Wacht liever op het besluit; daarna kunnen wij niets meer naar u terugboeken.');
      else if (b.host === codenaam) zinnen.push(komt ? 'Het verblijf bij u in ' + verblijf(b) + ' gaat dan niet door. Uw gast krijgt alles terug.'
        : euro(vast(b)) + ' voor het verblijf bij u in ' + verblijf(b) + ' staat nog vast. Zonder account kunnen wij dat niet vanzelf aan u uitbetalen.');
    }
    const open = voorschot.openBij(codenaam).reduce((s, b) => s + voorschot.open(b), 0);
    if (open) zinnen.push('RTG betaalde een gast voor u terug; ' + euro(open) + ' daarvan is nog niet ingehouden op uw uitbetalingen. Dat bedrag blijft u RTG schuldig, ook zonder account.');
    return zinnen.length ? zinnen.slice(0, 10).join(' ') : null;
  }

  /* Hij gaat weg (opzet/geldvoorvertrek.js): wat op betaling wacht stopt nu, en een betaling die
     toch gelukt blijkt gaat terug zolang zijn rekening nog bestaat. `annuleer` = met de seinen. */
  async function thuisVertrek(codenaam, annuleer) {
    for (const { ref } of boekingen().filter(b => b && codenaam && b.gast === codenaam)) {
      const b = geld.vind(ref); if (!b) continue;
      if (b.status === geld.OPEN) await annuleer(codenaam, ref);
      else if (b.poging || (b.geld && b.geld.laat)) await geldvrij.geefVrij(ref);
    }
  }

  function thuisGeldTaken() {
    const uit = [];
    for (const b of metGeld()) {
      const gast = Math.min(vast(b), b.geld.zelfRegelen || 0), host = Math.min(vast(b) - gast, b.geld.hostRest || 0);
      for (const [kant, centen] of [['gast', gast], ['verhuurder', host]]) if (centen > 0) uit.push({ ref: b.ref, verblijf: verblijf(b), kant, bedrag: centen / 100 });
    }
    // wat RTG voorschoot en nog niet kon inhouden: blijft een uitbetaling uit, dan regelt een mens het
    for (const b of boekingen()) if (b && voorschot.open(b) > 0) uit.push({ ref: b.ref, verblijf: verblijf(b), kant: 'voorschot', bedrag: voorschot.open(b) / 100, hostWeg: !!b.hostWeg });
    return uit;
  }

  function thuisHostVerblijf(codenaam, ref) {
    const b = boekingen().find(x => x && x.ref === String(ref || ''));
    if (!codenaam || !b || (b.host !== codenaam && !magBeheren(huizen()[b.huisId], codenaam))) return null;
    if (!['bevestigd', 'ingecheckt', 'uitgecheckt', 'geannuleerd'].includes(b.status)) return null;
    return { titel: 'het verblijf bij u in ' + verblijf(b) };
  }

  return { thuisGeldBijWissen, thuisVertrek, thuisGeldTaken, thuisHostVerblijf };
};
