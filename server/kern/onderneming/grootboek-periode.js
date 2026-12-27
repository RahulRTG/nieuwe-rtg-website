'use strict';
const V = require('./grootboek-vorm');
const { bronControle } = require('./grootboek-bronnen');
function periodeControle(gb, bronnen, bank, periode, opgaven = []) {
  const balans = V.proefbalans(gb, periode), controle = bronControle(gb, bronnen, periode);
  const open = controle.open.map(s => ({ soort: s.stand, bronId: s.id, uitleg: s.naam }));
  if (!V.vanaf(gb)) open.push({ soort: 'opening-ontbreekt', uitleg: 'Er is geen gecontroleerde openingsbalans vastgelegd.' });
  const rekeningen = balans.filter(r => ['1000', '1010', '1020'].includes(r.code));
  const banken = [];
  const aansluitingen = [];
  for (const rekening of ['1100', '1600']) {
    const posten = controle.alle.filter(s => s.controle?.rekening === rekening && (!V.datum(s.datum) || s.datum.slice(0, 7) <= periode) && s.stand !== 'dubbele-bron');
    const bekend = posten.every(s => s.controle.bekend && Number.isSafeInteger(s.controle.saldoMinor));
    const som = bekend ? posten.reduce((n, s) => n + BigInt(s.controle.saldoMinor), 0n) : null;
    const bronSaldo = som !== null && som <= BigInt(Number.MAX_SAFE_INTEGER) && som >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(som) : null;
    const boekSaldo = balans.find(r => r.code === rekening).saldoMinor * (rekening === '1600' ? -1 : 1);
    const verschil = bronSaldo === null ? null : boekSaldo - bronSaldo;
    aansluitingen.push({ rekening, boekSaldo, bronSaldo, verschil, posten: posten.length });
    if (verschil !== 0) open.push({ soort: 'subadministratieverschil', rekening,
      uitleg: (rekening === '1100' ? 'Debiteuren' : 'Crediteuren') + ': grootboek en bronopgaven sluiten niet aan, of een historische betaaldatum ontbreekt.' });
  }
  for (const r of rekeningen) {
    const opening = V.boekingen(gb).filter(b => b.soort === 'opening' && b.datum.slice(0, 7) === periode)
      .flatMap(b => b.regels).filter(p => p.rekening === r.code).reduce((n, p) => n + p.debetMinor - p.creditMinor, 0);
    const boekBegin = r.beginMinor + opening, boekEind = r.saldoMinor;
    if (r.code === '1000') {
      const compleet = bank?.beschikbaar && bank.compleet;
      const beginVerschil = compleet ? boekBegin - bank.beginMinor : null;
      const eindVerschil = compleet ? boekEind - bank.eindMinor : null;
      banken.push({ rekening: r.code, herkomst: 'RTG-rekening', boekBegin, boekEind,
        bronBegin: bank?.beginMinor ?? null, bronEind: bank?.eindMinor ?? null, beginVerschil, eindVerschil });
      if (!compleet || beginVerschil !== 0 || eindVerschil !== 0) open.push({ soort: 'bankverschil', rekening: r.code,
        uitleg: compleet ? 'Begin- of eindsaldo sluit niet aan op de RTG-rekening.' : 'Een volledig RTG-afschrift ontbreekt.' });
    } else if (r.debetMinor || r.creditMinor || r.beginMinor) {
      const opgave = opgaven.find(x => x.rekening === r.code);
      const geldig = opgave && V.bedrag(opgave.beginMinor) && V.bedrag(opgave.eindMinor) && V.tekst(opgave.referentie, 160);
      banken.push({ rekening: r.code, herkomst: 'Handmatig gecontroleerd afschrift of kasstaat', boekBegin, boekEind,
        bronBegin: geldig ? opgave.beginMinor : null, bronEind: geldig ? opgave.eindMinor : null,
        beginVerschil: geldig ? boekBegin - opgave.beginMinor : null, eindVerschil: geldig ? boekEind - opgave.eindMinor : null });
      if (!geldig || opgave.beginMinor !== boekBegin || opgave.eindMinor !== boekEind)
        open.push({ soort: 'afschriftverschil', rekening: r.code, uitleg: 'Geef de gecontroleerde begin- en eindstand met bewijsreferentie; verschillen blokkeren afsluiten.' });
    }
  }
  const integriteit = V.journaalControle(gb);
  if (!integriteit) open.push({ soort: 'journaal-afwijking', uitleg: 'De hashketen of een boeking is ongeldig.' });
  const bronVersie = V.hash({ bronnen: controle.selectie.map(s => ({ id: s.id, bronVersie: s.bronVersie || null, stand: s.stand, boekingId: s.boekingId || null })), aansluitingen, bank });
  return { periode, balans, banken, aansluitingen, open, integriteit, bronVersie,
    bronnen: controle.selectie.length, boekingen: V.boekingen(gb).filter(b => b.datum.slice(0, 7) === periode).length,
    herkomst: 'Afsluiting van de aangesloten EUR-bronnen vanaf de opgegeven openingsdatum. Menselijke classificaties en volledigheidsverklaring blijven herkenbaar.' };
}
module.exports = { periodeControle };
