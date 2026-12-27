#!/usr/bin/env node
/* RTG_SECRET_KEY VERVANGEN: zien wat eraan hangt, en het na de wissel afronden.

   Draai (in dezelfde omgeving als de app: dezelfde sleutels, datamap en database):
     npm run sessiesleutel                   stand opnemen (verandert geen gegevens)
     npm run sessiesleutel -- --afronden     na de wissel, met de app stil

   Voor deze sleutel is er geen ring: wat ermee ondertekend is, geldt na de wissel niet
   meer. Voor lid-tokens is dat de bedoeling, elk lid logt opnieuw in. Vier dingen gaan
   niet vanzelf goed:

   1. SESSIES van kantoor, zaken en gasten zijn een record in de opslag en geen
      ondertekend token. Ze lopen na de wissel door, ook die van een indringer.
      --afronden sluit ze allemaal.
   2. HET BOEK MET AANVRAAGONTVANGSTEN hoort bij de oude sleutel. Zolang dat zo is staan
      nieuwe aanvragen en het wissen van een account dicht. --afronden legt een leeg boek
      neer. Kwijt is dan de herhaalbeveiliging van voor de wissel: wie een oud verzoek
      nog eens verstuurt, doet een tweede aanvraag.
   3. HET STILLE CODEWOORD wordt niet meer herkend. De app vraagt een lid om een nieuw;
      --afronden zorgt dat zij dat ook doet bij een zin die nog geen merk draagt.
   4. UITGEGEVEN CODES (cadeaukaarten, instapkaarten, toegangscodes) gaan niet meer open
      zonder de sleutel van hun zegel. Dat is alleen VOOR de wissel te regelen, met een
      eigen sleutel in RTG_BEARER_RING en scripts/bearercode-herseal.js. De stappen
      staan in DATALEK.md.

   --afronden mag vaker: het tweede boek past al en blijft dan staan. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2).filter(a => a !== '--');
const afronden = args.includes('--afronden');
class Stop extends Error {}
const zeg = (t = '') => console.log(t && '  ' + t);
let opslag;   // geladen als de sleutels er zijn en de plek klopt

/* Een opslag die er niet is wordt bij het laden gezaaid, en een verkeerde datamap moet
   zich melden in plaats van een verse installatie te worden. */
async function gevuld() {
  const { DATA_DIR, DB_FILE, DATABASE_URL, STORE } = require('../server/db/opslag');
  if (STORE === 'json') return fs.existsSync(DB_FILE);
  if (STORE === 'geheugen') return fs.existsSync(require('../server/db/geheugen').GDIR);
  const { sqliteKant, pgKant } = require('./lib/opslagsleutel-rijen'), bestand = path.join(DATA_DIR, 'store.db');
  if (STORE === 'sqlite' && !fs.existsSync(bestand)) return false;
  const kant = STORE === 'postgres' ? pgKant(DATABASE_URL) : sqliteKant(bestand);
  try { return await kant.heeft('kv') && (await kant.lees('SELECT 1 AS n FROM kv LIMIT 1')).length > 0; }
  finally { await kant.sluit(); }
}

/* De sleutel van de app, nooit een verse: daar past niets bij, en --afronden zou een
   goed boek weggooien. */
function laadSleutel(DATA_DIR) {
  const bestand = path.join(DATA_DIR, 'secret.key');
  if (!process.env.RTG_SECRET_KEY && !fs.existsSync(bestand))
    throw new Stop('RTG_SECRET_KEY staat niet in deze omgeving en er is geen secret.key in ' + DATA_DIR + '. Draai dit met dezelfde omgeving als de app.');
  require('../server/accounts/state').SECRET = require('../server/lib/sleutelbestand').uitOmgevingOfBestand(bestand, 'RTG_SECRET_KEY');
  return require('../server/accounts/kluis');
}

const veilig = data => require('../server/kern/veiligheid/opslag')({ db: { data } });
const zonderMerk = zinnen => Object.values(zinnen).filter(c => c && c.merk == null);

/* De codes die nu nog zouden gelden, per kid. */
function codes(data) {
  const { records } = require('../server/kern/bearercode-migratie'), per = new Map();
  for (const waarde of Object.values(data)) for (const [t] of records(waarde))
    if (t.contractkid && !t.ingetrokken_at && Date.parse(t.expires_at) > Date.now()) per.set(t.contractkid, (per.get(t.contractkid) || 0) + 1);
  return per;
}

/* Wat er is en wat een andere sleutel ermee doet. Uitgang 1 is voor wat nu voor iedereen
   dichtstaat; een vervallen codewoord is aan het lid en een code verloopt vanzelf. */
function stand(kluis) {
  const data = opslag.db.data, dicht = [];
  const { zegelVan, geldigBoek } = require('../server/kern/aanmeldingen/bedoeling');
  const { vervallen } = require('../server/kern/veiligheid/codewoord').keurmerk(kluis);
  const ringen = require('../server/kern/bearercode-sleutelring');

  zeg('Sessies van kantoor, zaken en gasten: ' + Object.keys(data.sessions || {}).length + '. Een andere sleutel sluit ze niet, --afronden wel.');

  const boek = data.aanmeldingOntvangsten, past = !!boek && !!geldigBoek(boek, zegelVan(kluis));
  zeg('Boek met aanvraagontvangsten: ' + (!boek ? 'er is er geen.' : past ? 'hoort bij deze sleutel.' : 'HOORT BIJ EEN ANDERE SLEUTEL.'));
  if (boek && !past) dicht.push('Nieuwe aanvragen en het wissen van een account. Zet de app stil en draai: npm run sessiesleutel -- --afronden');

  const zinnen = veilig(data).kijk('codewoord'), stil = Object.values(zinnen).filter(c => c && vervallen(c)).length;
  zeg('Stille codewoorden: ' + Object.keys(zinnen).length + ', waarvan ' + stil + ' vervallen en ' + zonderMerk(zinnen).length + ' zonder merk (van voor deze versie).' +
    (stil ? ' Vraag die leden een nieuw in te stellen: tot dan slaat hun zin geen alarm.' : ''));

  const ring = ringen.ring(), eigen = ringen.uitGeheim(require('../server/accounts/state').SECRET).kid;
  if (!ring || ring.fout) dicht.push('Alle uitgegeven codes: ' + (ring && ring.fout) + '.');
  const per = [...codes(data)], tel = welke => per.filter(([kid]) => welke(kid)).reduce((n, [, a]) => n + a, 0);
  const los = ring && !ring.fout ? tel(kid => !ring.sleutels.has(kid)) : 0;
  zeg('Uitgegeven codes die nog gelden: ' + tel(() => true) + ', waarvan ' + tel(kid => kid === eigen) + ' met een zegel uit deze sleutel. Die gaan na een andere sleutel niet meer open; in DATALEK.md staat hoe ze eerst een eigen sleutel krijgen.');
  if (los) zeg('LET OP: ' + los + ' code(s) gaan nu niet open. De sleutel van hun zegel staat niet in RTG_BEARER_RING.');

  zeg();
  if (dicht.length) { zeg('STAAT NU DICHT:'); for (const d of dicht) zeg('- ' + d); } else zeg('Niets staat dicht door een andere sleutel.');
  return dicht.length ? 1 : 0;
}

async function rondAf(kluis) {
  const { zegelVan, geldigBoek, leegBoek } = require('../server/kern/aanmeldingen/bedoeling'), z = zegelVan(kluis);
  const bewerk = (naam, werk) => require('./lib/bewerk-vast')(opslag, naam, werk);
  const wis = (o, mag = () => true) => { const weg = Object.keys(o).filter(mag); for (const k of weg) delete o[k]; return weg.length; };

  // Het boek als laatste: zolang dat niet past, doet een volgende ronde alles nog eens.
  const boek = opslag.db.data.aanmeldingOntvangsten, past = !!boek && !!geldigBoek(boek, z), sids = new Set();
  if (past) zeg('Het boek met aanvraagontvangsten past al bij deze sleutel. Is RTG_SECRET_KEY wel vervangen? Alleen de sessies worden gesloten.');
  else zeg(await bewerk('veilig', v => {
    const oud = zonderMerk(veilig({ veilig: v }).kijk('codewoord'));
    for (const c of oud) c.merk = 'oud';
    return oud.length;
  }) + ' codewoord(en) zonder merk vervallen verklaard.');

  zeg(await bewerk('sessions', s => { for (const x of Object.values(s)) sids.add(x && x.sid); return wis(s); }) + ' sessie(s) van kantoor, zaken en gasten gesloten.');
  // Het scherm waarop een lid zijn sessies ziet. Na de wissel bestaat er geen enkele meer.
  await bewerk('sessiecontext', c => wis(c, sid => !past || sids.has(sid)));
  if (!past) {
    await bewerk('aanmeldingOntvangsten', b => { wis(b); Object.assign(b, leegBoek(z)); });
    zeg('Een leeg boek met aanvraagontvangsten hoort nu bij deze sleutel.');
  }
  zeg();
}

(async () => {
  if (args.some(a => a !== '--afronden')) throw new Stop('Onbekende optie: ' + args.join(' ') + '. Alleen --afronden bestaat; zonder optie wordt de stand opgenomen.');
  /* In de container staan de sleutels in een gemount bestand; dat moet gelezen zijn
     voordat de opslag en de kluis hun sleutels pakken. */
  if (process.env.RTG_ENV_FILE) require('./docker/start').bouwOmgeving(process.env);
  const { DATA_DIR, STORE } = require('../server/db/opslag');
  const vreemd = require('./lib/datamap-eigenaar')(DATA_DIR);
  if (vreemd) throw new Stop(vreemd);
  const kluis = laadSleutel(DATA_DIR);
  if (!await gevuld()) throw new Stop('Er staat geen opslag (' + STORE + ') op deze plek: datamap ' + DATA_DIR + '. Draai dit met dezelfde omgeving als de app.');
  opslag = require('../server/db');
  opslag.db.writable = afronden;
  let code = 0;
  const werk = async () => {
    console.log('\nSessiesleutel: RTG_SECRET_KEY | datamap ' + DATA_DIR + ' | ' + STORE + '\n');
    if (afronden) await rondAf(kluis);
    code = stand(kluis);
    console.log('');
  };
  opslag.load();
  if (STORE === 'postgres') await opslag.startPostgres(werk); else await werk();
  return code;
})().then(code => process.exit(code), e => {
  console.error('\n  ' + (e instanceof Stop ? '' : 'GESTOPT: ') + e.message + '\n');
  process.exit(e instanceof Stop ? 64 : 1);
});
