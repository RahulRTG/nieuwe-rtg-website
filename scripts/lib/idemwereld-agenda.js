/* Verse agendaonderwerpen na de pasladder-ijking. Alleen de domeinroutes
   schrijven; IDs komen uit hun antwoord, nooit uit de gedeelde proefwereld. */
'use strict';

module.exports = (versSleutel) => {
  const goed = r => r && r.status === 200 && r.data && !r.data.error;
  const fout = (pad, r) => ({ fout: pad + ' gaf geen bruikbaar antwoord (' +
    (r && r.status) + '): ' + ((r && r.data && r.data.error) || 'ontbrekend onderwerp') });
  const idGeldig = id => typeof id === 'string' && id.length > 0;

  async function afspraak(post, token, supplier = false) {
    if (!token) return { fout: 'geen agendasessie voor de gemeten actor' };
    const pad = supplier ? '/api/supplier/agenda/toevoegen' : '/api/agenda/toevoegen';
    const datum = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const titel = versSleutel('agenda');
    const r = await post(pad, { titel, datum, tijd: '10:00', idem: versSleutel('agenda-maak') }, token);
    const items = goed(r) && r.data.ok === true && Array.isArray(r.data.items)
      ? r.data.items.filter(i => i && i.titel === titel && i.datum === datum && idGeldig(i.id)) : [];
    if (items.length !== 1) return fout(pad, r);
    return { id: items[0].id, titel, datum };
  }

  async function partijen({ post, tokenVoor, rol, w }) {
    const token = tokenVoor(rol || 'member'), ander = w && w.anderToken;
    if (!token || !ander || token === ander) return { fout: 'geen twee verschillende agendasessies' };
    // cn1 is van het geldproeflid; agenda gebruikt juist de gemeten sessie.
    const namen = [];
    for (const t of [token, ander]) {
      const r = await post('/api/state', {}, t);
      const naam = goed(r) && r.data.state && r.data.state.user && r.data.state.user.codename;
      if (typeof naam !== 'string' || !naam.trim()) return fout('/api/state', r);
      namen.push(naam);
    }
    if (namen[0] === namen[1]) return { fout: 'de agendasessies horen bij hetzelfde lid' };
    return { token, ander, eigenNaam: namen[0], andereNaam: namen[1] };
  }

  async function wijzig(ctx, supplier = false, pro = false) {
    const a = await afspraak(ctx.post, ctx.tokenVoor(ctx.rol || (supplier ? 'supplier' : 'member')), supplier);
    if (a.fout) return a;
    return { strikt: true, id: a.id, titel: a.titel + '-gewijzigd', datum: a.datum,
      tijd: '11:00', notitie: 'Door de gemeten oproep gewijzigd',
      ...(pro ? { eind: '12:00', plek: 'Proefafspraak', herhaal: 'geen', herinner: null } : {}) };
  }

  return {
    '/api/agenda/wijzig': ctx => wijzig(ctx),
    '/api/agenda/bewaar': ctx => wijzig(ctx, false, true),
    '/api/supplier/agenda/wijzig': ctx => wijzig(ctx, true),
    '/api/agenda/bereik': async ctx => {
      const a = await afspraak(ctx.post, ctx.tokenVoor(ctx.rol || 'member'));
      return a.fout ? a : { strikt: true, van: a.datum, tot: a.datum };
    },
    '/api/agenda/uitnodig': async ctx => {
      const p = await partijen(ctx);
      if (p.fout) return p;
      const a = await afspraak(ctx.post, p.token);
      return a.fout ? a : { strikt: true, id: a.id, codenaam: p.andereNaam };
    },
    '/api/agenda/antwoord': async ctx => {
      const p = await partijen(ctx);
      if (p.fout) return p;
      const a = await afspraak(ctx.post, p.ander);
      if (a.fout) return a;
      const uitnodiging = await ctx.post('/api/agenda/uitnodig',
        { id: a.id, codenaam: p.eigenNaam, idem: versSleutel('agenda-uitnodig') }, p.ander);
      if (!goed(uitnodiging) || uitnodiging.data.ok !== true) return fout('/api/agenda/uitnodig', uitnodiging);
      const r = await ctx.post('/api/agenda/bereik', { van: a.datum, tot: a.datum }, p.token);
      const kopie = goed(r) && Array.isArray(r.data.items) ? r.data.items.filter(i => i &&
        i.titel === a.titel && i.datum === a.datum && i.van === p.andereNaam &&
        i.status === 'uitgenodigd' && idGeldig(i.id) && i.id !== a.id) : [];
      return kopie.length === 1 ? { strikt: true, id: kopie[0].id, ja: true } : fout('/api/agenda/bereik', r);
    }
  };
};
