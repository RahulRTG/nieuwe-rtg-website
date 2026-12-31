/* De capabilities en hun bestaande vrijgave-eisen. De standen komen van het
   register; validatie, oordelen en externe bewijzen blijven bij hun eigen poort. */
'use strict';
module.exports = STANDEN => {
const r = (id, x) => Object.freeze(Object.assign({ id }, x));

const REGISTER = Object.freeze([
  r('geld.inkomend', {
    naam: 'Betalingen ontvangen via een provider', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled', afhankelijk: [], provider: 'per-verzoek',
    bewijs: { controles: ['paymentProvider', 'webhookDelivery'] },
    /* Ontvangen als handelaar via een betaalprovider is geen vergunningwerk van
       RTG zelf (de provider is de acquirer), maar wel een contract en een
       KYB-dossier bij die provider. Dat is een BESLUIT dat moet zijn
       vastgelegd, niet iets dat je afleidt uit een API-sleutel. */
    bevoegdheid: { besluit: 'inkomend.handelaar' },
    toetsen: ['test/vrijgave.test.js'] }),

  r('geld.opwaarderen', {
    naam: 'Saldo opwaarderen', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled',
    afhankelijk: ['geld.intern_saldo', 'geld.inkomend'], provider: 'per-verzoek',
    bewijs: { controles: ['paymentProvider', 'webhookDelivery', 'reconciliation'] },
    bevoegdheid: { vermogen: 'WALLET_SALDO' },
    toetsen: ['test/vrijgave.test.js'] }),

  r('geld.terugbetaling', {
    naam: 'Een betaling terugbetalen naar de oorspronkelijke betaalwijze', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled', afhankelijk: [], provider: 'per-verzoek',
    bewijs: { controles: ['refundPayoutSettlement', 'reconciliation'] },
    /* Terugbetalen rust op hetzelfde handelaarscontract als ontvangen; een eigen
       besluit zou suggereren dat het los te regelen is. */
    bevoegdheid: { besluit: 'inkomend.handelaar' },
    toetsen: ['test/vrijgave.test.js', 'test/uitbetaalgrendel.test.js'] }),

  r('geld.partnerafrekening', {
    naam: 'Een partner afrekenen naar zijn verbonden account', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled',
    afhankelijk: ['geld.provider.stripe_connect'], provider: null,
    bewijs: { controles: ['payoutProvider', 'refundPayoutSettlement', 'reconciliation'] },
    bevoegdheid: { vermogen: 'PARTNER_UITBETALING' },
    toetsen: ['test/vrijgave.test.js', 'test/connect-afrekening.test.js'] }),

  r('geld.provider.stripe', {
    naam: 'Stripe als betaalprovider', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled', afhankelijk: [], provider: 'stripe',
    bewijs: { controles: ['paymentProvider', 'webhookDelivery'], provider: 'stripe' },
    bevoegdheid: { besluit: 'provider.stripe' },
    toetsen: ['test/vrijgave.test.js'] }),

  r('geld.provider.stripe_connect', {
    naam: 'Stripe Connect voor partnerafrekeningen', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled',
    afhankelijk: ['geld.provider.stripe'], provider: 'stripe_connect',
    bewijs: { controles: ['payoutProvider', 'webhookDelivery', 'reconciliation'], provider: 'stripe' },
    /* Een Connect-platform draagt verantwoordelijkheid voor de onboarding van
       verbonden accounts; dat is een eigen overeenkomst met Stripe. */
    bevoegdheid: { besluit: 'provider.stripe_connect' },
    toetsen: ['test/vrijgave.test.js', 'test/connect-afrekening.test.js'] }),

  r('geld.provider.mollie', {
    naam: 'Mollie als betaalprovider', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled', afhankelijk: [], provider: 'mollie',
    bewijs: { controles: ['paymentProvider', 'webhookDelivery'], provider: 'mollie' },
    bevoegdheid: { besluit: 'provider.mollie' },
    toetsen: ['test/vrijgave.test.js'] }),

  r('geld.provider.adyen', {
    naam: 'Adyen als betaalprovider', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled', afhankelijk: [], provider: 'adyen',
    bewijs: { controles: ['paymentProvider', 'webhookDelivery'], provider: 'adyen' },
    bevoegdheid: { besluit: 'provider.adyen' },
    toetsen: ['test/vrijgave.test.js'] }),

  r('geld.intern_saldo', {
    naam: 'Intern saldo en grootboek (gesloten circuit)', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled', afhankelijk: [], provider: null,
    /* Het grootboek bewijst zich tegen de provider: zonder sluitende
       reconciliatie op deze release is "het saldo klopt" een aanname. */
    bewijs: { controles: ['reconciliation'] },
    bevoegdheid: { vermogen: 'WALLET_SALDO' },
    toetsen: ['test/vrijgave.test.js'] }),

  r('geld.terugstortbaar_saldo', {
    naam: 'Saldo dat het lid kan terugkrijgen (elektronisch geld)', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled', afhankelijk: ['geld.intern_saldo'], provider: null,
    bewijs: { controles: ['payoutProvider', 'reconciliation'] },
    /* B3. Saldo dat tegen de nominale waarde inwisselbaar is voor de houder IS
       elektronisch geld (CLAUDE.md, de terugstortstand). Dat de bevoegdheid
       WALLET_SALDO op `open` een partnerrail kan vinden, is niet genoeg: er moet
       een EXTERN besluit liggen (juridisch, met bron en hash) dat RTG die
       positie inneemt. Zonder dat besluit staat deze regel op niet
       geautoriseerd, wat de stand ook zegt. */
    bevoegdheid: { vermogen: 'WALLET_SALDO', besluit: 'emoney.b3' },
    toetsen: ['test/vrijgave.test.js'] }),

  r('geld.lid_iban_uitbetaling', {
    naam: 'Saldo van een lid uitbetalen naar zijn IBAN', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled', afhankelijk: ['geld.terugstortbaar_saldo'], provider: null,
    bewijs: { controles: ['payoutProvider', 'refundPayoutSettlement', 'reconciliation'] },
    bevoegdheid: { vermogen: 'LID_UITBETALING', besluit: 'emoney.b3' },
    toetsen: ['test/vrijgave.test.js'] }),

  /* Geld van een gast dat vaststaat tot de dag na vertrek (kern/thuis/geld.js). RTG houdt geen
     geld van derden vast: dit mag alleen met een betaalpartner die later uitbetaalt, en dat
     is een eigen afspraak met die partner, naast de Connect-overeenkomst zelf. */
  r('geld.verblijf_vasthouden', {
    naam: 'Geld van een verblijf laten vaststaan tot na vertrek', eigenaar: 'RTG Pay', domein: 'geld',
    geimplementeerd: true, geld: true, beveiliging: false, noodknop: true,
    standen: STANDEN, veiligeStand: 'disabled',
    afhankelijk: ['geld.intern_saldo', 'geld.partnerafrekening'], provider: 'stripe_connect',
    bewijs: { controles: ['payoutProvider', 'refundPayoutSettlement', 'reconciliation'] },
    bevoegdheid: { vermogen: 'PARTNER_UITBETALING', besluit: 'verblijf.uitgesteld' },
    toetsen: ['test/thuis-geldpoort.test.js'] })
]);


return REGISTER;
};
