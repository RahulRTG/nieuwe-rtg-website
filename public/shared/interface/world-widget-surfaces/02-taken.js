    function notes(j) {
      var notes = array(j, 'eigen').concat(j.gedeeld || []).filter(function (n) { return !n.archief; }), count = 0;
      notes.forEach(function (n) { if (count >= 3) return;
        if (n.soort !== 'lijst') { row(n.titel, String(n.tekst || '').slice(0, 90), 'doc'); count++; return; }
        (n.items || []).forEach(function (item, index) { if (count++ >= 3) return;
          var label = U.el('label', 'wd-task'), input = U.el('input'); input.type = 'checkbox'; input.checked = item.af === true;
          input.dataset.taskId = n.id; input.dataset.taskIndex = String(index);
          label.appendChild(input); label.appendChild(text('span', '', item.t)); root.appendChild(label);
          var busy = false, last = input.checked;
          input.onchange = function () {
            if (busy) { input.checked = last; return; }
            var desired = input.checked, uncertain = false, confirmed = false; input.checked = last; busy = true; input.setAttribute('aria-disabled', 'true'); label.setAttribute('aria-busy', 'true');
            o.run('desktop.task.check', { id: n.id, index: index, af: desired }).then(function () {
              if (!root.contains(label)) return;
              input.checked = desired; last = desired; confirmed = true;
            }).catch(function (e) { if (!root.contains(label)) return; uncertain = e.outcome === 'unknown'; var warning = copy('p', 'wd-widget-warning', uncertain ? 'taskUnknown' : 'taskError'); warning.setAttribute('role', 'alert'); root.appendChild(warning);
              if (uncertain) {
                var inspect = button('taskInspect', function () {
                  inspect.disabled = true;
                  o.run('desktop.task.inspect', { id: n.id, index: index, text: item.t }).then(function (result) {
                    if (!root.contains(label)) return;
                    if (!result || result.ok !== true || result.executed !== false || typeof result.observed !== 'boolean') throw new Error('task-invalid-observation');
                    last = result.observed; input.checked = last; busy = false; input.removeAttribute('aria-disabled');
                    warning.remove(); inspect.remove(); o.changed('notities');
                  }).catch(function () { inspect.disabled = false; });
                }); root.appendChild(inspect);
              }
            })
              .finally(function () { if (!root.contains(label)) return; busy = uncertain; if (!busy) input.removeAttribute('aria-disabled'); label.removeAttribute('aria-busy'); if (confirmed) o.changed('notities'); });
          };
        });
      });
      if (!notes.length) empty('notesEmpty'); root.appendChild(button('newTask', function () { o.open('newList'); }));
    }
