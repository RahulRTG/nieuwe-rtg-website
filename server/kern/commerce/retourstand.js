/* ============================================================================
   DE STANDENMACHINE VAN EEN RETOUR -- wie mag wat, en in welke volgorde.

   Afgesplitst van ./retour.js omdat die met dit blok erbij op 12097 byte kwam,
   over de omvangregel van scripts/check.js. De knip loopt langs een echte grens:
   ./retour.js gaat over het ONTSTAAN van een retour (de aanvraag, het bevriezen
   van bedrag en tarief) en dit bestand over het BEWEGEN ervan.

   DRIE CONTROLES EN GEEN VIERDE. Mag deze stand na de huidige (de tabel NA in
   ./retourlijst.js), is de aanroeper de partij die hem hoort te zetten (het veld
   `door`), en is meegegeven wat bij die stand hoort. Wat er niet bij zit is een
   oordeel: deze laag beslist nergens iets namens de verkoper -- dat is
   COMMERCE.md grens 6 en de reden dat `door` in de standentabel staat en niet
   hier.
   ========================================================================== */
'use strict';

const { NA, RETOURSTAND, STAATOP, UITKOMST } = require('./retourlijst');

module.exports = ({ save, klok, tekst, bij, ruim, publiek }) => {

  /* DE UITVOERING VAN EEN KLAARGEZET GELDBESLUIT.

     Tot hier zet deze laag alleen klaar: `uitgevoerd: false`, en de weg naar de
     uitbetaling was met de hand. Dit is die weg -- en hij verandert niets aan de
     grens, hij maakt hem af. Een MENS van de verkoper drukt; er gebeurt niets
     vanzelf, niet op een timer en niet als bijproduct van de statusknop
     (GELD.md par. 3).

     ER KOMT GEEN TWEEDE GELDWEG BIJ. Dit roept kern/pay/verkoop.js `terugGave`
     aan, dezelfde functie die kern/appstore gebruikt -- met haar idempotentie,
     haar alles-of-niets (een halve teruggave is een tweede probleem bovenop het
     eerste) en haar weigering wanneer de partner zijn deel al heeft laten
     uitbetalen. Deze laag boekt zelf niets en telt geen saldi (LAT-regel 4).

     DE IDEM-SLEUTEL IS DE RETOUR ZELF. Twee keer drukken is dan hetzelfde
     verzoek en geen tweede teruggave -- en dat is precies de knop waarop twee
     keer wordt gedrukt. */
  let terugGave = null;
  const koppelPay = (fn) => { terugGave = typeof fn === 'function' ? fn : null; };

  async function voerUit({ id, verkoper, wie }) {
    ruim();
    const r = bij(id);
    if (!r) return { status: 404, error: 'Deze retouraanvraag bestaat niet.' };
    if (verkoper != null && r.verkoper !== String(verkoper)) {
      return { status: 403, error: 'Deze retouraanvraag hoort niet bij deze zaak.' };
    }
    const b = r.besluit;
    if (r.stand !== 'afgehandeld' || !b) return { status: 409, error: 'Er staat nog geen besluit klaar om uit te voeren.' };
    if (!b.geldTerug || !(b.centen > 0)) return { status: 409, error: 'Bij deze uitkomst gaat er geen geld terug.' };
    if (b.uitgevoerd) return { ok: true, retour: publiek(r), alGedaan: true };
    if (!r.codenaam) {
      return { status: 409, error: 'Bij deze aanvraag is niet vastgelegd naar wie het geld terug zou gaan; dat is met de hand te herstellen, maar niet hier.' };
    }
    if (!terugGave) return { status: 503, error: 'De geldlaag is niet gekoppeld; er wordt niets uitgevoerd.' };

    const uit = await terugGave({
      codenaam: r.codenaam, vanPartner: r.verkoper, partnerCenten: b.centen,
      oms: 'Retour: ' + (r.titel || 'aankoop'), ref: r.id, idem: r.id
    });
    if (uit && uit.error) return uit;

    b.uitgevoerd = true; b.uitgevoerdOp = klok();
    b.ledgerRef = (uit && (uit.ref || uit.ledgerRef)) || r.id;
    r.bij = klok();
    r.stappen.push({ stand: 'afgehandeld', door: 'verkoper', at: klok(),
      wie: tekst(wie, 80) || null, uitbetaald: b.centen });
    save();
    return { ok: true, retour: publiek(r) };
  }

  /* Het geld is buiten RTG Pay om terug (contant aan de kassa, zoals er ook is
     afgerekend). Er wordt niets geboekt; er staat alleen wie dat meldde. */
  function buitenom({ id, verkoper, wie }) {
    const r = bij(id), b = r && r.besluit;
    if (!r || (r.verkoper || null) !== (verkoper || null)) return { status: 404, error: 'Deze retouraanvraag bestaat niet.' };
    if (r.stand !== 'afgehandeld' || !b || !b.geldTerug) return { status: 409, error: 'Er staat geen bedrag klaar om terug te geven.' };
    if (b.uitgevoerd) return { ok: true, retour: publiek(r), alGedaan: true };
    Object.assign(b, { uitgevoerd: true, uitgevoerdOp: klok(), buitenom: true });
    r.bij = klok(); r.stappen.push({ stand: 'afgehandeld', door: 'verkoper', at: klok(), wie: tekst(wie, 80) || null, uitbetaald: b.centen, buitenom: true });
    save();
    return { ok: true, retour: publiek(r) };
  }

  /* EEN STAND ZETTEN IS EEN HANDELING VAN EEN PARTIJ, en welke partij dat is
     staat in ./retourlijst.js. Deze functie controleert drie dingen en verzint
     er geen vierde bij: mag deze stand na de huidige, is de aanroeper de partij
     die hem hoort te zetten, en is wat er bij die stand hoort meegegeven. */
  function zet({ id, naar, door, wie, staat, uitkomst, bedragCenten, reden, orderKenmerk, verkoper, sleutel }) {
    ruim();
    const r = bij(id);
    if (!r) return { status: 404, error: 'Deze retouraanvraag bestaat niet.' };
    /* WIENS RETOUR IS DIT. Zonder deze twee regels beweegt elke verkoper de
       retour van de buurman en elk lid die van een ander -- de standentabel
       zegt namelijk alleen WELKE PARTIJ een stand zet, niet WELKE verkoper.
       Dat onderscheid stond er niet, en het is precies het gat waar een
       zaakcode-in-het-lijf altijd doorheen komt (zie de kop van
       routes/supplier/btw.js).

       Meegeven is optioneel omdat de kern ook zonder deur wordt gebruikt (een
       toets, een kantoorhandeling); wie hem WEL meegeeft, wordt eraan gehouden.
       De deuren in routes/ geven hem altijd mee, en nooit uit het verzoek. */
    if (verkoper != null && r.verkoper !== String(verkoper)) {
      return { status: 403, error: 'Deze retouraanvraag hoort niet bij deze zaak.' };
    }
    if (sleutel != null && r.sleutel !== String(sleutel)) {
      return { status: 403, error: 'Deze retouraanvraag is niet van jou.' };
    }
    const doel = RETOURSTAND.get(tekst(naar, 30));
    if (!doel) return { status: 400, error: 'Die stand bestaat niet.' };
    if (!(NA[r.stand] || []).includes(doel.id)) {
      return { status: 409, error: 'Van "' + (RETOURSTAND.get(r.stand) || {}).label + '" kan het niet naar "' + doel.label + '".' };
    }
    /* `termijn` zet zichzelf; niemand anders mag die stand kiezen. */
    if (doel.door === 'termijn') return { status: 403, error: 'Vervallen doet de termijn, niet een mens.' };
    if (String(door || '') !== doel.door) {
      return { status: 403, error: 'Deze stand zet de ' + doel.door + ', niet de ' + (door || 'onbekende partij') + '.' };
    }

    const stap = { stand: doel.id, door: doel.door, at: klok(), wie: tekst(wie, 80) || null };

    if (doel.id === 'aanvaard') {
      /* HET MOMENT WAAROP DE ORDER WORDT NAGEKEKEN, en de enige plek waar dat
         kan: de verkoper heeft de administratie waarin die order staat. */
      r.orderGecontroleerd = true;
      r.orderKenmerk = tekst(orderKenmerk, 80) || null;
    }
    if (doel.id === 'afgewezen') {
      const w = tekst(reden, 300);
      if (!w) return { status: 400, error: 'Afwijzen kan niet zonder reden; de koper hoort te weten waarom.' };
      stap.reden = w; r.besluit = { soort: 'afgewezen', reden: w, at: klok() };
    }
    if (doel.id === 'beoordeeld') {
      const st = STAATOP.get(tekst(staat, 30));
      if (!st) return { status: 400, error: 'Noteer in welke staat het is teruggekomen.' };
      r.staat = st.id;
      stap.staat = st.id;
      /* WAT ER MET DE VOORRAAD GEBEURT, GEBEURT NIET HIER. Deze laag zegt
         alleen of het TERUG KAN; ./retourlus.js vraagt het domein om hem terug
         te zetten als de verkoper dat aanvinkt. */
      r.voorraadKan = st.terugInVoorraad;
      r.voorraadGeboekt = false;
    }
    if (doel.id === 'afgehandeld') {
      const u = UITKOMST.get(tekst(uitkomst, 30));
      if (!u) return { status: 400, error: 'Kies een uitkomst uit de lijst.' };
      let terug = 0;
      if (u.geldTerug) {
        terug = u.id === 'deels-terug' ? Math.max(0, Math.round(Number(bedragCenten) || 0)) : r.centen;
        if (u.id === 'deels-terug' && (terug <= 0 || terug >= r.centen)) {
          return { status: 400, error: 'Een deelteruggave is meer dan nul en minder dan het hele bedrag.' };
        }
        if (!tekst(reden, 300) && u.id === 'deels-terug') {
          return { status: 400, error: 'Zeg waarom het maar een deel is; anders staat er een bedrag zonder uitleg.' };
        }
      }
      r.uitkomst = u.id;
      /* HET GELDBESLUIT STAAT KLAAR EN IS NIET UITGEVOERD. `uitgevoerd` blijft
         false tot een mens het langs kern/pay doet; deze laag heeft daar geen
         weg heen en die komt er ook niet (grens 2). */
      r.besluit = {
        soort: u.id, geldTerug: !!u.geldTerug, centen: terug,
        /* De btw-splitsing van de teruggave rust op het BEVROREN tarief van de
           aanvraag; zie de kop. Bij een deelteruggave naar rato. */
        btwCenten: (u.geldTerug && r.btw && r.centen > 0) ? Math.round(r.btw.btwCenten * (terug / r.centen)) : 0,
        tariefProcent: r.btw ? r.btw.tariefProcent : null,
        reden: tekst(reden, 300) || null,
        klaargezetOp: klok(), uitgevoerd: false, uitgevoerdOp: null
      };
      stap.uitkomst = u.id; stap.centen = terug;
    }

    r.stand = doel.id; r.bij = klok();
    r.stappen.push(stap);
    save();
    return { ok: true, retour: publiek(r) };
  }

  return { zet, voerUit, koppelPay, buitenom };
};
