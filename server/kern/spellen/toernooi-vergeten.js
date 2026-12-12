/* Verwijdering van een lid uit toernooien. Lopende toernooien vervallen;
   afgeronde uitslagen houden geen ledenidentiteit of potjesverwijzing over. */
'use strict';
module.exports = ({ T, eigen, save }) => {
  /* Een lid dat zich laat verwijderen. Net als bij de potjes: zijn sleutel mag
     nergens blijven staan. Een lopend toernooi zonder hem is niet af te maken
     (een knockout met een gat), dus dat vervalt; bij een afgelopen toernooi
     blijft de uitslag staan met zijn plek als `(verwijderd)`. */
  function toernooiVergeet(key) {
    if (!key) return;
    const over = [];
    for (const t of T()) {
      const meedoen = t.spelers.includes(key) || t.uitgenodigd.includes(key);
      if (!meedoen) { over.push(t); continue; }
      if (t.status !== 'klaar') continue;             // lopend of wachtend: vervalt
      t.spelers = t.spelers.map(k => k === key ? null : k);
      t.uitgenodigd = t.uitgenodigd.filter(k => k !== key);
      if (t.winnaar === key) t.winnaar = null;
      t.paren = (t.paren || []).map(p => ({
        a: p.a === key ? null : p.a, b: p.b === key ? null : p.b, potje: null,
        winnaar: p.winnaar === key ? null : p.winnaar
      }));
      if (t.spelers.some(k => k)) over.push(t);        // niemand meer over: helemaal weg
    }
    eigen.zetBak('spelToernooien', over);
    save();
  }

  return { toernooiVergeet };
};
