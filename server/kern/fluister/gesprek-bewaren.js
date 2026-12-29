/* Wat er van een beurt in het gespreksgeheugen van Rahul komt (./gesprek.js).
   Een plek, zodat de twee manieren van afsluiten dezelfde grens houden: wiste het
   lid zijn geheugen terwijl de beurt nog liep, dan komt zij er niet alsnog in. */
'use strict';
const { GENERATIE } = require('./gesprekscontext');

module.exports = ({ p, q, geheugen, save, nu }) => {
  const bewaar = (u, antwoord) => {
    p.gesprek.push({ u, a: String(antwoord).slice(0, 400), at: nu(), contextGeneratie: GENERATIE });
    p.gesprek = p.gesprek.slice(-5);
    save();
  };
  // het antwoord gaat ook het gespreksgeheugen in (laatste 5 beurten);
  // voorstel=true betekent: er staat iets klaar dat op "ja" wacht
  const klaar = (antwoord, gedaan, voorstel) => {
    /* Gewist: wat gedaan is, is gedaan en wordt gezegd; een voorstel vervalt.
       `geleerd` houdt de beurt ook uit de chat van de app. */
    const weg = geheugen();
    if (weg && voorstel) { p.wacht = null; p.wachtGeg = null; save(); return weg; }
    if (weg) return { ok: true, antwoord, gedaan: !!gedaan, voorstel: false, pakte: true, geleerd: true };
    bewaar(q, antwoord);
    return { ok: true, antwoord, gedaan: !!gedaan, voorstel: !!voorstel, pakte: true };
  };
  /* Sommige antwoorden mogen NIET in dit geheugen. Wat een lid intypt als
     antwoord op een vraag van Rahul is precies het soort gegeven dat in de
     kluis hoort -- een telefoonnummer, een adres -- en dit geheugen gaat bij
     de volgende beurt mee als context naar het model. Dan zou de omweg om de
     codenamen heen in het gesprek zelf zitten.

     klaarStil bewaart daarom Rahuls vraag wel en het antwoord van het lid
     niet: er komt een merkteken voor in de plaats. Het gesprek blijft
     leesbaar, de waarde blijft waar hij hoort. */
  const klaarStil = (antwoord, gedaan) => {
    if (geheugen()) return { ok: true, antwoord, gedaan: !!gedaan, pakte: true, geleerd: true };
    bewaar('[antwoord op een vraag van Rahul, niet bewaard]', antwoord);
    return { ok: true, antwoord, gedaan: !!gedaan, pakte: true };
  };
  return { klaar, klaarStil };
};
