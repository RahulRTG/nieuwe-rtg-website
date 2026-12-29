/* Wat een zaak zelf invult voordat haar scherm werkt, per soort zaak. Pure data
   voor kern/inrichting.js.

   basis:   losse gegevens; `pad` mag in een onderdeel liggen (opening.van).
   lijsten: rijen die de zaak toevoegt, wijzigt en weghaalt. `erbij` is wat een
            nieuwe rij meekrijgt, `vol` zegt wanneer een rij in gebruik is.
   leeg:    een stand die pas waar is als iemand hem heeft gezet.
   Veldsoorten: tekst, getal, tijd, datum, keuze, verdiepingen. */

const t = (label, max = 60) => ({ label, soort: 'tekst', max });
const n = (label, van, tot, heel) => ({ label, soort: 'getal', van, tot, heel: heel !== false });
const geld = label => n(label, 0, 1000000, false);
const k = (label, opties) => ({ label, soort: 'keuze', opties });
const tijd = label => ({ label, soort: 'tijd' });
const mag = veld => Object.assign(veld, { mag: true });   // mag leeg blijven
const heeft = lijst => rij => (rij[lijst] || []).length > 0;

const SCHEMA = {
  __proto__: null,
  alpine: {
    basis: { hoogte: t('Hoogte van het gebied', 40), dagpas: geld('Prijs dagpas') },
    leeg: { lawine: null },
    lijsten: {
      pistes: { label: 'Pistes', velden: { naam: t('Naam'), kleur: k('Kleur', ['groen', 'blauw', 'rood', 'zwart']) }, erbij: { status: 'dicht' } },
      liften: { label: 'Liften', velden: { naam: t('Naam'), soort: k('Soort', ['gondel', 'stoeltjes', 'sleep']) }, erbij: { status: 'dicht' } },
      materiaal: { label: 'Verhuurmateriaal', velden: { naam: t('Materiaal'), dagprijs: geld('Prijs per dag') } },
      instructeurs: { label: 'Instructeurs', velden: { naam: t('Naam'), prijs: geld('Prijs per les') } },
      groepslessen: { label: 'Groepslessen', velden: { naam: t('Les'), tijd: tijd('Begintijd'), capaciteit: n('Plekken', 1, 60) }, erbij: { deelnemers: [] }, vol: heeft('deelnemers') },
      chalets: { label: 'Chalets', velden: { naam: t('Naam'), bedden: n('Bedden', 1, 60), nachtprijs: geld('Prijs per nacht') } }
    }
  },
  marina: {
    basis: {},
    lijsten: {
      ligplaatsen: { label: 'Ligplaatsen', nummer: 'nr', velden: { nr: Object.assign(t('Nummer', 8), { vorm: /^[A-Za-z0-9][A-Za-z0-9 .-]*$/, uitleg: 'alleen letters, cijfers, punt en streepje' }), lengteMax: n('Maximale lengte in meters', 1, 200, false), dagprijs: geld('Prijs per dag') },
        erbij: { vast: false, boot: null }, vol: rij => !!rij.boot }
    }
  },
  gebouw: {
    basis: { vloeren: n('Aantal verdiepingen', 1, 200) },
    lijsten: {
      huurders: { label: 'Huurders', velden: { naam: t('Naam'), verdiepingen: { label: 'Verdiepingen (bijv. 2, 3)', soort: 'verdiepingen' } }, erbij: { badges: 0 } },
      zalen: { label: 'Vergaderzalen', velden: { naam: t('Naam'), verdieping: n('Verdieping', 0, 200), capaciteit: n('Plekken', 1, 2000), uurprijs: geld('Prijs per uur') }, erbij: { voorzieningen: [] } }
    }
  },
  golf: {
    basis: { holes: n('Aantal holes', 1, 72), par: n('Par', 1, 300), greenfee: geld('Greenfee per speler') },
    leeg: { baanStatus: 'gesloten' },
    lijsten: {
      pros: { label: 'Golfpro\'s', velden: { naam: t('Naam'), les: t('Soort les', 80), prijs: geld('Prijs per les') } },
      wedstrijden: { label: 'Wedstrijden', velden: { naam: t('Naam'), datum: { label: 'Datum', soort: 'datum' }, vorm: k('Spelvorm', ['strokeplay', 'stableford', 'matchplay']), max: n('Hoeveel spelers', 2, 300) }, erbij: { inschrijvingen: [] }, vol: heeft('inschrijvingen') }
    }
  },
  fitclub: {
    basis: { 'lidSoorten.dag': geld('Prijs dagpas'), 'lidSoorten.maand': geld('Prijs per maand'), 'lidSoorten.jaar': geld('Prijs per jaar'), baanUurprijs: mag(geld('Prijs baan per uur')) },
    lijsten: {
      lessen: { label: 'Groepslessen', velden: { naam: t('Les'), tijd: tijd('Begintijd'), capaciteit: n('Plekken', 1, 200) }, erbij: { deelnemers: [] }, vol: heeft('deelnemers') },
      banen: { label: 'Banen', velden: { naam: t('Naam') } }
    }
  },
  reservations: {
    basis: { keuken: mag(t('Soort keuken', 40)), prijs: mag(k('Prijsklasse', ['€', '€€', '€€€', '€€€€'])), tagline: mag(t('Korte zin over uw zaak', 80)), deal: mag(t('Extra voor leden', 80)) },
    lijsten: {}
  },
  petcare: { basis: { hokken: n('Aantal hokken', 1, 300) }, lijsten: {} },
  beauty: {
    basis: { 'opening.van': tijd('Open vanaf'), 'opening.tot': tijd('Open tot') },
    lijsten: {
      stoelen: { label: 'Stoelen', velden: { naam: t('Naam'), soort: k('Vak', ['barbier', 'kapper', 'nagels']) } },
      behandelingen: { label: 'Behandelingen', velden: { naam: t('Naam'), soort: k('Vak', ['barbier', 'kapper', 'nagels']), duurMin: n('Duur in minuten', 5, 480), prijs: geld('Prijs') } }
    }
  },
  opvang: {
    basis: {},
    lijsten: {
      groepen: { label: 'Groepen', velden: { naam: t('Naam en leeftijd'), capaciteit: n('Plekken', 1, 60) }, erbij: { aanwezig: [] }, vol: heeft('aanwezig') },
      nannies: { label: 'Nanny\'s', velden: { naam: t('Voornaam', 30), gescreend: k('Hebt u de VOG gezien?', ['nee', 'ja']) } }
    }
  },
  weddings: {
    basis: {},
    lijsten: { locaties: { label: 'Locaties', tekst: true, velden: { naam: t('Naam') } }, keten: { label: 'Vaste partners', tekst: true, velden: { naam: t('Naam en vak', 80) } } }
  },
  advies: {
    basis: {},
    lijsten: { adviseurs: { label: 'Adviseurs', velden: { naam: t('Naam'), vak: k('Vak', ['advocaat', 'notaris', 'fiscalist']), uurtarief: geld('Uurtarief') } } }
  },
  polis: {
    basis: {},
    lijsten: { producten: { label: 'Adviesproducten', velden: { naam: t('Naam'), indicatie: t('Indicatie van de premie', 80) } },
      zorgpakketten: { label: 'Zorgpakketten', mag: true, velden: { naam: t('Naam', 40), premie: geld('Premie per maand') } } }
  }
};

module.exports = { SCHEMA };
