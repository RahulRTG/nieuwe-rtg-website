const klok = require('../../lib/klok');
const tijdzone = require('../../kern/tijdzone');
/* Backoffice (deelmodule): de identiteitsverificaties.

   De wachtrij, het besluit (goedkeuren of afwijzen) en wat er daarna met het
   bewijs gebeurt. Dat laatste is de reden dat dit een eigen bestand is
   geworden: na een opgeslagen AFWIJZING hoort het bewijs de kluis uit,
   en bij een goedkeuring wordt de klok van de bewaartermijn
   gestempeld. Die twee regels horen zichtbaar bij het besluit te staan, niet
   verstopt tussen de nudges en de dagbriefing.

   Afgesplitst uit ./werk.js toen dat bestand door de 10 KB van keuringsregel
   13 ging. `wieKijkt` blijft daar wonen en komt hier via de context binnen:
   twee kopieen van "wie kijkt er in de kluis" is precies de dubbeling waar
   LAT.md regel 4 over gaat. */
module.exports = (octx, gedeeld) => {
  const { kern } = octx;
  const { UPLOAD_DIR, accounts, app, mail, notify, kluisAuth, pendingVerifications } = kern;
  const { wieKijkt } = gedeeld;
  const inzagelog = require('../../inzagelog');  // dezelfde als kern/kantoor: een boek, geen kopie
  const wiswerk = require('../../verificatie-wiswerk')({ accounts,
    identiteitsmap: require('../../identiteitsmap').maakIdentiteitsmap(UPLOAD_DIR) });

  /* De wachtrij toont echte namen en e-mailadressen uit de kluis: geen
     aantoonbaar journaal, geen wachtrij (zie pendingVerifications). */
  const NIET_VAST = 'Er is niets getoond of besloten: de inzage kon niet aantoonbaar in het inzagejournaal worden vastgelegd. Probeer het zo opnieuw.';
  app.post('/api/office/verifications', kluisAuth, async (req, res) => {
    const pending = await pendingVerifications(wieKijkt(req));
    if (pending && pending.error) return res.status(pending.status || 503).json({ error: NIET_VAST });
    res.json({ pending });
  });

  app.post('/api/office/verify', kluisAuth, async (req, res) => {
    if (!['approve', 'reject'].includes(req.body.decision))
      return res.status(400).json({ error: 'Kies expliciet goedkeuren of afwijzen.' });
    const user = accounts.getUserById(Number(req.body.userId));
    if (!user) return res.status(404).json({ error: 'Account niet gevonden.' });
    const status = req.body.decision === 'approve' ? 'verified' : 'rejected';
    /* Valideer documentvelden VOOR het auditspoor en voor iedere accountmutatie.
       Een ongeldig document mag geen besluitregel opleveren en mag nooit een
       half gewijzigd dossier achterlaten. */
    let gebIn = '';
    if (status === 'verified') {
      gebIn = String(req.body.geboortedatum || '');
      if (gebIn) {
        const jaar = Number(gebIn.slice(0, 4));
        const vandaag = tijdzone.datumIn(klok.datum());
        const datum = Date.parse(gebIn);
        // Date.parse schuift bijvoorbeeld 31 februari door naar maart.
        // Een documentdatum moet zelf bestaan en mag niet na vandaag liggen.
        if (!/^\d{4}-\d{2}-\d{2}$/.test(gebIn) || !Number.isFinite(datum) ||
            tijdzone.datumIn(datum, 'UTC') !== gebIn || jaar < Number(vandaag.slice(0, 4)) - 120 || gebIn > vandaag) {
          return res.status(400).json({ error: 'Die geboortedatum lijkt niet te kloppen; controleer hem op het document.' });
        }
      }
    }
    /* HET BESLUIT ZELF LIET GEEN SPOOR NA, en dat is de zwaarste handeling die
       dit kantoor kent: iemand kijkt naar een paspoortscan en een selfie, legt
       nationaliteit en geslacht vast, of wist het bewijs. De enige regel die
       hier ontstond kwam per ongeluk mee met pendingVerifications() hieronder,
       die de wachtrij voor het antwoord opnieuw opbouwt -- en die zwijgt bij
       een lege rij (noteerVeel geeft null zonder id's). Was dit de laatste
       verificatie in de rij, dan verdween het besluit spoorloos.

       Het inzagejournaal is hier het juiste boek en niet het kantooraudit: dit
       gaat over EEN persoon, met een reden, en er ligt een hashketen onder
       (server/lib/keten.js), dus de regel is achteraf niet stil te wijzigen.
       Gemeten op de AUDIT-as, vastgehouden door test/kycspoor.test.js.

       EN HET SPOOR STAAT NU VOOR HET BESLUIT, en het kan weigeren (18 oktober
       2026, LAT.md regel 21). Hier stond noteer() in een lege catch NA
       setVerification(): faalde het journaal, dan stond het besluit vast en het
       spoor niet (STILSPOOR.json). Nu wordt eerst duurzaam vastgelegd dat het
       besluit is VOORGENOMEN. Het opgeslagen dossier verwijst daarna naar die
       regel; een mislukte accountcommit wordt zo geen verzonnen voltooiing.
       Staat de regel niet vast, dan verandert er niets aan de identiteit. */
    const spoor = await inzagelog.noteerVast({ door: wieKijkt(req), over: { id: user.id },
      waarom: 'KYC-voornemen: identiteit ' + (status === 'verified' ? 'goedkeuren' : 'afwijzen; bewijs na opgeslagen besluit wissen'),
      bron: 'backoffice/verificaties' });
    if (!spoor || !spoor.ok) return res.status((spoor && spoor.status) || 503).json({ error: NIET_VAST });
    const md = accounts.getMemberState(user.id, { streng: true }) || {};
    let wisId;
    // gezichtscontrole (selfie x paspoort) en nationaliteit vastleggen bij goedkeuren:
    // zo weten we dat het paspoort bij de codenaam en de persoon hoort (eis 5)
    if (status === 'verified') {
      if (req.body.faceMatch !== undefined) md.faceMatch = req.body.faceMatch === true;
      if (req.body.nationaliteit) md.nationaliteit = String(req.body.nationaliteit).slice(0, 40);
      /* DE GEBOORTEDATUM VAN HET DOCUMENT, en dit was het gat.

         `md.geboren` komt uit het aanmeldformulier -- het lid typt hem zelf
         (routes/auth/account.js zegt daar met zoveel woorden "het paspoort komt
         pas later"). Bij de goedkeuring werden nationaliteit, geslacht en de
         gezichtscontrole wel van het document overgenomen en de geboortedatum
         niet. Daardoor rustte elke leeftijdsclaim in dit huis -- 18plus naar een
         dienst, alcohol aan de bar, de progressiegrens -- op een zelf ingetypte
         datum, ook bij een volledig goedgekeurd paspoort. De keurder KIJKT naar
         het document; hij legt hem nu ook vast.

         Optioneel, want een bestaande keuringsstroom mag hier niet op stuklopen:
         zonder datum blijft de opgegeven staan, en dan blijft de bron eerlijk
         'opgegeven'. Wat er WEL binnenkomt, wordt gecontroleerd -- een
         onleesbare datum is erger dan geen datum, want die ziet eruit als
         bewijs. */
      if (gebIn) {
        md.geboren = gebIn;
        md.geborenBron = 'paspoort';
      }
      // geslacht uit het paspoort vastleggen (v/m/x); stuurt de "naar de vrouw"-regel bij ontmoetingen
      const g = String(req.body.geslacht || '').toLowerCase();
      if (g === 'v' || g === 'm' || g === 'x') md.geslacht = g;
      /* De klok van de bewaartermijn: een jaar na DEZE datum wist de
         bewaarveger de scan en de selfie (besluit van de eigenaar in het
         papierwerkregister, 2 augustus 2026). */
      md.geverifieerdOp = klok.datum().toISOString();
    } else {
      /* Leg eerst het wiswerk vast bij het besluit. Pas na de commit mag het
         oude bewijs weg; na uitval hervat de bewaarveger dezelfde opdracht.
         Een later aangeleverde foto valt buiten deze bestandsopname. */
      wisId = wiswerk.plan(user.id, md);
      if (md.selfie) delete md.selfie;
    }
    /* Status en dossier landen samen. Bij afwijzing is de selfie al uit het
       dossier gehaald; bij goedkeuring zijn documentvelden gevalideerd voordat
       het auditspoor werd vastgelegd. */
    md.verificatieBesluit = { status, op: klok.datum().toISOString(), spoorHash: spoor.regel?.hash || null };
    accounts.wijzigVerificatie(user.id, { status, memberState: md, verwacht: user,
      ...(status === 'rejected' ? { docFilename: null } : {}) });
    if (wisId) await wiswerk.naBesluit(user.id, wisId);
    mail.send(accounts.emailOf(user), status === 'verified' ? 'Uw identiteit is geverifieerd' : 'Uw verificatie is afgewezen',
      'Beste ' + accounts.realNameOf(user) + ',\n\n' +
      (status === 'verified' ? 'Uw identiteit is geverifieerd. U kunt nu in een tik boeken.' :
       'We konden uw document niet goedkeuren. Probeer het opnieuw met een duidelijkere foto.') +
      '\n\nRahul Travel Group');
    notify('user-' + user.id, { icon: status === 'verified' ? 'pas' : 'meldingen',
      title: status === 'verified' ? 'Identiteit geverifieerd' : 'Verificatie afgewezen',
      body: status === 'verified' ? 'U kunt nu in één tik boeken.' : 'Probeer een duidelijkere foto van uw document.' });
    /* De wachtrij erna is een NIEUWE inzage met een eigen regel; faalt die, dan
       staat het besluit wel en blijft de lijst leeg -- liever dan namen tonen
       zonder spoor. */
    const pending = await pendingVerifications(wieKijkt(req));
    res.json({ ok: true, status, pending: Array.isArray(pending) ? pending : [],
      ...(Array.isArray(pending) ? {} : { wachtrij: NIET_VAST }) });
  });

  /* ---- paspoort-incidenten: RTG beoordeelt of een opgeeiste identiteit vrijkomt ---- */
};
