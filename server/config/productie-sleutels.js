/* De sleutels waar de gegevens in rust op leunen: de opslagsleutel en de twee van
   de identiteitskluis. Ontbreekt er een, of is hij te raden, dan start productie
   niet. Hoort bij ./productie.js. */
'use strict';

function keurSleutels(env, fouten) {
  // 2. Versleuteling-at-rest is een harde productievoorwaarde. Een bewuste
  //    keuze voor plaintext maakt gestolen productiegegevens niet minder
  //    leesbaar en hoort daarom geen releasepoort te kunnen omzeilen.
  if (!env.RTG_ENC_KEY)
    fouten.push('RTG_ENC_KEY ontbreekt: productiegegevens zouden onversleuteld op schijf staan. Zet een echte sleutel uit de secrets manager.');
  /* De grens stond op 16 terwijl de melding 32 zei. Zestien hex-tekens zijn 64
     bits, en deze sleutel wordt OFFLINE beproefd: wie een back-up heeft, gokt
     tegen de GCM-tag. De afleiding zelf (server/kluis.js) blijft zoals hij is,
     want een andere maakt bestaande gegevens onleesbaar. */
  if (env.RTG_ENC_KEY && env.RTG_ENC_KEY.length < 32)
    fouten.push('RTG_ENC_KEY is te kort: minstens 32 willekeurige tekens, en liefst 64 hex-tekens (openssl rand -hex 32). Draait deze installatie al op een kortere sleutel, zet dan een nieuwe in RTG_ENC_KEY en de oude in RTG_ENC_RING, start, en zet daarna met de app stil alles over met npm run opslagsleutel -- --hersleutel (DATALEK.md, stap 1). Bewaar de oude sleutel: bestaande back-ups gaan nergens anders mee open.');

  /* 2b. De twee sleutels van de identiteitskluis MOETEN uit de omgeving komen.

     Zonder deze regel valt server/accounts terug op vault.key en secret.key
     IN DE DATAMAP -- dezelfde map als rtg.db. Wie die map heeft, heeft dan de
     database en de sleutel om hem te ontcijferen, en is de hele
     pseudonimisering waardeloos: codenamen worden weer namen.

     De kluis hoort te beschermen tegen een gestolen dump. Dat doet ze alleen
     als de sleutel ergens anders woont: een secrets manager, een gemounte
     sleutel, of desnoods een pad buiten het datavolume. Daarom blokkeert dit
     de start in plaats van te waarschuwen -- een waarschuwing die je kunt
     negeren beschermt niemand.

     Bij meer dan één instance is dit trouwens sowieso verplicht: elke
     instance zou anders zijn eigen sleutel maken, en dan klopt de
     e-mail-hash niet meer en kan de ene instance de gegevens van de andere
     niet lezen. */
  for (const [naam, waarvoor] of [
    ['RTG_VAULT_KEY', 'de identiteitskluis (namen, e-mail, telefoon)'],
    ['RTG_SECRET_KEY', 'de ondertekening van sessietokens']
  ]) {
    const v = String(env[naam] || '');
    if (!v)
      fouten.push(naam + ' ontbreekt: de sleutel voor ' + waarvoor + ' zou dan als bestand naast de database komen te staan. Wie de datamap steelt heeft dan ook de sleutel. Zet hem uit een secrets manager.');
    else if (v.length < 32)
      fouten.push(naam + ' is te kort; gebruik 64 hex-tekens (openssl rand -hex 32).');
  }
}

module.exports = { keurSleutels };
