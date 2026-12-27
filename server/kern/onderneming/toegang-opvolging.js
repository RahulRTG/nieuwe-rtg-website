/* DE OPVOLGING VAN HET TOEGANGSBEELD (./toegang.js) -- los van het lezen.

   ./toegang.js leest de twee rechtenmodellen en legt ze naast elkaar; dit
   bestand zegt welke van die feiten een seintje verdienen op het dagbeeld
   (./dagbeeld-acties.js). Puur: het krijgt het beeld en geeft regels terug.
   Hier afgeknipt omdat ./toegang.js tegen de 10 kB van het modulebeleid aan
   liep; de naad is dezelfde als bij de andere lagen (lezen hier, duiden daar). */
'use strict';

/* De opvolging. Twee regels, en allebei gaan ze over hetzelfde: toegang die
   ruimer is dan iemand doorheeft. */
function toegangOpvolging(t) {
  if (!t || t.stand !== 'bestaat') return [];
  const uit = [];
  const zaak = t.delen.find(d => d.soort === 'zaak');

  /* Meer dan een handvol beheerders. Geen scherpe grens met een percentage: bij
     drie mensen zegt "de helft is beheerder" niets. */
  if (zaak && zaak.managers >= 3) {
    uit.push({ id: 'veel-beheerders', aantal: zaak.managers,
      kop: zaak.managers + ' mensen kunnen alles op uw zaak',
      waarom: 'Een beheerder kan prijzen wijzigen, personeel toevoegen en uitbetalingen doen. Op de zaak bestaat geen tussenrol; wie dat wil scheiden, doet dat in RTG Werk OS.' });
  }

  /* Over ALLE werkruimtes van deze onderneming samen: het is een seintje, en
     twee seintjes over hetzelfde zijn er een te veel. */
  const verlopen = t.delen.filter(d => d.soort === 'werkruimte').reduce((n, d) => n + (d.verlopen || 0), 0);
  if (verlopen > 0) {
    uit.push({ id: 'verlopen-rollen', aantal: verlopen,
      kop: verlopen + ' tijdelijke rol' + (verlopen === 1 ? ' is' : 'len zijn') + ' verlopen',
      waarom: 'Ze geven geen toegang meer -- dat gaat vanzelf. Dit is een seintje dat er iemand was die tijdelijk meekeek, niet dat er iets openstaat.' });
  }
  return uit;
}

module.exports = toegangOpvolging;
