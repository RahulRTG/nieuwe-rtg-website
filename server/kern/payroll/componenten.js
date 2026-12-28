/* Payroll OS: HET LOONCOMPONENTENREGISTER.

   WAAROM DIT GEEN VELDEN ZIJN. De verleiding is om `bonus`, `nachttoeslag` en
   `kilometervergoeding` als kolommen te bouwen. Dat werkt precies tot de
   tweede sector: een horecabedrijf wil fooien en maaltijdinhouding, een
   vervoerder wachttijd en ritvergoeding, een school een eindejaarsuitkering. Wie
   daar velden voor bijbouwt, schrijft de loonmotor elke keer opnieuw en heeft
   binnen een jaar twee berekeningen die uit elkaar lopen.

   Een component is daarom een REGEL, geen veld. De motor kent maar vier
   soorten en verder niets:

     bruto      -- verhoogt het brutoloon (uren, toeslag, bonus, vakantiegeld)
     inhouding  -- gaat er bruto af (pensioen werknemer, loonbeslag)
     netto      -- raakt alleen het nettoloon (onbelaste vergoeding, voorschot)
     werkgever  -- kost de werkgever geld maar staat niet op het nettoloon

   Alles wat een sector nodig heeft is een rij in dit register, niet een tak in
   de code.

   WAT ER PER COMPONENT VASTLIGT, en waarom elk veld er is:

     belast              -- telt hij mee voor de loonheffing? Zonder dit veld
                            moet de motor gokken, en een gok in een grondslag is
                            een fout in elke strook die erop volgt.
     grondslagen         -- WELKE grondslagen precies. "Belast" is niet genoeg:
                            een eindejaarsuitkering telt wel voor de heffing
                            maar niet altijd voor de premies.
     pensioengevend      -- aparte vraag, ander antwoord dan belast.
     vakantiegeldgevend  -- idem. Fooien vaak niet, overuren vaak wel.
     bijzonder           -- is dit loon dat NIET bij deze periode hoort
                            (vakantiegeld, bonus, dertiende maand)? Dan gaat het
                            tegen het bijzondere tarief en wordt het niet
                            meegeherleid naar een jaarloon. Ontbreekt de vlag,
                            dan is het gewoon periodeloon -- de veilige kant,
                            want dat is wat verreweg het meeste loon is.
     invoerbron          -- waar de waarde vandaan MAG komen. Een component die
                            uit de klok komt, hoort niemand met de hand te
                            kunnen intypen; dat is precies het gat waar
                            uren-fraude doorheen loopt.
     goedkeuring         -- wie hem moet aftekenen voor hij meetelt.
     grootboek           -- waar hij in de boekhouding landt, zodat de loonrun
                            en het journaal niet uit elkaar kunnen lopen.
     geldigVan/Tot       -- componenten komen en gaan (een cao-toeslag die
                            vervalt). Verwijderen mag niet: oude stroken moeten
                            leesbaar blijven.

   NIETS HIERVAN BEVAT BEDRAGEN. Een component zegt WAT iets is, niet hoeveel.
   Het hoeveel komt uit het contract, de klok of een goedgekeurde invoer. */
'use strict';
const { eigenVeld, kanSleutel, NAAM_KAN_NIET } = require('../util');
const { BASIS } = require('./componenten-catalogus');

const SOORTEN = ['bruto', 'inhouding', 'netto', 'werkgever'];
const BRONNEN = ['klok', 'contract', 'rooster', 'handmatig', 'motor', 'koppeling'];
const GOEDKEURING = ['geen', 'manager', 'administrateur'];

/* De basisset. Bewust klein: dit is wat elke werkgever nodig heeft, niet een
   catalogus van alles wat denkbaar is. Een sector voegt zijn eigen rijen toe.
   De sleutels zijn stabiel -- ze staan straks in stroken van jaren geleden. */


function keur(c) {
  const bez = [];
  if (!c || typeof c !== 'object') return ['Geen component ontvangen.'];
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(String(c.sleutel || '')))
    bez.push('sleutel ontbreekt of mag alleen kleine letters, cijfers en _ bevatten.');
  if (!kanSleutel(c.sleutel)) bez.push(NAAM_KAN_NIET);
  if (!c.naam) bez.push('naam ontbreekt.');
  if (!SOORTEN.includes(c.soort)) bez.push('soort moet een van ' + SOORTEN.join(', ') + ' zijn.');
  if (typeof c.belast !== 'boolean') bez.push('belast moet true of false zijn -- niet leeg.');
  if (!Array.isArray(c.grondslagen)) bez.push('grondslagen moet een lijst zijn (mag leeg).');
  if (c.belast && Array.isArray(c.grondslagen) && !c.grondslagen.length)
    bez.push('belast zonder grondslagen: zeg WELKE grondslagen, anders moet de motor gokken.');
  if (!c.belast && Array.isArray(c.grondslagen) && c.grondslagen.length)
    bez.push('onbelast maar met grondslagen: dat spreekt elkaar tegen.');
  if (c.bijzonder != null && typeof c.bijzonder !== 'boolean') bez.push('bijzonder moet true of false zijn.');
  if (c.bijzonder === true && !c.belast)
    bez.push('bijzonder maar onbelast: het bijzondere tarief is een tarief voor BELAST loon.');
  if (!BRONNEN.includes(c.invoerbron)) bez.push('invoerbron moet een van ' + BRONNEN.join(', ') + ' zijn.');
  if (!GOEDKEURING.includes(c.goedkeuring)) bez.push('goedkeuring moet een van ' + GOEDKEURING.join(', ') + ' zijn.');
  return bez;
}

function maakComponenten({ opslag, save, nu }) {
  const tijd = nu || (() => new Date().toISOString());

  /* De basisset komt er EEN keer in, bij het aanmaken; daarna is hij gewoon te
     wijzigen. Dat zaaien blijft HIER en verhuist niet naar het opslagcontract:
     wat een looncomponent is, is domeinkennis, en een opslaglaag die dat weet
     is precies de vermenging die het contract moet voorkomen. */
  const bak = () => opslag.bak('payrollComponenten', (kaart) => {
    for (const c of BASIS) kaart[c.sleutel] =
      Object.assign({}, c, { geldigVan: null, geldigTot: null, basis: true, at: tijd() });
    save();
  });

  const alle = () => Object.values(bak());
  const een = (sleutel) => eigenVeld(bak(), String(sleutel || '')) || null;

  /* Geldig op een datum. Een component die vervalt verdwijnt niet -- stroken
     van vorig jaar moeten leesbaar blijven -- maar telt niet meer mee. */
  function geldigOp(datum) {
    const d = String(datum || '').slice(0, 10);
    return alle().filter(c => (!c.geldigVan || c.geldigVan <= d) && (!c.geldigTot || c.geldigTot >= d));
  }

  function zet(component, door) {
    const bez = keur(component);
    if (bez.length) return { status: 422, error: 'Deze looncomponent is afgekeurd.', bezwaren: bez };
    const b = bak();
    const oud = eigenVeld(b, component.sleutel);
    b[component.sleutel] = Object.assign({}, oud || {}, component, { at: tijd(), door: door || null });
    save();
    return { ok: true, component: b[component.sleutel], nieuw: !oud };
  }

  return { alle, een, geldigOp, zet, keur, SOORTEN, BRONNEN, GOEDKEURING, BASIS };
}

module.exports = { maakComponenten, keur, SOORTEN, BRONNEN, GOEDKEURING, BASIS };
