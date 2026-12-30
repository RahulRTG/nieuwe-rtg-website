  /* ---------- ledenprijsgarantie: een lid zag uw prijs elders lager ----------
     Op Home en niet onder Bestellingen: ook een zaak zonder kaart kan er een
     krijgen. Leeg blijft het blok weg. Beslissen is voor de manager. */
  const pgBedrag = n => new Intl.NumberFormat(document.documentElement.lang || undefined, { style:'currency', currency:'EUR' }).format(n);
  async function laadPrijsMeldingen(){
    const wrap = $('#prijsMeldingen'); if (!wrap) return;
    let lijst = [];
    try { lijst = (await API.call('/supplier/prijsgarantie', {})).meldingen || []; } catch(e){ Util.vervang(wrap, []); return; }
    const E = Util.el, mag = !!actor().manager;
    const stand = { ERKEND: T('pg.z.erkend','Erkend; RTG kijkt het na en daarna betaalt u het verschil'), BETWIST: T('pg.z.betwist','Betwist; RTG beoordeelt het'),
      RECHTGEZET: T('pg.z.recht','Betaald van uw RTG Pay-saldo'),
      VERVALLEN: T('pg.z.vervallen','Vervallen: de bestelling is teruggestort'), AFGEWEZEN: T('pg.z.af','Afgewezen door RTG') };
    const doe = async (pad, body, klaar) => {
      try { await API.call('/supplier/prijsgarantie/' + pad, body); toast(klaar); await refresh(); } catch(e){ toast(e.message); }
    };
    const kaart = m => {
      const stuk = pgBedrag(m.gezien / m.aantal);
      return E('div', { class: 'order', dataset: { pm: m.id } },
        E('div', { class: 'top' },
          E('div', {},
            E('div', { class: 'who' }, m.omschrijving + ' · ', E('span', { class: 'cn' }, m.codenaam || '')),
            E('div', { class: 'ref' }, (m.ref ? m.ref + ' · ' : '') + timeAgo(m.at))),
          E('div', { class: 'amt' }, pgBedrag(m.verschil))),
        E('p', { class: 'softline' }, T('pg.z.zag','Betaalde') + ' ' + pgBedrag(m.betaald / m.aantal) + ', ' + T('pg.z.bijU','zag bij u') + ' ' + stuk + ' ' +
          T('pg.z.perstuk','per stuk') + (m.bewijs ? '. ' + m.bewijs : '.')),
        m.status !== 'GEMELD' ? E('p', { class: 'softline' }, (m.status === 'RECHTGEZET' && !m.verrekend ? T('pg.z.goed','Goedgekeurd; gaat van uw RTG Pay-saldo zodra dat toereikend is') : stand[m.status]) + (m.reden ? ': ' + m.reden : ''))
          : mag ? E('div', { class: 'acts' },
            E('button', { class: 'obtn primary js-pgja', onclick: () => doe('erken', { id: m.id }, T('pg.z.ok','Erkend. Uw prijs is aangepast waar die op de kaart staat.')) },
              T('pg.z.klopt','Klopt, zet mijn prijs op') + ' ' + stuk + ' ' + T('pg.z.enbetaal','en betaal') + ' ' + pgBedrag(m.verschil)),
            E('button', { class: 'obtn warn js-pgnee', onclick: () => {
              const reden = window.prompt(T('pg.z.waarom','Waarom klopt dit niet? Het lid en RTG lezen uw antwoord.'));
              if (reden && reden.trim()) doe('betwist', { id: m.id, reden: reden.trim() }, T('pg.z.door','Doorgegeven aan RTG.'));
            } }, T('pg.z.nee','Klopt niet')))
          : E('p', { class: 'softline' }, T('pg.z.manager','Een manager van uw zaak antwoordt hierop.')));
    };
    const open = lijst.filter(m => m.status === 'GEMELD'), rest = lijst.filter(m => m.status !== 'GEMELD').slice(0, 5);
    Util.vervang(wrap, lijst.length ? [E('div', { class: 'card' },
      E('div', { class: 'tt-h' }, T('pg.z.kop','Ledenprijsgarantie')),
      E('p', { class: 'softline' }, T('pg.z.uitleg','Een lid zag uw eigen prijs lager dan in de app. Het gaat alleen om uw eigen prijzen. Klopt het, dan betaalt u het verschil van uw RTG Pay-saldo.')),
      open.concat(rest).map(kaart))] : []);
  }
