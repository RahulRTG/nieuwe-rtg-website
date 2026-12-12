/* Welke externe schoolkoppelingen, velden en gebeurtenissen zijn toegestaan.
   Zorg, incidenten en het inzagejournaal blijven buiten de deelbare velden. */
const SOORTEN = {
  microsoft365: 'Microsoft 365', google: 'Google Workspace', teams: 'Microsoft Teams', zoom: 'Zoom',
  boekhouding: 'Boekhoudsoftware', salaris: 'Salarissoftware', overheid: 'Overheidsdienst (DUO/leerplicht)',
  bibliotheek: 'Bibliotheeksysteem', leermiddelen: 'Digitale leermiddelen', identiteit: 'Identiteitsprovider (SSO)',
  betaal: 'Betaalprovider', vervoer: 'Schoolvervoer', kantine: 'Kantine', toegang: 'Toegangspoorten'
};
// de enige velden die een koppeling mag ontvangen. Zorg, incidenten en het
// journaal staan hier bewust niet in en horen hier ook nooit bij te komen.
const VELDEN = {
  naam: 'naam van de leerling', klas: 'klas', opleiding: 'opleiding', vestiging: 'vestiging',
  email: 'e-mailadres', geboortedatum: 'geboortedatum', leerlingnummer: 'leerlingnummer',
  aanwezigheid: 'aanwezigheid (aantallen)', cijfers: 'cijfers', factuurregels: 'factuurregels',
  personeelsnaam: 'naam van een personeelslid', urenregistratie: 'urenregistratie'
};
const GEBEURTENISSEN = ['leerling.ingeschreven', 'leerling.uitgeschreven', 'leerling.overstap',
  'factuur.gemaakt', 'factuur.betaald', 'aanwezigheid.gezet', 'rapport.vastgesteld', 'calamiteit'];

module.exports = { SOORTEN, VELDEN, GEBEURTENISSEN };
