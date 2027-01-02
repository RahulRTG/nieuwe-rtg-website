/* Afdelingen (deelmodule): de identiteitskluis-inzage. Klantdata draait
   overal op codenamen; de echte naam staat in de gescheiden kluis
   (accounts.js). Kamers die klanten echt moeten kunnen aanspreken (vlag
   naamInzage op de kamer) en de boardroom mogen de naam bij een codenaam
   opvragen. Elke opvraging, ook zonder treffer, komt in het auditlog:
   inzage is een handeling, geen bladerfunctie. Ook een geweigerde of vergeefse vraag blijft
   er dus in staan (../../db/blijvend.js). */
const { idVanKey } = require('../../lib/lidsleutel');
const { blijvend } = require('../../db/blijvend');
const { contextGeldig } = require('../consent');

const inzagelog = require('../../inzagelog');

module.exports = (ctx) => {
  const { AFDELINGEN, accounts, keyVanCodenaam } = ctx;
  const audit = (wie, wat) => ctx.audit(wie, wat);

  async function naamInzage(kamerId, codenaam, wie, vereist, context) {
    const kamer = kamerId === 'boardroom' ? { naam: 'Boardroom', naamInzage: true } : AFDELINGEN[kamerId];
    if (!kamer) return { status: 404, error: 'Deze kamer bestaat niet.' };
    if (!kamer.naamInzage) return { status: 403, error: 'Deze kamer heeft geen inzage in de identiteitskluis. Alleen kamers die klanten bij naam moeten kennen (en de boardroom) mogen dit.' };
    const c = String(codenaam || '').replace(/[<>]/g, '').trim().slice(0, 60);
    if (!c) return { status: 400, error: 'Welke codenaam wilt u opzoeken?' };
    /* HET ZWARE RECHT. De echte naam achter een codenaam vraagt kluis-inzage op
       naam (kern/command/toegang.js); zonder die laag gaat er niets open. Ook
       een geweigerde poging staat in het auditlog. */
    const f = typeof vereist === 'function' ? vereist(wie, 'kluis-inzage')
      : { status: 503, error: 'De laag met tijdelijke zware rechten ontbreekt; zonder die laag geen kluis-inzage.' };
    if (f !== null) {
      blijvend(() => audit(String(wie || kamer.naam).replace(/[<>]/g, '').slice(0, 30), 'Identiteitskluis: GEWEIGERD bij codenaam "' + c + '" (geen kluis-inzage)'));
      return f || { status: 403, error: 'Geen expliciete inzagebevoegdheid.' };
    }
    const weigering = () => ({ status: 403, error: 'Deze inzage is niet meer toegestaan. Vraag opnieuw toegang.' });
    let wacht;
    try { wacht = vereist.bindAanvraag?.(wie, 'kluis-inzage'); } catch (_) { return weigering(); }
    const authority = context?.authority;
    const mag = () => typeof wacht === 'function' && typeof authority === 'function' &&
      context.authority === authority && contextGeldig(context) && wacht() === true;
    const ververs = authority?.ververs;
    const magActueel = async () => {
      try {
        if (!mag() || typeof ververs !== 'function' || authority.ververs !== ververs) return false;
        if (await ververs() !== true) return false;
        return authority.ververs === ververs && mag();
      } catch (_) { return false; }
    };
    if (!await magActueel()) return weigering();
    const tref = await keyVanCodenaam(c);
    if (!await magActueel()) return weigering();
    blijvend(() => audit(String(wie || kamer.naam).replace(/[<>]/g, '').slice(0, 30),
      'Identiteitskluis: naam opgevraagd bij codenaam "' + c + '" vanuit ' + kamer.naam + (tref ? '' : ' (geen treffer)')));
    if (!tref) return { status: 404, error: 'Geen lid gevonden met deze codenaam.' };
    const lidId = idVanKey(tref.key);
    const u = lidId != null ? accounts.getUserById(lidId) : null;
    if (!u) return { status: 404, error: 'Bij deze codenaam hoort geen accountdossier (demo-persona of gast zonder account).' };
    /* Ook naar het centrale inzagejournaal. Het kantoor-auditlog hierboven is
       van het kantoor; dit journaal is van de betrokkene -- daar kan een lid
       later opvragen wie in ZIJN dossier heeft gekeken (AVG art. 15). Twee
       lezers, twee doelen, dus twee sporen. */
    /* En het journaal kan WEIGEREN (18 oktober 2026, LAT.md regel 21): hier
       stond noteer() in een lege catch, en dan kwam de echte naam mee terwijl
       het spoor ontbrak (STILSPOOR.json). Geen vaststaande regel, geen naam. */
    const spoor = await inzagelog.noteerVast({
      door: { naam: String(wie || kamer.naam) },
      over: { id: u.id, codenaam: tref.codename },
      waarom: 'Naam opgevraagd bij codenaam vanuit ' + kamer.naam,
      bron: 'kantoren/' + kamerId
    });
    if (!spoor || !spoor.ok) return { status: (spoor && spoor.status) || 503,
      error: 'Er is niets ingezien: deze opvraging kon niet aantoonbaar in het inzagejournaal worden vastgelegd. Probeer het zo opnieuw.' };
    if (!await magActueel()) return weigering();
    const actueel = accounts.getUserById(lidId);
    if (!actueel) return { status: 404, error: 'Dit account bestaat niet meer.' };
    return { ok: true, inzage: { codenaam: tref.codename, pas: tref.tier, naam: accounts.realNameOf(actueel), email: accounts.emailOf(actueel) } };
  }

  return { naamInzage };
};
