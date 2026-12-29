# RTG Health ronde 25 — onvoltooide werkstand

Op verzoek van de eigenaar is ontwikkeling gestopt en is de huidige werkstand naar de bestaande private draft-PR gepusht. Dit is geen gekwalificeerde release.

## Gewijzigd

Herstelbediening voor een onzekere Rahul-wisopslag: ontvangst uitsluitend in tabgeheugen, expliciete bevestigingsactie zonder opnieuw wissen, sessiebinding en zichtbare status. De bestaande UI-testfixture is aangepast en twaalf gerichte tests zijn toegevoegd.

## Aangetoond

14/14 gerichte tests geslaagd; 0 mislukt en 0 overgeslagen. Twee bestaande render/handler-tests en twaalf herstelmodule-tests. Alleen synthetische gegevens. TAP-bewijs staat naast dit document.

Reproduceerbaar vanuit repositoryroot met Node v26.15.0:

```
node --test --test-concurrency=1 --test-reporter=tap test/care-wisherstel-ui.test.js test/care-rahul-wisversie-ui.test.js
```

## Open kwalificatie — blokkeert vrijgave

- Bundel en afgeleide registers zijn nog niet opnieuw gegenereerd. Deze bronwijziging is daarmee nog geen werkende gebundelde toepassing.
- Volledige herstelketen, sessiehook, gelijktijdige renders en focusgedrag moeten nog worden gekwalificeerd.
- Browsercontrole, taalbewijs, statische controle en bredere regressies zijn niet afgerond.
- Kwaliteitsregister en het volledige ontwikkelingsdossier zijn nog niet voor deze ronde bijgewerkt.
- De ontvangst verdwijnt bij sluiten/herladen van het tabblad; geen achtergrondherhaling of opslag in browseropslag.
- Geen volledige CI, onafhankelijke security-, privacy-, juridische of klinische beoordeling.

Bestaande productieblokkades blijven gelden. Niet mergen of deployen op basis van deze werkstand. De PR blijft privé en draft.

## Bijgewerkt op 28 december 2026

De tekst hierboven is de stand bij het stoppen van ronde 25 en blijft staan als verslag. Sindsdien is het werk opgenomen in PR #813. Wat daar is veranderd:

- Bundel en afgeleide registers zijn opnieuw gegenereerd.
- De herstelmelding is in een echte browser beproefd op telefoonformaat (`test/staving-scherm.e2e.js`): de melding krijgt de focus, bevestigen gaat met het toetsenbord, en er volgt geen tweede wisopdracht. Het onzekere antwoord (503) is daarbij nagemaakt; wissen en bevestigen gaan naar de echte server.
- De statische controle en de volledige toetsronde waren groen op `12fe52d3b`, evenals de CI op die stand.

Nog open, en nog steeds een blokkade voor vrijgave:

- Onafhankelijke security-, privacy-, juridische en klinische beoordeling. Dat is mensenwerk; geen toets hier vervangt het.
- Gelijktijdige renders zijn niet apart in de browser beproefd.
- De ontvangst verdwijnt nog altijd bij sluiten of herladen van het tabblad. Dat is een bewuste grens.
