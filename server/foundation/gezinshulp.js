/* RTFoundation (deelmodule): de gezins-helpers: gezinnen en profielen,
   rollen en leeftijdsgroepen, PIN-hash, codenamen, de publieke vormen en de
   sessiehulpen voor gezin/beheerder. Krijgt de gedeelde context een keer
   bij het opstarten vanuit foundation.js. */

module.exports = (ctx) => {
  const { db, save, eigenVeld, crypto,
    encS, decS, teVaak, misluktePoging, goedePoging, ipVan, anthropic,
    router, F, nu, rid, schoon, LETTERS, DEMO, TIPS } = ctx;
/* ---------- het gezin: een account, meerdere profielen. De beheerder maakt
   het gezin aan, voegt profielen toe en stuurt berichten. Iedereen logt in met
   de gezinscode en zijn eigen pincode (./gezinstoegang.js). ---------- */
function G() { const f = F(); if (!f.gezinnen) f.gezinnen = {}; return f.gezinnen; }
// het ADRES van een gezin (zes tekens): opent niets, de gezinscode is ./gezinscode.js
function nieuweGezinscode() {
  let c; do { c = Array.from({ length: 6 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); } while (G()[c]);
  return c;
}
const ROLLEN = ['beheerder', 'ouder', 'kind', 'gezinslid', 'gast'];
  const { GROEPEN, GROEP_INFO, geboorteInfo, groepVanLeeftijd, groepVan, actualiseerGroep, magSolliciteren, groepLeeftijd, isBeschermd, schoonGroep } = require("./gezinsleeftijd")({  });

// een gast (oppas, opa/oma of familielid) helpt mee, maar mag niet bij de
// privezaken van het gezin (geld, mentale steun, dromen, cv, reisaanvraag).
const isGast = p => p && p.rol === 'gast';
// wie 18 is, is geen kind van dit gezin meer (./gezinachttien.js)
const { zelfstandig } = require('../lib/leeftijd');
const isKind = p => !!p && p.rol === 'kind' && !zelfstandig(p);
const KLEUREN = ['#C9A24B', '#5FA56A', '#6AA6C9', '#B4574E', '#B07AC0', '#D08A3E'];
const { hashPin, checkPin, geldigePin } = require('./gezinspin')({ crypto });
function schoonAvatar(v) {
  const s = String(v == null ? '' : v).replace(/[<>]/g, '').trim();
  if (!s) return 'ster';
  // Nieuwe profielen bewaren een stabiele illustratie-id. Oude emoji-profielen
  // blijven geldig, zodat bestaande gezinnen niets verliezen.
  if (/^[a-z0-9-]{1,24}$/i.test(s)) return s.toLowerCase();
  return Array.from(s).slice(0, 2).join('');
}
function schoonKleur(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? v : KLEUREN[0]; }

/* Elk gezinslid krijgt een codenaam, net als een RTG-lid, zodat RTF- en
   RTG-mensen elkaar op codenaam kunnen vinden en toevoegen zonder ooit een
   echte naam of adres te delen. */
const CNAAM_KLEUR = ['Gouden', 'Zilveren', 'Koperen', 'Blauwe', 'Groene', 'Rode', 'Witte', 'Zwarte', 'Paarse', 'Oranje'];
const CNAAM_DIER = ['Vos', 'Havik', 'Lynx', 'Otter', 'Das', 'Reiger', 'Hert', 'Uil', 'Merel', 'Wolf', 'Bever', 'Zwaan', 'Valk', 'Egel'];
function nieuweCodenaam() {
  const k = CNAAM_KLEUR[crypto.randomInt(CNAAM_KLEUR.length)];
  const d = CNAAM_DIER[crypto.randomInt(CNAAM_DIER.length)];
  const s = crypto.randomBytes(2).toString('hex').toUpperCase();
  return k + ' ' + d + ' ' + s;
}
function ensureCodenaam(p) { if (!p.codenaam) p.codenaam = nieuweCodenaam(); return p.codenaam; }
const rtfHandle = (code, pid) => 'rtf:' + String(code).toUpperCase() + ':' + pid;
// alle gezinsleden (geen gasten) voor de gedeelde codenaam-gids
function socialProfielen() {
  const uit = []; let veranderd = false;
  for (const g of Object.values(G())) {
    for (const p of Object.values(g.profielen || {})) {
      if (isGast(p)) continue;
      if (!p.codenaam) { ensureCodenaam(p); veranderd = true; }
      uit.push({ handle: rtfHandle(g.code, p.id), codenaam: p.codenaam, rol: p.rol, kind: isKind(p), beschermd: isBeschermd(p), gezinCode: g.code });
    }
  }
  if (veranderd) save();
  return uit;
}
function profielInfoVanHandle(handle) {
  const m = /^rtf:([A-Z0-9]+):(.+)$/.exec(String(handle || ''));
  if (!m) return null;
  const g = G()[m[1]]; if (!g) return null;
  const p = eigenVeld(g.profielen, m[2]); if (!p || isGast(p)) return null;
  return { handle, codenaam: ensureCodenaam(p), naam: p.naam, avatar: p.avatar, kleur: p.kleur, rol: p.rol, kind: isKind(p), beschermd: isBeschermd(p), gezinCode: g.code };
}
function pubProfiel(p, metGeboortedatum) {
  const geboorte = geboorteInfo(p.geboren);
  const groep = groepVan(p);
  if (!isGast(p)) ensureCodenaam(p);
  return {
    id: p.id, naam: p.naam, rol: p.rol, avatar: p.avatar, kleur: p.kleur, zelfstandig: zelfstandig(p), heeftIngang: !!(p.zelfstandig && p.account),
    heeftPin: !!(p.pin && p.pin.hash), beheerder: p.rol === 'beheerder',
    gast: p.rol === 'gast', beschermd: isBeschermd(p), gekoppeld: !!p.koppel, codenaam: p.codenaam || null,
    groep, groepNaam: groep ? GROEP_INFO[groep].naam : null, groepBereik: groep ? GROEP_INFO[groep].bereik : null,
    geboortedatum: metGeboortedatum && geboorte ? geboorte.datum : null, leeftijdBevestigd: !!geboorte,
    magSolliciteren: magSolliciteren(groep)
  };
}
function pubGezin(g) { return { code: g.code, naam: g.naam }; }
function gezinVan(req, res) {
  const code = String((req.body && req.body.code) || req.params.code || '').toUpperCase();
  const g = G()[code];
  if (!g) { res.status(404).json({ error: 'Dit gezin kennen we niet. Klopt de gezinscode?' }); return null; }
  return g;
}
/* Het gezinsprofieltoken woont in ./gezinstoken.js: hash-only, met vervaltijd,
   epoch en constant-time zoeken. Dit is de ENE vergelijking; een oud kaal
   token opent niets, en de eerste aanroep haalt die van schijf. */
const gezinstoken = require('./gezinstoken').maak({ crypto, nu });
// de gezinscode (B18) en het stroomticket, elk in een eigen collectie
const bc = ctx.bewerkCollectie;
const gezinscode = require('./gezinscode').maak({ db, crypto, bewerkCollectie: bc, G, nu });
const gezinsstroom = require('./gezinsstroom').maak({ db, crypto, bewerkCollectie: bc, gezinstoken, G, nu, rtfHandle });
let oudGeruimd = false;
const plicht = require('./accountplicht').maak({ ctx, isBeschermd });
function profielVan(g, token, gezinnen) {
  // Een transactie geeft haar eigen kopie mee; geen globale save of vlag wijzigen.
  if (gezinnen !== undefined) gezinstoken.ruimOud(gezinnen);
  else if (!oudGeruimd && Object.keys(G()).length) { oudGeruimd = true; if (gezinstoken.ruimOud(G())) save(); }
  const p = gezinstoken.vind(g, token);
  return p && plicht.magDoor(g, p) ? p : undefined;
}
function beheerderVan(g, req, res) {
  const t = ctx.tokenUit(req);
  const p = profielVan(g, t);
  if (!p || p.rol !== 'beheerder') { res.status(403).json({ error: 'Alleen de beheerder van het gezin kan dit doen.' }); return null; }
  return p;
}
function berichtVoorMij(b, pid) { return b.naar === 'allen' || b.naar === pid || b.van === pid; }

  return { G, nieuweGezinscode, ROLLEN, GROEPEN, GROEP_INFO, geboorteInfo, groepVanLeeftijd, groepVan, actualiseerGroep,
    magSolliciteren, groepLeeftijd, isBeschermd, schoonGroep, isGast, KLEUREN, hashPin, checkPin, geldigePin,
    schoonAvatar, schoonKleur, nieuweCodenaam, ensureCodenaam, rtfHandle, socialProfielen, profielInfoVanHandle,
    pubProfiel, pubGezin, gezinVan, profielVan, beheerderVan, berichtVoorMij, gezinstoken, gezinscode, gezinsstroom, plicht };
};
