/* IS DE BACK-UPKETEN ZELF NOG GEZOND?

   BAK-01 (server/backupstand.js) kijkt naar de dagback-up die de app zelf
   wegschrijft. Dat zegt niets over de set die je na een brand nodig hebt: die
   maakt de sidecar (scripts/docker/backup.sh), versleuteld, ondertekend en op
   een tweede plek. Liep die ronde stuk, dan stond dat alleen in het log van een
   container waar niemand naar kijkt.

   De sidecar schrijft na elke ronde zijn stand weg op een klein volume dat de
   app alleen kan lezen. Hier wordt dat een oordeel. Drie regels:

   - Geen stand is geen groen. In productie is een ontbrekende of onleesbare
     stand een waarschuwing, en "ik weet het niet" staat er dan ook zo. Blijft
     hij na de eerste uren weg, dan is de sidecar nooit gestart: rood.
   - Te oud is net zo rood als mislukt. Een sidecar die stilstaat meldt zelf
     niets meer; het is de leeftijd van de laatste GESLAAGDE set die telt.
   - Deze app kan de sets niet openen en niet nakijken. Wat hier staat is wat de
     sidecar zegt. Het bewijs daaronder (handtekeningen, keten) controleer je met
     rtg-backup-controle en de vertrouwenskaart.

   Twee lezers: BAK-02 op het techniekbord, en het alarm van RTG Command
   (kern/command/alarm-aanvullend.js), dat bij rood ook naar buiten meldt. */
const fs = require('fs');
const klok = require('./lib/klok');
const { KOP, tijdVan, ontleed } = require('./lib/backupstandvorm');
const { controlegetallen } = require('./lib/sleutelbestand');

const KLOKSPELING_MS = 3600 * 1000;
// De eerste ronde begint zodra de app gezond is; een grote database mag even duren.
const EERSTE_RONDE_MS = 6 * 3600 * 1000;

const uur = ms => Math.max(0, Math.floor(ms / 3600000));

/* De laatste geslaagde herstelproef op de eigen gegevens. live.sh schrijft na
   elke proef een regel (npm run live:herstelproef). Een back-up waarvan nog
   nooit iemand heeft gezien dat hij teruggaat, is een aanname.

   Een proef met de herstelkit eindigt op kit=<versie>. Alleen die zegt dat het
   ook gaat zonder deze server, zonder Docker en zonder register. */
const PROEF_MAX_DAGEN = 100;
// Hooguit vier uur gegevensverlies (besluit van de eigenaar, 27 december 2026).
const AFSPRAAK_MS = 4 * 3600 * 1000;
// Een maandelijkse ronde beveiligingsupdates, met twee weken speling.
const BEELD_MAX_DAGEN = 45;
function laatsteProef(pad, nu) {
  let tekst;
  try { tekst = fs.readFileSync(pad, 'utf8').trimEnd(); } catch (e) { return null; }
  const m = /^(\d{8}T\d{6}Z) stempel=\d{8}T\d{6}Z wijze=proef [^\n]*\bduur-seconden=(\d{1,7}) /.exec(tekst.slice(tekst.lastIndexOf('\n') + 1));
  const toen = m && tijdVan(m[1]);
  return toen === null || !m ? null : { dagen: Math.max(0, Math.floor((nu - toen) / 86400000)), seconden: Number(m[2]),
    kit: / kit=\d{8}T\d{6}Z-[0-9a-f]{12}$/m.test(tekst) };
}

/* Dekt de laatste sleutelset ook de sleutels uit env.productie? De sidecar kent
   die niet; deze app wel, dus hier wordt vergeleken (alleen controlegetallen).
   Een set van voor deze controle heeft er geen, en is dan niet gedekt maar
   niet vergeleken. -> een zin, of '' als alles gedekt is. */
function omgevingDekking(veld, env) {
  const NIEUW = ' Maak een nieuwe sleutelset (npm run live:sleutelset).';
  if (!veld || veld === '-') return 'Of de sleutelset de sleutels uit env.productie van nu dekt, is NIET vergeleken: hij legt ze niet vast.' + NIEUW;
  const gedekt = new Set(veld.split(','));
  const nu = controlegetallen(env);
  const namen = lijst => [...new Set(lijst.map(s => s.naam))].join(', ');
  const mist = nu.filter(s => s.getal && !gedekt.has(s.soort + ':' + s.getal)), kort = nu.filter(s => !s.getal);
  if (mist.length) return 'De sleutelset is verouderd: hij kent de waarde van nu niet van ' + namen(mist) + '. Een back-up van nu gaat er niet mee open.' + NIEUW;
  return kort.length ? 'Niet vergeleken met de sleutelset, want korter dan 32 tekens: ' + namen(kort) + '.' : '';
}

/* -> { status, detail } voor het techniekbord (BAK-02). */
function oordeel({ pad = process.env.RTG_BACKUP_STAND_FILE, proefPad = process.env.RTG_HERSTELPROEF_FILE,
  productie = process.env.NODE_ENV === 'production', nu = klok.nu(), draaitMs = process.uptime() * 1000, env = process.env } = {}) {
  const onbekend = detail => ({ status: 'waarschuwing', detail });
  if (!pad) {
    return productie
      ? onbekend('Geen stand van de back-upketen aangesloten (RTG_BACKUP_STAND_FILE). Of de versleutelde back-up buiten deze server lukt, weet deze app niet.')
      : { status: 'ok', detail: 'Niet van toepassing: buiten de containeropstelling draait er geen back-upsidecar.' };
  }
  let tekst;
  try {
    if (fs.statSync(pad).size > 8192) return onbekend('De stand van de back-upketen heeft een onbekende vorm.');
    tekst = fs.readFileSync(pad, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') return onbekend('De stand van de back-upketen is niet te lezen (' + (e.code || 'onbekend') + ').');
    return draaitMs > EERSTE_RONDE_MS
      ? { status: 'fout', detail: `De back-upsidecar heeft ${uur(draaitMs)} uur na de start van de app nog nooit iets gemeld: hij draait niet.` }
      : onbekend('De back-upsidecar heeft nog geen stand gemeld. Kort na een eerste uitrol klopt dat.');
  }
  const v = ontleed(tekst);
  if (!v) return onbekend('De stand van de back-upketen heeft een onbekende vorm.');

  const geslaagd = tijdVan(v['laatste-geslaagd']);
  const laatste = geslaagd === null ? 'Er is nog geen geslaagde back-up.' : `Laatste geslaagde back-up: ${v['laatste-geslaagd']} (${uur(nu - geslaagd)} uur geleden).`;
  const reden = v.reden && v.reden !== '-' ? ' ' + v.reden + '.' : '';
  if (v['laatste-uitslag'] === 'mislukt') return { status: 'fout', detail: `De laatste back-upronde is MISLUKT.${reden} ${laatste}` };
  if (v['laatste-uitslag'] === 'afwijking') return { status: 'fout', detail: `De laatste back-upronde vond een AFWIJKING.${reden} ${laatste}` };
  if (v['laatste-uitslag'] !== 'geslaagd' || geslaagd === null) return onbekend('De back-upketen meldt geen geslaagde ronde. ' + laatste);

  // De grens is het afgesproken maximale gegevensverlies (RPO). De sidecar noemt
  // hem zelf, zodat zijn healthcheck en dit bord hetzelfde oordeel vellen.
  if (!/^\d{1,9}$/.test(v.grens || '')) return onbekend(laatste + ' De stand noemt geen afgesproken grens voor het gegevensverlies.');
  const grens = Number(v.grens) * 1000;
  if (nu - geslaagd > grens) {
    return { status: 'fout', detail: `${laatste} Afgesproken is hoogstens ${uur(grens)} uur gegevensverlies: de sidecar staat stil of zijn rondes lukken niet.` };
  }
  /* De kopie die de app aanleverde telt mee: een verse set met oude uploads erin
     houdt de afspraak ook niet. Een sidecar van voor dit veld noemt het niet. */
  const appVan = tijdVan(v['app-van']);
  if (appVan !== null && nu - appVan > grens) {
    return { status: 'fout', detail: `${laatste} De bestanden van de app daarin zijn van ${uur(nu - appVan)} uur geleden en afgesproken is hoogstens ${uur(grens)} uur: de app levert geen nieuwe kopie aan (zie BAK-01).` };
  }
  // Een klok die achterloopt maakt een oude back-up jong; dat mag niet groen heten.
  if (geslaagd - nu > KLOKSPELING_MS) return onbekend(laatste + ' Die tijd ligt in de toekomst: de klokken van de app en de sidecar lopen uiteen.');

  const let_op = [];
  if (grens > AFSPRAAK_MS) let_op.push(`De sidecar staat ingesteld op ${uur(grens)} uur gegevensverlies; het besluit is hooguit ${uur(AFSPRAAK_MS)} uur. Zet in deploy/live.env RTG_BACKUP_INTERVAL=10800 en laat RTG_BACKUP_RPO_SECONDS leeg.`);
  if (v['app-van'] === '-') let_op.push('De bestanden van de app (uploads, media, archief) zitten nog niet in de sets.');
  if (v.envelop === 'geen') let_op.push('De sets zijn NIET versleuteld en bevatten het grootboek van de geldmotor niet.');
  else if (v.envelop === 'klassiek') let_op.push('De sets zijn alleen klassiek versleuteld, dus zonder post-quantumbescherming, en bevatten het grootboek van de geldmotor niet.');
  else if (v.envelop !== 'hybride') let_op.push('Onbekende envelop: ' + (v.envelop || 'niet genoemd') + '.');
  if (v.envelop === 'hybride' && v.sleutelset !== 'gedekt') {
    let_op.push(v.sleutelset === 'verouderd'
      ? 'De sleutelset dekt de sleutels van nu niet meer; maak een nieuwe (npm run live:sleutelset).'
      : 'Er is geen sleutelset; zonder is een nieuwe server niet te herstellen (npm run live:sleutelset).');
  } else if (v.envelop === 'hybride') {
    const zin = omgevingDekking(v['sleutelset-omgeving'], env);
    if (zin) let_op.push(zin);
  }
  /* De sidecar heeft geen internet en werkt zichzelf dus nooit bij. Een patch van
     OpenSSL komt er alleen in met een nieuwe release, en zonder dit signaal vraagt
     niemand erom zolang de rondes gewoon lukken. */
  const pakketten = tijdVan(v['pakketten-van']);
  const beeldDagen = pakketten === null ? null : Math.floor((nu - pakketten) / 86400000);
  if (beeldDagen === null) let_op.push('Hoe oud OpenSSL en PostgreSQL in het back-upimage zijn, is niet bekend.');
  else if (beeldDagen > BEELD_MAX_DAGEN) let_op.push(`Het back-upimage is ${beeldDagen} dagen oud en mist de beveiligingsupdates van daarna; breng een nieuwe release uit (deploy/HERSTELKIT.md).`);
  const proef = proefPad ? laatsteProef(proefPad, nu) : null;
  if (!proef) let_op.push('Er is nog geen herstelproef op de eigen gegevens gedaan (npm run live:herstelproef).');
  else if (proef.dagen > PROEF_MAX_DAGEN) let_op.push(`De laatste herstelproef op de eigen gegevens is ${proef.dagen} dagen oud; doe er elk kwartaal een (npm run live:herstelproef).`);
  if (proef && !proef.kit) let_op.push('Met de herstelkit is nog nooit geoefend; of een herstel zonder deze server lukt, heeft dus nog niemand gezien (deploy/HERSTELKIT.md).');
  return let_op.length
    ? onbekend(laatste + ' ' + let_op.join(' '))
    : { status: 'ok', detail: `${laatste} Hybride versleuteld en ondertekend, en de sleutelset dekt de sleutels van nu. Laatste herstelproef: ${proef.dagen} dagen geleden, in ${proef.seconden} seconden terug.` };
}

module.exports = { oordeel, laatsteProef, KOP };
