/* Leesmodel van vakbewijzen; het documentnummer blijft buiten elke lijst. */
'use strict';
module.exports = vandaag => {
  /* Is dit bewijs op datum d geldig? Geen opgeslagen vlag maar een berekening,
     elke keer opnieuw. Een `geldig`-veld in de rij zou op de dag van verlopen
     nog steeds true zeggen, en niemand die dat merkt. */
  function geldigOp(v, d) {
    const dag = d || vandaag();
    if (v.ingetrokken) return false;
    if (v.van && v.van > dag) return false;
    if (v.tot && v.tot < dag) return false;
    return true;
  }

  /* De leesbare vorm van een rij. Het NUMMER zit er met opzet niet in: wie het
     nodig heeft vraagt het apart op, en op de kantoorweg gaat daar een reden en
     een journaalregel overheen. Zou toon() hem meesturen, dan lekt hij mee in
     elke lijst die ooit op deze functie wordt gebouwd. */
  function toon(v, d) {
    const uit = Object.assign({}, v, {
      geldig: geldigOp(v, d),
      verlopen: !!(v.tot && v.tot < (d || vandaag())),
      gezien: !!v.afgetekend
    });
    delete uit.nummer;
    return uit;
  }

  return { geldigOp, toon };
};
