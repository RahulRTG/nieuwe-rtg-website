/* Wat een lid van zijn vluchtorder te zien krijgt: de order zelf en een
   voorstel (de gevolgen voor de rest van de reis staan in ./gevolgen). Leest
   alleen. Interne velden (sleutel van het lid, herhaalsleutels) gaan er hier uit
   en nergens anders. */
'use strict';

const R = require('./order-regels');
const K = require('./order-keuzes');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const GEEN_BETALING = 'Er is niets afgerekend. RTG regelt in deze oefenversie geen betaling en geen ticket.';
const geld = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');

module.exports = (ctx) => {
  const { publiek } = ctx;
  const kort = v => ({ id: v.id, nummer: v.nummer, bestemming: v.bestemming, datum: v.datum, tijd: v.tijd });

  /* De papieren voor een tussenstop. Een indicatie, en dat staat erbij. */
  function papierVan(o) {
    let w = null; try { w = ctx.reiswijzerVan(o.plaats); } catch (e) { w = null; }
    const kop = o.bagage === 'door' ? 'U blijft hier meestal op de luchthaven. ' : 'U moet hier het land in. ';
    return kop + (w && w.ok ? w.naam + ': ' + w.visum.tekst + ' (indicatie voor een Nederlands paspoort).' : 'De regels van dit land kennen we niet; kijk na of u een visum of transitvisum nodig heeft.');
  }
  const verbinding = (l, id) => { const vb = id && V.verbinding(l, id); return vb ? B.beeld(vb, papierVan) : null; };
  /* Een geboekte richting houdt de prijs van toen: de verkoper mag de zijne daarna
     veranderen. Zijn eigen munt hoort bij zijn prijs van nu, en vervalt dan. */
  function geboekt(l, o, r) {
    const b = verbinding(l, o[r]), wie = o.reizigers.find(x => !x.weg) || o.reizigers[0], prijzen = wie[r] ? wie[r].prijzen : [];
    if (b) b.delen.forEach((d, i) => { if (prijzen[i] != null && prijzen[i] !== d.prijs) Object.assign(d, { prijs: prijzen[i], valuta: null }); });
    return b;
  }
  /* `nieuw` is het eerste stuk dat anders is dan nu. Wie al onderweg is, heeft
     niets aan de tijd van een vlucht die al weg is. */
  function keuze(vb, was) {
    const al = V.ids(was), b = B.beeld(vb, papierVan), d = b.delen.find(x => !al.includes(x.id)) || b.delen[0];
    return Object.assign(b, { bestemming: R.laatste(vb).naar, prijs: V.prijs(vb), bron: V.bron(vb), nieuw: { nummer: d.nummer, van: d.van, datum: d.vertrek.datum, tijd: d.vertrek.tijd, nlTijd: d.vertrek.nlTijd, eerste: d === b.delen[0] } });
  }

  /* Hoe een richting ervoor staat, in de woorden van het lid. */
  function standVan(l, o, r) {
    const st = R.stand(l, o, r);
    return st.weg ? 'onbekend' : st.vervallen ? 'vlucht-vervallen' : st.teLaat ? 'terugreis-gemist' : st.teKort ? 'overstap-gemist' : 'actief';
  }
  /* `kaal`: zonder de zoektocht naar andere vluchten, voor lijsten. */
  function beeld(l, o, kaal) {
    const vb = V.verbinding(l, o.heen), leeft = o.status === 'actief', zoek = leeft && !kaal, t = vb && B.tijden(vb);
    const eerste = vb && publiek(vb.vluchten[0]), keus = zoek ? K.keuzes(l, o) : { heen: [], terug: [], eerstTerug: false, balie: [] };
    return { id: o.id, versie: o.versie, status: leeft && vb ? standVan(l, o, 'heen') : o.status, terugStatus: o.terug ? (leeft ? standVan(l, o, 'terug') : o.status) : null,
      vlucht: vb ? Object.assign(eerste, { id: vb.id, nummer: t.nummer, bestemming: t.bestemming, stad: ctx.stadVan(t.bestemming), landt: t.landt, datum: t.datum, tijd: t.tijd }) : null,
      heen: geboekt(l, o, 'heen'), terug: geboekt(l, o, 'terug'), totaal: R.totaal(o), terugTotaal: R.levend(o).reduce((n, r) => n + R.prijsVan(r.terug), 0), betaling: GEEN_BETALING,
      reizigers: o.reizigers.map(r => ({ nr: r.nr, prijs: R.prijsVan(r.heen) + R.prijsVan(r.terug), weg: !!r.weg, boekingId: r.heen.boekingen[0],
        boekingen: r.heen.boekingen.concat(r.terug ? r.terug.boekingen : []), status: (l.boekingen.find(b => b.id === r.heen.boekingen[0]) || {}).status || 'onbekend' })),
      alternatieven: keus.heen.map(x => keuze(x, o.heen)), terugAlternatieven: keus.terug.map(x => keuze(x, o.terug)), eerstTerug: keus.eerstTerug, balie: keus.balie,
      terugOpties: zoek ? K.terugOpties(l, o).map(x => { const k = keuze(x); return { id: k.id, nummer: k.nummer, overstappen: k.overstappen, minuten: k.minuten, prijs: k.prijs, bron: k.bron, nieuw: k.nieuw }; }) : [],
      historie: o.historie.map(h => ({ wat: h.wat, at: h.at, vertrek: h.vertrek || null, nacht: h.nacht || null, terug: h.terug || null, over: h.over || [], was: h.was ?? null, wordt: h.wordt ?? null, uitleg: h.uitleg || '' })) };
  }

  /* Wie bij pech wat betaalt. Kiest een lid zelf iets anders, dan is het gewoon
     een prijsverschil, ook als er elders in zijn reis iets misging. */
  function toelichting(p) {
    return [watHetKost(p), p.later ? naAnnuleren(p.later, p.samen ? (p.richting === 'heen' ? ' voor uw hele reis' : ' voor deze terugreis') : '') : '',
      p.los ? 'Uw heenreis en ' + (p.richting === 'heen' ? 'uw' : 'deze') + ' terugreis horen niet bij elkaar: mist u de terugreis door een late landing, dan betaalt u zelf een nieuwe.' : '',
      p.bagage ? 'U leverde al bagage in. Vraag bij de bagagebalie wat daarmee gebeurt.' : ''].filter(Boolean).join(' ');
  }
  /* Wat annuleren na deze wijziging oplevert, en wat het nu is als dat anders is. Bij een
     heen- en terugreis staat erbij of dit over de hele reis gaat of alleen over de terugreis. */
  function naAnnuleren({ nu, straks }, waarvoor) {
    const dan = straks.zeker ? 'krijgt u' + waarvoor + ' volgens de voorwaarden zeker ' + geld(straks.zeker) + ' terug' + (straks.onbekend ? '; van ' + geld(straks.onbekend) + ' is dat niet bekend' : '')
      : straks.onbekend ? 'is niet bekend of u' + waarvoor + ' iets terugkrijgt' : 'krijgt u' + waarvoor + ' volgens de voorwaarden niets terug';
    const gelijk = nu.zeker === straks.zeker && (nu.onbekend === straks.onbekend || (!nu.zeker && nu.onbekend && straks.onbekend));
    return 'Annuleert u daarna nog, dan ' + dan + (gelijk ? '' : '; nu is dat ' + (nu.zeker ? geld(nu.zeker) + (nu.onbekend ? ', en van nog ' + geld(nu.onbekend) + ' is het niet bekend' : '') : nu.onbekend ? 'niet bekend' : 'niets')) + '.';
  }
  function watHetKost(p) {
    if (p.pech && p.verloren) return (p.teLaat && !p.deels ? 'U haalt uw terugreis niet, en de vervoerder daarvan staat niet in voor uw heenreis. ' : 'Een deel van uw reis viel onder een zelfstandige overstap. ') + (p.houdt ? 'Van die vluchten telt volgens de voorwaarden ' + geld(p.houdt) + ' nog mee' + (p.kwijt ? ' en vervalt ' + geld(p.kwijt) : '') + '. Nieuwe betaalt u zelf.'
      : 'Die vluchten' + (p.kwijt ? ' (' + geld(p.kwijt) + ')' : '') + ' vervallen, en nieuwe betaalt u zelf.') + ' Kijk of uw reisverzekering dit dekt.' + (p.verschil < 0 ? ' Wat u werkelijk terugkrijgt, hangt af van de voorwaarden van de vervoerder.' : '');
    if (p.pech) return p.mee ? 'Bij deze terugreis past geen andere heenreis. ' + (p.verschil ? 'De vervoerder van uw heenreis boekt zijn deel van de terugreis kosteloos om; voor de rest betaalt u het verschil in prijs.' : 'Beide horen bij dezelfde vervoerder of afspraak; de terugreis omboeken kost u niets extra.')
      : p.vervallen ? 'De vervoerder heeft een deel geschrapt; omboeken kost u niets extra.' : p.teLaat ? 'U haalt uw terugreis niet door een late landing; omboeken kost u niets extra.' : 'U mist een beschermde overstap; omboeken kost u niets extra.';
    if (p.terug && p.terug.onbekend && !p.terug.zeker && !p.terug.kwijt) return 'Wat u van de ' + geld(p.terug.onbekend) + ' terugkrijgt is niet bekend. Vraag dat de vervoerder.';
    if (p.terug) return ['Volgens de voorwaarden krijgt u ' + geld(p.terug.zeker) + ' terug', p.terug.kwijt ? 'niet terug: ' + geld(p.terug.kwijt) : '', p.terug.onbekend ? 'nog niet bekend: ' + geld(p.terug.onbekend) + ', vraag dat de vervoerder' : ''].filter(Boolean).join('; ') + '.';
    return p.verschil < 0 ? 'Dit is het verschil in prijs. Wat u werkelijk terugkrijgt, hangt af van de voorwaarden van de vervoerder.' : '';
  }
  const planBeeld = p => ({ soort: p.soort, richting: p.richting, reizigers: p.nrs, oudTotaal: p.oudTotaal, nieuwTotaal: p.nieuwTotaal,
    verschil: p.verschil, versie: p.versie, kenmerk: p.kenmerk, naar: p.naar ? keuze(p.naar, p.was) : null, kwijt: p.kwijt, terug: p.terug, toelichting: toelichting(p),
    annuleren: p.soort === 'terug-erbij' ? B.annuleren(p.naar, 'deze terugreis') : null, betaling: GEEN_BETALING });
  return { beeld, planBeeld, toelichting, kort, papierVan, GEEN_BETALING };
};
