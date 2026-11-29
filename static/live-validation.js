// Live form checks: each field shows its error under it while the user types (after a short pause) or leaves it,
// not only after pressing the button. The server repeats every check, so this is only for a clearer experience.
// Fields that already have their own live check (plate, car year, sign-up, new case, accident description) are skipped.
(function () {
  const toEn = v => String(v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
  const PARTY_PW = 'كلمة المرور يجب أن تحتوي على 8 أحرف على الأقل، منها حرف ورقم.';

  function age(value) {
    const b = new Date(value + 'T00:00'), t = new Date();
    let a = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
    return { future: b > t, years: a };
  }

  // the error for one field ('' when the value is fine)
  function message(el) {
    const form = el.form, name = el.name, raw = el.value, v = raw.trim();
    const isExpertSignUp = !!(form && (form.querySelector('[name=authorization_code]') || form.querySelector('[name=action][value=create]')));
    const isLogin = el.autocomplete === 'current-password';
    const pwName = ['password', 'next', 'current', 'confirm', 'confirm_password'].includes(name);
    if (el.required && !raw && pwName) return 'كلمة المرور مطلوبة.';
    if (el.required && !raw && name === 'authorization_code') return 'رمز التفويض مطلوب.';
    if (el.required && !v) return 'هذا الحقل مطلوب.';
    if (!v && !raw) return '';
    switch (name) {
      case 'national_id': {
        const d = toEn(v);
        if (!/^\d*$/.test(d)) return 'رقم الهوية أرقام فقط.';
        if (!/^[12]/.test(d)) return 'يجب أن يبدأ رقم الهوية بـ 1 (هوية) أو 2 (إقامة).';
        if (d.length !== 10) return 'رقم الهوية يتكون من 10 أرقام.';
        return '';
      }
      case 'phone': {
        const d = toEn(v);
        if (!/^\d*$/.test(d)) return 'رقم الجوال أرقام فقط.';
        if (!/^05/.test(d)) return 'رقم الجوال يجب أن يبدأ بـ 05.';
        if (d.length !== 10) return 'رقم الجوال يتكون من 10 أرقام.';
        return '';
      }
      case 'email': case 'recipient_email':
        return EMAIL.test(v) && v.length <= 254 ? '' : 'صيغة البريد غير صحيحة، مثال: name@example.com';
      case 'code': {
        const d = toEn(v);
        if (!/^\d*$/.test(d)) return 'رمز التحقق أرقام فقط.';
        return d.length === 6 ? '' : 'رمز التحقق يتكون من 6 أرقام.';
      }
      case 'username':
        if (!isExpertSignUp) return '';
        if (/[^A-Za-z0-9]/.test(v)) return 'المعرّف حروف إنجليزية وأرقام فقط، بدون مسافات أو رموز.';
        return v.length >= 4 && v.length <= 32 ? '' : 'المعرّف من 4 إلى 32 حرفًا إنجليزيًا أو رقمًا.';
      case 'full_name':
        if (isExpertSignUp) return v.length >= 3 ? '' : 'يرجى إدخال الاسم الكامل.';
        return v.split(/\s+/).length >= 3 ? '' : 'الاسم الثلاثي مطلوب: الاسم الأول واسم الأب واسم العائلة.';
      case 'date_of_birth': case 'birth_date': {
        const a = age(v);
        if (a.future) return 'تاريخ الميلاد لا يمكن أن يكون في المستقبل.';
        if (new Date(v + 'T00:00').getFullYear() < 1900) return 'سنة الميلاد يجب أن تكون 1900 أو بعدها.';
        return a.years >= 18 ? '' : 'يجب أن يكون العمر 18 سنة أو أكثر.';
      }
      case 'password': case 'next': {
        if (isLogin || name === 'current') return '';
        const min = +el.getAttribute('minlength') || 8;
        if (min >= 12) return raw.length >= min ? '' : 'كلمة المرور ' + min + ' حرفًا على الأقل.';
        return raw.length >= 8 && /[A-Za-z؀-ۿ]/.test(raw) && /\d/.test(raw) ? '' : PARTY_PW;
      }
      case 'confirm_password': case 'confirm': {
        const other = form && (form.elements[name === 'confirm' ? 'next' : 'password']);
        return other && raw !== other.value ? 'كلمتا المرور غير متطابقتين.' : '';
      }
      case 'manufacturer':
        return v.length >= 2 ? '' : 'اسم الشركة المصنّعة حرفان على الأقل.';
      case 'model':
        return v.length >= 1 ? '' : 'الطراز مطلوب.';
    }
    // anything else: the browser's own rules, in Arabic
    const s = el.validity;
    if (s.tooShort) return 'يجب ألا يقل عن ' + el.minLength + ' أحرف.';
    if (s.tooLong) return 'يجب ألا يزيد عن ' + el.maxLength + ' حرفًا.';
    if (s.typeMismatch || s.patternMismatch) return 'الصيغة غير صحيحة.';
    return '';
  }

  // fields that already have their own live check
  function skip(el) {
    if (!el.name || el.readOnly || el.disabled) return true;
    if (['hidden', 'checkbox', 'radio', 'file', 'submit', 'button'].includes(el.type)) return true;
    if (['year', 'description', 'plate_letters', 'plate_numbers', 'color', 'csrf_token'].includes(el.name)) return true;
    if (el.closest('[data-plate-field],[data-color-field],form.explain-errors,[data-no-live-check]')) return true;
    if (el.form && el.form.querySelector('[data-error-for="' + el.name + '"]')) return true;
    return false;
  }

  // an eye button in every password field to show what was typed (and hide it again)
  const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 4.1-5.1M9.9 5.2A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M2 2l20 20"/></svg>';
  function addEye(input) {
    if (input.disabled || input.parentElement.classList.contains('pw-wrap')) return;
    const wrap = document.createElement('span');
    wrap.className = 'pw-wrap';
    input.dataset.pw = '1';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-eye';
    const set = shown => {
      input.type = shown ? 'text' : 'password';
      btn.innerHTML = shown ? EYE_OFF : EYE;
      btn.setAttribute('aria-label', shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
      btn.setAttribute('aria-pressed', String(shown));
    };
    btn.addEventListener('click', () => { const pos = input.selectionStart; set(input.type === 'password'); input.focus(); try { input.setSelectionRange(pos, pos); } catch (_) {} });
    // hide it again before sending, so the browser does not save it as plain text
    input.form && input.form.addEventListener('submit', () => set(false));
    set(false);
    wrap.appendChild(btn);
  }
  document.querySelectorAll('input[type=password]').forEach(addEye);

  // the password rules as a list under a new password: each rule turns green once it is met
  function addRules(input) {
    if (input.autocomplete === 'current-password' || !['password', 'next'].includes(input.name)) return;
    if (input.form && input.form.querySelector('[name=authorization_code]')) return;   // first step of the expert sign-up
    const min = +input.getAttribute('minlength') || 8;
    const rules = min >= 12
      ? [[min + ' حرفًا على الأقل', v => v.length >= min]]
      : [['8 أحرف على الأقل', v => v.length >= 8], ['حرف واحد على الأقل', v => /[A-Za-z\u0600-\u06FF]/.test(v)], ['رقم واحد على الأقل', v => /\d/.test(v)]];
    const list = document.createElement('ul');
    list.className = 'pw-rules';
    list.setAttribute('aria-live', 'polite');
    rules.forEach(([text]) => { const li = document.createElement('li'); li.textContent = text; list.appendChild(li); });
    let anchor = input.parentElement.classList.contains('pw-wrap') ? input.parentElement : input, n = anchor.nextElementSibling;
    while (n && (n.classList.contains('pw-meter') || n.classList.contains('pw-label') || n.tagName === 'SMALL')) { anchor = n; n = n.nextElementSibling; }
    anchor.insertAdjacentElement('afterend', list);
    // the rules list replaces the short hint under the field
    const hint = input.closest('label, [data-pw-strength]') && input.closest('label, [data-pw-strength]').querySelector('.pw-label');
    if (hint) hint.hidden = true;
    const update = () => rules.forEach(([, ok], i) => {
      const met = ok(input.value);
      list.children[i].classList.toggle('met', met);
      list.children[i].setAttribute('aria-label', list.children[i].textContent + (met ? ' — متحقق' : ' — غير متحقق'));
    });
    input.addEventListener('input', update);
    input.form && input.form.addEventListener('submit', () => list.classList.add('tried'), true);
    input._rules = list;
    update();
  }
  document.querySelectorAll('input[name=password], input[name=next]').forEach(addRules);

  function errorBox(el) {
    if (el._liveError) return el._liveError;
    const box = document.createElement('span');
    box.className = 'field-error';
    box.setAttribute('role', 'alert');
    box.hidden = true;
    box.id = 'err-' + (el.form && el.form.id ? el.form.id + '-' : '') + el.name + '-' + Math.random().toString(36).slice(2, 7);
    el.setAttribute('aria-describedby', ((el.getAttribute('aria-describedby') || '') + ' ' + box.id).trim());
    // after the pieces that belong to the field (strength meter, hint), so the error is right under them
    let anchor = el.parentElement.classList.contains('pw-wrap') ? el.parentElement : el, n = anchor.nextElementSibling;
    while (n && (n.classList.contains('pw-meter') || n.classList.contains('pw-label') || n.tagName === 'SMALL')) { anchor = n; n = n.nextElementSibling; }
    anchor.insertAdjacentElement('afterend', box);
    el._liveError = box;
    return box;
  }

  function paint(el, show) {
    const msg = message(el);
    if (el._rules && el.value) {                     // the rules list under the field already shows what is missing
      el.setCustomValidity(msg);
      const box = errorBox(el); box.hidden = true; el.classList.toggle('is-invalid', !!msg && !!el.form.dataset.tried);
      return msg;
    }
    el.setCustomValidity(msg);           // keeps the existing "button stays disabled until valid" behaviour in step
    if (!show && msg) return msg;
    const box = errorBox(el);
    box.textContent = msg;
    box.hidden = !msg;
    el.classList.toggle('is-invalid', !!msg);
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return msg;
  }

  function attach(form) {
    const fields = [...form.elements].filter(el => el.matches && el.matches('input,textarea,select') && !skip(el));
    // a form with only choices (the video step, the review step) is checked too
    if (!fields.length && ![...form.elements].some(el => CHOICE.includes(el.type) && el.required)) return;
    fields.forEach(el => {
      let timer;
      el.addEventListener('input', () => {
        clearTimeout(timer);
        const msg = message(el);
        el.setCustomValidity(msg);
        if (!msg) { paint(el, true); }                                   // a fixed value clears the error at once
        else if (el.value) timer = setTimeout(() => paint(el, true), 450); // a wrong value shows after a short pause
        // the confirmation field follows the password field
        const confirm = form.elements[el.name === 'next' ? 'confirm' : el.name === 'password' ? 'confirm_password' : ''];
        if (confirm && confirm.value) paint(confirm, true);
      });
      el.addEventListener('blur', () => { clearTimeout(timer); if (el.value || el.dataset.touched) paint(el, true); el.dataset.touched = '1'; });
      el.addEventListener('change', () => { if (el.tagName === 'SELECT' || el.type === 'date' || el.type === 'time') paint(el, true); });
      if (el.value) paint(el, false);
    });
    // the browser's own pop-up messages are replaced by the errors under the fields
    form.noValidate = true;
    form.addEventListener('submit', e => {
      form.dataset.tried = '1';
      let first = null;
      fields.forEach(el => { if (paint(el, true) && !first) first = el; });
      // a choice that was not made (camera, video file, consent box) is explained in Arabic under it;
      // the other fields with their own check (plate, year, color) still use the browser's check
      const choices = [...form.elements].filter(el => CHOICE.includes(el.type) && el.willValidate && !el.checkValidity());
      choices.forEach(el => showChoice(el, true));
      const other = [...form.elements].find(el => el.willValidate && !fields.includes(el) && !CHOICE.includes(el.type) && !el.checkValidity());
      if (first || choices.length || other) {
        e.preventDefault(); e.stopImmediatePropagation();
        const target = first || (choices[0] && choiceBox(choices[0])) || null;
        if (target) { (first || choices[0]).focus({ preventScroll: true }); target.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        else other.reportValidity();
      }
    }, true);
    // the message under a choice goes away as soon as it is made
    form.addEventListener('change', e => { if (CHOICE.includes(e.target.type)) showChoice(e.target, false); });
    // choosing the video before the camera: the camera question is pointed out at once, not only when sending
    form.addEventListener('change', e => {
      if (e.target.type !== 'file' || !e.target.files.length) return;
      const camera = [...form.elements].find(el => el.type === 'radio' && el.required && !el.checkValidity());
      if (camera) showChoice(camera, true);
    });
  }

  // required choices that are not typed: radio buttons, check boxes and the video file
  const CHOICE = ['radio', 'checkbox', 'file'];
  const CHOICE_MSG = { camera: 'اختر الكاميرا التي صُوّر بها الفيديو.', video: 'اختر فيديو الحادث من جهازك للمتابعة.',
    consent: 'يجب تأكيد صحة البيانات والموافقة على استخدامها قبل الإرسال.' };
  function choiceBox(el) {
    return el.closest('[role=radiogroup]') || el.closest('label') || el;
  }
  function showChoice(el, on) {
    const group = choiceBox(el);
    let box = group._choiceError;
    if (!on && !box) return;
    if (!box) {
      box = document.createElement('p');
      box.className = 'field-error';
      box.setAttribute('role', 'alert');
      box.id = 'err-choice-' + el.name;
      group.insertAdjacentElement('afterend', box);
      group._choiceError = box;
      group.setAttribute('aria-describedby', box.id);
    }
    const missing = on && !el.checkValidity();
    box.textContent = missing ? (CHOICE_MSG[el.name] || 'هذا الحقل مطلوب.') : '';
    box.hidden = !missing;
    group.classList.toggle('is-invalid', missing);
  }

  document.querySelectorAll('form').forEach(form => {
    if (form.method.toLowerCase() === 'post') attach(form);
  });
})();
