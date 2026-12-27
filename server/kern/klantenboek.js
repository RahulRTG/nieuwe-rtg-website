/* HET KLANTENBOEK: wie kocht er bij deze zaak, op codenaam.

   Dit stond al in kern/vakwerk/pro2.js, maar alleen voor de vakgenres. Elke
   andere zaak -- een restaurant, een winkel, een hotel -- had geen klantenboek,
   terwijl de vraag "wie zijn mijn klanten" niet aan een genre hangt. Het staat
   nu hier, en Vakwerk gebruikt deze en houdt er geen eigen op na (lat-regel 4).

   TWEE DINGEN ZIJN BEWUST ZO GEBLEVEN:

   - DE OPSLAGSLEUTEL BLIJFT `vakKlantNotities`. De notities die zaken al
     hebben geschreven staan daar, en een mooiere naam is geen reden om data te
     verhuizen. Een migratie die niets oplost is puur risico.
   - HET DRAAIT OP CODENAAM. Dit boek kent geen echte namen, en dat is geen
     tekortkoming maar het ontwerp: klantdata draait op codenamen, echte namen
     staan in de gescheiden kluis. Een CRM is precies de plek waar dat anders
     stilletjes zou sneuvelen.

   WAT ER WEL IS VERANDERD: bonnen tellen nu mee. Het oude boek keek alleen naar
   boekingen, dus wie bij dezelfde zaak at maar niet boekte, bestond niet. Een
   klant is een klant, langs welke weg hij ook kocht. */
'use strict';

/* De dag die telt voor een transactie: betaald, anders afgerond, anders
   aangemaakt. Stond in vakwerk/index.js; die haalt hem nu hier op, zodat er
   maar een definitie is van "wanneer was dit". */
const geldDag = (b) => String((b && (b.paidAt || b.finishedAt || b.at)) || '').slice(0, 10);

const rond = (n) => Math.round(n * 100) / 100;
const heelnaam = require('../lib/heelnaam');

module.exports = ({ db, save, scho, boekingenVanZaak, ordersVanZaak }) => {

  const eigen = require('./eigencollectie')({ db, domein: 'kern/klantenboek', bezit: { vakKlantNotities: 'kaart' } });
  /* Lezen schept niets: het boek openen van een zaak zonder notities laat geen
     lege rij achter (op PostgreSQL is dat een geweigerd verzoek, een 500). */
  const notsKijk = (code) => eigen.kijk('vakKlantNotities')[code] || {};
  const nots = (code) => {
    const alles = eigen.bak('vakKlantNotities');
    return (alles[code] = alles[code] || {});
  };

  /* Alles wat deze zaak aan transacties heeft, uit beide bronnen. Een boeking
     die nog op betaling wacht telt niet: dat is een voornemen en geen klant.
     Dezelfde grens als in kern/onderneming/beeld.js. */
  function transacties(code) {
    const uit = [];
    for (const b of (boekingenVanZaak(code) || [])) {
      if (!b || !b.customerCodename || b.status === 'wacht-op-betaling') continue;
      uit.push(b);
    }
    for (const o of (ordersVanZaak(code) || [])) {
      if (!o || !o.customerCodename) continue;
      uit.push(o);
    }
    return uit;
  }

  /* Het boek: per codenaam de historie, de omzet en de eigen notitie.
     Gesorteerd op omzet, dan op aantal -- wie het meest bijdraagt staat boven. */
  function klantenboek(code) {
    const per = new Map();
    for (const b of transacties(code)) {
      const k = per.get(b.customerCodename) ||
        { codenaam: b.customerCodename, aantal: 0, omzet: 0, laatste: null, eerste: null };
      k.aantal++;
      /* `paid` betekent sinds de tegenboeking "er IS betaald" en niet "het geld
         ligt hier". Zonder `refunded` ernaast blijft een teruggestorte bon in de
         omzet van deze klant staan -- en dit boek SORTEERT op omzet, dus de
         volgorde klopt dan ook niet meer. */
      if (b.paid && !b.refunded) k.omzet = rond(k.omzet + (Number(b.price) || Number(b.total) || 0));
      const dag = geldDag(b);
      if (dag && (!k.laatste || dag > k.laatste)) k.laatste = dag;
      if (dag && (!k.eerste || dag < k.eerste)) k.eerste = dag;
      per.set(b.customerCodename, k);
    }
    const n = notsKijk(code);
    return [...per.values()]
      .map(k => Object.assign({}, k, { notitie: n[k.codenaam] || null }))
      .sort((a, b) => (b.omzet - a.omzet) || (b.aantal - a.aantal));
  }

  function klantNotitie(code, body) {
    const codenaam = scho((body || {}).codenaam, 60);
    if (!codenaam) return { status: 400, error: 'Voor welke klant is de notitie?' };
    const tekst = scho((body || {}).tekst, 200);
    const n = nots(code);
    if (tekst) n[codenaam] = tekst; else delete n[codenaam];
    save();
    return { status: 200, ok: true };
  }

  /* VERGETEN (AVG art. 17). Een notitie gaat alleen over haar klant; laat die zijn gegevens
     verwijderen, dan gaat zij weg, ook als de zaak zijn codenaam in kleine letters intypte. In
     een notitie over een ander gaat alleen zijn naam eruit.
     Geen save(): kern/vergeten.js legt een wissing in een keer vast. */
  function vergeet(codenaam) {
    const naam = heelnaam(codenaam);
    let weg = 0;
    for (const code of Object.keys(codenaam ? eigen.kijk('vakKlantNotities') : {})) {
      const alles = eigen.bak('vakKlantNotities'), n = alles[code] || {}, vanHem = Object.keys(n).filter((wie) => naam.noemt(wie));
      for (const wie of vanHem) { delete n[wie]; weg++; }
      if (vanHem.length && !Object.keys(n).length) delete alles[code];
      for (const wie of Object.keys(n)) if (naam.noemt(n[wie])) n[wie] = naam.zonder(n[wie], heelnaam.WEG);
    }
    return weg;
  }

  return { klantenboek, klantNotitie, klantTransacties: transacties, vergeet };
};

module.exports.geldDag = geldDag;
