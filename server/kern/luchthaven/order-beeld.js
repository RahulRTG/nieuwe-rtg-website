/* Wat een lid van zijn vluchtorder te zien krijgt: de order zelf en een
   voorstel (de gevolgen voor de rest van de reis staan in ./gevolgen). Leest
   alleen. Interne velden (sleutel van het lid, herhaalsleutels) gaan er hier uit
   en nergens anders. */
'use strict';

const R = require('./order-regels');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const GEEN_BETALING = 'Er is niets afgerekend. RTG regelt in deze oefenversie geen betaling en geen ticket.';
const geld = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');

module.exports = (ctx) => {
  const { vandaag, publiek } = ctx;
  const kort = v => ({ id: v.id, nummer: v.nummer, bestemming: v.bestemming, datum: v.datum, tijd: v.tijd });

  /* De papieren voor een tussenstop. Een indicatie, en dat staat erbij. */
  function papierVan(o) {
    let w = null; try { w = ctx.reiswijzerVan(o.plaats); } catch (e) { w = null; }
    const kop = o.bagage === 'door' ? 'U blijft hier meestal op de luchthaven. ' : 'U moet hier het land in. ';
    return kop + (w && w.ok ? w.naam + ': ' + w.visum.tekst + ' (indicatie voor een Nederlands paspoort).' : 'De regels van dit land kennen we niet; kijk na of u een visum of transitvisum nodig heeft.');
  }
  const verbinding = (l, id) => { const vb = id && V.verbinding(l, id); return vb ? B.beeld(vb, papierVan) : null; };
  const keuze = vb => Object.assign(B.beeld(vb, papierVan), { bestemming: R.laatste(vb).naar, prijs: V.prijs(vb) });

  /* Hoe een richting ervoor staat, in de woorden van het lid. */
  function standVan(l, o, r) {
    const st = R.stand(l, o, r);
    return st.weg ? 'onbekend' : st.vervallen ? 'vlucht-vervallen' : st.teKort ? 'overstap-gemist' : 'actief';
  }
  /* `kaal`: zonder de zoektocht naar andere vluchten, voor lijsten. */
  function beeld(l, o, kaal) {
    const vb = V.verbinding(l, o.heen), leeft = o.status === 'actief', zoek = leeft && !kaal, t = vb && B.tijden(vb);
    const eerste = vb && publiek(vb.vluchten[0]);
    return { id: o.id, versie: o.versie, status: leeft && vb ? standVan(l, o, 'heen') : o.status, terugStatus: o.terug ? (leeft ? standVan(l, o, 'terug') : o.status) : null,
      vlucht: vb ? Object.assign(eerste, { id: vb.id, nummer: t.nummer, bestemming: t.bestemming, landt: t.landt }) : null,
      heen: verbinding(l, o.heen), terug: verbinding(l, o.terug), totaal: R.totaal(o), terugTotaal: R.levend(o).reduce((n, r) => n + R.prijsVan(r.terug), 0), betaling: GEEN_BETALING,
      reizigers: o.reizigers.map(r => ({ nr: r.nr, prijs: R.prijsVan(r.heen) + R.prijsVan(r.terug), weg: !!r.weg, boekingId: r.heen.boekingen[0],
        boekingen: r.heen.boekingen.concat(r.terug ? r.terug.boekingen : []), status: (l.boekingen.find(b => b.id === r.heen.boekingen[0]) || {}).status || 'onbekend' })),
      alternatieven: zoek && vb ? R.alternatieven(l, o, 'heen', vandaag()).map(keuze) : [],
      terugAlternatieven: zoek && o.terug ? R.alternatieven(l, o, 'terug', vandaag()).map(keuze) : [],
      terugOpties: zoek ? R.terugOpties(l, o, vandaag()).map(keuze) : [],
      historie: o.historie.map(h => ({ wat: h.wat, at: h.at })) };
  }

  function toelichting(p) {
    if (p.soort === 'verplaats' && (p.vervallen || p.teKort)) return p.verschil === 0 && !p.kwijt ? (p.vervallen ? 'De vlucht is geschrapt; omboeken kost u niets extra.' : 'U mist een beschermde overstap; omboeken kost u niets extra.')
      : 'Een deel van uw reis viel onder een zelfstandige overstap. Die vluchten (' + geld(p.kwijt) + ') vervallen, en nieuwe betaalt u zelf. Kijk of uw reisverzekering dit dekt.';
    if (p.terug) return ['Volgens de voorwaarden krijgt u ' + geld(p.terug.zeker) + ' terug', p.terug.kwijt ? 'niet terug: ' + geld(p.terug.kwijt) : '', p.terug.onbekend ? 'nog niet bekend: ' + geld(p.terug.onbekend) + ', vraag dat de airline' : ''].filter(Boolean).join('; ') + '.';
    return p.verschil < 0 ? 'Dit is het verschil in prijs. Wat u werkelijk terugkrijgt, hangt af van de voorwaarden van de airline.' : '';
  }
  const planBeeld = p => ({ soort: p.soort, richting: p.richting, reizigers: p.nrs, oudTotaal: p.oudTotaal, nieuwTotaal: p.nieuwTotaal,
    verschil: p.verschil, versie: p.versie, naar: p.naar ? keuze(p.naar) : null, kwijt: p.kwijt, terug: p.terug, toelichting: toelichting(p), betaling: GEEN_BETALING });
  return { beeld, planBeeld, kort, papierVan, GEEN_BETALING };
};
