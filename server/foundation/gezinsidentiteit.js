/* Eigen Steun-toegang: bestaande account-, passkey- en gezinsbronnen samen
   beoordelen. Geen eigen identiteitsregister of sleutel. De WeakMap draagt
   uitsluitend een eenmalige, interne ceremonie-ontvangst naar de tokenhouder. */
'use strict';
const crypto = require('node:crypto');
const klok = require('../lib/klok');
const { leeftijdVan } = require('../lib/leeftijd');
const { niveauVan, bronVan, leeftijdGezien } = require('../kern/betrouwbaarheid');
const { dag } = require('../kern/welzijn-steun-opslag').contract;
const DOEL = 'steun-historie-v1';
const ontvangsten = new WeakMap();
const tekst = v => typeof v === 'string' && v.length > 0;
const fout = (status, error) => ({ status, error });
const versie = (g, p) => JSON.stringify([g.id, g.code, g.at,
  g.eigenaar?.userId, g.eigenaar?.at, g.eigenaar?.via,
  g.registratie?.door, g.registratie?.via, g.registratie?.at,
  p.id, p.at, p.rol, p.account?.userId, p.account?.at, p.sessieEpoch || 0, p.geboren || null]);

function neem(ref, g, p) {
  const r = ref && ontvangsten.get(ref);
  if (ref) ontvangsten.delete(ref);
  return r && r.versie === versie(g, p) ? r.bewijs : null;
}

function maak(kern) {
  const { accounts, db } = kern;
  const bewerk = (...a) => (kern.bewerkCollectie || require('../db').bewerkCollectie)(...a);
  // Een HMAC via de bestaande kluis voorkomt raden van de geboortedatum uit
  // de opgeslagen binding. Geen kluisdatum of kale credential-id in het gezin.
  const vinger = waarde => crypto.createHmac('sha256', accounts.sleutelVoor('foundation-eigen-steun'))
    .update(JSON.stringify(waarde)).digest('hex');
  function account(req) {
    const raw = /^Bearer ([^\s]+)$/i.exec(req.get?.('authorization') || '')?.[1];
    const user = raw && accounts?.verifyToken(raw), sid = user && accounts.sessieVan(raw);
    if (!user || !Number.isSafeInteger(user.id) || !tekst(user.created_at) || !tekst(sid) ||
        (req.session?.account && req.session.account.id !== user.id)) return null;
    const md = accounts.getMemberState(user.id) || {};
    const leeftijd = dag(md.geboren) ? leeftijdVan(md.geboren) : null;
    const st = { account:true, niveau:niveauVan({ account:user, verified:user.verified }), leeftijd,
      leeftijdBron:bronVan(md) };
    if (!leeftijdGezien(st) || leeftijd < 18 || leeftijd > 120) return null;
    return { user, sid, leeftijd, binding:vinger([user.id, user.created_at,
      user.sessies_vanaf || 0, user.verified, md.geboren, md.geborenBron]) };
  }
  function eigenaar(g, p, a) {
    return !!(a && tekst(g?.id) && tekst(g.code) && tekst(g.at) && tekst(g.eigenaar?.at) &&
      g.eigenaar.userId === a.user.id && !g.eigenaar.via && g.registratie?.via === 'account' &&
      g.registratie.door === p?.id && p?.rol === 'beheerder' && tekst(p.id) && tekst(p.at) &&
      tekst(p.account?.at) && p.account.userId === a.user.id && g.profielen?.[p.id] === p &&
      Object.values(g.profielen).filter(x => x.rol === 'beheerder' && x.account?.userId === a.user.id).length === 1);
  }
  function huidige(req, g, p) {
    const a = account(req);
    return eigenaar(g, p, a) ? { ...a, versie:versie(g, p), binding:vinger([a.binding, versie(g, p)]) } : null;
  }
  const credential = c => c && tekst(c.id) && tekst(c.publicKey) && tekst(c.at)
    ? vinger([c.id, c.publicKey, c.at, ...(c.registratieId ? [c.registratieId] : [])]) : null;
  function prive(s, req, bron = db?.data?.webauthn) {
    const bewijs = s?.authenticatie?.bewijs;
    if (!bewijs || bewijs.soort !== 'eigen' || bewijs.versie !== 1 || bewijs.doel !== DOEL) return null;
    try {
      const a = huidige(req, s.g, s.p), rij = a && bron?.[a.user.id];
      if (!a || a.user.id !== bewijs.userId || a.sid !== bewijs.sid || a.binding !== bewijs.binding ||
          !(Date.parse(bewijs.tot) > klok.nu()) || !Array.isArray(rij) ||
          rij.filter(c => credential(c) === bewijs.credential).length !== 1) return null;
      return { soort:'eigen', zelfstandig:true, doel:DOEL, leeftijd:a.leeftijd };
    } catch (_) { return null; }
  }
  function kies(foundation, a, profielId) {
    const gezinnen = Object.values(foundation?.gezinnen || {}).filter(g => g.eigenaar?.userId === a?.user.id);
    if (gezinnen.length !== 1) return null;
    const g = gezinnen[0], p = profielId ? g.profielen?.[profielId] :
      Object.values(g.profielen || {}).find(p => p.rol === 'beheerder' && p.account?.userId === a.user.id);
    return eigenaar(g, p, a) ? { g, p } : null;
  }
  async function ververs() {
    for (const naam of ['foundation', 'webauthn']) await db.verversVerzoekCollectie(naam, { bewaarLezing:true });
  }
  async function open(req) {
    const b = req.body || {};
    if (b.doel !== DOEL || Object.keys(b).some(k => !['doel', 'profielId', 'ceremonie', 'antwoord'].includes(k)))
      return fout(400, 'Onvolledig of onbekend verzoek voor eigen Steun-toegang.');
    try {
      await ververs();
      const a = account(req), s = a && kies(db.data.foundation, a, b.profielId);
      const voor = s && huidige(req, s.g, s.p);
      if (!voor) return fout(403, 'Eigen Steun vraagt jouw oorspronkelijke beheerderprofiel en gecontroleerde volwassen account.');
      const origin = new URL(kern.appUrl(req)).origin, host = new URL(origin).hostname;
      const doel = DOEL + ':' + vinger([voor.sid, voor.binding]);
      if (!b.ceremonie && !b.antwoord) {
        const o = await kern.webauthnStapOpOpties(voor.user, host, doel);
        return o.error ? o : { status:401, bevestigingNodig:true,
          error:'Bevestig eigen Steun-toegang met je passkey.', bevestiging:{ ceremonie:o.ceremonie, opties:o.opties } };
      }
      return await kern.webauthnStapOpMaak(voor.user, b.ceremonie, b.antwoord, origin, host, doel,
        r => bewerk({ foundation:'kaart', webauthn:'kaart' }, v => {
        const a = account(req), nu = a && kies(v.foundation, a, b.profielId);
        const na = nu && huidige(req, nu.g, nu.p), rij = a && v.webauthn?.[a.user.id];
        const sleutels = Array.isArray(rij) ? rij.filter(c => c.id === r.credentialId) : [];
        const cred = sleutels.length === 1 && credential(sleutels[0]);
        if (!na || na.binding !== voor.binding || na.sid !== voor.sid || !cred || !r.pasToe(rij))
          return fout(409, 'Account, profiel of passkey veranderde tijdens de bevestiging. Begin opnieuw.');
        const ontvangst = Object.freeze({});
        ontvangsten.set(ontvangst, { versie:na.versie, bewijs:{ versie:1, soort:'eigen', doel:DOEL,
          userId:a.user.id, sid:a.sid, binding:na.binding, credential:cred,
          tot:new Date(klok.nu() + 7 * 86400000).toISOString() } });
        return kern.rtf.eigenGezinBewijsSessie(nu.g, nu.p, ontvangst);
      }, { duurzaam:true }));
    } catch (_) { return fout(503, 'Eigen Steun-toegang kon niet veilig worden bevestigd. Probeer opnieuw.'); }
  }
  return { open, prive, ververs };
}
module.exports = { maak, neem, DOEL };
