/* RTG Werk OS (deellaag): WELKE WERKRUIMTE SPREEKT VOOR WELKE ZAAK.

   Een werkruimte krijgt bij het aanmaken een eigen code ('W' + vijf hex,
   ./werkruimte.js). Een zaak krijgt de hare uit haar naam
   (kern/aanmeldingen/bedrijf-plan.js). Die twee vallen nooit samen -- behalve
   bij toeval, of bij iemand die zijn zaak met opzet zo noemt. Tot 22 december
   2026 zochten ./service.js, ./zaakwerk.js en kern/onderneming/toegang.js de
   werkruimte toch onder de ZAAKCODE. De afdelingen van een zaak vonden hun
   werkruimte dus nooit, en een naamgenoot had andermans tickets gelezen.

   DE KETEN, en elke schakel is ergens bewezen en niet opgegeven:

     werkruimte.entiteitId      gezet door een lid met het recht `werkruimte`
                                dat zelf eigenaar is van die entiteit
                                (./tekengrens.js)
     entiteit.onderneming       aangewezen door wie de onderneming bezit
                                (kern/concern/entiteit.js `entiteitOnderneming`)
     onderneming.supplierCode   gekoppeld met bewijs dat de zaak van hem is
                                (kern/onderneming/levensloop.js `ondernemingKoppel`)

   EEN KOPPELING IS EEN AANTEKENING VAN TOEN; BEVOEGDHEID IS VAN NU. Daarom bij
   ELKE lezing opnieuw, want iemand vertrekt zonder dat iemand hier iets
   losmaakt:

     - de entiteit en de onderneming hebben dezelfde eigenaar;
     - die eigenaar is in de werkruimte precies een actief lid met vandaag het
       recht `werkruimte` (./rollen-beleid.js `lidMetRecht`);
     - de werkruimte is open: Werk OS staat aan (config/werkos-vrijgave.js) en
       haar tenant is niet in bewaring -- dan kan ook geen medewerker er meer bij
       (./productie-identiteit.js).

   De eerste schakel staat ook op zichzelf (`entiteitAchter`): wie betaalt van de
   rekening van een entiteit (./entiteitkoppeling.js), heeft geen onderneming
   nodig, maar wel een eigenaar die er NU nog werkt.

   De hele keten is genoeg om de EIGENAAR te laten zien wie er toegang heeft
   (`ruimtesVanOnderneming`, het toegangsbeeld). Het is niet genoeg om de ZAAK
   te laten meelezen: wie daar achter de marketingbalie zit is een beheerder van
   de zaak, en dat hoeft geen lid van de werkruimte te zijn. Voor
   `ruimtesVanZaak` komen er daarom twee eisen bij:

     - de eigenaar is NU beheerder van die zaak, met een account dat nog bestaat
       en openstaat, en
     - hij heeft in de werkruimte met zoveel woorden aangezet dat deze zaak
       meeleest (./zaakafdelingen.js, `werkruimte.zaakLeest`). Standaard uit,
       ook voor koppelingen die er al lagen: die zijn gelegd om tekenlimieten
       te laten meetellen, en niet om klantvragen te delen. De keuze noemt de
       zaak, de entiteit en het lid; verandert een van de drie, dan geldt ze
       niet meer. Ze geldt ook niet meer als hij tussendoor geen beheerder was, hier of
       bij de zaak (./rollen-beleid.js `keuzeGeldt`).

   NIET de koppeling `onderneming.werkruimte` (kern/onderneming/contracten.js):
   die legt de ondernemer zelf, op grond van zijn EIGEN leesrecht in die
   werkruimte. Een jurist in loondienst zou anders de tickets van zijn werkgever
   aan de beheerders van zijn eigen zaak geven.

   Een zaak kan zo MEER dan een werkruimte hebben. Daarom een lijst, in vaste
   volgorde (op code), en dragen de sleutels die hieruit komen de werkruimtecode
   mee (`sleutel` / `ontleed`): een antwoord gaat dan naar het ticket waar het
   bij hoort, en nooit naar een ticket met toevallig hetzelfde nummer ernaast.

   Deze laag bewaart niets. De zoekers komen van de aanroeper, en een zoeker die
   ontbreekt telt als "nee". */
'use strict';

const BELEID = require('./rollen-beleid');
const VRIJGAVE = require('../config/werkos-vrijgave');
const scimUserSync = require('../scim/user-sync');
const { tenantVoor, tenantOpen } = require('./productie-identiteit');

const RECHT = 'werkruimte';
const SLEUTEL = /^user-(\d+)$/; // de RTG-sleutel van een lid, met het accountnummer

/* Kan er NU iemand in deze werkruimte werken? Zo niet, dan leest er ook van
   buiten niemand. */
const ruimteOpen = (db, w) => !!(db && db.data && w && VRIJGAVE.open() && tenantOpen(tenantVoor(db.data, w.code)));

/* Bestaat dit account nog, staat het aan, en trok zijn organisatie het niet in?
   Een plek in het personeelsregister blijft staan als het account erachter weg
   is; een ingelogd lid hoeft dit niet te vragen, een lezing namens hem wel. */
const accountOpen = (accounts, id) => ['getUserById', 'isActief'].every((f) => typeof accounts[f] === 'function') &&
  !scimUserSync.geblokkeerd('user-' + id) && accounts.isActief(accounts.getUserById(id));

/* Staat dit account NU als beheerder in het personeelsregister van de zaak? De
   ene plek voor die vraag: bij het koppelen van een zaak of een vestiging
   (routes/member/onderneming.js, routes/concern.js) en bij elke lezing daarna
   (kern/onderneming/zaakband.js). Met `sinds` erbij: stond hij er toen al, en
   sindsdien steeds? Wie uit het team gaat en terugkomt, krijgt een nieuwe regel. */
function beheertZaak(accounts, code, key, sinds) {
  const m = SLEUTEL.exec(String(key || ''));
  if (!m || !code || !accounts || typeof accounts.staffByMember !== 'function') return false;
  const rij = accounts.staffByMember(code, Number(m[1]));
  if (sinds && !(rij && rij.created_at && String(rij.created_at) <= sinds)) return false;
  return !!rij && rij.role === 'manager' && accountOpen(accounts, Number(m[1]));
}

/* De zoekers uit het kernobject, lui en zonder te vallen als een laag (nog)
   niet bestaat: geen keten betekent "geen werkruimte", nooit een fout en
   nooit een gok. */
function zoekers(kern, db) {
  return {
    entiteitVind: (id) => {
      const c = kern && kern.concernWerk;
      return c && typeof c.entiteitVind === 'function' ? (c.entiteitVind(id) || null) : null;
    },
    ondernemingVind: (id) => (kern && typeof kern.ondernemingVind === 'function' ? (kern.ondernemingVind(id) || null) : null),
    open: (w) => ruimteOpen(db, w),
    accountOpen: (key) => {
      const m = SLEUTEL.exec(String(key || '')), accounts = kern && kern.accounts;
      return !!m && !!accounts && accountOpen(accounts, Number(m[1]));
    },
    beheertZaak: (code, key, sinds) => beheertZaak(kern && kern.accounts, code, key, sinds)
  };
}

/* De entiteit achter een werkruimte, en het lid dat daar NU voor instaat: haar
   eigenaar, hier precies een keer actief en met het recht `werkruimte`; of null. */
function entiteitAchter(w, zoek) {
  const e = w && w.entiteitId && zoek ? zoek.entiteitVind(w.entiteitId) : null;
  if (!e || !e.eigenaar) return null;
  const lid = BELEID.lidMetRecht(w, e.eigenaar, RECHT, zoek.dag);
  return lid && typeof zoek.open === 'function' && zoek.open(w) ? { entiteit: e, lid } : null;
}

/* En de onderneming waar zij voor werkt, van dezelfde eigenaar; of null. */
function schakel(w, zoek) {
  const s = entiteitAchter(w, zoek);
  const o = s && s.entiteit.onderneming ? zoek.ondernemingVind(s.entiteit.onderneming) : null;
  return o && o.eigenaar === s.entiteit.eigenaar ? Object.assign({ onderneming: o }, s) : null;
}

/* De zaak achter deze werkruimte, los van de vraag of zij mag meelezen. */
function zaakAchter(w, zoek) {
  const s = schakel(w, zoek);
  const zaak = s && s.onderneming.supplierCode;
  if (!zaak || typeof zoek.beheertZaak !== 'function' || !zoek.beheertZaak(zaak, s.entiteit.eigenaar)) return null;
  return Object.assign({ zaak }, s);
}

/* De zaak eerst, want dat is een vergelijking; de keten lopen we alleen voor
   de werkruimtes die deze zaak noemen. */
function leestMee(w, code, zoek) {
  const k = w && w.zaakLeest;
  if (!k || !code || k.zaak !== code) return false;
  const s = zaakAchter(w, zoek);
  return !!s && s.zaak === code && BELEID.keuzeGeldt(w, k, s.lid, zoek.dag) && zoek.beheertZaak(code, s.entiteit.eigenaar, k.at);
}

const kies = (werkruimtes, past) => Object.values(werkruimtes || {})
  .filter((w) => w && typeof w === 'object' && past(w))
  .sort((a, b) => (String(a.code) < String(b.code) ? -1 : 1));

function ruimtesVanZaak(werkruimtes, code, zoek) {
  const c = String(code || '');
  return c ? kies(werkruimtes, (w) => leestMee(w, c, zoek)) : [];
}

/* De entiteit eerst: alleen wat naar deze onderneming wijst, wordt nagelopen. */
function ruimtesVanOnderneming(werkruimtes, o, zoek) {
  if (!o || !o.id) return [];
  return kies(werkruimtes, (w) => {
    const e = w.entiteitId ? zoek.entiteitVind(w.entiteitId) : null;
    return !!e && e.onderneming === o.id && !!schakel(w, zoek);
  });
}

/* Een sleutel die zegt in WELKE werkruimte iets woont. Een werkruimtecode en
   een nummer dragen geen dubbele punt; de eerste scheidt dus altijd. */
const sleutel = (w, id) => String((w && w.code) || '') + ':' + String(id || '');
function ontleed(s) {
  const t = String(s || '');
  const i = t.indexOf(':');
  return i < 1 || i === t.length - 1 ? null : { werkruimte: t.slice(0, i), id: t.slice(i + 1) };
}

module.exports = { zoekers, ruimteOpen, beheertZaak, entiteitAchter, schakel, zaakAchter, leestMee, ruimtesVanZaak, ruimtesVanOnderneming, sleutel, ontleed };
