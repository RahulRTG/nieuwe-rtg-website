/* Selectie en paginering van de actuele kaart. Geen opslag: een vervolg is
   alleen geldig zolang dezelfde selectie bestaat. Het is nooit een mandaat. */
'use strict';
const { createHash } = require('node:crypto');
const { resolveer } = require('./resolver');

module.exports = function kaartSelectie(input, kaartVraag, paden) {
  const { zoek, alles, limiet, vanaf = 0, versie } = input || {};
  if (zoek !== undefined && (typeof zoek !== 'string' || !zoek.trim() || zoek.length > 200 || alles))
    return { ok: false, reden: 'ONGELDIGE_ZOEKVRAAG', uitleg: 'Gebruik een zoekvraag van 1 tot 200 tekens, zonder alles=true.' };
  const pagina = limiet !== undefined || input?.vanaf !== undefined || versie !== undefined;
  if (pagina && (!Number.isInteger(limiet) || limiet < 1 || limiet > 25 ||
    !Number.isSafeInteger(vanaf) || vanaf < 0 || (vanaf > 0 && versie === undefined) ||
    (versie !== undefined && (typeof versie !== 'string' || !/^[a-f0-9]{64}$/.test(versie)))))
    return { ok: false, reden: 'ONGELDIGE_PAGINA', uitleg: 'Gebruik limiet 1 tot 25 en neem vanaf en versie over uit volgende.' };
  const toegestaan = paden();
  const uit = alles ? { paden: toegestaan, versmald: false, reden: 'De volledige lijst voor deze rol, op verzoek.' }
    : resolveer(zoek === undefined ? kaartVraag : zoek, toegestaan);
  /* WAT ER DOOR EEN BEVEILIGINGSSTAND WEGVIEL, ZEGT DE KAART ERBIJ. Zonder
     deze regel denkt het model dat die vermogens niet BESTAAN, en zegt het
     "dat kan ik niet" in plaats van "dat kan nu niet, omdat". EXECUTIE.md
     blok 0. */
  const iso = toegestaan.isolatie;
  if (iso && iso.actief && iso.weggevallen.length) {
    uit.beveiligingsstand = {
      weggevallen: iso.weggevallen.length,
      uitleg: iso.uitleg,
      zegTegenDeGebruiker: 'Er staat een beveiligingsstand aan. Zeg WAT er nu niet kan en ' +
        'WAARDOOR; doe niet alsof die mogelijkheid niet bestaat.'
    };
  }
  if (!pagina) return uit;
  const huidig = createHash('sha256').update(JSON.stringify(uit)).digest('hex');
  if (versie !== undefined && versie !== huidig)
    return { ok: false, reden: 'KAART_GEWIJZIGD', uitleg: 'De kaart is gewijzigd. Begin opnieuw bij de eerste pagina.' };
  const totaal = uit.paden.length;
  if (vanaf > totaal)
    return { ok: false, reden: 'ONGELDIGE_PAGINA', uitleg: 'De start ligt buiten deze kaart. Begin opnieuw.' };
  return { ...uit, paden: uit.paden.slice(vanaf, vanaf + limiet), totaal, vanaf, versie: huidig,
    volgende: vanaf + limiet < totaal ? { vanaf: vanaf + limiet, versie: huidig, limiet } : null };
};
