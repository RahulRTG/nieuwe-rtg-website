/* De verkeersmeting en de bewust gekozen schakelstand. Leest het bestaande
   momentbeeld; meet noch bedient de bronnen zelf. */
'use strict';
const pct = (deel, van) => van ? Number((deel / van * 100).toFixed(3)) : null;
module.exports = ({ functies, D, stil, nuIso }) => {
  /* HET VERKEER van dit vermogen. Onder de vloer van de meting geen percentage:
     nul fouten op drie verzoeken ziet er groener uit dan elk echt cijfer. */
  function vanMeting(v, snap) {
    if (!snap.meting.ok) return stil('meting', snap.meting.waarom);
    const m = snap.meting.waarde;
    let verzoeken = 0, fouten = 0, client = 0, gedekt = 0;
    for (const c of v.categorieen) {
      const g = m.perCat.get(c);
      if (!g) continue;
      verzoeken += g.verzoeken; fouten += g.fouten5xx; client += g.clientfouten4xx; gedekt++;
    }
    const at = m.venster.sinds;
    if (verzoeken < m.vloer) {
      return { bron: 'meting', graad: 'onbekend', oordeel: null, at,
        getallen: { verzoeken, vloer: m.vloer, categorieen: gedekt },
        zin: 'te weinig verkeer in dit venster (' + verzoeken + ' van de ' + m.vloer +
          ' die nodig zijn) om er iets over te zeggen',
        zegtNiet: 'Dit is geen goed nieuws en geen slecht nieuws. Er is niets gemeten.' };
    }
    const p = pct(fouten, verzoeken);
    return { bron: 'meting', at, graad: 'gemeten',
      oordeel: p >= D.foutStoring ? 'storing' : p >= D.foutLet ? 'let op' : 'in orde',
      getallen: { verzoeken, fouten5xx: fouten, clientfouten4xx: client, foutpercentage: p, categorieen: gedekt },
      zin: verzoeken + ' verzoeken, ' + fouten + ' serverfouten (' + p + '%)',
      zegtNiet: 'De teller zit in het geheugen van dit proces en begint bij een herstart opnieuw; dit is ' +
        'dus geen maandcijfer. En hij telt verzoeken en geen uitkomsten -- een boeking die netjes met ' +
        'een 200 het verkeerde antwoord geeft, staat hier als gezond.' };
  }

  /* DE SCHAKELKAST. Uit is een KEUZE en geen storing, en dat onderscheid staat
     hier omdat het op elk ander bord verdwijnt: een dienst die bewust dicht
     staat, hoort niet als rood te lezen -- en ook niet als groen. */
  function vanSchakelaars(v, staat) {
    const ids = functies.FUNCTIES.filter(f => v.categorieen.includes(f.categorie));
    if (!ids.length) return null;
    const per = { aan: 0, uit: [], storing: [] };
    for (const f of ids) {
      const st = functies.functieStatus(f.id, staat || {});
      if (st === 'aan') per.aan++;
      else if (st === 'uit') per.uit.push(f.naam);
      else per.storing.push(f.naam);
    }
    const staan = (n) => n + (n === 1 ? ' staat' : ' staan');
    const delen = [per.aan + ' van de ' + ids.length + ' schakelaars ' + (per.aan === 1 ? 'staat' : 'staan') + ' aan'];
    if (per.uit.length) delen.push(staan(per.uit.length) + ' bewust uit');
    if (per.storing.length) delen.push(staan(per.storing.length) + ' op storing');
    return { bron: 'schakelaars', graad: 'gemeten', at: nuIso(),
      oordeel: per.storing.length ? 'storing' : null,
      getallen: { totaal: ids.length, aan: per.aan, uit: per.uit.length, storing: per.storing.length },
      uit: per.uit.slice(0, 8), storingen: per.storing.slice(0, 8),
      zin: delen.join(', '),
      zegtNiet: 'Een schakelaar die aan staat, zegt dat de deur open is -- niet dat er iemand achter ' +
        'zit. En uit is hier een keuze van een mens, geen defect.' };
  }

  return { vanMeting, vanSchakelaars };
};
