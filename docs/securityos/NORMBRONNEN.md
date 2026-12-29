# Normbronnen — historische broncontrole van 16 december 2026

Overgenomen uit de SecurityOS-brontaak, commit
`a7ec0625cac807000a31ae170bd29d38a4f7faf6`. P8 consolideert de lokale uitvoering
en heeft deze externe editiecontrole niet opnieuw uitgevoerd. De onderstaande
waarnemingen zijn geen actuele bevestiging door de centrale megataak en vervangen
geen onafhankelijke norm-, scope- of certificaatbeoordeling.

Dit is een editiecontrole, geen conformiteits- of certificeringsbewijs. Toegang tot
volledige toepasselijke ISO-normteksten, amendementen en certificeringsspecifieke
transitieregels moet nog onafhankelijk worden vastgelegd.

| Bron | Waargenomen editie | Status voor RTG |
|---|---|---|
| [NIST CSF 2.0](https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf), bijlage B, tabel 2, gedrukte p.25 | 2.0, 26 februari 2024 | Referentie voor beide organisatiedimensies; geen automatische tier of certificaat |
| [ISO/IEC 27001](https://www.iso.org/standard/27001) | 2022, editie 3; ISO noemt één amendement | Certificaat, passende scope, normtoegang en amendementbeoordeling ontbreken |
| [ISO/IEC 27701](https://www.iso.org/standard/27701) | 2025, editie 2 | ISO markeert de [2019-editie](https://www.iso.org/standard/71670.html) als ingetrokken; overgang van eventuele certificaten niet geverifieerd |
| [ISO 22301](https://www.iso.org/standard/22301) | 2019, editie 2; ISO noemt één amendement | Certificaat, scope en amendementbeoordeling ontbreken |
| [ISO/IEC 42001](https://www.iso.org/standard/42001) | 2023, editie 1 | Certificaat en scope ontbreken |
| [OWASP ASVS](https://asvs.owasp.org/downloads/) | Stabiele 5.0.0 | Werkbasis voor nog te bouwen volledige Level-3-matrix inclusief lagere niveaus |
| [SLSA](https://slsa.dev/spec/v1.2/) | 1.2, Approved | Werkbasis Build L3; bestaande SBOM-handtekening bewijst geen volledige L3-bouwisolatie |

NIST bespreekt risicobestuur en risicobeheer organisatiebreed. De lokale software
kan bewijs structureren en verval signaleren, maar levert geen bestuurspraktijk.
SLSA Build L3 vraagt onder andere dat builds geen toegang hebben tot de sleutel
waarmee herkomst wordt geauthenticeerd en elkaar niet kunnen beïnvloeden. Deze
uitvoeringsronde heeft die productie-bouwomgeving niet onafhankelijk beoordeeld.
