/* Kern-module "gids": de ledengids (sleutel -> codenaam + pas), de enige
   plek waar leden elkaar op codenaam vinden zonder dat er ooit een echte
   naam over de lijn gaat. Met Postgres staan de leden als geindexeerde
   rijen buiten het geheugen (ledenGids* uit db.js); zonder Postgres draait
   alles op db.data.memberDir zoals voorheen. De lezers merken het verschil
   niet: gidsHaal/gidsZoekCodenaam/keyVanCodenaam blijven hetzelfde. */

const { eigenVeld } = require('./util');
module.exports = ({ db, save, accounts, liveCodename, ledenGidsActief, ledenGidsHaal, ledenGidsHaalWacht, ledenGidsZet, ledenGidsWeg, ledenGidsExact, ledenGidsZoek, ledenGidsAantal }) => {
  // de demo-persona's die bij het opstarten in de gids komen; geen echte leden
  const GIDS_SEED_TIERS = ['rtg', 'lifestyle', 'business'];

  /* Wordt bijgehouden zodra een lid iets doet: echte accounts (ook de gratis
     laag) staan in de codenaam-gids; alleen een anonieme demo-gast zonder
     account niet. */
  let aanwezigheid = null; // lui geladen en daarna onthouden: zie de toelichting in opzet/handeling.js
  function dirTouch(sess) {
    if (!sess) return;
    if (sess.tier === 'guest' && !sess.account) return;
    const cn = liveCodename(sess);
    /* De dag van het laatste bezoek (kern/aanwezigheid.js) op hetzelfde keelgat,
       zodat "aanwezig" en "in de gids" niet op twee deuren iets anders betekenen. */
    (aanwezigheid || (aanwezigheid = require('./aanwezigheid'))).raak(cn);
    // Met Postgres gaat het lid naar de geindexeerde ledengids (member_dir) en
    // NIET naar db.data.memberDir: zo groeit de gids buiten het geheugen en
    // staan er bij miljoenen leden geen miljoenen rijen in het proces.
    if (ledenGidsActief()) {
      const cur = ledenGidsHaal(sess.key);
      if (!cur || cur.codename !== cn || cur.tier !== sess.tier) ledenGidsZet(sess.key, cn, sess.tier).catch(() => {});
      return;
    }
    if (!db.data.memberDir) return;
    const cur = db.data.memberDir[sess.key];
    if (!cur || cur.codename !== cn || cur.tier !== sess.tier) {
      db.data.memberDir[sess.key] = { codename: cn, tier: sess.tier };
      try {
        if (save.sleutels) save.sleutels(['memberDir']); else save();
      } catch (e) {
        // Een mislukte write mag dezelfde login niet als al opgeslagen lezen.
        if (cur) db.data.memberDir[sess.key] = cur;
        else delete db.data.memberDir[sess.key];
        throw e;
      }
      if (!cur && ledenAantalCache != null) ledenAantalCache++;
    }
  }

  /* Goedkoop ledental voor de kantoor-totalen. Object.keys(memberDir).length
     is O(N) en materialiseert alle sleutels: bij miljoenen leden seconden per
     kantoorverzoek. We cachen het aantal, hogen het op bij een nieuw lid (zie
     dirTouch) en verversen alleen bij een externe datawijziging. */
  let ledenAantalCache = null;
  function ledenAantalVerversen() { ledenAantalCache = null; }
  function ledenAantal() {
    // Met Postgres komt het ledental uit de geindexeerde gids (O(1), telt ook
    // de leden buiten het geheugen). Zonder: de onderhouden lokale teller,
    // met de seed-persona's eraf.
    if (ledenGidsActief()) return ledenGidsAantal();
    if (ledenAantalCache == null) {
      const dir = db.data.memberDir || {};
      ledenAantalCache = Object.keys(dir).length - GIDS_SEED_TIERS.filter(k => dir[k]).length;
    }
    return ledenAantalCache;
  }

  /* KOUD IS GEEN ONBEKEND. Na een herstart staat nog geen enkel lid in de cache van
     de gids; de eerste synchrone lezing geeft dan null en laadt de rij pas op de
     achtergrond. De lezers zetten daar de interne sleutel neer, op het scherm van
     een ander. Het account zelf weet de codenaam meteen. */
  function uitAccount(key) {
    const m = /^user-(\d+)$/.exec(String(key || ''));
    const u = m && accounts && accounts.getUserById(Number(m[1]));
    return u ? { codename: u.codename, tier: u.tier } : null;
  }

  // Eenpuntstoegang tot de gids: met Postgres uit de geindexeerde tabel
  // (cache + backfill), zonder Postgres uit db.data.memberDir.
  function gidsHaal(key) {
    if (ledenGidsActief()) return ledenGidsHaal(key) || uitAccount(key);
    return eigenVeld(db.data.memberDir, key) || null;
  }
  /* Wachtend opzoeken: voor plekken waar "niet gevonden" een besluit draagt
     (weigering, 404). De synchrone gidsHaal geeft in Postgres-stand bij een
     koude cache null terwijl het lid gewoon bestaat; deze variant vraagt het
     dan echt na. Zonder Postgres identiek aan gidsHaal. */
  async function gidsHaalWacht(key) {
    if (ledenGidsActief()) return (await ledenGidsHaalWacht(key)) || null;
    return eigenVeld(db.data.memberDir, key) || null;
  }
  // Zoeken op (deel van) een codenaam. Met Postgres geindexeerd; anders een
  // scan over het geheugen. exact=true eist een exacte codenaam.
  async function gidsZoekCodenaam(q, exact) {
    const ql = String(q || '').trim().toLowerCase();
    if (!ql) return [];
    if (ledenGidsActief()) {
      // Exact opzoeken (het hete pad: p2p-betalen, uitnodigen, bellen) loopt over
      // de btree-index (codename_lower = $1) plus de synchrone omgekeerde cache,
      // niet over de trigram-scan. O(log n) i.p.v. een deelzoek over 100M rijen.
      if (exact) {
        const hit = ledenGidsExact ? await ledenGidsExact(ql) : null;
        return hit ? [{ key: hit.key, codename: hit.codename, tier: hit.tier }] : [];
      }
      // Deelzoeken ("vind een vriend") vraagt minstens 3 tekens: de trigram-index
      // werkt op drietallen, dus onder de drie tekens zou Postgres alle rijen
      // scannen (bij 100M leden seconden per zoekopdracht, en een makkelijke
      // manier om de server te laten zwoegen). Kort/rommelig -> leeg, geen scan.
      if (ql.length < 3) return [];
      return await ledenGidsZoek(ql, 50);
    }
    const out = [];
    for (const [key, m] of Object.entries(db.data.memberDir || {})) {
      const cl = String(m.codename || '').toLowerCase();
      if (cl && (exact ? cl === ql : cl.includes(ql))) out.push({ key, codename: m.codename, tier: m.tier });
    }
    return out;
  }

  /* Een lid opzoeken op codenaam (voor contracten, uitnodigingen): de gids
     koppelt de sleutel aan de codenaam, nooit aan een echte naam. Async: met
     Postgres een geindexeerde opzoeking i.p.v. een scan door het geheugen. */
  async function keyVanCodenaam(codenaam) {
    const c = String(codenaam || '').trim();
    if (!c) return null;
    const treffers = await gidsZoekCodenaam(c, true);
    // Historische dubbele namen mogen nooit willekeurig naar het eerste lid
    // routeren: een uitnodiging of betaling zou dan bij een ander aankomen.
    return treffers.length === 1 ? { key: treffers[0].key, tier: treffers[0].tier, codename: treffers[0].codename } : null;
  }

  /* Een lid uit de gids halen bij het recht op vergetelheid (AVG art. 17).
     De gids is de laatste plek waar de sleutel aan de codenaam vastzit; blijft
     hij staan, dan is een verwijderd lid nog steeds op codenaam te vinden en is
     "verwijderd" een halve waarheid. Dekt allebei de opslagvormen, want anders
     werkt het lokaal wel en op productie (Postgres) niet -- precies het soort
     verschil dat je pas ontdekt als iemand erover klaagt. */
  function gidsWeg(key, naderhand) {
    if (!key) return;
    if (ledenGidsActief()) {
      /* LUID FALEN, niet stil overslaan. Hier stond `if (ledenGidsWeg) ...; return;`
         -- een vangnet dat een ontbrekende bedrading in een lege huls veranderde.
         En dat gebeurde ook: ledenGidsWeg ontbrak in de exportlijst van db/index.js,
         dus de verwijdering deed niets EN de return sloeg het lokale pad ook over.
         Bij een AVG-verwijdering is stil overslaan de slechtste uitkomst die er
         is: de gebruiker krijgt "verwijderd" te horen en staat er nog. */
      if (typeof ledenGidsWeg !== 'function')
        throw new Error('gidsWeg: de ledengids is actief maar ledenGidsWeg is niet bedraad -- een verwijdering zou stil niets doen.');
      /* Na de commit (./vergeten/rest.js): de gids heeft een eigen tabel en gaat niet mee
         terug als de wissing zelf botst. Het lid bestond dan nog en was onvindbaar. */
      naderhand.add({ soort: 'gids', wat: key });
      return;
    }
    if (db.data.memberDir && db.data.memberDir[key]) {
      delete db.data.memberDir[key];
      if (ledenAantalCache != null && ledenAantalCache > 0) ledenAantalCache--;
      save();
    }
  }

  return { GIDS_SEED_TIERS, dirTouch, ledenAantal, ledenAantalVerversen, gidsHaal, gidsHaalWacht, gidsZoekCodenaam, keyVanCodenaam, gidsWeg };
};
