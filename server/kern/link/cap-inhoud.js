/* DE OPDRACHT VAN EEN CAPABILITY IS VERSLEUTELD MET DE CODE ZELF (./cap-bak.js).

   Een opdracht kan een ander geheim dragen (de kascode onder geld.kassa). Die staat daarom niet kaal in de opslag maar in
   AES-256-GCM, onder een sleutel die uit de kale code wordt afgeleid -- en die code staat nergens op schijf. Het id van de
   rij is mee-ondertekend, dus een inhoud past alleen op zijn eigen rij. */
'use strict';

module.exports = ({ crypto, kaal }) => {
  const sleutel = (code) => crypto.createHash('sha256').update('rtg-linkcap-inhoud-v1|' + kaal(code)).digest();
  function sluit(code, id, waarde) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', sleutel(code), iv);
    c.setAAD(Buffer.from(id));
    const data = Buffer.concat([c.update(JSON.stringify(waarde), 'utf8'), c.final()]);
    return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
  }
  function open(code, rij) {
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', sleutel(code), Buffer.from(rij.inhoud.iv, 'base64'));
      d.setAAD(Buffer.from(rij.id));
      d.setAuthTag(Buffer.from(rij.inhoud.tag, 'base64'));
      return JSON.parse(Buffer.concat([d.update(Buffer.from(rij.inhoud.data, 'base64')), d.final()]).toString('utf8'));
    } catch (e) { return null; }
  }
  return { sluit, open };
};
