/* Métier (deelmodule): de naam vrijgeven, en hem weer intrekken.

   Dit is het hart van het ontwerp, dus de regels staan hier expliciet:

   1. DE NAAM WORDT NOOIT GEKOPIEERD. In db.data staat alleen een TOESTEMMING:
      "lid X heeft zaak Y toegang tot zijn naam gegeven, op deze datum". De naam
      zelf blijft in de gescheiden kluis (accounts.js) en wordt pas op het moment
      van kijken opgehaald. Trekt het lid de toestemming in, dan is er niets meer
      te lezen -- er ligt namelijk nergens een kopie.
   2. PER WERKGEVER, NIET AAN DE WERELD. Een toestemming staat op een zaak-code.
      Andere werkgevers zien niets, ook niet als ze dezelfde vacature hebben.
   3. ELKE INZAGE WORDT GELOGD, EN HET LID ZIET DAT LOG. Niet alleen het kantoor:
      juist de persoon zelf. Wie keek, wanneer, en of hij toen nog mocht.
   4. INTREKKEN KAN ALTIJD, ZONDER REDEN. DE COMMIT IS DE TOEGANGSGRENS.

   Wat RTG WEL bevestigt zonder dat je naam eraan hangt, staat in index.js: een
   dienstverband dat via de sleutelbos met een PIN is aangetoond. Dat is de
   omkering waar het hier om gaat -- de bevestiging is hard, de naam blijft jouw
   keuze. Op de gewone netwerken is het precies andersom. */
const { idVanKey } = require('../../lib/lidsleutel');
const { randomUUID } = require('node:crypto');
const { contextGeldig } = require('../consent');

module.exports = ({ db, bewerkCollectie, accounts, codenaamVan, keyVanCodenaam, findSupplier, notifySupplier, notify,
  inzagelog = require('../../inzagelog') }) => {
  const LOG_MAX = 200;
  const nu = () => new Date().toISOString();
  const opslag = require('./opslag')({ db }); // de deur naar db.data.metier
  const metier = () => opslag.wortel(['naamvrij', 'inzagelog']);
  const codeVan = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);

  // De cache dient alleen het overzicht. Elke beslissing leest onder het databaseslot.
  const transactie = werk => {
    if (typeof bewerkCollectie !== 'function') throw Error('De naamtoestemmingsopslag is niet aangesloten.');
    return bewerkCollectie({ metier: 'kaart' }, waarden => werk(
      require('./opslag')({ db: { data: waarden } }).wortel(['naamvrij', 'inzagelog'])
    ), { duurzaam: true });
  };
  const doelMag = (m, key, code, toestemming) => require('../identiteit/doelpoort').maakDoelpoort({ metier: {
    toegestaan: (k, c) => k === key && !!c.toestemming && !c.toestemming.ingetrokken &&
      c.toestemming.code === c.code && (m.naamvrij[k] || []).includes(c.toestemming)
  } }).mag(key, 'werkgever-naam', 'naam', { code, toestemming }).mag === true;
  const bevoegd = context => !!context && contextGeldig(context);
  const geweigerd = () => ({ status: 403, error: 'Deze naamopvraging is niet meer toegestaan. Vraag opnieuw inzage.' });

  /* Vrijgeven aan een zaak. Bewust een handeling met een reden erbij: het lid
     schrijft zelf waarom ("sollicitatie sommelier"), zodat het later in zijn
     eigen overzicht te herkennen is. */
  async function geefVrij(mijnKey, code, waarvoor) {
    const c = codeVan(code);
    if (!c) return { error: 'Welke zaak?' };
    if (findSupplier && !findSupplier(c)) return { error: 'Deze zaak kennen we niet.' };
    const uit = await transactie(m => {
      const lijst = m.naamvrij[mijnKey] = Array.isArray(m.naamvrij[mijnKey]) ? m.naamvrij[mijnKey] : [];
      const bestaand = lijst.find(g => g.code === c && !g.ingetrokken);
      if (bestaand) return { ok: true, al: true, toestemming: publiekeToestemming(bestaand) };
      const g = { id: randomUUID(), code: c, waarvoor: String(waarvoor || '').slice(0, 120).trim(), at: nu(), ingetrokken: null };
      lijst.unshift(g);
      if (lijst.length > 50) lijst.length = 50;
      return { ok: true, toestemming: publiekeToestemming(g) };
    });
    try {
      // een object en geen tekst (een tekst werd letter voor letter een melding), en werving: de manager
      if (!uit.al && notifySupplier) notifySupplier(c, { icon: 'werk', title: 'Inzage voor een sollicitatie',
        body: 'Een lid gaf u inzage in zijn naam voor een sollicitatie.', beperkt: 'werving' });
    } catch (e) {}
    return uit;
  }

  function trekIn(mijnKey, code) {
    return transactie(m => {
      const c = codeVan(code);
      const lijst = m.naamvrij[mijnKey] || [];
      const g = lijst.find(x => x.code === c && !x.ingetrokken);
      if (!g) return { error: 'Deze zaak heeft geen inzage.' };
      g.ingetrokken = nu();
      return { ok: true, toestemming: publiekeToestemming(g) };
    });
  }

  const publiekeToestemming = (g) => {
    const s = findSupplier ? findSupplier(g.code) : null;
    return { code: g.code, zaak: (s && s.name) || g.code, waarvoor: g.waarvoor || null,
      at: g.at, ingetrokken: g.ingetrokken || null, actief: !g.ingetrokken };
  };

  // Wat ik zelf heb weggegeven, met wanneer en aan wie. Het spiegelbeeld van de
  // knop: geen toestemming zonder overzicht.
  function mijnToestemmingen(mijnKey) {
    const m = metier();
    return {
      ok: true,
      toestemmingen: (m.naamvrij[mijnKey] || []).map(publiekeToestemming),
      inzage: (m.inzagelog[mijnKey] || []).slice(0, 50)
    };
  }

  const magKijken = (mijnKey, code) => {
    const m = metier();
    return (m.naamvrij[mijnKey] || []).some(g => g.code === codeVan(code) && !g.ingetrokken);
  };

  /* Ook een geweigerde vraag naar iemands naam komt in zijn lijst, en blijft daar staan. */
  function logInzage(m, mijnKey, code, gelukt) {
    const s = findSupplier ? findSupplier(code) : null;
    const lijst = m.inzagelog[mijnKey] = Array.isArray(m.inzagelog[mijnKey]) ? m.inzagelog[mijnKey] : [];
    lijst.unshift({ zaak: (s && s.name) || code, code, at: nu(), gelukt: !!gelukt });
    if (lijst.length > LOG_MAX) lijst.length = LOG_MAX;
  }

  /* De werkgeverskant: een zaak vraagt de naam achter een codenaam. Lukt alleen
     met een geldige toestemming, en het lid krijgt er een seintje van -- inzage
     is een gebeurtenis, niet een stille lookup. De naam komt live uit de kluis;
     hier blijft niets achter. */
  async function naamVoorZaak(code, codenaam, context) {
    const authority = context?.authority;
    const actueel = () => context?.authority === authority && bevoegd(context);
    if (!actueel()) return geweigerd();
    const c = codeVan(code);
    const tref = keyVanCodenaam ? await keyVanCodenaam(String(codenaam || '').trim()) : null;
    if (!tref || !tref.key) return { status: 404, error: 'Geen lid met deze codenaam.' };
    const eerste = await transactie(m => {
      const g = (m.naamvrij[tref.key] || []).find(g => g.code === c && !g.ingetrokken);
      if (!actueel() || !doelMag(m, tref.key, c, g)) {
        logInzage(m, tref.key, c, false);
        return { fout: geweigerd() };
      }
      return { revisie: JSON.stringify(g) };
    });
    if (eerste.fout) return eerste.fout;
    const lidId = idVanKey(tref.key);
    if (lidId == null || !accounts) return { status: 404, error: 'Bij deze codenaam hoort geen accountdossier.' };
    /* OOK IN HET CENTRALE JOURNAAL, EN DAAR VAST. De regel hierboven in het
       eigen Métier-log is wat het lid in Métier leest; maar een werkgever die
       een echte naam uit de kluis haalt is een inzage zoals elke andere, en
       stond daardoor niet in het journaal dat /api/privacy/inzage toont
       (ARBEID.md par. 4 punt 6). Zelfde regel als de ledenbalie: geen
       aantoonbaar spoor, geen naam. */
    const spoor = inzagelog && typeof inzagelog.noteerVast === 'function'
      ? await inzagelog.noteerVast({ door: { naam: 'werkgever ' + c }, over: { id: lidId, codenaam: tref.codename || null },
        waarom: 'naam vrijgegeven door het lid (Métier)', bron: 'metier/naam:' + c })
      : { ok: false, status: 503, error: 'Het inzagejournaal is niet aangesloten. Zonder spoor geen naam.' };
    if (!spoor || !spoor.ok) return { status: (spoor && spoor.status) || 503, error: (spoor && spoor.error) || 'Zonder spoor geen naam.' };
    // De laatste controle, kluislezing en lokale audit delen het slot met intrekking.
    // Een intrekking die eerst commit, blokkeert deze inzage. Een al gecommitteerde
    // inzage kan niet achteraf worden teruggenomen. Een nieuwe verlening heeft een nieuw id.
    const uit = await transactie(m => {
      const g = (m.naamvrij[tref.key] || []).find(g => g.code === c && !g.ingetrokken);
      if (!actueel() || JSON.stringify(g) !== eerste.revisie || !doelMag(m, tref.key, c, g)) {
        logInzage(m, tref.key, c, false);
        return geweigerd();
      }
      const u = accounts.getUserById(lidId);
      if (!u) return { status: 404, error: 'Dit account bestaat niet meer.' };
      const naam = accounts.realNameOf(u);
      logInzage(m, tref.key, c, true);
      return { status: 200, ok: true, codenaam: tref.codename || codenaamVan(tref.key), naam };
    });
    if (uit.ok) try { if (notify) notify(tref.key, { scope: 'identiteit', title: 'Métier', body: 'Een werkgever bekeek je naam in Métier.' }); } catch (e) {}
    return uit;
  }

  return { geefVrij, trekIn, mijnToestemmingen, magKijken, naamVoorZaak, publiekeToestemming };
};
