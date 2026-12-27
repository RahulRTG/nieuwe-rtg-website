'use strict';
/* HET BOUWSEL (public/dist) EN EEN BEEN VAN DE KETEN (herstelronde 4).

   scripts/build.js schrijft public/dist, en dat staat in .gitignore.
   server/middleware/compressie.js (statischGzip) levert een vers bestand onder
   public/dist/min aan elke browser die gzip vraagt. Een job van de keten
   begint op een verse checkout en ziet public/dist dus alleen als een eerdere
   stap van dezelfde job bouwt (in ci.yml alleen de job norm). Hier bouwt de
   Slotsuite in haar eerste laag, en daarna zag alles wat hier draaide het
   verkleinde bouwsel van de eigen minifier waar de keten de bron keurt: een
   ander artefact onder dezelfde naam.

   Twee vormen, een per lezer:
   - `opzij` voor een laag van de Slotsuite waarvan een stap gelijkAan een been
     van de keten is (scripts/slotsuite.js): het bouwsel gaat de hele laag
     opzij, en wat een stap erin schrijft, ook; na de laag is dat weg.
   - `perRij` voor de lokale keten (scripts/ci-lokaal.js): een rij ziet het
     bouwsel alleen als zijn job eerder bouwt, en dan een kopie; wat een rij
     erin schrijft, blijft niet staan, want in de keten verdwijnt het met de
     checkout van zijn job.

   Valt het proces hard om (SIGKILL) terwijl het bouwsel opzij staat, dan staat
   het in de tijdelijke map en ontbreekt het hier. Dat is geen vals oordeel:
   zonder public/dist levert de server de bron, en de volgende bouw maakt het
   opnieuw. */
const fs = require('fs');
const os = require('os');
const path = require('path');

function verhuis(van, naar) {
  fs.mkdirSync(path.dirname(naar), { recursive: true });
  try { fs.renameSync(van, naar); } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    fs.cpSync(van, naar, { recursive: true });
    fs.rmSync(van, { recursive: true, force: true });
  }
}

/* `naam` is de map in de ronde: een tweede pad (motor/target, scripts/slotsuite.js)
   krijgt een eigen map, zodat de twee elkaar niet raken. */
function opzij(pad, ronde, naam) {
  const map = path.join(ronde, naam || 'bouwsel');
  let n = 0, weggezet = null;
  const weg = () => { if (fs.existsSync(pad)) verhuis(pad, path.join(map, 'van-stap-' + (++n))); };
  return {
    opzij() { if (fs.existsSync(pad)) { weggezet = path.join(map, 'van-de-bouw'); verhuis(pad, weggezet); } },
    weg,
    /* Het bouwsel terug, en weg wat de stappen schreven: in de keten verdwijnt
       dat met de checkout van hun job. */
    terug() {
      weg();
      if (weggezet) { verhuis(weggezet, pad); weggezet = null; }
      fs.rmSync(map, { recursive: true, force: true });
    }
  };
}

function perRij(pad) {
  let map = null, origineel = null;
  return {
    /* Voor de rij: het bouwsel opzij, en met `zien` een kopie terug. */
    voor(zien) {
      if (!fs.existsSync(pad)) return;
      map = map || fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bouwsel-'));
      origineel = path.join(map, 'dist');
      verhuis(pad, origineel);
      if (zien) fs.cpSync(origineel, pad, { recursive: true });
    },
    /* Na de rij, ook als hij omviel: weg wat de rij zag of schreef, en het
       bouwsel terug zoals het was. */
    na() {
      fs.rmSync(pad, { recursive: true, force: true });
      if (origineel) { verhuis(origineel, pad); origineel = null; }
    },
    klaar() { if (map) fs.rmSync(map, { recursive: true, force: true }); map = null; }
  };
}

/* Bouwt een eerdere stap van dezelfde job (scripts/build.js, ook via
   `npm run build`)? Alleen dan ziet een rij van die job het bouwsel. */
function bouwtVooraf(gat, gaten) {
  return gaten.some(g => g.werkstroom === gat.werkstroom && g.job === gat.job &&
    g.regel < gat.regel && g.doel === 'scripts/build.js');
}

module.exports = { verhuis, opzij, perRij, bouwtVooraf };
