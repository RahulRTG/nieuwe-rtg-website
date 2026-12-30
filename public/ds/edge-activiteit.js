/* Alleen werkelijk aangeroepen widgetacties, zonder dossierinhoud of AI-claims. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs, el = R.hulp.el, generation = 0, entries = [], render = function () {};
  R.edgeActiviteit = {
    mount: function (host) {
      var box = el('details', 'ds-edgewerk__activiteit'), title = el('summary'), list = el('ol', '', { 'aria-label': 'Activiteit in deze sessie', 'aria-live': 'polite' });
      box.append(title, list); host.appendChild(box);
      render = function () {
        title.textContent = 'Activiteit' + (entries.length ? ' · ' + entries.length : ''); list.textContent = '';
        if (!entries.length) { var empty = el('li'); empty.textContent = 'Hier verschijnen de taakwijzigingen die u via widgets uitvoert.'; list.appendChild(empty); }
        entries.forEach(function (x) { var row = el('li'); row.textContent = x.text; row.dataset.state = x.state; list.appendChild(row); });
      }; render();
    },
    run: function (run, action, data) {
      if (action !== 'desktop.task.check') return run(action, data);
      var epoch = generation, item = { text: 'Taakwijziging opslaan…', state: 'pending' };
      entries.unshift(item); entries = entries.slice(0, 12); render();
      return Promise.resolve().then(function () { return run(action, data); }).then(function (result) {
        if (result && (result.ok === false || result.error)) throw new Error('task-not-saved');
        if (epoch === generation) { item.state = 'completed'; item.text = data.af ? 'Taak afgevinkt · opgeslagen in Notities & Taken' : 'Taak heropend · opgeslagen in Notities & Taken'; render(); }
        return result;
      }).catch(function (e) { if (epoch === generation) { item.state = 'failed'; item.text = 'Taakwijziging niet opgeslagen. Probeer opnieuw in de widget.'; render(); } throw e; });
    },
    wis: function () { generation++; entries = []; render(); }
  };
})(window, document);
