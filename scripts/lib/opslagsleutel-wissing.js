/* HERSLEUTELEN, DEEL "WISSING": welke identiteitsbestanden op hun wissing wachten.

   Een besloten wissing staat in het dossier van het account, met de sha-256 van de
   opgeslagen bytes (server/verificatie-wiswerk.js). Een bestand dat daarin staat mag
   niet opnieuw verzegeld worden: de opruimer herkent het dan niet meer en laat het
   voor altijd staan. Is het dossier niet te lezen, dan weten we het niet, en dan
   blijft alles van dat account liggen.

   Alleen lezen, en zonder accounts.init(): die migreert en maakt sleutels aan. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR } = require('../../server/db/opslag');

/* `kant` is de database met de tabel users. Geeft een vraag terug: moet dit bestand
   blijven zoals het is? */
async function wachtOpWissing(kant) {
  let namen;
  try { namen = fs.readdirSync(path.join(DATA_DIR, 'uploads')); } catch (e) { if (e.code === 'ENOENT') return () => false; throw e; }
  if (!namen.length || !await kant.heeft('users')) return () => false;
  const S = require('../../server/accounts/state'), gebonden = require('../../server/accounts/gebonden');
  const sleutel = path.join(DATA_DIR, 'vault.key');
  if (!process.env.RTG_VAULT_KEY && !fs.existsSync(sleutel)) return () => true;
  S.VAULT = require('../../server/lib/sleutelbestand').uitOmgevingOfBestand(sleutel, 'RTG_VAULT_KEY');
  S.RING = require('../../server/accounts/ringbestand').lees(path.join(DATA_DIR, 'vault.ring'), S.VAULT);

  const van = naam => /^\d*/.exec(naam)[0], gepland = new Set(), onleesbaar = new Set();
  for (const id of new Set(namen.map(van).filter(Boolean))) {
    const [rij] = await kant.lees('SELECT id, member_state FROM users WHERE id=$1 AND member_state IS NOT NULL', [Number(id)]);
    if (!rij) continue;
    try { for (const b of JSON.parse(gebonden.lees('member_state', rij)).verificatieWiswerk?.bestanden || []) gepland.add(b.naam); }
    catch (e) { onleesbaar.add(id); }
  }
  return naam => gepland.has(naam) || onleesbaar.has(van(naam));
}

module.exports = { wachtOpWissing };
