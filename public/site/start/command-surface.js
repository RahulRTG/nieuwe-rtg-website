/* Detail hosts share the magazine search controller and semantic dialog. */
(function (d) {
  'use strict';
  if (d.getElementById('commandDialog')) return;
  function node(tag, id, text) { var el = d.createElement(tag); if (id) el.id = id; if (text) el.textContent = text; return el; }
  var dialog = node('dialog', 'commandDialog'); dialog.className = 'command-dialog ds-public-command'; dialog.setAttribute('aria-labelledby', 'commandTitle');
  var form = node('form'); form.method = 'dialog'; form.className = 'command-head';
  var label = node('label'), title = node('span', 'commandTitle', 'Zoek op deze pagina'), input = node('input', 'commandSearch');
  label.htmlFor = input.id; input.type = 'search'; input.autocomplete = 'off'; input.placeholder = 'Zoek een onderwerp'; label.append(title, input);
  var close = node('button', null, 'Sluiten'); close.type = 'submit'; close.setAttribute('aria-label', 'Zoeken sluiten'); form.append(label, close);
  var hint = node('p', null, 'Je zoekvraag blijft op dit toestel.'); hint.className = 'command-hint';
  var results = node('div', 'commandResults'); results.className = 'command-results'; results.setAttribute('aria-label', 'Zoekresultaten');
  var empty = node('p', 'commandEmpty', 'Niets gevonden. Probeer een ander onderwerp.'); empty.className = 'command-empty'; empty.hidden = true;
  dialog.append(form, hint, results, empty); d.body.append(dialog);
})(document);
