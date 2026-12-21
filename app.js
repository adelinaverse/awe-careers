(function () {
  var cfg = window.AWE_CONFIG || {};
  var form = document.getElementById('apply');
  var btn = document.getElementById('submitBtn');
  var errorEl = document.getElementById('error');
  var fileInput = document.getElementById('resume');
  var drop = document.getElementById('drop');
  var dropText = document.getElementById('dropText');
  var startedAt = Date.now();
  var maxBytes = (cfg.MAX_FILE_MB || 5) * 1024 * 1024;

  // Meta Pixel: PageView on load, Lead when an application is sent.
  if (cfg.META_PIXEL_ID) {
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
    document,'script','https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', cfg.META_PIXEL_ID);
    window.fbq('track', 'PageView');
  }
  function trackLead() {
    if (window.fbq && cfg.META_PIXEL_ID) {
      window.fbq('track', 'Lead', { content_name: 'AWE careers application', content_category: 'Recruitment' });
    }
  }

  // Where did they come from? Use links like /?src=messenger
  var params = new URLSearchParams(location.search);
  var src = (params.get('src') || params.get('utm_source') || 'direct').toLowerCase().slice(0, 30);

  // Right to work: a "No" stops the application
  var rtwNo = document.getElementById('rtwNo');
  form.querySelectorAll('input[name="rightToWork"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var no = val('rightToWork') === 'No';
      rtwNo.hidden = !no;
      btn.disabled = no;
      document.getElementById('rtwField').classList.remove('is-invalid');
    });
  });

  // File picker feedback
  fileInput.addEventListener('change', function () {
    var f = fileInput.files[0];
    if (!f) { resetDrop(); return; }
    if (f.size > maxBytes) {
      fileInput.value = '';
      resetDrop();
      showError('That file is over ' + (cfg.MAX_FILE_MB || 5) + 'MB. Try a PDF, or a smaller photo.');
      return;
    }
    hideError();
    drop.classList.add('has-file');
    dropText.innerHTML = '<strong>' + escapeHtml(f.name) + '</strong><br>Tap to change';
  });
  ['dragenter', 'dragover'].forEach(function (ev) {
    drop.addEventListener(ev, function () { drop.classList.add('is-over'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    drop.addEventListener(ev, function () { drop.classList.remove('is-over'); });
  });
  function resetDrop() {
    drop.classList.remove('has-file');
    dropText.innerHTML = '<strong>Upload your resume</strong><br>PDF, Word or a photo. Max ' + (cfg.MAX_FILE_MB || 5) + 'MB.';
  }

  // Clear the red state as people fix fields
  form.addEventListener('input', function (e) {
    var field = e.target.closest('.field');
    if (field) field.classList.remove('is-invalid');
  });

  document.getElementById('privacyLink').addEventListener('click', function (e) {
    e.preventDefault();
    document.getElementById('privacy').scrollIntoView({ behavior: 'smooth' });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    hideError();

    var firstBad = null;
    if (!val('rightToWork')) {
      document.getElementById('rtwField').classList.add('is-invalid');
      firstBad = form.querySelector('input[name="rightToWork"]');
    }
    if (val('rightToWork') === 'No') return;
    ['name', 'mobile', 'email', 'location', 'state', 'role'].forEach(function (n) {
      var el = form.elements[n];
      if (!el.checkValidity() || !String(el.value).trim()) {
        el.closest('.field').classList.add('is-invalid');
        firstBad = firstBad || el;
      }
    });
    if (firstBad) {
      showError('Please fill in the highlighted fields.');
      firstBad.focus();
      return;
    }
    if (!form.elements.consent.checked) {
      showError('Please tick the box to agree to us keeping your details.');
      form.elements.consent.focus();
      return;
    }
    if (!cfg.ENDPOINT || cfg.ENDPOINT.indexOf('http') !== 0) {
      showError('This form is not connected yet. Please try again later.');
      return;
    }

    setBusy(true);

    readFile(fileInput.files[0]).then(function (resume) {
      var payload = {
        name: val('name'),
        mobile: val('mobile'),
        email: val('email'),
        location: val('location'),
        state: val('state'),
        role: val('role'),
        rightToWork: val('rightToWork'),
        years: val('years'),
        arrangement: checked('arrangement'),
        rosters: checked('rosters'),
        tickets: checked('tickets'),
        ticketsOther: val('ticketsOther'),
        available: val('available'),
        notes: val('notes'),
        consent: true,
        company_website: val('company_website'),
        src: src,
        elapsed: Date.now() - startedAt,
        resume: resume
      };

      // text/plain avoids a CORS preflight, which Apps Script can't answer.
      return fetch(cfg.ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
    }).then(function (res) {
      return res.json();
    }).then(function (data) {
      if (!data || !data.ok) throw new Error((data && data.error) || 'Failed');
      trackLead();
      showDone();
    }).catch(function () {
      setBusy(false);
      showError('Something went wrong sending your application. Check your connection and try again.');
    });
  });

  function readFile(file) {
    if (!file) return Promise.resolve(null);
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve({
          name: file.name,
          type: file.type || guessType(file.name),
          data: String(reader.result).split(',')[1]
        });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function guessType(name) {
    var ext = (name.split('.').pop() || '').toLowerCase();
    return {
      pdf: 'application/pdf',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png'
    }[ext] || '';
  }

  function showDone() {
    var first = val('name').split(' ')[0];
    if (first) document.getElementById('doneName').textContent = first;
    form.hidden = true;
    var done = document.getElementById('done');
    done.hidden = false;
    done.scrollIntoView({ behavior: 'smooth', block: 'start' });
    done.focus({ preventScroll: true });
  }

  function setBusy(busy) {
    btn.disabled = busy;
    btn.querySelector('span').textContent = busy ? 'Sending...' : 'Send application';
  }
  function showError(msg) { errorEl.textContent = msg; errorEl.hidden = false; }
  function hideError() { errorEl.hidden = true; }
  function val(n) { var el = form.elements[n]; return el ? String(el.value || '').trim() : ''; }
  function checked(n) {
    return Array.prototype.slice.call(form.querySelectorAll('input[name="' + n + '"]:checked'))
      .map(function (i) { return i.value; });
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
})();
