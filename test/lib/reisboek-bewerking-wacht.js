/* Alleen observatie in de proef: voer de echte eigenaar ongewijzigd uit en
   wacht tot zijn belofte afloopt, ook wanneer een oud antwoord niets wijzigt. */
'use strict';
async function meet(page) {
  await page.addInitScript(() => {
    let eigenaar;
    window.__reisboekBewerkingenKlaar = 0;
    Object.defineProperty(window, 'RTGReisboekBewerkingen', {
      configurable:true, get:()=>eigenaar,
      set(value) {
        eigenaar={...value,maak(...args) {
          const api=value.maak(...args);
          for(const naam of ['nieuw','item','reisWeg','itemWeg']) {
            const origineel=api[naam];
            api[naam]=function(...invoer) {
              return Promise.resolve(origineel.apply(this,invoer)).finally(()=>{window.__reisboekBewerkingenKlaar++;});
            };
          }
          return api;
        }};
      }
    });
  });
}
async function hervat(page, vrijgeven, antwoord) {
  const vooraf=await page.evaluate(()=>window.__reisboekBewerkingenKlaar);
  vrijgeven();await antwoord;
  await page.waitForFunction(n=>window.__reisboekBewerkingenKlaar>n,vooraf);
}
module.exports={meet,hervat};
