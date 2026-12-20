/* Domein "supplier" (deelmodule van ./marketing.js): DE REST VAN HET TEAM
   (kern/marketing/studio.js). De deuren staan in ./marketing.js; hier staan de
   handlers, de bronnen die alleen lezen, en twee uitgangen:

   - `salon` krijgt twee dingen erbij. Een voorstel met een moment in de
     toekomst gaat naar de bestaande PR-klok (./prplus.js) als geplande post,
     in plaats van nu. En een voorstel met beeld van de Graphic Designer gaat
     met die foto, en met "Beeld: Uit De Salon · naam" als het beeld van een
     ander komt.
   - `salonreacties` zet het antwoord van de zaak onder de reactie van het lid,
     als die er nog staat en de zaak nog niet antwoordde. `op` is het id van de
     reactie (zo nest De Salon het antwoord); een oude reactie zonder id krijgt
     een gewone reactie eronder. `antwoordOp` onthoudt welke het was. */
'use strict';

module.exports = (kern, marketing, uitgangen, deuren) => {
  const { db, save, managerOnly, findSupplier, crypto } = kern;
  const { keur } = require('../../kern/veilig');
  const { reactieSleutel } = require('../../kern/marketing/studio');
  const aanmelding = require('../../kern/marketing/aanmelding')({ db, save });
  const posts = () => (Array.isArray(db.data.posts) ? db.data.posts : []);
  const zaak = (code) => findSupplier(code) || null;
  const studio = require('../../kern/marketing/studio')({ dossier: marketing.dossier, balie: marketing.balie, bron: {
    db: () => db,
    zaakPosts: (code) => posts().filter((p) => p.partnerCode === code).slice(0, 50),
    // alleen wat iedereen mag lezen telt mee in een trend
    allePosts: () => posts().filter((p) => !p.publiek || p.publiek === 'iedereen'),
    klanten: (code) => kern.zaakKanalen.klanten(code),
    volgers: (code) => { const s = zaak(code); return (s && s.salon && Array.isArray(s.salon.volgers)) ? s.salon.volgers.length : 0; },
    aangemeld: (code) => aanmelding.aangemeld(code),
    fotos: (code) => { const s = zaak(code); return (s && Array.isArray(s.photos)) ? s.photos : []; },
    naam: (code) => { const s = zaak(code); return s ? s.name : null; },
    campagnes: (code) => (db.data.campagnes && db.data.campagnes[code]) || [],
    sitePlan: (code) => ((kern.zaakKanalen.vindbaarheid(code) || {}).site || {}).plan || null
  } });

  const salonPost = (deuren && deuren.salon) || null;
  const nuSalon = uitgangen.salon;
  const tekstMetBeeld = (v) => v.concept + (v.beeld && v.beeld.naam ? '\n\nBeeld: Uit De Salon · ' + v.beeld.naam : '');
  uitgangen.salon = (code, v, aanroep) => {
    const t = v.moment ? Date.parse(v.moment) : NaN;
    const later = Number.isFinite(t) && t > Date.now() + 60000;
    if (!later && !v.beeld) return nuSalon(code, v, aanroep);
    const z = aanroep && aanroep.supplier;
    if (!z || z.code !== code) return { error: 'de zaak van dit voorstel is niet bekend' };
    if (!salonPost) return { error: 'De Salon is niet aangereikt aan de balie' };
    const nee = salonPost.klaar(z);
    if (nee) return { error: nee.error };
    if (!later) {
      const r = salonPost.plaats(z, aanroep.actor, { text: tekstMetBeeld(v), photo: v.beeld.src });
      return r.error ? { error: r.error } : { ok: true, uitkomst: 'geplaatst op De Salon, met beeld', verwijzing: { soort: 'salon', id: r.postId } };
    }
    if (!db.data.campagnes) db.data.campagnes = {};
    const lijst = (db.data.campagnes[code] = db.data.campagnes[code] || []);
    if (lijst.filter((c) => c.status === 'gepland').length >= 20) return { error: 'er staan al 20 Salon-posts gepland' };
    const op = new Date(t).toISOString();
    lijst.push({ id: crypto.randomBytes(4).toString('hex'), soort: 'post', tekst: tekstMetBeeld(v).slice(0, 600), titel: null,
      geldigTot: null, photoIndex: null, photo: v.beeld ? v.beeld.src : null, publiceerOp: op, status: 'gepland',
      door: (aanroep.actor && aanroep.actor.name) || 'manager', at: new Date().toISOString(), balie: v.id });
    save();
    return { ok: true, uitkomst: 'ingepland op De Salon voor ' + op.slice(0, 16).replace('T', ' ') + ' (UTC)' };
  };

  uitgangen.salonreacties = (code, v, aanroep) => {
    const [postId, reactieId] = String((v.reactie || {}).id || '').split(':');
    const p = posts().find((x) => x.partnerCode === code && String(x.id) === postId);
    const lijst = (p && Array.isArray(p.comments)) ? p.comments : [];
    const c = lijst.find((x) => !x.zaak && reactieSleutel(x) === reactieId);
    if (!c) return { error: 'de reactie staat er niet meer' };
    if (lijst.some((x) => x.zaak === code && x.antwoordOp === reactieId)) return { error: 'de zaak heeft hier al op geantwoord' };
    const tekst = String(v.concept || '').trim().slice(0, 300);
    const k = keur(tekst);
    if (!k.ok) return { error: k.reden };
    let id = Date.now();
    while (lijst.some((x) => x.id === id)) id++;
    const z = (aanroep && aanroep.supplier) || zaak(code);
    lijst.push({ id, who: (z && z.name) || code, zaak: code, tier: 'partner', text: tekst, lang: 'nl', at: new Date().toISOString(), op: c.id != null ? c.id : null, antwoordOp: reactieId, noemt: [] });
    save();
    try { if (c.key && typeof kern.notify === 'function') kern.notify(c.key, { title: 'De Salon', body: ((z && z.name) || 'Een zaak') + ' antwoordde op je reactie.' }); } catch (e) {}
    return { ok: true, uitkomst: 'als antwoord onder de reactie van ' + (c.who || 'het lid') + ' gezet' };
  };

  const stuur = (res, r) => (r && r.error ? res.status(r.status || 400).json(r) : res.json(r));
  const alleen = (f) => (req, res) => { if (managerOnly(req, res)) stuur(res, f(req.supplier.code)); };
  return {
    planning: alleen((c) => studio.planOverzicht(c)),
    reacties: alleen((c) => studio.reactieVoorstellen(c)),
    trends: alleen((c) => studio.trendLezing(c)),
    publiek: alleen((c) => studio.publiekLezing(c)),
    beeld: alleen((c) => studio.beeldKeuze(c)),
    leadmagnet: alleen((c) => studio.leadMagneet(c))
  };
};
