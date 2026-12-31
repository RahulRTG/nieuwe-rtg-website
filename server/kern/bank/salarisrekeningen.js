/* Bank (deelmodule van ./zakelijk.js): waar het loon van een zaak naartoe gaat. */
'use strict';
module.exports = ({ d, accounts, eersteBetaalRekening }) => {
  /* De IBAN's van het personeel van een zaak, als staffId -> IBAN. Dit is wat
     de bank WEL weet en de payroll niet: welk personeelslid aan welk RTG-lid
     hangt en welke betaalrekening dat lid heeft. De loonrun levert de bedragen,
     deze kant levert de bestemmingen. */
  return function salarisRekeningen({ zaak, staffIds }) {
    const code = String(zaak || '').toUpperCase();
    if (!(d().suppliers || []).some(x => x.code === code)) return { status: 404, error: 'Die zaak bestaat niet.' };
    const rekeningen = {}, zonder = [];
    /* Wie in de loonrun staat en intussen uit dienst is, krijgt zijn laatste loon
       ook: zonder deze regel hield een vertrokken collega de hele run tegen. */
    const actief = accounts.listStaff(code), al = new Set(actief.map(x => x.id));
    const weg = (staffIds || []).filter(id => !al.has(id)).map(id => accounts.getStaffByIdAny(id)).filter(x => x && x.supplier_code === code);
    for (const st of actief.concat(weg)) {
      const lid = st.member_id != null ? accounts.getUserById(st.member_id) : null;
      const rek = lid && lid.codename ? eersteBetaalRekening(lid.codename) : null;
      if (rek) rekeningen[st.id] = rek.iban;
      else zonder.push({ staffId: st.id, naam: st.name, reden: lid ? 'geen betaalrekening' : 'niet aan een RTG-lid gekoppeld' });
    }
    return { ok: true, zaak: code, rekeningen, zonderRekening: zonder };
  };
};
