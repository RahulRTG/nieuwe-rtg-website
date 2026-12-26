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
  const { db, save, managerOnly, findSupplier } = kern;
  const { keur } = require('../../kern/veilig');
  const { reactieSleutel } = require('../../kern/marketing/studio');
  const aanmelding = require('../../kern/marketing/aanmelding')({ db, save });
  /* De Salon-deur (./salon/publiceren.js): posts lezen, de PR-klok vullen, en
     een antwoord onder een reactie zetten. Hier wordt db.data niet aangeraakt. */
  const salonPost = (deuren && deuren.salon) || null;
  const posts = () => (salonPost ? salonPost.posts() : []);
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
    campagnes: (code) => (salonPost ? salonPost.geplandVan(code) : []),
    sitePlan: (code) => ((kern.zaakKanalen.vindbaarheid(code) || {}).site || {}).plan || null
  } });

  const nuSalon = uitgangen.salon;
  const tekstMetBeeld = (v) => v.concept + (v.beeld && v.beeld.naam ? '\n\nBeeld: Uit De Salon · ' + v.beeld.naam : '');
  uitgangen.salon = (code, v, aanroep) => {
    const controle = uitgangen.salon.controleer(code, v, aanroep);
    if (controle) return controle;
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
      return r.error ? { error: r.error } : { ok: true, afhandeling: 'geplaatst', uitkomst: 'geplaatst op De Salon, met beeld', verwijzing: { soort: 'salon', id: r.postId } };
    }
    const op = new Date(t).toISOString();
    const r = salonPost.planPost(z, aanroep.actor, { text: tekstMetBeeld(v), photo: v.beeld ? v.beeld.src : null, op, balie: v.id });
    return r.error ? { error: r.error } : { ok: true, afhandeling: 'gepland', uitkomst: 'ingepland op De Salon voor ' + op.slice(0, 16).replace('T', ' ') + ' (UTC)' };
  };

  uitgangen.salon.controleer = (code, v, aanroep) => nuSalon.controleer(code, { ...v, concept: tekstMetBeeld(v) }, aanroep);

  uitgangen.salonreacties = (code, v, aanroep) => {
    const [postId, sleutel] = String((v.reactie || {}).id || '').split(':');
    const z = (aanroep && aanroep.supplier) || zaak(code);
    if (!z || z.code !== code || !salonPost) return { error: 'de zaak van dit voorstel is niet bekend' };
    const tekst = String(v.concept || '');
    if (!tekst.trim() || tekst !== tekst.trim() || tekst.length > 300)
      return { status: 422, error: 'Een Salon-antwoord bevat 1 tot 300 tekens zonder randwitruimte; pas het concept aan.' };
    const k = keur(tekst);
    if (!k.ok) return { error: k.reden };
    const r = salonPost.antwoordOnder(z, postId, (x) => reactieSleutel(x) === sleutel, tekst, sleutel);
    if (r.error) return { error: r.error };
    const c = r.reactie;
    try { if (c.key && typeof kern.notify === 'function') kern.notify(c.key, { title: 'De Salon', body: z.name + ' antwoordde op je reactie.' }); } catch (e) {}
    return { ok: true, afhandeling: 'geplaatst', uitkomst: 'als antwoord onder de reactie van ' + (c.who || 'het lid') + ' gezet' };
  };

  const stuur = (res, r) => (r && typeof r.then === 'function')
    ? r.then((x) => stuur(res, x), () => res.status(500).json({ error: 'Er ging iets mis bij het schrijven.' }))
    : (r && r.error ? res.status(r.status || 400).json(r) : res.json(r));
  /* Comment & DM krijgt het lokale model na zijn opzet (kern/marketing/proza.js). */
  const postTekst = (code, id) => { const p = posts().find((x) => x.partnerCode === code && String(x.id) === String(id)); return p ? String(p.text || p.caption || '').slice(0, 600) || null : null; };
  const reactiesMetModel = marketing.metModel((c) => studio.reactieVoorstellen(c), { post: postTekst });
  const alleen = (f) => (req, res) => { if (managerOnly(req, res)) stuur(res, f(req.supplier.code)); };
  return {
    planning: alleen((c) => studio.planOverzicht(c)),
    reacties: alleen((c) => reactiesMetModel(c)),
    trends: alleen((c) => studio.trendLezing(c)),
    publiek: alleen((c) => studio.publiekLezing(c)),
    beeld: alleen((c) => studio.beeldKeuze(c)),
    leadmagnet: alleen((c) => studio.leadMagneet(c))
  };
};
