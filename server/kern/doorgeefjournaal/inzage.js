/* Inzage en telling van het doorgeefjournaal uit venster of bewaard boek.
   Filteren gebeurt vóór afkappen; opslag en aanmelding houden hun eigenaar. */
'use strict';
module.exports = ({ boek, rij, venster }) => {
  /* Lezen: het venster is de bron voor "wat gebeurt er nu", het bewaarde deel
     voor "wat gebeurde er gisteren". Standaard het venster, want dat is waar
     iemand naar kijkt als hij het scherm opent. */
  function lees({ bron, richting, alleenMislukt, zoek, max } = {}) {
    const grens = Math.min(Math.max(Number(max) || 200, 1), 1000);
    /* Uit het bestand halen we ruim: er wordt hieronder nog gefilterd, en wie
       op 'mislukt' zoekt wil niet dat de filter pas na de afkapping komt. */
    const bewaard = () => (boek ? boek.lees(grens * 20) : rij());
    const uit = (bron === 'bewaard' ? bewaard() : venster).slice();
    const f = uit.filter(r =>
      (!richting || r.richting === richting) &&
      (!alleenMislukt || r.mislukt) &&
      (!zoek || (r.wat + ' ' + (r.wie || '')).toLowerCase().includes(String(zoek).toLowerCase())));
    return { ok: true, bron: bron === 'bewaard' ? 'bewaard' : 'venster', totaal: f.length, regels: f.slice(-grens).reverse() };
  }

  /* Een samenvatting waar je in een oogopslag aan ziet of er iets speelt: hoeveel
     erin, hoeveel eruit, en vooral hoeveel er MISLUKTE. Dat laatste getal is het
     hele punt van dit journaal. */
  function beeld() {
    const tel = (f) => venster.filter(f).length;
    return {
      ok: true,
      venster: venster.length,
      bewaard: boek ? boek.aantal() : rij().length,
      in: tel(r => r.richting === 'in'),
      uit: tel(r => r.richting === 'uit'),
      mislukt: tel(r => r.mislukt),
      uitMislukt: tel(r => r.richting === 'uit' && r.mislukt),
      oudste: venster.length ? venster[0].t : null
    };
  }

  return { lees, beeld };
};
