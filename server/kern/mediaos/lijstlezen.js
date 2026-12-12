/* Leesweg van afspeellijsten: geen save, tabelaanmaak of schrijfrecht.
   Gedeeld betekent lezen met de eigen sessie, niet meekijken als eigenaar.
   De ontvangerslijst is uitsluitend voor de eigenaar; een ontbrekende
   codenaam verandert nooit wie de eigenaar is. */
'use strict';

module.exports = ({ kijk, leesRij, kort, vindGedeeld, delen, catalogus,
  codenaamVan, MAX_LIJSTEN, MAX_PER_LIJST }) => {
  /* ---- lezen ----
     Alles wat een lijst TOONT komt uit de catalogus met de sessie van de
     lezer. Een stuk dat weg is of achter een dichte deur staat, komt daarom
     niet als kaart terug maar als regel in `verdwenen` -- met de reden die de
     catalogus zelf geeft, niet met een eigen verzinsel. */
  function een(sess, lijstId) {
    let l = kijk(sess.key, lijstId), van = null;
    const ikEigenaar = !!l;
    if (!l) {
      const g = vindGedeeld(sess.key, lijstId);
      if (!g) return { status: 404, error: 'Deze lijst bestaat niet.' };
      l = g.lijst; van = codenaamVan ? codenaamVan(g.eigenaar) : null;
    }
    const wereld = catalogus.alles(sess);
    const kaart = new Map(wereld.rijen.map(r => [r.id, r]));
    const stukken = [], verdwenen = [];
    for (const x of (l.stukken || [])) {
      const s = kaart.get(x.id);
      if (s) stukken.push(Object.assign({}, s, { erinOp: x.at }));
      else verdwenen.push({ id: x.id, vorm: (catalogus.deelId(x.id) || {}).vorm || null, erinOp: x.at });
    }
    const lijst = kort(l);
    if (!ikEigenaar) delete lijst.gedeeldMet;
    return { status: 200, lijst, stukken, verdwenen,
      ikEigenaar, van,
      buiten: wereld.buiten || [],
      uitleg: verdwenen.length
        ? verdwenen.length + ' stuk(ken) uit deze lijst zijn er niet meer voor u: weggehaald door de maker, of achter een deur die nu dicht staat. Ze blijven staan tot u ze weghaalt.'
        : 'Alles in deze lijst is er nog.' };
  }
  /* Mijn lijsten, en de lijsten die iemand MET MIJ deelde. Twee aparte velden
     en niet een lijst met een vlaggetje: het zijn twee verschillende dingen --
     de ene mag ik veranderen, de andere alleen lezen. */
  function alle(sess) {
    return { status: 200, lijsten: leesRij(sess.key).map(kort), metMij: delen.metMij(sess.key), max: MAX_LIJSTEN, maxPerLijst: MAX_PER_LIJST,
      uitleg: 'Een lijst die met u is gedeeld, leest u: alleen de eigenaar verandert hem. En u ziet er alleen ' +
        'de stukken in die ook voor u opengaan.' };
  }

  return { een, alle };
};
