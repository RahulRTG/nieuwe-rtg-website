/* De configuratiekeuring, OPSLAGDEEL: draait deze productiestand op een opslag
   met een rij-voor-rij grootboek?

   Afgesplitst uit ./productie.js zoals ./productie-geld.js dat is: dat bestand
   zegt in zijn eigen kop dat het bij elke doorlichting groeit, en het stond op
   10,2 kB toen deze keuring erbij kwam.

   WAT HIER STOND EN WAAROM HET NIET DEUGDE. Er stond een waarschuwing:
   "DATABASE_URL niet gezet: de gedeelde data draait op een lokaal bestand."
   Twee dingen klopten daar niet aan.

   Ten eerste de VOORWAARDE. Die luidde `!DATABASE_URL && RTG_STORE !== 'sqlite'`,
   maar de opslag kiest json alleen als er OOK een db.json ligt; is die er niet,
   dan wordt het sqlite en is er wel degelijk een grootboek. De waarschuwing wees
   dus een verse installatie ten onrechte aan en liet een bestaande installatie
   met een achtergebleven db.json juist lopen. Nu wordt de stand bepaald met
   dezelfde functie waarmee de opslag hem bepaalt (../db/keuze.js), zodat er maar
   een regel is en de keuring niet iets kan beweren wat de opslag anders invult.

   Ten tweede het GEWICHT. Zonder rij-voor-rij grootboek is er maar een vangnet
   voor een collectie die haar grens raakt: db/tx/index.js schrijft de staart
   naar archief/ en kapt pas als dat gelukt is. Dat is beter dan verlies, maar er
   is geen index, geen paginering, en herstel is handwerk met een jsonl-bestand.
   Voor betalingen en boekingen is dat te mager, dus dit blokkeert de start. Een
   waarschuwing die je kunt negeren beschermt niemand -- dat is de regel bovenaan
   ./productie.js, en hij geldt hier net zo goed.

   Dat het zelden voorkomt is geen reden om het te laten lopen: het treft juist
   de installatie die ooit met een db.json is begonnen en waar DATABASE_URL later
   wegvalt. Dat gebeurt stil. */
'use strict';

const fs = require('fs');
const path = require('path');
const keuze = require('../db/keuze');
const pgTransport = require('../pgwire/transport');

/* Ligt er een db.json? Dat bepaalt mee welke stand de opslag kiest, en het is
   het enige wat deze keuring van de schijf hoeft te weten. Faalt de vraag, dan
   gaan we uit van NIET aanwezig: dan valt de keuze op sqlite, en dat is de
   veilige kant om te missen -- hooguit keuren we een stand goed die we niet
   hoefden te keuren, nooit andersom. */
function bestaatDbJson(env) {
  try {
    const map = (env && env.RTG_DATA_DIR) || process.env.RTG_DATA_DIR || path.join(__dirname, '..', 'data');
    return fs.existsSync(path.join(map, 'db.json'));
  } catch (e) { return false; }
}

/* Welke stand zet een tweede schrijver op dezelfde opslag? null als er een is.
   Een GEZETTE RTG_DOMAINS betekent een opgesplitst proces: zonder de variabele
   bedient een proces alle domeinen (../opzet/routes.js), en wie hem zet doet dat
   om de rest door een ander proces te laten doen. Ook de volledige lijst
   uitschrijven telt hier mee -- een kopie van die lijst zou bij het eerste
   nieuwe domein uiteenlopen, en een strengere keuring met een heldere uitweg
   (haal de variabele weg) is beter dan een dubbele waarheid. */
function meerdereSchrijvers(env) {
  // spreiding gaat alleen aan met de vlag EN een bus (../trio-spreiding.js); dezelfde voorwaarde hier
  if (env.RTG_SPREIDING === '1' && env.REDIS_URL) return 'RTG_SPREIDING=1';
  if (env.RTG_DOMAINS !== undefined && String(env.RTG_DOMAINS).trim() !== '') return 'RTG_DOMAINS=' + env.RTG_DOMAINS;
  return null;
}

function keurOpslag(env, fouten, waarschuwingen) {
  const store = keuze.kiesStore(env, bestaatDbJson(env));
  const databaseUrl = env.DATABASE_URL || env.PG_URL;
  /* RTG_STORE wint bewust van DATABASE_URL in de runtimekeuze. Daardoor kon
     een omgeving er voor de go-live-keuring uitzien als PostgreSQL, terwijl
     het proces door `RTG_STORE=sqlite` toch een lokaal bestand gebruikte. Een
     ingestelde maar genegeerde productiedatabase is nooit een geldige stand:
     laat de beheerder de override verwijderen in plaats van het verschil stil
     te accepteren. */
  if ((env.DATABASE_URL || env.PG_URL) && store !== 'postgres') {
    fouten.push('RTG_STORE=' + store + ' overschrijft de ingestelde PostgreSQL-verbinding. ' +
      'De keuring mag PostgreSQL niet bewijzen terwijl de runtime een andere opslag gebruikt; verwijder RTG_STORE of zet hem op postgres.');
  }
  /* Dezelfde transportuitspraak die de driver bij het openen nogmaals
     afdwingt. Een externe database zonder verify-full is geen veilige
     productiedatabase; `require` zonder hostnaamcontrole evenmin. */
  if (databaseUrl) {
    const transport = pgTransport.keurProductieUrl(databaseUrl, env);
    fouten.push(...transport.fouten);
    const los = ((transport.info && transport.info.inlog) || []).filter(m => m !== 'scram-sha-256');
    if (los.length) waarschuwingen.push('DATABASE_URL: require_auth laat ' + los.join(', ') + ' toe. Dan bewijst de database niet dat hij het wachtwoord kent; ' +
      'haal het weg zodra de rol een SCRAM-wachtwoord heeft.');
  }
  if (!keuze.heeftGrootboek(env, store)) {
    fouten.push('De opslagstand "' + store + '" heeft geen transactie-grootboek: betalingen en boekingen ' +
      'buiten de grens belanden dan in archief/ in plaats van in een geindexeerd grootboek. ' +
      'Zet DATABASE_URL (PostgreSQL) of RTG_STORE=sqlite' +
      (env.TX_LEDGER_SQLITE === '0' ? ' en haal TX_LEDGER_SQLITE=0 weg' : '') + '.');
  }
  /* EEN BAK, MAAR OOK EEN SCHRIJVER (RTG-V1-RELEASE C6). De samenvoeging tussen
     processen (../db/merge.js) laat bij twee wijzigingen van hetzelfde veld de
     laatste schrijver winnen: een saldo-update van het ene proces verdwijnt dan
     stil onder die van het andere. Met een schrijvend proces gebeurt dat niet;
     met twee wel. Twee standen maken er twee: spreiding (volgers die schrijven,
     ../trio-spreiding.js) en een opgesplitst RTG_DOMAINS (../poort.js zegt
     zelf dat er dan precies een proces hoort te schrijven). PostgreSQL heeft
     voor een verzoek een conflictvaste merge (../pg/verzoekmerge.js). */
  if (store === 'sqlite' && meerdereSchrijvers(env))
    fouten.push('Meerdere schrijvende processen op SQLite (' + meerdereSchrijvers(env) + '): de samenvoeging tussen processen laat bij een ' +
      'gelijktijdige wijziging de laatste schrijver winnen, en dan verdwijnt een update stil. Zet DATABASE_URL (PostgreSQL) of draai een schrijvend proces.');
  /* Sqlite mag, maar deelt niet tussen instances. Dat is een aanbeveling en geen
     blokkade: een enkele bak met sqlite is een geldige productiestand. */
  if (!env.DATABASE_URL && store === 'sqlite')
    waarschuwingen.push('DATABASE_URL niet gezet: de gedeelde data draait op een lokaal SQLite-bestand. Voor meerdere instances wordt PostgreSQL aangeraden.');
  /* De tweede kopie (../opzet/backup.js) gaat bestand voor bestand naar een schijf
     buiten deze machine, zonder envelop eromheen, en niets ruimt haar op. Dat mag, op
     een schijf die zelf versleuteld is, maar niet zonder dat iemand het weet. */
  if (env.RTG_BACKUP_DIR)
    waarschuwingen.push('RTG_BACKUP_DIR: de dagelijkse kopie op die schijf heeft geen envelop en wordt nooit opgeruimd. Wat niet door de ' +
      'kluis gaat, zoals codenamen en wachtwoordhashes, is daar leesbaar voor wie de schijf heeft. Gebruik voor een kopie buiten de deur de ' +
      'back-upcontainer met de hybride envelop, die de hele set verzegelt; zie "Backup en herstel" in PRODUCTION.md. Houdt u deze kopie ' +
      'aan, zet dan schijfversleuteling aan.');
  return store;
}

module.exports = { keurOpslag, bestaatDbJson, meerdereSchrijvers };
