/* Het Privekantoor, deelbestand "ai": Rahul als router.

   Apart van ./index.js omdat het het enige stuk is dat NAAR BUITEN praat -- naar
   het model -- en omdat index.js er anders over de tien KB gaat. Wat hier staat
   is de systeemprompt en de terugval; de rest van het kantoor werkt zonder.

   DE BELANGRIJKSTE REGEL STAAT NIET IN DE PROMPT MAAR IN DE CODE ERNAAST: Rahul
   kan niets bevestigen. Hij heeft geen enkele functie die een zaak op 'geregeld'
   zet -- die zit in cases-bureau.js en is alleen vanaf de kantoor-kant te
   bereiken. De zin in de prompt herhaalt dat alleen voor de lezer.

   Gemount via ./index.js. */
'use strict';
const { isAiVrij, werkkaart } = require('../../lib/ai-vrij');

module.exports = (ctx) => {
  const { anthropic, schoon, nuBeeld, graaf, delegatie } = ctx;

  /* Rahul in het Privékantoor. Hij is hier de ROUTER, niet de uitvoerder: hij
     leest de situatie, zegt wat hij ziet en noteert wat u wilt. Wat hij niet
     doet -- en dit staat zowel in de systeemprompt als in de code eromheen --
     is iets bevestigen. Een boeking, een tafel, een toegang: die bevestigt een
     mens achter het bureau (cases.js), en Rahul kan die functie niet aanroepen.

     De context die hij meekrijgt is het NU-beeld en de delegatiestand, want dat
     is precies wat het antwoord anders maakt: bij L4 op vervoer mag hij zeggen
     "dat regelen wij", bij L2 hoort hij te zeggen "dat leggen wij u voor". */
  async function bureauAI(key, vraag, opdracht) {
    if (opdracht !== undefined && (opdracht !== 'statusoverzicht' || (vraag !== undefined && vraag !== ''))) {
      return { status: 422, error: 'Kies statusoverzicht zonder vrije vraag. Dit overzicht voert geen verzoek uit.' };
    }
    const q = schoon(vraag, 500);
    const beeld = nuBeeld(key, graaf(key));
    if (beeld.error) return beeld;
    const del = delegatie(key);
    if (opdracht === 'statusoverzicht') {
      const t = beeld.tellingen;
      const tellingen = Object.fromEntries(['beslissingen', 'lopend', 'achterstallig', 'storingen', 'afgekapt', 'dezeWeek']
        .map(k => [k, t[k]]));
      if (Object.values(tellingen).some(n => !Number.isSafeInteger(n) || n < 0))
        return { status: 422, error: 'Het kantooroverzicht bevat geen geldige tellingen. Probeer het opnieuw.' };
      const regels = (beeld.regels || []).map(r => ({ soort: r.soort, tekst: r.tekst, detail: r.detail }));
      return { status: 200, ok: true, ai: false, handmatig: false, modus: 'regels', bron: 'bureau-statusoverzicht-v1',
        werkkaart: null, opdracht, kop: beeld.kop, datum: beeld.datum, tellingen, regels,
        antwoord: 'Automatisch statusoverzicht: ' + tellingen.beslissingen + ' beslissingen, ' + tellingen.lopend +
          ' zaken in uitvoering, ' + tellingen.achterstallig + ' achterstallige punten, ' + tellingen.dezeWeek +
          ' punten deze week. ' + tellingen.storingen + ' bronstoringen en ' + tellingen.afgekapt +
          ' begrensde bronnen. Maximaal 40 bronregels worden getoond; dit is geen garantie dat alles is afgedekt. Er is niets aangevraagd of bevestigd. Beoordeling en uitvoering blijven bij de bevoegde mens.',
        mandaten: del.domeinen.map(d => ({ naam: d.naam, niveau: d.niveau })) };
    }
    const magZelf = del.domeinen.filter(d => d.niveau >= 3).map(d => d.naam.toLowerCase());
    /* Deze zin gaat naar het lid en niet alleen naar het model, dus hij is
       geschreven en niet met haakjes in elkaar gezet: "1 zaak/zaken lopen" is
       geen u-vorm. */
    const t = beeld.tellingen;
    const stuk = (n, een, veel) => n + ' ' + (n === 1 ? een : veel);
    const delen = [];
    if (t.beslissingen) delen.push(stuk(t.beslissingen, 'beslissing', 'beslissingen') + ' voor u');
    if (t.achterstallig) delen.push(stuk(t.achterstallig, 'punt', 'punten') + ' achterstallig');
    if (t.dezeWeek) delen.push(stuk(t.dezeWeek, 'punt', 'punten') + ' deze week');
    if (t.lopend) delen.push(stuk(t.lopend, 'zaak', 'zaken') + ' in behandeling');
    const samenvatting = beeld.kop + '. ' +
      (delen.length ? delen.join(', ') + '. ' : 'Er staat niets open. ') +
      (magZelf.length ? 'U heeft ons mandaat gegeven voor: ' + magZelf.join(', ') + '.'
        : 'Wij hebben voor geen enkel onderwerp een uitvoerend mandaat; alles gaat langs u.');

    /* `anthropic` kan door een vroegere configuratie nog bestaan. In de
       AI-vrije stand is dat nooit een toestemming om alsnog te infereren. */
    if (anthropic && q && !isAiVrij()) {
      try {
        const res = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 400,
          system: require('../rahul').rahulLeadVoor(key) +
            'U bent het Privékantoor van dit Lifestyle Pass-lid: hun chef de bureau. Spreek het lid consequent aan met "u". ' +
            'Voorkomend, discreet, to the point, geen opsmuk. U bent de ROUTER: u leest de situatie, u zegt wat u ziet en u noteert. ' +
            'U bevestigt NOOIT een boeking, tafel, toegang, levering of prijs -- dat doet een van onze mensen, en u zegt dat er eerlijk bij. ' +
            'U verzint geen partners, bedragen of namen. Waar het lid ons een uitvoerend mandaat gaf mag u zeggen dat wij het oppakken; ' +
            'waar dat mandaat er niet is, zegt u dat u het ter goedkeuring voorlegt. Over gezondheid en nalatenschap adviseert u niet en ' +
            'schakelt u niemand in: daarover beslist het lid zelf. Situatie nu (privé): ' + samenvatting,
          messages: [{ role: 'user', content: q }]
        });
        const tekst = res.content && res.content[0] && res.content[0].text;
        if (tekst) return { status: 200, ok: true, antwoord: tekst, kop: beeld.kop,
          ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null };
      } catch (e) { /* val terug op het vaste antwoord hieronder */ }
    }
    return {
      status: 200,
      ok: true,
      kop: beeld.kop,
      ai: false,
      modus: 'handmatig',
      bron: 'bureau-overzicht-en-mandaat',
      handmatig: true,
      antwoord: 'Handmatige werkkaart op basis van het Privékantoor-overzicht: ' + samenvatting +
        ' Leg het verzoek als zaak vast; een medewerker beoordeelt het binnen het bestaande mandaat en bevestigt niets automatisch.',
      werkkaart: werkkaart({
        capability: 'bureau.zaak.aanleggen',
        titel: 'Verzoek handmatig als zaak aanleggen',
        beperking: 'De AI-vrije werkmodus doet geen persoonlijke analyse, belofte of bevestiging.',
        velden: [
          { id: 'verzoek', label: 'Verzoek', verplicht: true, uitleg: 'Beschrijf wat beoordeeld moet worden.' },
          { id: 'mandaat', label: 'Mandaat gecontroleerd', verplicht: true, uitleg: 'Controleer of er al toestemming voor uitvoering is.' }
        ],
        volgende: [{ type: 'route', label: 'Open Zaken in het Privékantoor', route: '/apps/lifestyle.html' }]
      })
    };
  }


  return { bureauAI };
};
