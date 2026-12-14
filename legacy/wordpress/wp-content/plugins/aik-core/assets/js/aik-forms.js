/* AIK forms: multi-step membership, donation STK polling, newsletter, enquiries. */
(function () {
  'use strict';
  var root = (window.AIK_API && AIK_API.root) || '/wp-json/aik/v1';

  function post(path, data) {
    return fetch(root + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); });
  }
  function get(path) {
    return fetch(root + path).then(function (r) { return r.json(); });
  }
  function formData(form) {
    var out = {}, boxes = form.querySelectorAll('input[type=checkbox]');
    boxes.forEach(function (b) { if (b.name) out[b.name] = b.checked; });
    form.querySelectorAll('input:not([type=checkbox]),select,textarea').forEach(function (el) {
      if (el.name && el.type !== 'button' && el.type !== 'submit') out[el.name] = el.value;
    });
    // Newsletter topic checkboxes share a name -> collect as array.
    var topics = [];
    form.querySelectorAll('input[name="topics"]:checked').forEach(function (b) { topics.push(b.value); });
    if (topics.length) out.topics = topics;
    if (out.amount_ksh) out.amount_ksh = parseInt(out.amount_ksh, 10);
    return out;
  }
  function status(form, msg) {
    var el = form.closest('[data-aik-form]').querySelector('.aik-status');
    if (el) el.textContent = msg;
  }

  /* Poll payment status until terminal state (max ~90s). */
  function poll(checkoutId, form, doneMsg) {
    var tries = 0;
    status(form, 'STK Push sent — enter your M-Pesa PIN on your phone…');
    var timer = setInterval(function () {
      tries++;
      get('/payment-status/' + encodeURIComponent(checkoutId)).then(function (j) {
        if (!j || !j.success) return;
        if (j.status === 'paid') {
          clearInterval(timer);
          status(form, doneMsg + (j.mpesa_receipt ? ' Receipt: ' + j.mpesa_receipt : ''));
        } else if (['failed', 'cancelled', 'timeout'].indexOf(j.status) >= 0) {
          clearInterval(timer);
          status(form, 'Payment did not complete (' + j.status + '). Please try again or contact us on WhatsApp.');
        } else if (tries > 18) {
          clearInterval(timer);
          status(form, 'Still waiting for M-Pesa confirmation. If you paid, keep your receipt — we will confirm by SMS.');
        }
      }).catch(function () { /* keep polling */ });
    }, 5000);
  }

  document.querySelectorAll('[data-aik-form]').forEach(function (wrap) {
    var kind = wrap.getAttribute('data-aik-form');
    var form = wrap.querySelector('form');
    if (!form) return;

    if (kind === 'join') {
      var step = 1, draftId = 0;
      var panes = wrap.querySelectorAll('[data-step-pane]');
      var crumbs = wrap.querySelectorAll('.aik-steps li');
      var prev = wrap.querySelector('[data-aik-prev]');
      var next = wrap.querySelector('[data-aik-next]');
      var submit = wrap.querySelector('[data-aik-submit]');
      function show(n) {
        step = n;
        panes.forEach(function (p) { p.hidden = parseInt(p.getAttribute('data-step-pane'), 10) !== n; });
        crumbs.forEach(function (c) { c.classList.toggle('active', parseInt(c.getAttribute('data-step'), 10) === n); });
        prev.hidden = n === 1;
        next.hidden = n === 4;
        submit.hidden = n !== 4;
      }
      prev.addEventListener('click', function () { show(Math.max(1, step - 1)); });
      next.addEventListener('click', function () {
        var data = formData(form);
        if (step < 3 && (!data.full_name || data.full_name.length < 2)) { status(form, 'Please enter your full name.'); return; }
        if (step === 2 && (!data.email || !data.phone)) { status(form, 'Email and phone are required.'); return; }
        data.step = step; data.draft_id = draftId;
        post('/membership/draft', data).then(function (res) {
          if (res.j && res.j.draft_id) draftId = res.j.draft_id;
          show(Math.min(4, step + 1));
        }).catch(function () { show(Math.min(4, step + 1)); });
      });
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var data = formData(form);
        data.draft_id = draftId;
        submit.disabled = true;
        post('/membership/apply', data).then(function (res) {
          if (!res.ok || !res.j.success) {
            status(form, 'Could not start payment: ' + ((res.j && res.j.message) || 'please check your details'));
            submit.disabled = false; return;
          }
          poll(res.j.checkout_id, form, 'Asante! Your membership is being confirmed.');
        });
      });
    }

    if (kind === 'donate') {
      wrap.querySelectorAll('[data-amount]').forEach(function (b) {
        b.addEventListener('click', function () { form.amount_ksh.value = b.getAttribute('data-amount'); });
      });
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        post('/donations', formData(form)).then(function (res) {
          if (!res.ok || !res.j.success) {
            status(form, 'Could not start donation: ' + ((res.j && res.j.message) || 'check amount and phone'));
            return;
          }
          poll(res.j.checkout_id, form, 'Asante sana for supporting AIK!');
        });
      });
    }

    if (kind === 'newsletter') {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        post('/newsletter/subscribe', formData(form)).then(function (res) {
          status(form, (res.j && res.j.message) || 'Done.');
        });
      });
    }

    if (kind === 'enquiry') {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var data = formData(form);
        data.type = wrap.getAttribute('data-type') || data.type || 'contact';
        if (data.skills || data.interest) { data.message = [data.interest, data.skills].filter(Boolean).join(': '); }
        post('/enquiries', data).then(function (res) {
          status(form, (res.j && (res.j.message || 'Asante — received.')) || 'Asante — received.');
          if (res.ok) form.reset();
        });
      });
    }
  });
})();
