/* DE WACHTTIJD OP EEN GEWIJZIGDE UITBETAALREKENING IS NIET WEG TE KLIKKEN.

   Een nieuwe rekening van de zaak mag pas na 24 uur ontvangen: wie de inlog
   overneemt, kan het saldo dan niet meteen naar zichzelf sturen. Tot
   29 december 2026 was die wachttijd met twee verzoeken weg: dezelfde nieuwe
   rekening nog eens insturen gold als "geen wijziging" en zette de klok op nu.
   Zie server/kern/pay/zaakrekening.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const klok = require('../server/lib/klok');

const A = 'NL91ABNA0417164300', B = 'DE89370400440532013000';
function wereld() {
  const zaak = { code: 'Z1', name: 'Strandtent' };
  const k = require('../server/kern/pay/zaakrekening')({ db: { data: { suppliers: [zaak] } }, save: () => {},
    schoon: (v, n) => String(v == null ? '' : v).slice(0, n || 200), nu: () => new Date().toISOString() });
  return { zaak, k };
}

test('de eerste rekening kan meteen, een wijziging wacht', () => {
  const { k } = wereld();
  assert.equal(k.zaakRekeningZet('Z1', { iban: A }).ok, true);
  assert.equal(k.zaakRekening('Z1').iban, A, 'de eerste rekening is direct bruikbaar');
  assert.equal(k.zaakRekeningZet('Z1', { iban: B }).ok, true);
  assert.equal(k.zaakRekening('Z1').reden, 'nog-in-wachttijd');
});

test('dezelfde nieuwe rekening nog eens insturen verkort de wachttijd niet', () => {
  const { k, zaak } = wereld();
  k.zaakRekeningZet('Z1', { iban: A });
  k.zaakRekeningZet('Z1', { iban: B });
  const klaar = zaak.uitbetaal.bruikbaarVanaf;
  assert.ok(klaar > klok.nu() + 23 * 3600000);
  const nog = k.zaakRekeningZet('Z1', { iban: B, naam: 'Andere naam' });
  assert.equal(nog.ok, true);
  // ZAKT OP: als een onveranderd IBAN de klok weer op nu zet
  assert.equal(zaak.uitbetaal.bruikbaarVanaf, klaar, 'de klok die liep, loopt door');
  assert.equal(k.zaakRekening('Z1').reden, 'nog-in-wachttijd', 'en de rekening is nog niet bruikbaar');
  assert.equal(zaak.uitbetaal.vorige, A, 'de vorige rekening blijft bekend');
  assert.match(nog.melding, /loopt door/);
});

test('terug naar de oude rekening is ook een wijziging en wacht opnieuw', () => {
  const { k } = wereld();
  k.zaakRekeningZet('Z1', { iban: A });
  k.zaakRekeningZet('Z1', { iban: B });
  k.zaakRekeningZet('Z1', { iban: A });
  assert.equal(k.zaakRekening('Z1').reden, 'nog-in-wachttijd');
});
