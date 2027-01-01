/* Het babyboekje: het dagboek van de allerkleinsten (RTF Mini), door de ouders.
   Elke dag een foto of een stukje tekst over het kindje; de foto's gaan naar de
   mediastore (versleuteld op schijf, alleen een verwijzing in de data). Ouders
   voegen de namen van de rest van het gezin toe, zodat de buddy leuke momenten
   voor het hele gezin kan bedenken; zonder AI-sleutel komt er een warm demosetje.
   Alles hangt aan het gezin zelf (g.babyboek) en is onzichtbaar voor gasten. */

const { toon } = require('../media/toegang');
const tijdzone = require('./tijdzone');
const { isAiVrij, reden, werkkaart } = require('../lib/ai-vrij');

module.exports = ({ save, crypto, media, anthropic }) => {

  const fout = (status, error) => ({ status, error });
  const MAX_ENTRIES = 2000;
  const MAX_NAMEN = 12;

  function boek(g) {
    if (!g.babyboek) g.babyboek = { kindNaam: '', geboren: '', gezin: [], entries: [], momenten: null };
    return g.babyboek;
  }
  const vandaag = () => tijdzone.datumIn();
  // "3 maanden" / "1 jaar" / "2,5 jaar": warm en op de maat van een klein kind
  function leeftijdTekst(geboren) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(geboren || ''))) return null;
    const ms = Date.now() - new Date(geboren + 'T00:00:00').getTime();
    if (!(ms > 0)) return null;
    const maanden = Math.floor(ms / (30.44 * 86400000));
    if (maanden < 1) return 'pasgeboren';
    if (maanden < 24) return maanden + (maanden === 1 ? ' maand' : ' maanden');
    const jaren = Math.floor(maanden / 12);
    return maanden % 12 >= 6 ? jaren + ',5 jaar' : jaren + ' jaar';
  }
  const schoonTekst = (v, max) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, max);

  function uiterlijk(e, s) {
    return {
      id: e.id, dag: e.dag, tekst: e.tekst, foto: e.foto ? toon(e.foto) : null,   // gezinsbeeld: nooit openbaar, een kort geldige link
      van: e.van, avatar: e.avatar, at: e.at, magWeg: e.vanId === s.p.id || s.beheerder,
      fav: (e.favVan || []).length, mijnFav: (e.favVan || []).includes(s.p.id)
    };
  }

  function boekVan(s, opties) {
    if (opties && opties.overzicht === true) {
      // De widget leest tekst, zonder album aan te maken of fotolinks te tekenen.
      const b = s.g.babyboek;
      return { ok: true, entries: b ? b.entries.slice(0, 4).map(e => ({ dag: e.dag, tekst: e.tekst, van: e.van })) : [] };
    }
    const b = boek(s.g);
    return {
      ok: true, kindNaam: b.kindNaam, geboren: b.geboren, leeftijd: leeftijdTekst(b.geboren),
      gezin: b.gezin, momenten: b.momenten, entries: b.entries.map(e => uiterlijk(e, s))
    };
  }

  function instellen(s, { kindNaam, geboren }) {
    const b = boek(s.g);
    const naam = schoonTekst(kindNaam, 30);
    if (!naam) return fout(400, 'Hoe heet jullie kindje?');
    b.kindNaam = naam;
    b.geboren = /^\d{4}-\d{2}-\d{2}$/.test(String(geboren || '')) ? geboren : '';
    save();
    return { ok: true, kindNaam: b.kindNaam, geboren: b.geboren, leeftijd: leeftijdTekst(b.geboren) };
  }

  async function entryMaak(s, { tekst, foto, dag }) {
    const b = boek(s.g);
    const t = schoonTekst(tekst, 2000);
    if (!t && !foto) return fout(400, 'Schrijf een stukje of kies een foto.');
    if (b.entries.length >= MAX_ENTRIES) return fout(400, 'Het boekje is vol. Haal eerst een oud momentje weg.');
    let naam = null;
    if (foto) {
      naam = await media.bewaar(foto, 1.5 * 1024 * 1024);
      if (!naam) return fout(400, 'Die foto lukt niet: te groot, of geen jpg, png of webp.');
    }
    // een oude foto mag op zijn echte dag het boekje in -- nooit op een dag die nog moet komen
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(dag || '')) && dag <= vandaag() ? dag : vandaag();
    const e = {
      id: crypto.randomBytes(8).toString('hex'), dag: d, tekst: t, foto: naam,
      van: s.p.naam, avatar: s.p.avatar, vanId: s.p.id, at: Date.now()
    };
    b.entries.unshift(e);
    save();
    return { ok: true, entry: uiterlijk(e, s) };
  }

  function entryWeg(s, id) {
    const b = boek(s.g);
    const e = b.entries.find(x => x.id === id);
    if (!e) return fout(404, 'Dit momentje staat er niet meer.');
    if (e.vanId !== s.p.id && !s.beheerder) return fout(403, 'Alleen wie het schreef, of de beheerder, kan dit weghalen.');
    if (e.foto) media.verwijder(e.foto);
    b.entries = b.entries.filter(x => x.id !== id);
    save();
    return { ok: true };
  }

  /* ---------- het album: maandgroepen, terugblik en het gedeelde hartje ---------- */
  // favorieten zijn van het gezin samen: iedereen kan een hartje geven, en
  // het scherm laat zien of JIJ hem mooi vond. Geen ranglijst, gewoon warmte.
  function favoriet(s, id) {
    const b = boek(s.g);
    const e = b.entries.find(x => x.id === id);
    if (!e) return fout(404, 'Dit momentje staat er niet meer.');
    e.favVan = e.favVan || [];
    const i = e.favVan.indexOf(s.p.id);
    if (i >= 0) e.favVan.splice(i, 1); else e.favVan.push(s.p.id);
    save();
    return { ok: true, fav: e.favVan.length, mijnFav: e.favVan.includes(s.p.id) };
  }
  /* de tijdlijn: het boekje per maand, plus de terugblik -- dezelfde maand in
     eerdere jaren (dezelfde eerlijke regel als de RTG Galerij, max 12). */
  function tijdlijn(s) {
    const b = boek(s.g);
    const rij = b.entries.slice().sort((x, y) => y.dag.localeCompare(x.dag) || y.at - x.at);
    const maanden = [];
    for (const e of rij) {
      const m = e.dag.slice(0, 7);
      if (!maanden.length || maanden[maanden.length - 1].maand !== m) maanden.push({ maand: m, items: [] });
      maanden[maanden.length - 1].items.push(uiterlijk(e, s));
    }
    const nuMaand = vandaag().slice(5, 7), nuJaar = vandaag().slice(0, 4);
    const terugblik = rij.filter(e => e.dag.slice(5, 7) === nuMaand && e.dag.slice(0, 4) < nuJaar)
      .slice(0, 12).map(e => uiterlijk(e, s));
    return { ok: true, kindNaam: b.kindNaam, leeftijd: leeftijdTekst(b.geboren), maanden, terugblik };
  }

  /* De namen van de rest van het gezin (broertjes, zusjes, opa, oma, ook de
     hond mag): vrij in te vullen, zodat de momenten echt over dit gezin gaan. */
  function gezinZet(s, namen) {
    const b = boek(s.g);
    const lijst = (Array.isArray(namen) ? namen : []).map(n => schoonTekst(n, 30)).filter(Boolean).slice(0, MAX_NAMEN);
    b.gezin = [...new Set(lijst)];
    save();
    return { ok: true, gezin: b.gezin };
  }

  /* ---------- gezinsmomenten: de buddy bedenkt iets leuks voor iedereen ---------- */
  function handmatigeMomenten() {
    const kaart = werkkaart({
      capability: 'baby.gezinsmomenten',
      titel: 'Gezinsmoment zelf kiezen',
      beperking: reden('Gezinsmomenten voor het babyboek'),
      velden: [
        { id: 'titel', label: 'Wat willen jullie samen doen?', verplicht: true, uitleg: 'Kies een klein, veilig moment dat past bij jullie dag.' },
        { id: 'wie', label: 'Wie doet mee?', verplicht: false, uitleg: 'Noteer alleen wie er wil aansluiten.' }
      ],
      volgende: [{ type: 'editor', label: 'Schrijf jullie eigen momentje in het babyboek', route: '/apps/foundation/babyboek.html' }]
    });
    return { ok: true, ai: false, handmatig: true, modus: 'handmatig', bron: 'handmatige-gezinskaart', werkkaart: kaart };
  }

  async function momentAi(s) {
    const b = boek(s.g);
    /* Een dagelijkse, persoonlijke suggestie is vrije inhoud. In AI-vrije
       stand, zonder provider, of na een providerfout maken we die niet na met
       een demotekst en bewaren we dus ook niets namens het gezin. */
    if (isAiVrij() || !anthropic) return handmatigeMomenten();
    const kind = b.kindNaam || 'jullie kleintje';
    const namen = b.gezin || [];
    const leeftijd = leeftijdTekst(b.geboren);
    try {
      const r = await anthropic.messages.create({
        model: 'claude-opus-4-8', max_tokens: 800,
        system: 'Je bedenkt warme, gratis gezinsmomenten voor thuis, voor een gezin met een heel jong kind. ' +
          'Veilig en zonder schermen. Antwoord uitsluitend met een JSON-array van precies 4 objecten {"titel","hoe"}, ' +
          'titel max 5 woorden, hoe max 40 woorden, in het Nederlands. Gebruik de namen die je krijgt.',
        messages: [{ role: 'user', content: 'Het kindje heet ' + kind + (leeftijd ? ' (' + leeftijd + ' oud)' : '') + '. ' +
          (namen.length ? 'De rest van het gezin: ' + namen.join(', ') + '.' : 'Verder weten we alleen dat papa of mama meedoet.') +
          ' Bedenk 4 leuke momenten voor het hele gezin samen.' }]
      });
      const tekst = (r.content || []).map(x => x.text || '').join('');
      const m = /\[[\s\S]*\]/.exec(tekst);
      const arr = m ? JSON.parse(m[0]) : null;
      const items = Array.isArray(arr) ? arr.slice(0, 4)
        .map(x => ({ titel: schoonTekst(x.titel, 60), hoe: schoonTekst(x.hoe, 300) }))
        .filter(x => x.titel && x.hoe) : [];
      if (!items.length) return handmatigeMomenten();
      b.momenten = { at: Date.now(), ai: true, bron: 'model', items };
      save();
      return { ok: true, ai: true, modus: 'model', bron: 'model', momenten: b.momenten };
    } catch (e) { return handmatigeMomenten(); }
  }

  return { baby: { boekVan, instellen, entryMaak, entryWeg, gezinZet, momentAi, favoriet, tijdlijn } };
};
