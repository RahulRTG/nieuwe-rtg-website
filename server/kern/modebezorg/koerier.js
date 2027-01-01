/* Modebezorg (deelmodule): de koerierkant: de slimme route, een bezorging
   nemen, live gps, overhandigen met pincode en retour. winkelBeeld en
   instel komen via de context binnen nadat kern/modebezorg.js de
   winkellaag heeft gemount. */
module.exports = (ctx) => {
  const { db, save, crypto, findSupplier, accounts, notify, notifySupplier, sseToCustomer, sseToSupplier, sseToOffice, haversine, etaMinutes, leesUploadDataUrl,
    KETEN, KLAAR, id, nu, bezorgcode, schoon, getal, lijst } = ctx;
  const { instel, winkelBeeld, lus, voorraad } = ctx;
  const { OPEN, geldTerug, euro } = ctx.betaling;
  function route(code, koerierPos) {
    const open = lijst().filter(b => b.supplierCode === code && b.status !== OPEN && !KLAAR[b.status] && b.wijze !== 'post');
    const pos = (koerierPos && Number.isFinite(koerierPos.lat)) ? koerierPos : null;
    const metAfstand = open.map(b => ({ b, d: (pos && b.loc) ? haversine(pos, b.loc) : null }));
    metAfstand.sort((x, y) => (x.d == null ? 1e12 : x.d) - (y.d == null ? 1e12 : y.d));
    return metAfstand.map(x => Object.assign(winkelBeeld(x.b), { afstandM: x.d, etaMin: x.d != null ? etaMinutes(x.d, 'driving') : null }));
  }
  function bezorging(code, ref) { return lijst().find(b => b.ref === ref && b.supplierCode === code && b.status !== OPEN); }
  /* Een bezorgpunt verdwijnt bij het einde van de levering (NAVIGATIE.md N20):
     de bestemming en de laatste positie van de koerier waren er voor de rit.
     Het adres als tekst blijft bij de bezorging, voor de bon en een geschil. */
  function wisPunt(b) { b.loc = null; b.gps = null; }
  function neem(code, ref, actor) {
    const b = bezorging(code, ref);
    if (!b) return { status: 404, error: 'Bezorging niet gevonden.' };
    if (KLAAR[b.status]) return { status: 409, error: 'Deze bezorging is al afgerond.' };
    if (b.wijze === 'post') return { status: 409, error: 'Deze bestelling gaat per post. Meld hem als verstuurd.' };
    if (b.retourBezig || b.terugbetaald) return { status: 409, error: 'Deze bestelling is net geannuleerd.' };
    b.koerier = { naam: (actor && actor.name) || 'Koerier', staffId: actor && actor.staffId };
    if (b.status === 'aangevraagd') { b.status = 'klaargezet'; b.stappen.push({ status: 'klaargezet', at: nu() }); }
    if (b.status === 'klaargezet') { b.status = 'onderweg'; b.stappen.push({ status: 'onderweg', at: nu() }); }
    save();
    notify(b.key, { icon: '\u{1F6F5}', title: b.supplierName, body: 'Uw bezorging is onderweg met ' + b.koerier.naam + '. Volg live en houd uw bezorgcode klaar.', scope: 'orders' });
    sseToCustomer(b.key, 'sync', { scope: 'modebezorg' });
    sseToSupplier(code, 'sync', { scope: 'modebezorg' });
    return { status: 200, ok: true, status2: b.status };
  }
  function gps(code, ref, lat, lng) {
    const b = bezorging(code, ref);
    if (!b) return { status: 404, error: 'Bezorging niet gevonden.' };
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { status: 400, error: 'Geen positie.' };
    // na de levering bestaat er geen rit meer om te volgen; anders zet een
    // achterblijvende app de laatste positie terug die net gewist is (N20)
    if (KLAAR[b.status]) return { status: 409, error: 'Deze bezorging is al afgerond.' };
    b.gps = { lat, lng, at: nu() };   // alleen de laatste
    save();
    const eta = b.loc ? etaMinutes(haversine({ lat, lng }, b.loc), 'driving') : null;
    sseToCustomer(b.key, 'modebezorg', { ref: b.ref, kind: 'gps', lat, lng, etaMin: eta });
    return { status: 200, ok: true, etaMin: eta };
  }
  /* Overdracht: bij dure stukken eerst ID (dat kost geen poging), dan de
     bezorgcode -- geclaimd in de collectietransactie van ./bezorgcode.js, die
     ook de foute pogingen telt. De bezorging krijgt daarna de projectie.
     DE CODE IS DE WAARHEID. Is hij al goed ingetikt en staat de bezorging nog
     open, dan bleef alleen die projectie liggen (het verzoek botste erna):
     wie het dan opnieuw doet, maakt haar af, met het moment van toen. */
  async function overhandig(code, ref, opts, actor) {
    const b = bezorging(code, ref);
    if (!b) return { status: 404, error: 'Bezorging niet gevonden.' };
    if (KLAAR[b.status]) return { status: 409, error: 'Deze bezorging is al afgerond.' };
    if (b.retourBezig || b.terugbetaald) return { status: 409, error: 'Deze bezorging wordt retour genomen.' };
    if (b.wijze === 'post') return { status: 409, error: 'Deze bestelling gaat per post; het lid bevestigt zelf de ontvangst.' };
    if (b.idVereist && !(opts && opts.idOk === true)) return { status: 403, error: 'Dit is een dure levering: bevestig eerst de identiteit aan de deur.' };
    const c = await bezorgcode.claim({ ref, supplierCode: code, code: opts && opts.bezorgcode, actor });
    const al = c.afgerond || null;
    if (c.error && !al) return c;
    if (b.status === 'afgeleverd') return { status: 409, error: 'Deze bezorging is al afgerond.' };
    if (b.retourBezig || b.terugbetaald || KLAAR[b.status]) return { status: 409, error: 'Deze bezorging wordt retour genomen.' };
    const foto = opts && opts.foto;
    if (foto && typeof foto === 'string' && /^data:image\//.test(foto) && foto.length < 900 * 1024) b.foto = foto;
    b.idOk = !!(opts && opts.idOk);
    await lus.rondAf(b, { at: (al && al.at) || nu(), door: (al && al.door) || (actor && actor.name) });
    notify(b.key, { icon: 'pas', title: b.supplierName, body: 'Veilig afgeleverd. Bedankt voor uw aankoop.', scope: 'orders' });
    return { status: 200, ok: true, status2: b.status };
  }
  // Retour aan de deur (past niet / klant weigert): de koerier neemt het mee terug.
  async function retour(code, ref, reden, actor) {
    const b = bezorging(code, ref);
    if (!b) return { status: 404, error: 'Bezorging niet gevonden.' };
    if (KLAAR[b.status]) return { status: 409, error: 'Deze bezorging is al afgerond.' };
    const s = findSupplier(code);
    // staat retour aan de deur uit, dan kan de winkel nog wel afzeggen voor de koerier vertrekt
    if (s && !instel(s).retourAanDeur && b.status === 'onderweg' && b.wijze !== 'post') return { status: 409, error: 'Retour aan de deur staat uit voor deze winkel.' };
    if (b.retourBezig) return { status: 409, error: 'Deze bezorging wordt al retour genomen.' };
    /* EERST HET GELD TERUG, dan de code dicht, dan pas de stand. `retourBezig` houdt
       een gelijktijdige overhandiging tegen terwijl de terugboeking loopt. */
    b.retourBezig = true;
    let terug;
    try {
      terug = await geldTerug(b);
      if (terug.error) return terug;
      const dicht = b.wijze === 'post' ? {} : await bezorgcode.sluit({ ref, supplierCode: code, door: (actor && actor.name) || 'koerier', waarom: 'retour aan de deur' });
      if (dicht.error) return dicht;
    } finally { delete b.retourBezig; }
    b.status = 'retour'; b.retourReden = schoon(reden, 160) || 'Retour aan de deur';
    /* Het stuk komt terug in de winkel en gaat terug in de vrije verkoop: de
       reservering had het uit de voorraad gehaald (retail/klant.js, legApart). */
    voorraad.neemTerug(b.ref, !!b.zending); // een pakket dat de post kwijt is, ligt niet in de winkel
    wisPunt(b);
    b.stappen.push({ status: 'retour', at: nu(), door: (actor && actor.name) || null });
    save();
    notify(b.key, { icon: 'betalen', title: b.supplierName, body: (b.koerier ? 'Uw bezorging is retour genomen. Het stuk gaat terug naar de winkel.' : 'De winkel kan uw bestelling niet leveren: ' + b.retourReden + '.') +
      (terug.centen > 0 ? ' ' + euro(terug.centen / 100) + ' staat terug op uw RTG Pay-saldo.' : ''), scope: 'orders' });
    if (terug.zelfRegelen) notifySupplier(code, { icon: 'betalen', title: 'Terugbetaling zelf regelen', body: 'Het lid van bezorging ' + b.ref + ' heeft geen account meer; er is niets automatisch terugbetaald.' });
    sseToSupplier(code, 'sync', { scope: 'modebezorg' });
    return { status: 200, ok: true, terugCenten: terug.centen };
  }

  /* ---- beelden ---- */
  return { route, bezorging, neem, gps, overhandig, retour };
};
