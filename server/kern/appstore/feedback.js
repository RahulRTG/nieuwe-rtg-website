'use strict';

/* Productfeedback is versiegebonden en blijft bij de App Store. Menselijke
   ondersteuning wordt op verzoek aan de bestaande Service overgedragen. Een
   uitgever krijgt uitsluitend de tekst die de melder hiervoor deelt. */
const crypto = require('crypto');
const tekst = (v, max) => String(v || '').trim().slice(0, max);
const nee = () => ({ status: 404, error: 'Deze melding is niet beschikbaar.' });
function maakFeedback({ app, versie, norm, S, save, nu, distributie, serviceZaken }) {
  const lijst = a => a && Array.isArray(a.feedback) ? a.feedback : [];
  const toon = f => ({ id: f.id, titel: f.titel, bronVersie: f.bronVersie, stand: f.stand,
    revisie: f.revisie, oplossing: f.oplossing, serviceId: f.serviceId || null,
    berichten: f.berichten.map(x => ({ ...x })) });
  function vind(sleutel, id) { return lijst(app(sleutel)).find(f => f.id === id); }
  function leesLid(key, sleutel) { return { status: 200, meldingen: lijst(app(sleutel)).filter(f => f.key === key).map(toon) }; }
  function leesUitgever(org, sleutel) {
    const a = app(sleutel);
    return a && a.org === norm(org) ? { status: 200, meldingen: lijst(a).map(toon) } : nee();
  }
  function meld(key, { sleutel, titel, inhoud, delen, verzoekId }) {
    const a = app(sleutel);
    if (!a || !a.live || !distributie.mag(key, sleutel) || !(S().verleend[key] || {})[sleutel]) return nee();
    if (delen !== true) return { status: 400, error: 'Bevestig welke tekst je met de uitgever deelt.' };
    if (!/^[\w-]{8,80}$/.test(String(verzoekId || ''))) return { status: 400, error: 'Een melding vraagt een unieke verzoeksleutel.' };
    const t = tekst(titel, 120), i = tekst(inhoud, 4000);
    if (t.length < 3 || i.length < 10) return { status: 400, error: 'Geef een titel en beschrijf wat je verwachtte en wat er gebeurde.' };
    const eerder = lijst(a).find(f => f.key === key && f.verzoekId === verzoekId);
    if (eerder) return eerder.titel === t && eerder.berichten[0].tekst === i
      ? { status: 200, ok: true, melding: toon(eerder) } : { status: 409, error: 'Deze verzoeksleutel hoort bij andere inhoud.' };
    if (lijst(a).length >= 1000 || lijst(a).filter(f => f.key === key && f.stand !== 'bevestigd').length >= 10)
      return { status: 429, error: 'Er staan al veel meldingen open. Werk eerst een bestaande melding bij.' };
    const f = { id: crypto.randomBytes(12).toString('hex'), key, verzoekId, titel: t, bronVersie: a.live,
      stand: 'bij-uitgever', revisie: 1, oplossing: null, berichten: [{ van: 'melder', tekst: i, at: nu() }] };
    (a.feedback || (a.feedback = [])).push(f); save();
    return { status: 200, ok: true, melding: toon(f) };
  }
  function antwoord(org, { sleutel, id, inhoud, versieId, afwijzen, revisie }) {
    const a = app(sleutel), f = vind(sleutel, id);
    if (!a || a.org !== norm(org) || !f) return nee();
    if (f.revisie !== revisie || f.stand === 'bevestigd') return { status: 409, error: 'Lees de actuele melding; deze is gewijzigd of al bevestigd.' };
    const t = tekst(inhoud, 4000);
    if (t.length < 10) return { status: 400, error: 'Leg uit wat je hebt onderzocht of verbeterd.' };
    const v = versieId && versie(versieId);
    if (versieId && (!v || v.sleutel !== sleutel || v.id !== a.live || v.status !== 'gepubliceerd' || v.id === f.bronVersie))
      return { status: 409, error: 'Koppel een nieuwe, momenteel gepubliceerde versie van deze app.' };
    if (versieId && afwijzen) return { status: 400, error: 'Kies een oplossing of een onderbouwde afwijzing.' };
    if (f.berichten.length >= 100) return { status: 409, error: 'Deze melding vraagt verdere afhandeling via RTG Service.' };
    f.oplossing = v ? { versieId: v.id, hash: v.hash, versie: v.manifest.versie } : afwijzen === true ? { afgewezen: true } : null;
    f.stand = f.oplossing ? 'wacht-op-melder' : 'bij-uitgever';
    f.berichten.push({ van: 'uitgever', tekst: t, at: nu() }); f.revisie++; save();
    return { status: 200, ok: true, melding: toon(f) };
  }
  function terug(key, { sleutel, id, akkoord, inhoud, revisie }) {
    const a = app(sleutel), f = vind(sleutel, id);
    if (!f || f.key !== key) return nee();
    if (f.revisie !== revisie) return { status: 409, error: 'Lees eerst het actuele antwoord.' };
    const t = tekst(inhoud, 4000);
    if (typeof akkoord !== 'boolean' || t.length < 3) return { status: 400, error: 'Bevestig de uitkomst of leg uit wat nog niet werkt.' };
    if (akkoord && (f.stand !== 'wacht-op-melder' || !f.oplossing ||
        (f.oplossing.versieId && (a.live !== f.oplossing.versieId || !distributie.mag(key, sleutel)))))
      return { status: 409, error: 'De voorgestelde oplossing is nog niet beschikbaar om te bevestigen.' };
    if (f.berichten.length >= 100) return { status: 409, error: 'Deze melding vraagt verdere afhandeling via RTG Service.' };
    f.stand = akkoord ? 'bevestigd' : 'bij-uitgever';
    if (!akkoord) f.oplossing = null;
    f.berichten.push({ van: 'melder', tekst: t, at: nu(), akkoord }); f.revisie++; save();
    return { status: 200, ok: true, melding: toon(f) };
  }
  function hulp(key, sleutel, id) {
    const f = vind(sleutel, id);
    if (!f || f.key !== key) return nee();
    if (f.serviceId) return { status: 200, ok: true, serviceId: f.serviceId };
    if (!serviceZaken) return { status: 503, error: 'RTG Service is hier niet aangesloten.' };
    const r = serviceZaken.open({ melder: key, soort: 'ondersteuning', onderwerp: 'techniek',
      titel: 'Hulp bij app: ' + sleutel, betrokken: { soort: 'app-feedback', code: id },
      tekst: 'De melder vraagt menselijke hulp bij de afhandeling van deze productmelding.', bron: 'appstore', voorMelder: true });
    if (!r.ok) return r;
    f.serviceId = r.zaak.id; save();
    return { status: 200, ok: true, serviceId: f.serviceId };
  }
  return { leesLid, leesUitgever, meld, antwoord, terug, hulp };
}
module.exports = { maakFeedback };
