/* Afzonderlijke intake-opslag voor expliciet aangesloten omgevingen.
   Gebruikt bestaande veldversleuteling en duurzame schrijfprimitive. Geen
   productiebedrading, eigen algoritme, bewaarbeleid of beheerderisolatie.
   De aanroeper controleert actuele toestemming en casus vóór iedere leesactie. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
module.exports = ({ map, kluisje, intrekkingen, schrijf = require('../../db/opslag').schrijfDuurzaam }) => {
  if (!path.isAbsolute(map || '') || !kluisje || typeof kluisje.MERK !== 'string' ||
      !kluisje.MERK || typeof kluisje.sluit !== 'function' || typeof kluisje.open !== 'function') {
    throw new Error('Kluis vraagt een absolute map en expliciete veldversleuteling.');
  }
  // Configuratie blijft bij deze instantie: een aanroeper kan de autoriteit
  // niet na een intrekking naar een lege map met dezelfde identiteit ombuigen.
  if (intrekkingen && typeof intrekkingen === 'object') intrekkingen = {
    map: intrekkingen.map, id: intrekkingen.id,
    herstelMappen: Array.isArray(intrekkingen.herstelMappen) ? [...intrekkingen.herstelMappen] : null
  };
  fs.mkdirSync(map, { recursive: true, mode: 0o700 });
  function privateMap(dir) {
    const st = fs.lstatSync(dir);
    if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o077)) throw new Error('Kluisrechten ongeldig.');
    return fs.realpathSync(dir);
  }
  function mapVeilig() {
    const payload = privateMap(map);
    if (intrekkingen === undefined) return;
    if (!intrekkingen || !path.isAbsolute(intrekkingen.map || '') ||
        typeof intrekkingen.id !== 'string' || !intrekkingen.id.trim()) throw new Error('Intrekkingsopslag ontbreekt.');
    // Deze autoriteit wordt vooraf afzonderlijk ingericht, nooit stil aangemaakt
    // of vanuit een payload-back-up hersteld. Identiteit is configuratie, geen sleutel.
    const autoriteit = privateMap(intrekkingen.map);
    if (payload === autoriteit || payload.startsWith(autoriteit + path.sep) ||
        autoriteit.startsWith(payload + path.sep)) throw new Error('Kluis en intrekkingsopslag moeten gescheiden zijn.');
    // Een aparte submap in hetzelfde herstelgebied is geen aparte autoriteit.
    // De installatie benoemt ALLE gebieden die samen worden teruggezet; de
    // controle wordt bij iedere handeling opnieuw op echte paden uitgevoerd.
    const gebieden = intrekkingen.herstelMappen;
    if (!Array.isArray(gebieden) || !gebieden.length) throw new Error('Herstelgrens ontbreekt.');
    const binnen = (kind, ouder) => {
      const rel = path.relative(ouder, kind);
      return !rel || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
    };
    let payloadGedekt = false;
    for (const dir of gebieden) {
      if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new Error('Herstelgrens ongeldig.');
      const st = fs.lstatSync(dir);
      if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('Herstelgrens ongeldig.');
      const echt = fs.realpathSync(dir);
      if (binnen(autoriteit, echt) || binnen(echt, autoriteit)) throw new Error('Intrekkingsopslag valt binnen herstel.');
      if (binnen(payload, echt)) payloadGedekt = true;
    }
    if (!payloadGedekt) throw new Error('Payload valt buiten opgegeven herstelgrens.');
    const bestand = path.join(intrekkingen.map, '.identiteit'), st = fs.lstatSync(bestand);
    if (!st.isFile() || st.isSymbolicLink() || (st.mode & 0o077) ||
        fs.readFileSync(bestand, 'utf8') !== intrekkingen.id) throw new Error('Intrekkingsidentiteit niet bevestigd.');
  }
  mapVeilig();
  function context(s) {
    if (!s || !['key', 'aanbiederId', 'intakeId'].every(k => typeof s[k] === 'string' && s[k].length > 0) ||
        !Number.isSafeInteger(s.versie) || s.versie < 1) throw new Error('Onvolledige kluiscontext.');
    return 'care-vault|' + JSON.stringify([s.key, s.aanbiederId, s.intakeId, s.versie]);
  }
  function stopPad(scope) {
    context(scope);
    const id = crypto.createHash('sha256').update(JSON.stringify([scope.key, scope.aanbiederId, scope.intakeId])).digest('hex');
    return path.join(intrekkingen === undefined ? map : intrekkingen.map, id + '.stop');
  }
  function gestopt(scope) {
    mapVeilig();
    // Oude lokale markers blijven weigeren bij een expliciete overgang.
    const doel = stopPad(scope);
    function aanwezig(bestand) {
      try { fs.lstatSync(bestand); return true; }
      catch (e) { if (e.code === 'ENOENT') return false; throw e; }
    }
    return (intrekkingen !== undefined && aanwezig(path.join(map, path.basename(doel)))) || aanwezig(doel);
  }
  function bewaar(scope, tekst) {
    mapVeilig();
    if (gestopt(scope)) throw new Error('Deling ingetrokken.');
    if (typeof tekst !== 'string' || !tekst) throw new Error('Lege medische inhoud.');
    const inhoud = kluisje.sluit(tekst, context(scope));
    if (typeof inhoud !== 'string' || !inhoud.startsWith(kluisje.MERK)) throw new Error('Versleuteling ontbreekt.');
    const ref = crypto.randomBytes(24).toString('hex');
    const doel = path.join(map, ref + '.dat');
    schrijf(doel, inhoud, 0o600, { vereist: true });
    const st = fs.lstatSync(doel);
    if (!st.isFile() || st.isSymbolicLink() || (st.mode & 0o077)) throw new Error('Kluisbestandrechten ongeldig.');
    return ref;
  }
  function leesPayload(ref, scope) {
    try {
      mapVeilig();
      if (typeof ref !== 'string' || !/^[a-f0-9]{48}$/.test(ref)) return null;
      const rij = context(scope), doel = path.join(map, ref + '.dat');
      const st = fs.lstatSync(doel);
      if (!st.isFile() || st.isSymbolicLink() || (st.mode & 0o077)) return null;
      const inhoud = fs.readFileSync(doel, 'utf8');
      if (!inhoud.startsWith(kluisje.MERK)) return null;
      return kluisje.open(inhoud, rij);
    } catch (e) { return null; }
  }
  function lees(ref, scope) {
    try { if (gestopt(scope)) return null; }
    catch (e) { return null; }
    const tekst = leesPayload(ref, scope);
    try { return gestopt(scope) ? null : tekst; }
    catch (e) { return null; }
  }
  function stop(ref, scope) {
    mapVeilig();
    // Eerst de bestaande payload/context controleren; geen clientgestuurde
    // intrekking van een andere persoon of organisatie. Herhalen blijft veilig.
    if (leesPayload(ref, scope) === null) throw new Error('Kluiscontext niet bevestigd.');
    // Ook na een eerdere onzekere sync opnieuw duurzaam schrijven. De marker
    // geldt voor alle revisies, ook bij herstel van verouderde Care-metadata.
    const doel = stopPad(scope);
    schrijf(doel, 'gestopt\n', 0o600, { vereist: true });
    const st = fs.lstatSync(doel);
    if (!st.isFile() || st.isSymbolicLink() || (st.mode & 0o077) ||
        fs.readFileSync(doel, 'utf8') !== 'gestopt\n') throw new Error('Intrekking niet bevestigd.');
    return true;
  }
  /* VERGETEN: elke versie weg, niet alleen het leesrecht. Eerst de intrekking, dan
     de bestanden: valt het proces ertussen om, dan is de inhoud al onleesbaar en
     maakt een herhaling het af. Een bestand dat er niet meer is, is dan goed. */
  function wis(scope, versies) {
    mapVeilig();
    if (!Array.isArray(versies) || !versies.length) throw new Error('Geen kluisversies opgegeven.');
    const laatste = versies[versies.length - 1];
    if (!gestopt(scope)) stop(laatste.ref, { ...scope, versie: laatste.versie });
    for (const v of versies) {
      if (!v || typeof v.ref !== 'string' || !/^[a-f0-9]{48}$/.test(v.ref)) throw new Error('Kluisverwijzing ongeldig.');
      const doel = path.join(map, v.ref + '.dat');
      try { fs.lstatSync(doel); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
      if (leesPayload(v.ref, { ...scope, versie: v.versie }) === null) throw new Error('Kluiscontext niet bevestigd.');
      fs.unlinkSync(doel);
    }
    const fd = fs.openSync(map, 'r');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    return true;
  }
  return { bewaar, lees, stop, wis };
};
