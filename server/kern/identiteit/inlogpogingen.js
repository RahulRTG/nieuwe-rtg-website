'use strict';

/* De gedeelde pogingenteller voor wachtwoorden en tweede factoren. Hij kent
   geen accounts, sessies of opslag; de afnemer bepaalt zijn emmers en grens.
   Het onderhoud krijgt dezelfde Map en mag alleen verlopen, stille emmers
   opruimen (opzet/onderhoud.js). Alarmen en waarschuwingen gaan naar de
   bestaande beveiligingslaag via twee expliciete handelingen. */
module.exports = function maakInlogPogingen({ meld, waarschuw }) {
  /* Inlogpogingen afremmen: per emmer hooguit tien mislukkingen (of de grens die
     de aanroeper meegeeft), daarna vijf minuten wachten. Geldt voor wachtwoorden
     en toegangscodes.

     WAT EEN EMMER IS, BEPAALT WAT DE REM KAN. Een emmer op IP+account remt tien
     gokken van EEN bron op EEN account -- en niets anders. Veertig bronnen op
     hetzelfde account zijn veertig verse emmers, dus een verspreide aanval loopt
     er ongehinderd langs. Daarom hangt de inlog nu ook een emmer op de bron
     alleen en een op het doel alleen (routes/auth/inlog.js), net zoals de
     passkey-kant dat al deed. Gemeten voor de reparatie: 40 gokken op een account
     vanaf 40 adressen leverden nul remmen op.

     DE GRENS IS PER AANROEP INSTELBAAR omdat de emmers niet dezelfde schade
     aanrichten als ze onterecht dichtgaan. Een emmer op IP+account raakt alleen
     de aanvaller; een emmer op de bron alleen kan een heel kantoor achter een
     NAT-adres treffen, en een emmer op het doel alleen kan een vreemde gebruiken
     om iemands account dicht te houden. Die twee staan dus ruimer, en het slot
     duurt bewust maar vijf minuten. */
  const loginFails = new Map(); // bucket -> { n, until, laatst }
  function tooManyTries(res, bucket) {
    const f = loginFails.get(bucket);
    if (f && f.until > Date.now()) {
      res.status(429).json({ error: 'Te veel pogingen. Probeer het over een paar minuten opnieuw.' });
      return true;
    }
    return false;
  }
  /* DE BUCKET IS DE DEUR, DE BRON IS DE AANVALLER -- EN DAT ZIJN TWEE DINGEN.

     `bucket` is waar geteld wordt voor de snelheidsrem, en die is met opzet fijn:
     'auth:<ip>:<account>' (kern/identiteit/wachtwoordrem.js). Het account hoort
     daarin, want anders zet iemand het account van een ander op slot.

     `bron` is WIE er klopt. Die gaat apart mee naar het beveiligingsjournaal,
     want de noodrem daar stelt een andere vraag: hoeveel AANVALLERS zijn er?
     Telde je daar buckets, dan is een script vanaf een adres dat zes namen
     probeert -- credential stuffing, de meest gewone aanval die er is -- goed
     voor zes "bronnen", en ging het hele platform in onderhoud. Zonder ook maar
     een account te raken. Zie server/beveiliging.js bij noodrem() en
     test/noodrem-bron.test.js.

     Wie geen bron meegeeft valt terug op de bucket. Dat is de oude, te
     schrikachtige stand -- veilig maar luidruchtig -- en hij zegt het er ook bij,
     zodat een vergeten aanroep opvalt in plaats van stil de noodrem te voeden.

     De GRENS staat los van allebei: de deur van een lid gaat na tien pogingen
     dicht, maar een emmer die een heel adres of een heel doelwit telt heeft er
     meer nodig voor hij iemand onterecht buitensluit. Wie niets meegeeft krijgt
     tien. */
  let bronLoosGemeld = false;
  function noteFailedTry(bucket, bron, limiet, soort) {
    const grens = Number(limiet) > 0 ? Number(limiet) : 10;
    const f = loginFails.get(bucket) || { n: 0, until: 0 };
    f.n += 1;
    /* WANNEER DEZE TELLER MOCHT VERVALLEN WAS EEN GAT. De opruimlus gooide elke
       vijf minuten alles weg wat niets tegenhield -- ook een emmer die nog aan
       het tellen was. Daarmee was de regel in de praktijk "negen mislukkingen per
       opruimronde", en wie zijn gokken doseerde kwam nooit aan de grens. Sinds
       hier een tijdstempel bij staat, ruimt de lus alleen op wat ook echt stil
       is (zie opzet/start.js). */
    f.laatst = Date.now();
    if (f.n >= grens) {
      f.until = Date.now() + 5 * 60000; f.n = 0;
      if (!bron && !bronLoosGemeld) {
        bronLoosGemeld = true;
        try { waarschuw('noteFailedTry zonder bron (' + String(bucket).split(':')[0] +
          '): de noodrem telt deze deur als aparte aanvaller. Geef req.ip mee.'); } catch (e) {}
      }
      /* De rem sloeg aan. Een eigen `soort` meldt het als waarschuwing en NIET als
         brute force, dus zonder noodrem (kern/identiteit/tweedestap-rem.js, N4). */
      meld(soort || 'brute-force', soort ? 'waarschuwing' : 'kritiek',
        'Te veel mislukte inlogpogingen (' + String(bucket).split(':')[0] + '). De inlog is tijdelijk op slot gezet; mogelijk een brute-force-aanval.',
        { bron: bucket, aanvaller: String(bron || bucket) });
    }
    loginFails.set(bucket, f);
  }
  return { loginFails, tooManyTries, noteFailedTry };
};
