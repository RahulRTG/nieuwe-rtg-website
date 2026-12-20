'use strict';
// Een ontvangst hoort bij de interne postbron, ook als het bericht later wordt
// vernietigd. De bon bewaart geen berichttekst, alleen hash en ontvangstmetadata.
module.exports = ({ store, bezorg, crypto }) => (input, sleutel) => {
  if (typeof sleutel !== 'string' || !/^[a-z][a-z0-9:-]{15,119}$/.test(sleutel))
    return { error: 'Een geldige verzendherhaalsleutel is nodig.', status: 400 };
  const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const s = store(), k = hash(sleutel), vinger = hash(input), oud = s.afleveringen?.[k];
  if (oud) return oud.vinger === vinger
    ? { ok: true, ...oud.ontvangst }
    : { error: 'Deze verzending is al vastgelegd met andere inhoud. Controleer RTMail.', status: 409 };
  if (Object.keys(s.afleveringen || {}).length >= 20000)
    return { error: 'Het bewaarlimiet van verzendontvangsten is bereikt.', status: 429 };
  const m = bezorg(input, bericht => {
    (s.afleveringen || (s.afleveringen = {}))[k] = { vinger, ontvangst: { id: bericht.id, at: bericht.at, van: bericht.van, naar: bericht.naar } };
  });
  if (m.error) return m;
  return { ok: true, id: m.id, at: m.at, van: m.van, naar: m.naar };
};
