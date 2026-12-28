/* ============================================================================
   MIJN RTG: DE HERKOMST VAN EEN INLOG VASTLEGGEN -- op een plek.

   Dit stond vier keer bijna hetzelfde in de inlogwegen (wachtwoord, registratie,
   passkey, aanmeldgesprek) en dat is precies zoveel plekken om te vergeten. Een
   inlogweg die dit niet doet, levert een sessie op die op het scherm van het lid
   "Herkomst niet vastgelegd" heet -- en dat is stil: het ziet er niet uit als
   een fout, alleen als iets dat nog moet komen.

   WAT HIER NIET IN ZIT, EN MET OPZET: de METHODE. Die verschilt echt per weg en
   die verschillen zijn de hele waarde van deze laag. Een wachtwoord is
   `gemeten`, een passkey `cryptografisch`, een SSO-overdracht `afgeleid` omdat
   wij de oorspronkelijke inlog niet zagen. Zou deze helper er een kiezen, dan
   was hij binnen een halfjaar het ene antwoord dat overal opgaat -- en dan zegt
   de graad niets meer.
   ========================================================================== */
'use strict';
const { randomBytes } = require('crypto');
const klok = require('../../lib/klok');
const keten = require('../../lib/keten');
const { blijvend } = require('../../db/blijvend');

/* Elke inlogpoging (gelukt of mislukt, op elk kanaal) komt in een afgeschermd
   log: wie, waar vandaan, wanneer. Het kantoor leest dit spoor in RTG HQ.
   De hashketen maakt wijzigen of wissen MIDDEN in het log zichtbaar; voor
   afknippen van de nieuwste regels blijft het afzonderlijke anker nodig.
   Hashloze regels van vóór de keten worden door verifieer apart geteld.

   Dit spoor bezit alleen securityLog. Een opslagfout gaat naar de aanroeper;
   een mislukte vastlegging wordt hier nooit stil als geslaagd behandeld.

   Een MISLUKTE inlog hoort er net zo goed in te staan als een gelukte, en die
   eindigt in een weigering: daarom blijft de regel ook dan (../../db/blijvend.js). */
function maakInlogspoor({ db, save, schoon }) {
  const opslag = require('../eigencollectie')({ db, domein: 'inlogherkomst',
    bezit: { securityLog: 'lijst' } });
  let audit;
  function logInlog(kanaal, ok, wie, req) {
    opslag.kijk('securityLog'); // beschadigde bestaande auditdata nooit als leeg vervangen
    // SQLite bewaart dezelfde regels via de bestaande auditrijeigenaar.
    // Pas op de eerste schrijfactie openen: alleen lezen schept geen log.
    if (audit === undefined) audit = save.audit?.open('securityLog') || null;
    /* Een eigen kenmerk per poging: twee gokken in dezelfde milliseconde, ook op twee servers,
       zijn twee regels, en dat is anders niet te zien (../../pg/verzoekinlog.js). */
    const regel = {
      id: randomBytes(6).toString('hex'), at: new Date().toISOString(), kanaal, ok: !!ok,
      wie: schoon(wie, 60) || null, ip: String((req && req.ip) || '')
    };
    if (audit) {
      audit.append(vorige => keten.schakel(regel, vorige?.hash || null,
        (Number(vorige?.nr) || 0) + 1), r => Boolean(r?.hash));
      return;
    }
    blijvend(() => {
      keten.noteerIn(opslag.bak('securityLog'), regel, 5000);
      save.sleutels(['securityLog']);
    });
  }
  function securityLogKeten() {
    const vast = opslag.kijk('securityLog');
    const lijst = audit?.voorlopig() || vast;
    return { top: keten.top(lijst), ...keten.verifieer(lijst) };
  }
  return { logInlog, securityLogKeten };
}

/* Vastleggen op het moment van authenticatie. Faalt stil naar "niets
   vastgelegd" als er geen register of geen sid is: een sessie die geen
   identiteit draagt, is een eerlijke uitkomst en geen fout die de inlog mag
   tegenhouden. Iemand buitensluiten omdat de bewijslaag hapert, is precies de
   omkering die CONTROLPLANE.md verbiedt -- een storing hoort niet te klinken
   als een overtreding. */
function legInlogVast({ sessieregister, accounts, token, lidKey, type, assurance, methode, bron, authenticatorId }) {
  if (!sessieregister || !accounts || typeof accounts.sessieVan !== 'function') return null;
  const sid = accounts.sessieVan(token);
  if (!sid) return null;
  const nu = klok.datum().toISOString();
  const herkomst = (m) => ({ bron, methode: m, vastgesteldOp: nu, regelversie: 'mijnrtg' });
  const auth = { type, herkomst: herkomst(methode) };
  if (assurance) auth.assurance = assurance;
  if (authenticatorId) auth.authenticatorId = authenticatorId;
  sessieregister.open(sid, lidKey, {
    authenticator: auth,
    /* Namens wie: bij een gewone inlog handelt een mens voor zichzelf. Dat is
       geen aanname maar een waarneming -- er is op dit moment geen andere
       context gekozen. Een werkcontext ontstaat elders (kern/eenaccount). */
    context: { contextId: 'persoonlijk', contextSoort: 'persoonlijk', contextVersie: 1,
      herkomst: herkomst('gemeten') }
  });
  return sid;
}

module.exports = { legInlogVast, maakInlogspoor };
