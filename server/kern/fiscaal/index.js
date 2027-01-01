/* De fiscale en financiële laag van een zaak: btw-tarieven per genre en land,
   werkgeverslasten, minimumuurloon, de maandboekhouding (financeVoor), de
   AI-boekhouder van de zaak (cannedBoekhouder) en de zzp-regimes per land.

   De tabellen (LANDEN, ZZP, FIN_CAT) zijn pure data en worden rechtstreeks
   geexporteerd; werk het peiljaar en de tabellen elk jaar bij. De rekenende
   functies dragen state (db + helpers) en komen uit maakFiscaal(state), zodat
   ze los te testen zijn en server.js dun blijft. Dit is de orkestrator: de
   tabellen wonen in ./landen, de dag-/shiftrapporten in ./rapporten en de
   belastingtool (zzpBerekening) in ./zzp. */

const { FISCAAL_PEILJAAR, LANDEN, FIN_CAT, ZZP } = require('./landen');
const { demoAan } = require('../demostand');
const { zzpBerekening } = require('./zzp');
// welke categorie en welk percentage bij deze zaak horen -- op EEN plek, want
// de factuur van de klant vraagt het aan dezelfde routine; zie ./tarief.js
const tarief = require('./tarief');
const { zekerheid, zin } = require('./zekerheid');
const { datumIn, inMaandVan } = require('../tijdzone');
function maakFiscaal({ db, rondEuro, btwSplit, jaargangen }) {
  const centen = rondEuro;
  /* De regels-op-datum, met terugval op de lopende tabel als de jaargangen er
     (nog) niet zijn -- zie ./regelbron.js. Lui, want server.js bouwt deze laag
     op voordat de Regelwacht bestaat. */
  const regelbron = require('./regelbron')(jaargangen);
  const maandomzet = require('./maandomzet')({ regelbron });

  /* DE PEILDAG voor de regels die niet aan een transactie hangen
     (werkgeverslasten, vakantiegeld, minimumloon, de aangiftetekst): de
     laatste dag van de gerapporteerde maand, maar nooit later dan vandaag.
     Die tweede helft doet het werk -- op de tiende van de maand zou anders
     een tariefwijziging die pas op de dertigste ingaat, nu al meetellen. */
  function regelsNu(landCode) {
    const nuDag = datumIn();
    const laatsteDag = new Date(Date.UTC(Number(nuDag.slice(0, 4)), Number(nuDag.slice(5, 7)), 0)).toISOString().slice(0, 10);
    const peildag = nuDag < laatsteDag ? nuDag : laatsteDag;
    return { peildag, R: regelbron.regelsOp(landCode, peildag).regels || LANDEN[landCode] };
  }

  /* DE PERSONEELSKOSTEN VAN DEZE MAAND: klokuren maal het uurloon van de zaak, plus
     lasten. Een berekening en geen loonrun (./zekerheid.js). Zonder uurloon van de zaak
     zijn er geen loonkosten te noemen (`uurloonGezet`); 16 euro is alleen het voorbeeld
     van Magnaat Test. */
  function personeelskosten(s) {
    const { R } = regelsNu(tarief.landVan(s)), inMaand = inMaandVan(datumIn().slice(0, 7));
    const gezet = Number(s.settings && s.settings.uurloon) || 0, uurloon = gezet || (demoAan() ? 16 : null);
    const duurUur = e => ((e.out ? new Date(e.out) : new Date()) - new Date(e.in)) / 3600000;
    const uren = (db.data.klok[s.code] || []).filter(e => inMaand(e.in)).reduce((x, e) => x + duurUur(e), 0);
    const bruto = centen(uren * uurloon);
    return {
      uren: Math.round(uren * 10) / 10, uurloon, uurloonGezet: gezet > 0, bruto,
      lasten: centen(bruto * R.lasten), lastenPct: Math.round(R.lasten * 100),
      vakantiegeld: centen(bruto * R.vakantiegeld), vakantiegeldPct: Math.round(R.vakantiegeld * 1000) / 10,
      totaal: centen(bruto * (1 + R.lasten + R.vakantiegeld)),
      uurloonMin: R.uurloonMin
    };
  }

  function financeVoor(s) {
    const landCode = tarief.landVan(s);
    const L = LANDEN[landCode];
    // de maand van het huis, zoals op de factuur; zie ./maandomzet.js
    const maand = datumIn().slice(0, 7), inMaand = inMaandVan(maand);
    const btw = maandomzet(s, landCode, maand, {
      caps: db.capsVan(s), ...omzetbronnen(db, s)
    });
    /* Cadeaukaarten (meervoudig inwisselbaar): het btw-moment is de INWISSELING,
       niet de verkoop -- de verkoop is een schuld aan de klant.

       WAAROM ER TWEE GETALLEN ZIJN. Een verzilvering met `viaBon` hoort bij een
       kassabon die met de kaart is betaald, en die bon staat hierboven al in de
       potten -- met zijn eigen regels, dus met het juiste tarief per artikel.
       Hem hier nog eens optellen was precies de dubbeltelling van TAKEN.md 4.27.
       Een verzilvering ZONDER bon (de losse inwisseling aan de balie) heeft geen
       ander omzetmoment, en die telt hier dus wel -- anders zou die omzet
       nergens meer staan. `ingewisseld` in het rapport blijft het VOLLE bedrag:
       dat is wat de ondernemer van zijn kaarten wil weten, en dat is een andere
       vraag dan waar de omzet is geboekt. */
    const kaarten = (db.data.giftcards || []).filter(g => g.supplierCode === s.code);
    const gcVerkocht = kaarten.filter(g => inMaand(g.at)).reduce((x, g) => x + g.bedrag, 0);
    let gcIngewisseld = 0, gcHandmatig = 0;
    /* De kassabon draagt omzet, btw en factuur. Een handmatige afboeking draagt
       alleen saldo en staat daarom apart gemeld; anders zou een correctie zonder
       bon toch als verkoop in de aangifte belanden. */
    for (const g of kaarten) for (const w of g.verzilveringen || []) {
      if (!inMaand(w.at)) continue;
      gcIngewisseld += w.bedrag;
      if (w.bron === 'handmatig' || (!w.bron && !w.viaBon)) gcHandmatig += w.bedrag;
    }
    const gcOpen = centen(kaarten.reduce((x, g) => x + g.saldo, 0));
    const { peildag, R } = regelsNu(landCode);

    return {
      land: landCode, landNaam: L.naam,
      landen: Object.entries(LANDEN).map(([k, v]) => ({ code: k, naam: v.naam })).sort((a, b) => a.naam.localeCompare(b.naam)),
      peiljaar: FISCAAL_PEILJAAR,
      maand,
      btw, btwTotaal: rondEuro(btw.reduce((x, r2) => x + r2.btw, 0)),
      personeel: personeelskosten(s),
      giftcards: { verkocht: centen(gcVerkocht), ingewisseld: centen(gcIngewisseld), handmatig: centen(gcHandmatig), open: gcOpen, aantal: kaarten.length },
      /* WELKE REGELS HIER ONDER LIGGEN: op welke dag is teruggerekend, uit
         welke bron, en welke wijzigingen golden er toen. Zonder die stempel is
         een herbouw van dit bedrag later een gok. */
      regelstand: regelbron.stempel(landCode, peildag),
      /* Hier stond een vlakke zin ("voorlichting, geen bindend fiscaal advies")
         die ook onder de getelde btw hing. Nu geklasseerd; zie ./zekerheid.js. */
      zekerheid: zekerheid('boekhouding.maand'),
      regels: [
        R.aangifte,
        R.extra,
        'Cadeaukaarten zijn bij verkoop nog geen omzet: het saldo (€ ' + gcOpen + ') staat als verplichting op de balans. Reken een kaart af op de kassa met betaalwijze "cadeaukaart": die bon draagt de omzet, de btw en de factuur.',
        ...(gcHandmatig > 0 ? ['Let op: € ' + centen(gcHandmatig) + ' is deze maand met de hand van een cadeaukaart afgeboekt, zonder kassabon. Dat bedrag staat NIET in de omzet en niet in de btw-aangifte.'] : []),
        'Indicatie minimumuurloon in ' + L.naam + ': € ' + R.uurloonMin + ' per uur. Reken bovenop het brutoloon ~' + Math.round(R.lasten * 100) + '% werkgeverslasten' + (R.vakantiegeld ? ' en ' + Math.round(R.vakantiegeld * 1000) / 10 + '% vakantiegeld' : '') + '.',
        zin('boekhouding.maand') + ' De aangifte en afdracht blijven de verantwoordelijkheid van de onderneming (peiljaar ' + FISCAAL_PEILJAAR + ').'
      ]
    };
  }

  /* De AI-boekhouder staat in ./boekhouder.js -- zie de kop daar. */
  const { cannedBoekhouder } = require('./boekhouder')({ centen });

  /* Het Z-rapport (dagafsluiting) en de shift-samenvatting draaien als
     submodule op de gedeelde context (een keer bij het opstarten opgebouwd). */
  const { dagrapport, shiftSamenvatting } = require('./rapporten')({ db, centen, btwSplit, financeVoor, regelbron });

  return { financeVoor, cannedBoekhouder, dagrapport, shiftSamenvatting };
}

/* De rijen waar de omzet van een zaak in staat (./omzetposten.js). Een leesplek, ook voor het
   beeld van de onderneming. */
const { mallomzet } = require('../mall/verkoopvorm');
const { modeomzet } = require('../modebezorg/verkoopvorm');
function omzetbronnen(db, s, orders = db.data.orders || []) {
  return { orders: orders.concat(mallomzet(db.data.winkelBestellingen, s.code), modeomzet(db.data.modeBezorg, s.code)), kassabonnen: (db.data.posSales || {})[s.code] || [],
    ritten: db.data.rides, boekingen: db.data.boekingen,
    /* Wat ouder is, kan naar het archief zijn verhuisd. */
    archief: require('../../archiefregels').grensVan(db.data) };
}

module.exports = { omzetbronnen, FISCAAL_PEILJAAR, LANDEN, FIN_CAT, ZZP, maakFiscaal, zzpBerekening };
