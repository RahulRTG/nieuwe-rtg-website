/* Reisbureau-presentatie van Edge en duurzaam hervatten. Geen uitvoering of rechten. */
(function(w,d){
  'use strict';
  w.RTGEdgeReisPresentatie=function(options){
    var edgeHome=null, opening=0;
    var q=function(id){return d.getElementById(id);};
    var say=function(text){q('rStatus').textContent=text;};
    function syncEdge() {
      var A = w.RTGAdaptief, s = options.state(), preparing=options.busy(), resumeBlocked=options.blocked();
      if (!A || !s.trip) return;
      var target = s.uncertain ? 'rCheck' : s.received ? 'rTrips' : s.phase === 'review' ? 'rBoek' : 'rReview';
      var label = s.uncertain ? 'Controleer ontvangst' : s.received ? 'Bekijk uw aanvragen' : s.phase === 'review' ? 'Bekijk uw akkoord' : 'Controleer uw reisaanvraag';
      A.declareer({ id:'travel.edge.continue', naam:label, groep:'reisaanvraag', primair:true,
        telefoon:['balk'], tablet:['werkbalk'], bureau:['werkbalk'], stem:['gesprek'], gewicht:'licht',
        effect:'lokaal', herstel:'geen', doe:function () {
          if (preparing || options.state().busy) return false;
          if (target === 'rBoek') { q(target).scrollIntoView({block:'center'}); q(target).focus(); return true; }
          q(target).click(); return true;
        } });
      A.context({ bron:'reisbureau', titel:label, activiteit:s.phase + (preparing ? ':controle' : ''),
        acties:resumeBlocked || preparing || s.busy ? [] : ['travel.edge.continue'], rail:[{sleutel:'reisaanvraag',tekst:s.uncertain ? 'Uitkomst nog onbekend' : s.received ? 'Ontvangst bevestigd' : 'Nog niets verstuurd',staat:s.phase}] });
    }
    q('blad').addEventListener('close',function(){
      opening++; options.prepare(false); options.refresh();
      var edge=d.querySelector('.ds-edge');
      if(edgeHome && edgeHome.parentNode && edge){edgeHome.parentNode.insertBefore(edge,edgeHome);edgeHome.remove();edgeHome=null;}
      options.execution.invalidate();
      if(w.RTGAdaptief)w.RTGAdaptief.wisContext('reisbureau');
    });
    function open(value){
      var round=++opening;
      function current(){return round===opening && options.trip()===value && options.sameSession();}
      var edge=d.querySelector('.ds-edge');
      if(edge && !edgeHome){edgeHome=d.createComment('Edge terugkeerplek');edge.before(edgeHome);q('blad').appendChild(edge);}
      options.block(false); options.prepare(true); options.refresh(); syncEdge();
      options.execution.resume(value.id,options.input().reisboekId).then(function(operation) {
        if(!current())return;
        if(operation && options.controller().restoreUncertain(value,operation.input)) {
          q('rAantal').textContent=operation.input.personen;
          q('rDatum').value=operation.input.vertrek||''; q('rNotitie').value=operation.input.notitie||'';
          q('rCheck').hidden=false; q('rBoek').hidden=true;
          say('Een eerdere uitvoering is nog niet afgerond. Controleer eerst de ontvangst; er wordt niets opnieuw verstuurd.');
        }
      }).catch(function(){ if(!current())return; options.block(true); say('Eerdere uitvoeringen konden niet worden gecontroleerd. Open deze reis opnieuw zodra de verbinding hersteld is.'); })
        .finally(function(){if(!current())return;options.prepare(false);options.refresh();syncEdge();});
    }
    q('rReview').addEventListener('click',async function () {
      var s = options.state(), round=opening, selected=options.trip();
      function currentReview(){return round===opening && options.trip()===selected && options.sameSession();}
      if (!options.trip() || options.blocked() || options.busy() || s.busy || s.uncertain || s.received || !options.sameSession() || !q('rDatum').reportValidity()) return;
      options.prepare(true); options.refresh(); syncEdge(); say('Uw aanvraag wordt gecontroleerd. Er wordt nog niets verstuurd.');
      try {
      await options.execution.prepare(w.RTGTravelRequestController.requestFor(options.trip(), options.input()));
      if(!currentReview())return;
      var uitkomst = options.controller().review(options.input());
      if (!uitkomst.ok) { options.execution.invalidate(); return; }
      q('rSummary').textContent = uitkomst.trip.titel + ' · ' + (uitkomst.request.vertrek || 'Datum in overleg') + ' · ' + uitkomst.request.personen +
        ' reizigers. Het RTG-reisbureau ontvangt deze aanvraag en uw eventuele wensen. Er wordt nu niets betaald of definitief geboekt.';
      q('rBoek').hidden = false; q('rReview').hidden = true; q('rBoek').focus();
      say('Uw aanvraag staat klaar voor uw akkoord.');
      } catch(e) { if(!currentReview())return; options.execution.invalidate(); say('Uitvoering tijdelijk geblokkeerd. RTG kan uw aanvraag nu niet veilig voorbereiden. Deze aanvraag is nog niet verstuurd. Uw invoer blijft staan.'); }
      finally { if(currentReview()){options.prepare(false); options.refresh(); syncEdge();} }
    });
    return {sync:syncEdge,open:open};
  };
})(window,document);
