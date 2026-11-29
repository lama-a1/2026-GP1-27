// Live form checks: each field shows its error under it while the user types (after a short pause) or leaves it,
// not only after pressing the button. The server repeats every check, so this is only for a clearer experience.
// Fields that already have their own live check (plate, car year, sign-up, new case, accident description) are skipped.
(function () {
  const toEn = v => String(v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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
    if (el.required && !v && el.type !== 'password') return 'هذا الحقل مطلوب.';
    if (el.required && !raw && el.type === 'password') return 'كلمة المرور مطلوبة.';
    if (!v && !raw) return '';
    switch (name) {
      case 'national_id': {
        const d = toEn(v);
        if (!/^\d*$/.test(d)) return 'رقم الهوية أرقام فقط.';
        if (!/^[12]/.test(d)) return 'يجب أن يبدأ رقم الهوية بـ 1 (هوية) أو 2 (إقامة).';
        if (d.length !== 10) return 'رقم الهوية يتكون من 10 أرقام (أدخلت ' + d.length + ').';
        return '';
      }
      case 'phone': {
        const d = toEn(v);
        if (!/^\d*$/.test(d)) return 'رقم الجوال أرقام فقط.';
        if (!/^05/.test(d)) return 'رقم الجوال يجب أن يبدأ بـ 05.';
        if (d.length !== 10) return 'رقم الجوال يتكون من 10 أرقام (أدخلت ' + d.length + ').';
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
        return v.length >= 4 && v.length <= 32 ? '' : 'المعرّف من 4 إلى 32 حرفًا إنجليزيًا أو رقمًا (أدخلت ' + v.length + ').';
      case 'full_name':
        if (isExpertSignUp) return v.length >= 3 ? '' : 'يرجى إدخال الاسم الكامل.';
        return v.split(/\s+/).length >= 3 ? '' : 'الاسم الثلاثي مطلوب: الاسم الأول واسم الأب واسم العائلة.';
      case 'date_of_birth': case 'birth_date': {
        const a = age(v);
        if (a.future) return 'تاريخ الميلاد لا يمكن أن يكون في المستقبل.';
        return a.years >= 18 ? '' : 'يجب أن يكون العمر 18 سنة أو أكثر.';
      }
      case 'password': case 'next': {
        if (isLogin || name === 'current') return '';
        const min = +el.getAttribute('minlength') || 8;
        if (min >= 12) return raw.length >= min ? '' : 'كلمة المرور ' + min + ' حرفًا على الأقل (أدخلت ' + raw.length + ').';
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

  function errorBox(el) {
    if (el._liveError) return el._liveError;
    const box = document.createElement('span');
    box.className = 'field-error';
    box.setAttribute('role', 'alert');
    box.hidden = true;
    box.id = 'err-' + (el.form && el.form.id ? el.form.id + '-' : '') + el.name + '-' + Math.random().toString(36).slice(2, 7);
    el.setAttribute('aria-describedby', ((el.getAttribute('aria-describedby') || '') + ' ' + box.id).trim());
    // after the pieces that belong to the field (strength meter, hint), so the error is right under them
    let anchor = el, n = el.nextElementSibling;
    while (n && (n.classList.contains('pw-meter') || n.classList.contains('pw-label') || n.tagName === 'SMALL')) { anchor = n; n = n.nextElementSibling; }
    anchor.insertAdjacentElement('afterend', box);
    el._liveError = box;
    return box;
  }

  function paint(el, show) {
    const msg = message(el);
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
    if (!fields.length) return;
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
    form.addEventListener('submit', e => {
      let first = null;
      fields.forEach(el => { if (paint(el, true) && !first) first = el; });
      if (first) { e.preventDefault(); e.stopImmediatePropagation(); first.focus(); }
    }, true);
    form.dispatchEvent(new Event('input'));
  }

  document.querySelectorAll('form').forEach(form => {
    if (form.method.toLowerCase() === 'post') attach(form);
  });
})();
