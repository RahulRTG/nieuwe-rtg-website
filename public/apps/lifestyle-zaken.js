/* ============================ ZAKEN -- de cases ============================== */
const SOORT_UITLEG = {
  regulier:'Loopt langs uw mandaat: binnen uw grenzen pakken wij het op, daarbuiten leggen wij het u voor.',
  bijzonder:'Het verzoek dat niet in een formulier past. Gaat altijd langs een van onze mensen, en altijd langs u.',
  warroom:'Er is iets misgegaan. Wij zetten er direct mensen op en vragen pas om een besluit als het nodig is.'
};
let zaakBedoeling='';
try { zaakBedoeling=sessionStorage.getItem('rtg_bureau_zaak_bedoeling')||''; } catch(e){}
let zakenBeurt=0;
async function vZaken(){
  if(tab!=='zaken') return;
  const {geldig,fout}=laadContext();
  const beurt=++zakenBeurt, paneel=$('#paneel');
  const actueel=()=>geldig() && paneel.isConnected && paneel===$('#paneel') && beurt===zakenBeurt && TOKEN===localStorage.getItem('rtg_member_token');
  const gekozen=new URLSearchParams(location.search).get('zaak');
  if(window.RTGAdaptief) RTGAdaptief.wisContext('privekantoor.zaak');
  let d, del; try{ [d, del] = await Promise.all([api('/api/member/bureau/zaken'), api('/api/member/bureau/delegatie')]); }catch(e){ if(actueel()) fout(e); return; }
  if(!actueel()) return;
  if(!d || !Array.isArray(d.zaken) || !Array.isArray(d.soorten) || !del || !Array.isArray(del.domeinen)) return fout(new Error('De zaken zijn nu niet beschikbaar.'));
  if(gekozen!==null) {
    const zaak=d.zaken.find(z=>z.id===gekozen);
    d=Object.assign({},d,{zaken:zaak?[zaak]:[]});
    if(!zaak) return P('<div class="leeg">Deze zaak is niet beschikbaar in uw Privékantoor.</div><a href="/apps/lifestyle.html#zaken">Alle zaken</a>');
  }
  const doms = del.domeinen.map(x=>'<option value="'+esc(x.domein)+'">'+esc(x.naam)+'</option>').join('');
  /* De concierge-lus (apps/lifestyle-lus.js): een wens in een zin bovenaan, en
     bij een zaak uit de lus een knop naar het voorstel. Geen tweede scherm. */
  const LUS = window.RTGLusLid;
  let h = (LUS ? LUS.intakeKaart() : '')
    + '<div class="kaart"><h2>Een zaak aanleggen</h2><div class="sub">Zegt u wat er moet gebeuren. Wij bepalen wie het oppakt.</div>'
    + '<button type="button" class="knop stil" id="verzoekVoorbereiden" data-ds-actie="Bereid een verzoek voor">Verzoek invullen</button><label class="lbl" for="zT">Wat wilt u geregeld hebben</label><input class="veld" id="zT" placeholder="Diner voor twaalf, zaterdag, bij ons thuis">'
    + '<label class="lbl">Toelichting</label><textarea class="veld" id="zW" placeholder="Alles wat wij moeten weten."></textarea>'
    + '<div class="rij"><div><label class="lbl">Soort</label><select class="veld" id="zS">'
    + d.soorten.map(s=>'<option value="'+s+'">'+({regulier:'Regulier',bijzonder:'Bijzonder verzoek',warroom:'Incident'}[s])+'</option>').join('')
    + '</select></div><div><label class="lbl">Domein</label><select class="veld" id="zD">'+doms+'</select></div>'
    + '<div><label class="lbl">Richtbedrag (euro)</label><input class="veld" id="zB" type="number" min="0" placeholder="0"></div></div>'
    + '<div class="meta fijn mt" id="zU"></div>'
    + '<div class="mt-m"><button class="knop" id="zK">Aanleggen</button></div></div>';

  if(gekozen!==null) h='<a href="/apps/lifestyle.html#zaken">Alle zaken</a>';
  h += '<div class="kaart"><h2>'+(gekozen!==null?'Uw zaak':'Uw zaken')+'</h2>'+(gekozen!==null?'':'<div class="sub">'+d.open+' open · '+d.beslissingen+' wacht op u</div>')
    + (d.zaken.length ? d.zaken.map(z=>{
      const kl = z.status==='wacht op uw akkoord'?'wacht': z.status==='in uitvoering'?'loopt': (z.status==='geregeld'?'klaar':(z.beslissing.gegeven==='afgewezen'||z.status==='ingetrokken'||z.status==='afgewezen'?'weg':''));
      const laatste = z.tijdlijn[z.tijdlijn.length-1] || {};
      return '<div class="item"><div class="body"><b>'+esc(z.titel)+'</b>'
        + '<div class="meta">'+esc(z.team.map(t=>t.rol).join(' · '))
        + (z.bedragCenten? ' · '+euro(z.bedragCenten):'')
        + (z.besloten? ' · <span class="goud">besloten, blijft bij u</span>':'')
        + '<br>'+esc(laatste.notitie||'')+'</div>'
        + (LUS ? LUS.regel(z) : '')
        + (z.beslissing.nodig ? '<div class="knoprij">'
            + '<button class="knop klein js-ja" data-id="'+esc(z.id)+'">Akkoord</button>'
            + '<button class="knop klein stil js-nee" data-id="'+esc(z.id)+'">Afzien</button></div>' : '')
        + '</div><span class="status '+kl+'">'+esc(z.status)+'</span></div>';
    }).join('') : '<div class="leeg">Er lopen nog geen zaken.</div>') + '</div>';
  P(h);
  zetUit('Zaken', ['Titel','Soort','Domein','Status','Bedrag'], d.zaken.map(z=>[z.titel,z.soort,z.domein,z.status,z.bedragCenten/100]));

  if(LUS) LUS.bind(vZaken);
  let besluitBezig=false;
  paneel.querySelectorAll('.js-ja,.js-nee').forEach(b => b.onclick = async () => {
    if(!actueel() || besluitBezig) return;
    besluitBezig=true;
    paneel.querySelectorAll('.js-ja,.js-nee').forEach(k=>k.disabled=true);
    try {
      const r=await api('/api/member/bureau/zaak/beslis',{id:b.dataset.id,akkoord:b.classList.contains('js-ja')});
      if(!actueel()) return;
      if(!r || r.ok!==true || !r.zaak || r.zaak.id!==b.dataset.id) throw new Error('Geen bevestiging ontvangen. Controleer de zaak voordat u opnieuw beslist.');
      await vZaken();
    } catch(e) { if(actueel()) meld(e.message); }
    finally { if(actueel()) { besluitBezig=false; paneel.querySelectorAll('.js-ja,.js-nee').forEach(k=>k.disabled=false); } }
  });
  if(gekozen!==null) {
    const zaak=d.zaken[0];
    const publiceer=()=>{ if(actueel() && window.RTGAdaptief) RTGAdaptief.context({bron:'privekantoor.zaak',titel:zaak.titel,
      object:{soort:'concierge',id:zaak.id},activiteit:zaak.status}); };
    if(document.readyState==='loading' || !window.RTGAdaptief) document.addEventListener('DOMContentLoaded',publiceer,{once:true});
    else publiceer();
    if(LUS && zaak.werkwijze==='voorstel') LUS.open(zaak.id);
    return;
  }
  $('#verzoekVoorbereiden').onclick=()=>$('#zT').focus();
  const toonUitleg = () => { $('#zU').textContent = SOORT_UITLEG[$('#zS').value] || ''; };
  $('#zS').onchange = toonUitleg; toonUitleg();
  $('#zK').onclick = async () => {
    const titel = $('#zT').value.trim(); if(!titel) return meld('Waarmee kunnen wij u van dienst zijn?');
    try{
      if(!zaakBedoeling) zaakBedoeling=crypto.randomUUID();
      try {
        sessionStorage.setItem('rtg_bureau_zaak_bedoeling',zaakBedoeling);
        if(sessionStorage.getItem('rtg_bureau_zaak_bedoeling')!==zaakBedoeling) throw new Error('Opslagcontrole mislukt.');
      } catch(e) { return meld('Niet verzonden: de opdrachtsleutel kan niet veilig worden bewaard. Herstel de browseropslag en probeer opnieuw.'); }
      const verzonden=zaakBedoeling;
      const r = await api('/api/member/bureau/zaak/open', { idem:verzonden, titel, wat:$('#zW').value.trim(), soort:$('#zS').value,
        domein:$('#zD').value, bedragCenten: Math.round((Number($('#zB').value)||0)*100) });
      if(zaakBedoeling!==verzonden || sessionStorage.getItem('rtg_bureau_zaak_bedoeling')!==verzonden) return;
      zaakBedoeling=''; sessionStorage.removeItem('rtg_bureau_zaak_bedoeling');
      meld(r.zaak.beslissing.nodig ? 'Aangelegd. Er ligt een besluit voor u klaar.' : 'Aangelegd. Wij pakken het op.');
      vZaken();
    }catch(e){ meld(e.message+' Uw opdrachtsleutel blijft bewaard: probeer dezelfde inhoud opnieuw.'); }
  };
  const nieuw=document.createElement('button'); nieuw.className='knop klein stil'; nieuw.textContent='Bewust nieuwe opdracht';
  nieuw.onclick=()=>{ if(confirm('Een eerdere onzekere opdracht kan al ontvangen zijn. Wilt u bewust een afzonderlijke nieuwe opdracht beginnen?')) { zaakBedoeling=''; sessionStorage.removeItem('rtg_bureau_zaak_bedoeling'); meld('De volgende verzending is een nieuwe opdracht.'); } };
  $('#zK').insertAdjacentElement('afterend',nieuw);
}

