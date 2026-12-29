/* Het factuurplan (server/kern/facturatie/plan.js, MARKETING.md par. 6.6a):
   gewone taal wordt vier leesbare regels, en precies die regels worden na
   goedkeuren geboekt. Wat niet te lezen is, wordt geweigerd, niet geraden.
   Draai: node --test test/facturatie-plan.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../server/kern/facturatie/plan');

test('1. een opdracht wordt een plan; zonder bedrag of koper niet', () => {
  assert.deepEqual(P.uitOpdracht('maak een factuur voor Gouden Vos, 3 uur consult a 80 euro'),
    { ok: true, plan: { koper: 'Gouden Vos', omschrijving: 'consult', aantal: 3, stuk: 80 } });
  assert.deepEqual(P.uitOpdracht('Stuur een factuur voor Stille Reiger, ontwerp € 1250,50').plan,
    { koper: 'Stille Reiger', omschrijving: 'ontwerp', aantal: 1, stuk: 1250.5 });
  assert.match(P.uitOpdracht('maak een factuur voor Gouden Vos, consult').error, /bedrag/);
  assert.match(P.uitOpdracht('maak een factuur, consult a 80 euro').error, /Voor wie/);
  assert.equal(P.isMaak('Schrijf een rekening'), true);
  assert.equal(P.isMaak('hoeveel heb ik gefactureerd?'), false);
});

test('2. heen en terug: de tekst op de balie geeft hetzelfde plan, ook na een aanpassing', () => {
  const plan = { koper: 'Gouden Vos', omschrijving: 'consult', aantal: 3, stuk: 80 };
  const t = P.tekst(plan);
  assert.equal(t, 'Factuur voor: Gouden Vos\nOmschrijving: consult\nAantal: 3\nPrijs per stuk inclusief btw: 80,00\nTotaal inclusief btw: 240,00');
  assert.deepEqual(P.uitTekst(t), { ok: true, plan });
  /* Zoals de balie het doet: eerst rekent zij het totaal bij (bijgewerkt), dan leest de uitgang. Met het oude totaal
     erin is niet te zien welk getal de manager bedoelde, en dan boekt de uitgang niets. */
  const na = t.replace('Aantal: 3', 'Aantal: 4').replace('80,00', '€ 75,50');
  assert.deepEqual(P.uitTekst(P.bijgewerkt(na, t)).plan, { ...plan, aantal: 4, stuk: 75.5 });
  assert.match(P.uitTekst(na).error, /er staat "240,00" als totaal, en 4 x 75,50 is 302,00/);
});

test('3. wat niet te lezen is, wordt geweigerd', () => {
  const t = P.tekst({ koper: 'Gouden Vos', omschrijving: 'consult', aantal: 3, stuk: 80 });
  assert.match(P.uitTekst(t.replace('Factuur voor: Gouden Vos\n', '')).error, /Factuur voor/);
  assert.match(P.uitTekst(t.replace('Aantal: 3', 'Aantal: drie')).error, /aantal/);
  assert.match(P.uitTekst(t.replace('Aantal: 3', 'Aantal: 2.5')).error, /aantal/);
  assert.match(P.uitTekst(t.replace('80,00', 'gratis')).error, /prijs/);
  assert.match(P.uitTekst(t.replace('80,00', '-5')).error, /prijs/);
  assert.match(P.uitTekst('').error, /niets geboekt/);
});

test('4. een bedrag wordt gelezen zoals een mens het schrijft, en niet geraden', () => {
  const stuk = (zin) => { const r = P.uitOpdracht('maak een factuur voor Gouden Vos, 2 uur consult ' + zin); return r.plan ? r.plan.stuk : r.error; };
  assert.equal(stuk('a 1.200 euro'), 1200, 'een punt met drie cijfers is een duizendtal');
  assert.equal(stuk('a 12.500 euro'), 12500);
  assert.equal(stuk('a 1.200,50 euro'), 1200.5);
  assert.equal(stuk('a € 1200'), 1200);
  for (const zin of ['a 1 200 euro', 'a 1,200 euro', 'a 1 250,50 euro', '€ 1 200']) assert.match(String(stuk(zin)), /Ik lees geen bedrag/, zin);
  /* en op de kaart, waar de manager het bedrag zelf aanpast */
  const kaart = (v) => P.uitTekst('Factuur voor: A\nOmschrijving: b\nAantal: 1\nPrijs per stuk inclusief btw: ' + v);
  assert.equal(kaart('1.200').plan.stuk, 1200);
  assert.equal(kaart('€ 1.200,50').plan.stuk, 1200.5);
  assert.match(kaart('1,200').error, /niet te lezen/);
});

test('5. de prijs is inclusief btw; wie over een prijs zonder btw praat, hoort dat', () => {
  const op = (zin) => P.uitOpdracht('maak een factuur voor Gouden Vos, consult a 80 euro' + zin);
  for (const zin of [' ex btw', ' excl. btw', ' exclusief btw', ' + btw', ' plus btw', ' zonder btw']) {
    assert.match(String(op(zin).error), /inclusief btw/, zin);
  }
  assert.deepEqual(op(' inclusief btw').plan, { koper: 'Gouden Vos', omschrijving: 'consult', aantal: 1, stuk: 80 });
  /* Een voorstel van voor 22 december zei "Totaal zonder btw" en werd inclusief geboekt. */
  const oud = 'Factuur voor: A\nOmschrijving: b\nAantal: 3\nPrijs per stuk: 80,00\nTotaal zonder btw: 240,00';
  assert.match(P.uitTekst(oud).error, /"Totaal zonder btw: 240,00".*inclusief btw.*niets geboekt/);
  assert.deepEqual(P.uitTekst(oud.replace('\nTotaal zonder btw: 240,00', '')).plan, { koper: 'A', omschrijving: 'b', aantal: 3, stuk: 80 });
});

test('6. wat op de kaart staat is wat er geboekt wordt, tot op de cent', async () => {
  const facturen = [], data = { facturen, factuurTeller: 0, suppliers: [{ code: 'Z', name: 'Zaak', type: 'wellness' }] };
  /* Factureren gaat alleen door de fysieke collectiepoort (kern/facturatie.js). */
  const bewerkCollectie = async (vorm, werk) => {
    const w = structuredClone(data), r = werk(w, { bestaat: { facturen: true, factuurTeller: true, suppliers: true } });
    Object.assign(data, w); return r;
  };
  const { boek } = require('../server/kern/facturatie').maakFacturatie({ db: { data }, bewerkCollectie, save() {}, crypto: require('node:crypto'),
    findSupplier: () => ({ code: 'Z', name: 'Zaak', type: 'wellness' }), schoon: (v, n) => String(v || '').slice(0, n) });
  for (const [aantal, stuk] of [[3, 80], [7, 33.33], [1, 1250.5]]) {
    const kaart = P.tekst({ koper: 'Gouden Vos', omschrijving: 'consult', aantal, stuk });
    const plan = P.uitTekst(kaart).plan;
    const f = (await boek({ soort: 'dienst', verkoperCode: 'Z', koper: { naam: plan.koper }, regels: [{ omschrijving: plan.omschrijving, aantal: plan.aantal, stuk: plan.stuk }], methode: 'factuur' })).factuur;
    assert.match(kaart, new RegExp('Totaal inclusief btw: ' + f.totaal.toFixed(2).replace('.', ',') + '$'));
    assert.ok(f.btwBedrag > 0 && f.subtotaal < f.totaal, 'de btw zit erin en komt er niet bij');
    assert.equal(f.betaald, false, 'op factuur is nog niet betaald');
    assert.match(String(f.vervaldatum), /^\d{4}-\d{2}-\d{2}$/);
  }
});

const opdracht = (rest) => P.uitOpdracht('maak een factuur voor Gouden Vos, ' + rest);
/* Een opdracht als een regel: "aantal x prijs omschrijving", of de reden waarom hij teruggaat. */
const lezing = (r) => (r.plan ? r.plan.aantal + ' x ' + r.plan.stuk.toFixed(2) + ' ' + r.plan.omschrijving : r.error);

test('7. een aantal hoort bij een prijs per stuk; anderhalf uur wordt een regel met de prijs van dat anderhalf uur', () => {
  for (const [zin, uit] of [
    ['3 uur consult a 80 euro', '3 x 80.00 consult'], ['3 uur consult à € 80', '3 x 80.00 consult'],
    ['consult 3 uur a 80', '3 x 80.00 consult'], ['3 x 80 euro consult', '3 x 80.00 consult'],
    ['3 uur consult, 80 euro per uur', '3 x 80.00 consult'], ['80 euro per uur, 3 uur consult', '3 x 80.00 consult'],
    ['1.000 stuks flyers a 0,10 euro', '1000 x 0.10 flyers'], ['3u consult a 80 euro', '3 x 80.00 consult'],
    ['1,5 uur consult a 80 euro', '1 x 120.00 1,5 uur consult'], ['2,5 uur consult a 80 euro', '1 x 200.00 2,5 uur consult'],
    ['1 uur consult 80 euro', '1 x 80.00 consult'], ['consult 240 euro', '1 x 240.00 consult'],
    ['1.200 euro', '1 x 1200.00 Dienst'], ['12 flessen wijn, 180 euro', '1 x 180.00 12 flessen wijn'],
    ['4 x diner, 45 euro per persoon', '4 x 45.00 diner, per persoon'], ['2 x abonnement a 30 euro per maand', '2 x 30.00 abonnement per maand'],
    ['1 x 3 gangen diner a 45 euro', '1 x 45.00 3 gangen diner'], ['1 x schilderwerk 40 m2 a 1.000 euro', '1 x 1000.00 schilderwerk 40 m2'], ['kamer 12 a 90 euro', '1 x 90.00 kamer 12'],
    ['vitamine a kuur a 20 euro', '1 x 20.00 vitamine a kuur'], ['correctie op factuur 12 a 80 euro', '1 x 80.00 correctie op factuur 12']
  ]) assert.equal(lezing(opdracht(zin)), uit, zin);
  assert.deepEqual(P.uitOpdracht('Stuur een rekening van 240 euro voor Gouden Vos, tuinwerk').plan,
    { koper: 'Gouden Vos', omschrijving: 'tuinwerk', aantal: 1, stuk: 240 }, 'het bedrag mag voor de naam staan');
});

test('8. een betaaltermijn, een datum en een tijd zijn geen aantal', () => {
  for (const [zin, uit] of [
    ['advies a 500 euro, te betalen binnen 30 dagen', '1 x 500.00 advies, te betalen binnen 30 dagen'],
    ['advies a 500 euro, betaaltermijn 30 dagen', '1 x 500.00 advies, betaaltermijn 30 dagen'],
    ['advies a 500 euro, 30 dagen na factuurdatum', '1 x 500.00 advies, 30 dagen na factuurdatum'],
    ['te betalen binnen 14 dagen, advies a 500 euro', '1 x 500.00 te betalen binnen 14 dagen, advies'],
    ['3 uur consult a 80 euro, te betalen binnen veertien dagen', '3 x 80.00 consult, te betalen binnen veertien dagen'],
    ['reparatie, klaar over 2 dagen, 90 euro', '1 x 90.00 reparatie, klaar over 2 dagen'],
    ['consult op 3 januari om 14.30 uur a 80 euro', '1 x 80.00 consult op 3 januari om 14.30 uur'],
    ['consult 3-1-2027 van 9 tot 12 uur a 240 euro', '1 x 240.00 consult 3-1-2027 van 9 tot 12 uur'],
    ['consult van 14.00 \u2013 15.00 uur a 80 euro', '1 x 80.00 consult van 14.00 \u2013 15.00 uur'],
    ['2 uur consult a 80 euro op 12 december', '2 x 80.00 consult op 12 december'],
    ['consult januari 2027, 3 uur a 80 euro', '3 x 80.00 consult januari 2027'], ['kamer 1, 3 uur consult a 80 euro', '3 x 80.00 kamer 1, consult']
  ]) assert.equal(lezing(opdracht(zin)), uit, zin);
});

test('9. wat op twee manieren te lezen is gaat terug, met hoe het wel moet', () => {
  const hoe = /"3 uur consult a 80 euro".*"consult 240 euro"/;
  for (const zin of ['3 uur consult voor 240 euro totaal', '2 uur en 3 materialen, totaal 300 euro', '2 uur consult € 1200', '3 uur consult, 240 euro', 'advies a 500 euro, 30 dagen',
    '2 uur montage en 3 materialen a 80 euro', '2 dagen a 8 uur a 80 euro', '3 dagen consult a 80 euro per uur', '80 euro per uur consult', '2-3 uur consult a 80 euro', '2\u20133 uur consult a 80 euro', '2 tot 3 uur consult a 80 euro',
    '1,500 stuks flyers a 0,10 euro', '1 000 stuks flyers a 0,10 euro', '9.30 uur consult a 80 euro', '2½ uur consult a 80 euro', '3 uur 30 consult a 80 euro', '10 x 15 cm foto a 5 euro',
    'anderhalf uur consult a 80 euro', 'drie uur consult a 80 euro', '0 uur consult a 80 euro', '2u15 consult a 80 euro', 'drank a 5 euro x 3', 'diner 45 euro per persoon', 'over 3 dagen a 500 euro', '2 x per week schoonmaak a 80 euro']) assert.match(String(opdracht(zin).error), hoe, zin + ' -> ' + lezing(opdracht(zin)));
  assert.match(P.uitOpdracht('maak een factuur van 240 euro voor Gouden Vos, 3 uur tuinwerk').error, hoe);
  for (const zin of ['2 uur montage a 80 euro en voorrijkosten 35 euro', 'consult a 80, reiskosten 35 euro', 'consult a 80 euro en reis 1 200 euro']) assert.match(String(opdracht(zin).error), /meer dan een bedrag.*alles samen/, zin);
  for (const zin of ['consult 80 euro 50', 'flyers a 10 cent', 'consult 80-100 euro', 'consult -80 euro', 'consult a 0 euro']) assert.match(String(opdracht(zin).error), /Ik lees geen bedrag/, zin);
  for (const zin of ['3 uur consult a 80 euro met 10% korting', 'consult 240 euro, korting 40 euro']) assert.match(String(opdracht(zin).error), /korting al af is/, zin);
  for (const zin of ['3 nachten a 90 euro', '12 flessen wijn a 15 euro', '3 a 80 euro', 'schilderwerk 40 m2 a 25 euro', '2 nachten, 90 euro per nacht']) assert.match(String(opdracht(zin).error), /^Is \d+ het aantal\? .*"1 x /, zin);
  assert.match(opdracht('20.000 stuks flyers a 0,10 euro').error, /van 1 tot en met 10\.000/);
  assert.match(P.uitOpdracht('maak een factuur voor Gouden Vos 3 uur consult a 80 euro').error, /komma achter de naam/, 'de rest van de zin wordt niet de naam van de klant');
});

test('10. een prijs zonder btw gaat terug, hoe hij ook geschreven is; btw als onderwerp niet', () => {
  for (const zin of ['80 euro excl. 21% btw', '80 euro + 21% btw', '80 euro + 21%', '80 euro exclusief 21 procent btw', '80 euro excl.', '80 euro exclusief', '80 euro excl per uur', '80 euro ex', '80 euro netto', 'netto 80 euro',
    'nettoprijs 80 euro', '80 euro, btw komt er nog bij', '80 euro (21% btw)', '80 euro, niet inclusief btw', '80 euro, btw niet inbegrepen', '80 euro vrij van btw', '80 euro te vermeerderen met btw', '80 euro excl. b.t.w.']) {
    assert.match(String(opdracht('consult ' + zin).error), /^Ik lees ".+"\. .*inclusief btw/, zin + ' -> ' + lezing(opdracht('consult ' + zin)));
  }
  for (const [zin, uit] of [['consult a 80 euro inclusief 21% btw', '1 x 80.00 consult'], ['consult a 80 euro incl. btw (21%)', '1 x 80.00 consult'], ['consult a 80 euro, btw inbegrepen', '1 x 80.00 consult'],
    ['btw-aangifte vierde kwartaal a 150 euro', '1 x 150.00 btw-aangifte vierde kwartaal'], ['exclusief diner a 80 euro', '1 x 80.00 exclusief diner'], ['consult 80 euro exclusief reiskosten', '1 x 80.00 consult exclusief reiskosten'],
    ['advies a 500 euro, betaling netto 30 dagen', '1 x 500.00 advies, betaling netto 30 dagen']]) assert.equal(lezing(opdracht(zin)), uit, zin);
  assert.equal(P.uitOpdracht('maak een factuur voor Netto, consult a 80 euro').plan.koper, 'Netto', 'een naam gaat niet over de prijs');
  /* De manager kan de omschrijving op de balie zelf wijzigen: daar geldt dezelfde regel. */
  const kaart = (omschrijving) => P.uitTekst(P.tekst({ koper: 'Gouden Vos', omschrijving, aantal: 1, stuk: 80 }));
  for (const o of ['consult excl. 21% btw', 'consult + 21% btw', 'consult excl.', 'consult netto', 'consult, btw komt er nog bij']) assert.match(String(kaart(o).error), /omschrijving staat ".+".*inclusief btw.*niets geboekt/, o);
  for (const o of ['consult', 'btw-aangifte vierde kwartaal', 'exclusief diner', 'consult exclusief reiskosten', 'consult inclusief btw']) assert.equal(kaart(o).ok, true, o);
});

test('11. op de kaart is "1.000" duizend en niet een, en een bedrag met een spatie erin wordt niet geraden', () => {
  const kaart = (aantal, stuk) => { const r = P.uitTekst('Factuur voor: A\nOmschrijving: b\nAantal: ' + aantal + '\nPrijs per stuk inclusief btw: ' + stuk); return r.plan ? r.plan.aantal + ' x ' + r.plan.stuk : r.error; };
  assert.equal(kaart('1.000', '0,10'), '1000 x 0.1');
  assert.equal(kaart('3', '€ 80'), '3 x 80');
  for (const a of ['1,000', '1 000', '1e3', '2,5', '0', '20000']) assert.match(kaart(a, '0,10'), /aantal is geen heel getal van 1 tot en met 10\.000/, a);
  assert.match(kaart('1', '80 50'), /niet te lezen/, 'geen 8050');
});

test('12. de staart van een codenaam is geen prijs, ook niet als hij met A en een cijfer begint', () => {
  const koper = (naam) => { const r = P.uitOpdracht('maak een factuur voor ' + naam + ', 3 uur consult a 80 euro'); return r.plan ? r.plan.koper : r.error; };
  for (let i = 0; i < 4096; i++) {
    const naam = 'Gouden Ibis A' + i.toString(16).toUpperCase().padStart(3, '0');
    assert.equal(koper(naam), naam);
    assert.equal(koper(naam.toLowerCase()), naam.toLowerCase());
  }
  for (const naam of ['Gouden Ibis · A9C3', 'Studio A1', 'Garage A12']) assert.equal(koper(naam), naam);
  /* Een vergeten komma blijft een vergeten komma: de rest van de zin wordt niet de naam. */
  for (const zin of ['Gouden Vos 3 uur consult a 80', 'Gouden Vos consult a80', 'Gouden Ibis A1B2 consult a 80', 'Gouden Vos consult 80 euro']) assert.match(koper(zin), /komma achter de naam/, zin);
});

/* Tot 27 december 2026 telde elk "btw" als een prijs zonder btw. Een boekhouder kon zijn eigen werk dan niet
   meer factureren, en de raad in de melding ("noem de prijs met de btw erin") hielp hem niet. */
test('13. werk dat over btw gaat is een gewone omschrijving, en de raad in de melding werkt', () => {
  for (const zin of ['aangifte btw 3e kwartaal', 'kwartaalaangifte btw', 'administratie en btw', 'verwerken btw 4e kwartaal', 'advies over btw', 'boekhouding, btw en jaarrekening', 'uitleg btw-regels', 'cursus btw voor starters', 'ICP en btw',
    'boekhouding inclusief btw-aangifte', 'aangifte btw inclusief jaarrekening']) {
    for (const staart of ['', ' inclusief btw', ' incl. 21% btw']) assert.equal(lezing(opdracht(zin + ' 150 euro' + staart)), '1 x 150.00 ' + zin, zin + staart);
    assert.equal(P.uitTekst(P.tekst({ koper: 'Gouden Vos', omschrijving: zin, aantal: 1, stuk: 150 })).ok, true, 'op de kaart: ' + zin);
  }
  assert.equal(lezing(P.uitOpdracht('maak een factuur van 150 euro voor Gouden Vos, aangifte btw 3e kwartaal')), '1 x 150.00 aangifte btw 3e kwartaal');
  /* Achter het bedrag kan "btw" ook de prijs zijn. Dan komt de opdracht terug, en wie doet wat er staat is klaar. */
  const raad = / Gaat het werk zelf over btw, zet dan "inclusief btw" achter de prijs\.$/;
  for (const zin of ['consult 80 euro en btw', 'consult 80 euro btw', '80 euro administratie en btw', 'consult 80 euro (21% btw)', 'a 80 btw']) {
    assert.match(String(opdracht(zin).error), raad, zin);
    const met = opdracht(zin.replace(/80 euro|80/, '$& inclusief btw'));
    assert.equal(met.ok, true, zin + ', met de raad gevolgd');
    assert.doesNotMatch(met.plan.omschrijving, /inclusief/, 'dat staat al bij de prijs');
  }
  /* Zegt de zin dat de btw er niet in zit, dan helpt die raad niet en staat hij er niet; ook niet met "inclusief btw" erbij. */
  for (const zin of ['consult 80 euro + btw', 'consult + btw 80 euro', 'consult zonder btw 80 euro', 'consult 80 euro, btw verlegd', 'advies btw verlegd 80 euro', 'consult 80 euro btw-vrij', 'consult 80 euro, btw komt er nog bij', 'consult btw niet inbegrepen 80 euro',
    'consult 80 euro exbtw', 'consult 80 euro ex-btw', 'consult 80 euro, prijs voor btw', 'consult 80 euro vrijgesteld van btw', 'consult 80 euro, de btw is verlegd', 'consult 80 euro, btw zit er niet in']) {
    for (const o of [zin, zin + ' inclusief btw']) {
      assert.match(String(opdracht(o).error), /^Ik lees ".+"\. Een prijs op een factuur van RTG is inclusief btw\. Noem de prijs met de btw erin en laat die woorden weg\.$/, o + ' -> ' + lezing(opdracht(o)));
    }
  }
});

/* Tot 27 december 2026 ging elke opdracht met een half uur of een halve dag terug, ook met "1 x" ervoor, en
   "8 uur x 45 euro" ook. */
test('14. een half uur, een halve dag en een kwartier horen bij de omschrijving; "8 uur x 45 euro" is acht keer 45', () => {
  for (const [zin, uit] of [
    ['halfuur massage 45 euro', '1 x 45.00 halfuur massage'], ['1 x halfuur massage 45 euro', '1 x 45.00 halfuur massage'], ['massage van een half uur 45 euro', '1 x 45.00 massage van een half uur'],
    ['huur zaal halve dag 300 euro', '1 x 300.00 huur zaal halve dag'], ['kwartier bellen 20 euro', '1 x 20.00 kwartier bellen'], ['een kwartier bellen, 20 euro', '1 x 20.00 een kwartier bellen'],
    ['2 x halfuur massage a 45 euro', '2 x 45.00 halfuur massage'], ['1 x half uur consult a 40 euro', '1 x 40.00 half uur consult'],
    ['8 uur x 45 euro', '8 x 45.00 Dienst'], ['8 uur * 45 euro', '8 x 45.00 Dienst'], ['8 uur x 45 euro schilderwerk', '8 x 45.00 schilderwerk'], ['8 uur schilderwerk x 45 euro', '8 x 45.00 schilderwerk'],
    ['3 dagen maal € 60 verhuur', '3 x 60.00 verhuur'], ['1,5 uur x 80 euro advies', '1 x 120.00 1,5 uur advies'], ['2 stuks taart x 35 euro', '2 x 35.00 taart']
  ]) assert.equal(lezing(opdracht(zin)), uit, zin);
  /* Is de prijs per stuk, of staan er meer, dan is "half uur" wel een aantal dat wij niet zeker lezen. */
  for (const zin of ['half uur consult a 80 euro', 'half uur consult, 80 euro per uur', 'halve dag fotografie a 300 euro', '2 halve dagen 300 euro', 'drie kwartier massage 45 euro', '3 kwartier bellen 20 euro', '1 uur en een kwartier 45 euro',
    '2 uur en een half uur reistijd 90 euro', '1 uur consult, kwartier reistijd 80 euro', 'anderhalf uur consult 120 euro', 'twee uur consult 160 euro', '2 x halfuur massage 45 euro']) {
    assert.match(String(opdracht(zin).error), /"3 uur consult a 80 euro".*"consult 240 euro"/, zin + ' -> ' + lezing(opdracht(zin)));
  }
});

/* Tot 27 december 2026 werd "2 shirts, 25 euro elk" een factuur van 25 euro, zonder een woord erbij op de kaart. */
test('15. een prijs per stuk en een getal dat niet te plaatsen is: dat is een vraag, en de raad erin werkt', () => {
  /* [opdracht, wat hij vraagt, het antwoord zoals het er staat, wat dat wordt] */
  for (const [zin, prijs, cijfer, omschrijving] of [
    ['twee taarten a 35 euro', '35', 2, 'taarten'], ['vier flessen wijn a 12,50 euro', '12,50', 4, 'flessen wijn'], ['zes maanden onderhoud a 30 euro', '30', 6, 'maanden onderhoud'], ['2 taarten van 35 euro', '35', 2, 'taarten'],
    ['2 taarten 35 euro elk', '35', 2, 'taarten'], ['2 taarten, ieder 35 euro', '35', 2, 'taarten'], ['2 shirts, 25 euro elk', '25', 2, 'shirts'], ['2 shirts, 25 euro per shirt', '25', 2, 'shirts'], ['5 lessen 30 euro per les', '30', 5, 'lessen'],
    ['diner 4 personen 45 euro p.p.', '45', 4, 'diner personen'], ['diner 4 personen 45 euro pp', '45', 4, 'diner personen'], ['lunch 12 gasten 17,50 euro per gast', '17,50', 12, 'lunch gasten'], ['2 dagdelen 175 euro per dagdeel', '175', 2, 'dagdelen'],
    ['huur 3 maanden 750 euro p/m', '750', 3, 'huur maanden'], ['schilderwerk 40m2 a 25 euro', '25', 40, 'schilderwerk m2'], ['diner voor 4 personen in de tuin a 45 euro', '45', 4, 'diner voor personen in de tuin'], ['wijn 6 flessen 12 euro de fles', '12', 6, 'wijn flessen'], ['twee nachten, elke nacht 90 euro', '90', 2, 'nachten']
  ]) {
    const getal = /^(?:\S+\s)*?(\d+|twee|vier|zes)(?=\s|m2)/.exec(zin)[1], uit = String(opdracht(zin).error);
    assert.equal(uit, 'Is ' + getal + ' het aantal? Schrijf dan "' + cijfer + ' x ... a ' + prijs + ' euro". Hoort het bij de omschrijving, schrijf dan "1 x ' + getal + ' ... a ' + prijs + ' euro".', zin);
    const p = Number(prijs.replace(',', '.')).toFixed(2);
    assert.equal(lezing(opdracht(cijfer + ' x ' + omschrijving + ' a ' + prijs + ' euro')), cijfer + ' x ' + p + ' ' + omschrijving, zin);
    assert.equal(lezing(opdracht('1 x ' + getal + ' ' + omschrijving + ' a ' + prijs + ' euro')), '1 x ' + p + ' ' + getal + ' ' + omschrijving, zin);
  }
  for (const [zin, waarom] of [
    ['consult 80 euro p/u', /^Ik lees een prijs p\/u en geen aantal\./], ['massage 75 euro per behandeling', /^Ik lees een prijs per behandeling en geen aantal\./], ['shirts 25 euro elk', /^Ik lees een prijs per stuk en geen aantal\./],
    ['consult, 80 euro per uur', /^Ik lees een prijs per uur en geen aantal\./], ['consult 90 minuten a 80 euro per uur', /^Ik lees een prijs per uur en geen aantal\./], ['diner 45 euro de man', /^Ik lees een prijs per man en geen aantal\./],
    ['kinderfeestje, 8 kinderen, 12,50 euro per kind', /^Ik weet niet of 8 het aantal is\./], ['abonnement januari en februari a 50 euro', /^Ik lees meer dan een dag of maand/], ['verblijf 3 t/m 5 januari a 90 euro', /^Ik lees meer dan een dag of maand/],
    ['schoonmaak week 3 t/m 6 a 60 euro', /^Ik lees meer dan een dag of maand/], ['consult maandag en dinsdag a 80 euro', /^Ik lees meer dan een dag of maand/], ['consult 1:30 uur a 80 euro', /^Ik lees het aantal niet\./],
    ['2 uur montage en drie materialen a 80 euro', /^Ik lees meer dan een aantal\./], ['8 uur schilderen met 2 man a 45 euro', /^Ik lees meer dan een aantal\./], ['consult 80 euro * 3', /^Ik lees het aantal niet\./], ['consult 3 * 80 euro', /^Ik lees het aantal niet\./],
    ['consult 80 euro maal 3', /^Ik lees het aantal niet\./], ['consult 80 euro keer drie', /^Ik lees het aantal niet\./], ['5 * 8 uur a 45 euro', /^Ik lees het aantal niet\./]
  ]) {
    assert.match(String(opdracht(zin).error), waarom, zin + ' -> ' + lezing(opdracht(zin)));
    assert.match(opdracht(zin).error, /"3 uur consult a 80 euro".*"consult 240 euro"/, zin);
  }
});

test('16. een deel van een bedrag, "tussen 80 en 100", een creditnota en belasting die er nog bij komt: niets daarvan wordt stil het bedrag', () => {
  const deel = /^Ik lees "([^"]+)", en een deel van een bedrag rekent dit voorstel niet uit\. Noem het bedrag dat op de factuur moet staan, inclusief btw\./;
  for (const [zin, stuk] of [['aanbetaling 30% van 1500 euro', '30%'], ['30% aanbetaling van 1500 euro', '30%'], ['50 procent van 500 euro', '50 procent'], ['de helft van 500 euro', 'helft'], ['een kwart van de 900 euro', 'kwart'],
    ['consult 100 euro min 10%', '10%'], ['consult 100 euro, 10% eraf', '10%'], ['consult 100 euro met 21% erbij', '21%'], ['1 x aanbetaling 30% van 1500 euro', '30%'], ['1 x consult a 100 euro min 10%', '10%']]) {
    assert.equal((deel.exec(String(opdracht(zin).error)) || [])[1], stuk, zin + ' -> ' + lezing(opdracht(zin)));
  }
  assert.equal(lezing(opdracht('1 x aanbetaling 30% a 450 euro')), '1 x 450.00 aanbetaling 30%', 'zo mag het in de omschrijving staan');
  for (const zin of ['reparatie tussen 80 en 100 euro', 'reparatie 80 of 100 euro', 'reparatie tussen de 80 en de 100 euro']) assert.match(String(opdracht(zin).error), /meer dan een bedrag/, zin);
  for (const zin of ['creditnota 50 euro', 'creditering factuur 12, 50 euro', 'restitutie borg 200 euro']) assert.match(String(opdracht(zin).error), /creditnota hoort bij de factuur zelf/, zin);
  for (const zin of ['consult 100 euro, belasting komt er nog bij', 'consult 100 euro plus belasting', 'consult 100 euro + VAT', 'consult 100 euro excl. VAT', 'consult 100 euro vat excluded']) assert.match(String(opdracht(zin).error), /inclusief btw\. Noem de prijs met de btw erin/, zin);
});

test('17. wat altijd al goed gelezen werd, blijft goed: hier mag geen opdracht van teruggaan', () => {
  const GOED = {
    240: ['3 uur consult a 80 euro', '3 uur consult à 80 euro', 'consult 240 euro', 'aangifte omzetbelasting 1e kwartaal a 240 euro', 'schoonmaak januari 240 euro', 'dakgoot 8 meter 240 euro'],
    70: ['2 stuks taart a 35 euro', '2x taart a 35 euro', '2 x taart, 35 euro elk'],
    25: ['knippen 25 euro', 'knippen €25', 'knippen € 25,-', 'knippen EUR 25', 'knippen 25 eur', 'knippen - 25 euro', 'knippen: 25 euro', 'knippen 25 euro incl btw', 'knippen 25 euro inclusief 21% btw', 'knippen 25 euro incl. 9% btw', 'knippen 25 euro (incl. btw)', 'knippen 25 euro btw inbegrepen', 'knippen 25 euro (21% btw inbegrepen)', 'knippen 25 euro incl. 21%', 'les 4 a 25 euro'],
    47.5: ['knippen en föhnen 47,50 euro'], 1250: ['website bouwen 1250 euro', 'website bouwen 1.250 euro', 'website bouwen 1.250,00 euro', 'website bouwen € 1.250,-', 'jaarrekening 2026 a 1.250 euro'], 1250.5: ['website bouwen 1250,50 euro'], 12500: ['website bouwen € 12.500'],
    360: ['8 uur schilderwerk a 45 euro per uur', '8 uur schilderwerk tegen 45 euro per uur', '8 uur schilderwerk voor 45 euro per uur', '8 uur x 45 euro schilderwerk', '8 x 45 euro schilderwerk', '8 uur * 45 euro', '8 uur à 45', '8 uur a 45,-', '8 uur a €45', '8u a 45 euro', '8 uren a 45 euro'],
    120: ['1,5 uur consult a 80 euro', '1.5 uur consult a 80 euro', 'hosting 2027 a 120 euro', 'hosting jan t/m dec 2027, 120 euro', 'schoonmaak week 3 en 4, 120 euro'], 200: ['2,5 uur consult a 80 euro', '20 foto\'s nabewerkt 200 euro'], 40: ['half uur consult 40 euro'],
    180: ['diner voor 4 personen 180 euro', '2 nachten 180 euro', 'twee nachten 180 euro', '2,25 uur consult a 80 euro', '3 dagen verhuur a 60 euro per dag', 'verhuur bestelbus 3 dagen a 60 euro', 'verhuur bestelbus 3 dagen a 60 euro per dag', 'verhuur bestelbus 3 dagen 60 euro per dag', 'verblijf 3 t/m 5 januari 180 euro', '4 x diner, 45 euro per persoon', '2e beurt a 180 euro'],
    500: ['advies a 500 euro, te betalen binnen 30 dagen', 'advies 500 euro, betaaltermijn 30 dagen', 'advies 500 euro betaling binnen 14 dagen', 'advies 500 euro, betalen voor 15 januari', 'advies op 12 december 500 euro', 'advies a 500 euro, betaling in 2 termijnen', 'advies a 500 euro in twee delen', '1 x rapport van veertig pagina\'s a 500 euro', 'rapport 40 pagina\'s 500 euro'],
    75: ['massage van 60 minuten 75 euro', 'massage 60 minuten 75 euro', 'massage 60 min 75 euro', '60 minuten massage 75 euro', 'high tea voor drie personen, 75 euro', '1 x massage 75 euro per behandeling'],
    90: ['kamer 12 a 90 euro', 'overnachting kamer 12, 90 euro', '10-rittenkaart a 90 euro'], 145: ['uitlaat a 145 euro, 2 jaar garantie', 'uitlaat a 145 euro, garantie 24 maanden', 'bier + vat 145 euro'],
    30: ['abonnement januari 30 euro', 'abonnement 30 euro per maand', 'abonnement 30 euro p/m', 'abonnement 30 euro de maand'], 72: ['6 flessen wijn 72 euro'], 195: ['montage en voorrijkosten 195 euro', 'factuurnummer 2026-14, 195 euro'],
    150: ['aangifte btw 3e kwartaal 150 euro', 'btw-aangifte 3e kwartaal 150 euro', 'btw aangifte Q3 a 150 euro', 'administratie en btw 150 euro', 'aangifte belasting 150 euro', 'creditnota\'s verwerken 150 euro'],
    80: ['consult maandag, 3 januari a 80 euro', 'consult dinsdag 14:30 uur a 80 euro', 'consult 14:30 uur 80 euro', 'consult 3 januari a 80 euro, betalen voor 15 januari', '80 euro per direct te voldoen, consult', 'vervoer 4 personen per trein 80 euro', 'verzending 80 euro per post', 'schoonmaak elke week 80 euro']
  };
  for (const [totaal, zinnen] of Object.entries(GOED)) {
    for (const zin of zinnen) { const r = opdracht(zin); assert.equal(r.plan ? r.plan.aantal * r.plan.stuk : r.error, Number(totaal), zin); }
  }
  assert.equal(P.uitOpdracht('Maak een factuur van 240 euro voor Gouden Vos, 3 kamers schilderen').plan.stuk, 240);
});

/* De balie leest een kaart bij elke opening opnieuw. Gemeten in rekentijd van dit proces, zodat een drukke machine niets uitmaakt. */
test('18. een geplakte lap tekst op een kaart kost geen seconde', () => {
  const kaart = P.tekst({ koper: 'Gouden Vos', omschrijving: 'consult', aantal: 3, stuk: 80 });
  for (const stuk of ['80 euro zonder ', 'btw en ', '€ ', '1', '1,', 'a', ' ']) {
    const lap = stuk.repeat(4000).slice(0, 3800);
    const ms = Math.min(...[1, 2, 3].map(() => {
      const t = process.cpuUsage();
      P.uitTekst(kaart + '\n' + lap + '.');
      const na = process.cpuUsage(t);
      return (na.user + na.system) / 1000;
    }));
    assert.ok(ms < 150, JSON.stringify(stuk) + ' kostte ' + ms.toFixed(0) + ' ms');
  }
});
