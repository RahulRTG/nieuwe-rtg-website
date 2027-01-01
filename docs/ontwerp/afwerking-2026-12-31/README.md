# Afwerking: rust en duidelijke prioriteit

Deze ronde verfijnt **Agenda, Notities & Taken en Bestanden** met bestaande DS-componenten en echte lokale testgegevens. Het is een gerichte visuele referentie, geen esthetische goedkeuring van alle 330 documenten. De vorige brede meting staat afzonderlijk onder `../schermkwaliteit-2026-12-31/`.

![Drie werkelijke mobiele schermen voor en na](voor-na.webp)

## Wat verandert

- Eén symmetrische kop met een gecentreerde naam. Archief, lijst/map, export en uitleg staan achter de drie puntjes.
- Meenemen gebruikt dezelfde exporteigenaar vanuit het menu. De tweede vaste balk verdwijnt op deze drie schermen; Edge blijft bereikbaar.
- Uitleg is op aanvraag beschikbaar. De inhoud blijft vooraan staan.
- Kalenderweergaven krijgen een onderstreping. Tijd, afspraak en plaats staan uitgelijnd op één papierkleurig vlak. Lege scheidingstekens verdwijnen.
- Notities krijgen rustigere typografie, minder kaders en een lichtere zoekbediening. Rijacties zijn herkenbaar zonder extra gevulde knopvlakken.
- Het menu heeft begrensde afmetingen, sluit buiten de laag en met Escape, en laat geopende dialogen hun eigen bediening houden.

| Scherm | Bordeaux | Licht | Donker | Desktop |
|---|---|---|---|---|
| Agenda | [beeld](agenda-390-bordeaux.webp) | [beeld](agenda-390-licht.webp) | [beeld](agenda-390-donker.webp) | [beeld](agenda-1440-licht.webp) |
| Notities | [beeld](notities-390-bordeaux.webp) | [beeld](notities-390-licht.webp) | [beeld](notities-390-donker.webp) | [beeld](notities-1440-licht.webp) |
| Bestanden | [beeld](bestanden-390-bordeaux.webp) | [beeld](bestanden-390-licht.webp) | [beeld](bestanden-390-donker.webp) | [beeld](bestanden-1440-licht.webp) |

[Het geopende kopmenu](kopmenu.webp) laat de behouden hulpfuncties zien.

Bestanden toont hier de werkelijke lege toestand. Uploaden, mappen, gevulde inhoud en herstel worden afzonderlijk door de gedragstoets bediend.

## Controle

Twaalf beginweergaven gemeten: drie documenten in drie mobiele thema's en één desktopweergave. Geen gemeten horizontale pagina-overloop of ongehanteerde JavaScript-fouten. De bestaande dagelijkse gedragstoets controleert lege en gevulde toestanden, echte opslag, fout/herstel, taal, RTL en 200% tekst. Toegevoegd: een echte JSON-download via het kopmenu, menubreedte op 320/390px en focusherstel na dialoog en Escape.

De gerichte reeks had negen geslaagde proeven en één CSS-contractafwijking: de nieuwe exportregel gebruikte een fysieke margeverkorting. Dit is vervangen door logische marges. Alle vijf exportproeven zijn opnieuw uitgevoerd en slagen; de overige vijf gedrag/compositieproeven waren al geslaagd. De DS-controle meldt geen schendingen.

De uitgebreide reeks van de vorige ronde is niet opnieuw volledig uitgevoerd en geldt niet als volledige kwalificatie van deze nieuwe commit. Geen merge of deployment; visuele beoordeling per rol en taak blijft open.
