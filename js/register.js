/* ============================================================
   REGISTRATION FORM — SCRIPT
   Handles step navigation, validation, coupon check, payment
   (Paystack or bank transfer + screenshot), and submission to
   the Google Apps Script backend.
   ============================================================= */

/* ------------------------------------------------------------
   CONFIG — fill these in before going live
------------------------------------------------------------- */
const CONFIG = {
  // Paste the "Web app" URL you get after deploying Code.gs
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbzOvgjUPhIlQrqxlVxUMpa_gyLPyAQz1Zz5TObgVmWFjpeWYhaRcBmTfVBr6-rGUC22/exec',

  // Your Paystack PUBLIC key (starts with pk_). Never put your secret key here.
  PAYSTACK_PUBLIC_KEY: 'pk_live_0b99c67126f5589ce05d16a436b608f15d15faca',

  // Course price in Naira
  PRICE_NGN: 5000,

  // WhatsApp number that gets the confirmation message (country code, no + or spaces)
  WHATSAPP_NUMBER: '2349168547739',

  // Max number of people who can redeem the free coupon
  COUPON_FREE_SLOTS: 5,

  // Max screenshot upload size in bytes (5MB)
  MAX_UPLOAD_BYTES: 5 * 1024 * 1024
};

document.addEventListener('DOMContentLoaded', () => {

  const form = document.getElementById('registerForm');
  if (!form) return;

  const steps = ['step1', 'step2', 'step3'];
  const progressDots = document.querySelectorAll('.form-progress__dot');
  const successPanel = document.getElementById('registerSuccess');
  const submitBtn = document.getElementById('submitBtn');

  /* ------------------------------------------------------------
     STATE
  ------------------------------------------------------------- */
  let couponWaived = false;
  let appliedCouponCode = '';
  let screenshotBase64 = null;   // data URL of the uploaded screenshot
  let screenshotName = '';

  /* ------------------------------------------------------------
     VALIDATION RULES
  ------------------------------------------------------------- */
  const validators = {
    fullName: (v) => v.trim().length < 2 ? 'Please enter your full name.' : '',
    email: (v) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? 'Please enter a valid email address.' : '',
    phone: (v) => v.replace(/\D/g, '').length < 7 ? 'Please enter a valid phone number.' : '',
    age: (v) => (!v || v < 13 || v > 100) ? 'Please enter a valid age (13+).' : '',
    location: (v) => v.trim().length < 2 ? 'Please tell us your city.' : '',
    occupation: (v) => !v ? 'Please select an option.' : '',
    experience: (v) => !v ? 'Please select your experience level.' : '',
    goal: (v) => !v ? 'Please select what you want to build.' : '',
    terms: () => form.querySelector('#terms').checked ? '' : 'You must agree to the terms to continue.',
    paymentScreenshot: () => {
      // Only required when: not waived by coupon, AND bank transfer is the chosen method
      if (couponWaived) return '';
      const method = form.querySelector('input[name="paymentMethod"]:checked');
      if (!method || method.value !== 'banktransfer') return '';
      return screenshotBase64 ? '' : 'Please upload a screenshot of your transfer.';
    }
  };

  function showError(fieldName, message) {
    const errorEl = form.querySelector(`[data-error-for="${fieldName}"]`);
    const inputEl = form.querySelector(`#${fieldName}`);
    if (errorEl) errorEl.textContent = message;
    if (inputEl) inputEl.classList.toggle('is-invalid', Boolean(message));
  }

  function validateField(name) {
    const el = form.querySelector(`[name="${name}"]`);
    const validator = validators[name];
    if (!validator) return true;

    let value = '';
    if (el && el.type === 'checkbox') {
      value = el.checked;
    } else if (el) {
      value = el.value;
    }

    const message = validator(value);
    showError(name, message);
    return !message;
  }

  function validateStep(stepId) {
    const stepEl = document.getElementById(stepId);
    const fieldsInStep = Array.from(stepEl.querySelectorAll('[name]'))
      .map(el => el.name)
      .filter((name, i, arr) => arr.indexOf(name) === i);

    let allValid = true;
    fieldsInStep.forEach(name => {
      if (validators[name]) {
        const valid = validateField(name);
        if (!valid) allValid = false;
      }
    });

    // Extra check specific to step 3: paymentScreenshot validator isn't tied
    // to a real [name] input the same way, run it explicitly.
    if (stepId === 'step3') {
      const msg = validators.paymentScreenshot();
      const errorEl = form.querySelector('[data-error-for="paymentScreenshot"]');
      if (errorEl) errorEl.textContent = msg;
      document.getElementById('uploadDropzone').classList.toggle('is-invalid', Boolean(msg));
      if (msg) allValid = false;
    }

    return allValid;
  }

  /* ------------------------------------------------------------
     STEP NAVIGATION
  ------------------------------------------------------------- */
  function goToStep(targetId) {
    steps.forEach(id => {
      document.getElementById(id).hidden = (id !== targetId);
    });
    const stepNum = steps.indexOf(targetId) + 1;
    progressDots.forEach(dot => {
      dot.classList.toggle('is-active', Number(dot.dataset.progress) <= stepNum);
    });
    document.querySelector('.register-form-wrap').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  form.querySelectorAll('[data-next]').forEach(btn => {
    btn.addEventListener('click', () => {
      const currentStep = btn.closest('.form-step').id;
      if (validateStep(currentStep)) {
        goToStep(btn.getAttribute('data-next'));
      }
    });
  });

  form.querySelectorAll('[data-back]').forEach(btn => {
    btn.addEventListener('click', () => {
      goToStep(btn.getAttribute('data-back'));
    });
  });

  form.querySelectorAll('input, select').forEach(el => {
    el.addEventListener('input', () => {
      if (validators[el.name]) validateField(el.name);
    });
  });

  /* ------------------------------------------------------------
     AMOUNT SUMMARY
  ------------------------------------------------------------- */
  const amountValueEl = document.getElementById('amountValue');
  const amountSummaryEl = document.getElementById('amountSummary');
  const paymentMethodSection = document.getElementById('paymentMethodSection');

  function renderAmount() {
    if (couponWaived) {
      amountSummaryEl.classList.add('is-waived');
      amountValueEl.innerHTML = `<del>₦${CONFIG.PRICE_NGN.toLocaleString()}</del> ₦0 (Free seat)`;
      paymentMethodSection.hidden = true;
    } else {
      amountSummaryEl.classList.remove('is-waived');
      amountValueEl.textContent = `₦${CONFIG.PRICE_NGN.toLocaleString()}`;
      paymentMethodSection.hidden = false;
    }
  }
  renderAmount();

  /* ------------------------------------------------------------
     COUPON CODE
  ------------------------------------------------------------- */
  const couponInput = document.getElementById('couponCode');
  const couponStatus = document.getElementById('couponStatus');
  const applyCouponBtn = document.getElementById('applyCouponBtn');

  function setCouponStatus(text, type) {
    couponStatus.textContent = text;
    couponStatus.className = 'coupon-status' + (type ? ` is-${type}` : '');
  }

  applyCouponBtn.addEventListener('click', async () => {
    const code = couponInput.value.trim();
    if (!code) {
      setCouponStatus('Enter a code first.', 'error');
      return;
    }

    applyCouponBtn.disabled = true;
    const originalLabel = applyCouponBtn.textContent;
    applyCouponBtn.textContent = 'Checking...';
    setCouponStatus('Checking coupon…', 'loading');

    try {
      const res = await callBackend({ action: 'checkCoupon', code });
      if (res.valid) {
        couponWaived = true;
        appliedCouponCode = code;
        setCouponStatus(`🎉 Coupon applied! Seat ${res.slotNumber ? `#${res.slotNumber} ` : ''}of ${CONFIG.COUPON_FREE_SLOTS} free seats — your payment is waived.`, 'success');
        couponInput.disabled = true;
        applyCouponBtn.hidden = true;
      } else {
        couponWaived = false;
        setCouponStatus(res.message || 'That code is invalid or all free seats are taken.', 'error');
      }
    } catch (err) {
      setCouponStatus('Could not verify coupon right now. Please try again.', 'error');
    } finally {
      applyCouponBtn.disabled = false;
      applyCouponBtn.textContent = originalLabel;
      renderAmount();
    }
  });

  /* ------------------------------------------------------------
     PAYMENT METHOD TOGGLE (Paystack vs bank transfer)
  ------------------------------------------------------------- */
  const panelPaystack = document.getElementById('panelPaystack');
  const panelBankTransfer = document.getElementById('panelBankTransfer');

  form.querySelectorAll('input[name="paymentMethod"]').forEach(radio => {
    radio.addEventListener('change', () => {
      const isBank = radio.value === 'banktransfer' && radio.checked;
      if (radio.checked) {
        panelPaystack.classList.toggle('is-active', radio.value === 'paystack');
        panelBankTransfer.classList.toggle('is-active', radio.value === 'banktransfer');
      }
    });
  });

  /* ------------------------------------------------------------
     BANK TRANSFER — COPY ACCOUNT NUMBER
  ------------------------------------------------------------- */
  document.querySelectorAll('.bank-details__copy').forEach(el => {
    el.addEventListener('click', () => {
      const text = el.getAttribute('data-copy');
      navigator.clipboard?.writeText(text).then(() => {
        const original = el.textContent;
        el.textContent = 'Copied!';
        setTimeout(() => { el.textContent = original; }, 1500);
      });
    });
  });

  /* ------------------------------------------------------------
     BANK TRANSFER — SCREENSHOT UPLOAD
  ------------------------------------------------------------- */
  const dropzone = document.getElementById('uploadDropzone');
  const fileInput = document.getElementById('paymentScreenshot');
  const preview = document.getElementById('uploadPreview');
  const previewImg = document.getElementById('uploadPreviewImg');
  const previewName = document.getElementById('uploadPreviewName');
  const removeBtn = document.getElementById('uploadRemoveBtn');

  dropzone.addEventListener('click', () => fileInput.click());

  ['dragover', 'dragenter'].forEach(evt => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'dragend'].forEach(evt => {
    dropzone.addEventListener(evt, () => dropzone.classList.remove('is-dragover'));
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files[0]) {
      handleFile(fileInput.files[0]);
    }
  });

  function handleFile(file) {
    const errorEl = form.querySelector('[data-error-for="paymentScreenshot"]');

    if (!file.type.startsWith('image/')) {
      errorEl.textContent = 'Please upload an image file (JPG or PNG).';
      return;
    }
    if (file.size > CONFIG.MAX_UPLOAD_BYTES) {
      errorEl.textContent = 'That file is too large. Please upload something under 5MB.';
      return;
    }

    errorEl.textContent = '';
    screenshotName = file.name;

    const reader = new FileReader();
    reader.onload = (e) => {
      screenshotBase64 = e.target.result; // data:image/...;base64,....
      previewImg.src = screenshotBase64;
      previewName.textContent = screenshotName;
      preview.classList.add('is-visible');
      dropzone.classList.add('has-file');
      dropzone.classList.remove('is-invalid');
    };
    reader.readAsDataURL(file);
  }

  removeBtn.addEventListener('click', () => {
    screenshotBase64 = null;
    screenshotName = '';
    fileInput.value = '';
    preview.classList.remove('is-visible');
    dropzone.classList.remove('has-file');
  });

  /* ------------------------------------------------------------
     BACKEND HELPER
     Talks to the Google Apps Script web app. Apps Script's CORS
     handling is quirky with fetch + JSON, so we send a simple
     text/plain POST body (Apps Script parses it fine) to avoid
     a preflight request.
  ------------------------------------------------------------- */
  async function callBackend(payload) {
    if (!CONFIG.APPS_SCRIPT_URL || CONFIG.APPS_SCRIPT_URL.includes('PASTE_YOUR')) {
      throw new Error('Backend URL is not configured yet.');
    }
    const res = await fetch(CONFIG.APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Backend request failed.');
    return res.json();
  }

  function collectFormData() {
    const fd = new FormData(form);
    return {
      fullName: fd.get('fullName'),
      email: fd.get('email'),
      phone: fd.get('phone'),
      age: fd.get('age'),
      location: fd.get('location'),
      occupation: fd.get('occupation'),
      experience: fd.get('experience'),
      goal: fd.get('goal'),
      source: fd.get('source') || '',
      updates: form.querySelector('#updates').checked
    };
  }

  /* ------------------------------------------------------------
     PAYSTACK CHECKOUT
  ------------------------------------------------------------- */
  function payWithPaystack(baseData) {
    return new Promise((resolve, reject) => {
      if (!window.PaystackPop) {
        reject(new Error('Paystack failed to load. Check your internet connection and try again.'));
        return;
      }
      if (!CONFIG.PAYSTACK_PUBLIC_KEY || CONFIG.PAYSTACK_PUBLIC_KEY.includes('PASTE_YOUR')) {
        reject(new Error('Payment is not configured yet — Paystack public key missing.'));
        return;
      }

      const handler = PaystackPop.setup({
        key: CONFIG.PAYSTACK_PUBLIC_KEY,
        email: baseData.email,
        amount: CONFIG.PRICE_NGN * 100, // kobo
        currency: 'NGN',
        ref: `AIEM-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        metadata: {
          full_name: baseData.fullName,
          phone: baseData.phone
        },
        callback: (response) => resolve(response.reference),
        onClose: () => reject(new Error('cancelled'))
      });
      handler.openIframe();
    });
  }

  /* ------------------------------------------------------------
     SUBMISSION
  ------------------------------------------------------------- */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!validateStep('step3')) return;

    const originalText = submitBtn.innerHTML;
    submitBtn.disabled = true;

    try {
      const baseData = collectFormData();
      let paymentPayload = {};

      if (couponWaived) {
        paymentPayload = {
          paymentStatus: 'waived',
          couponCode: appliedCouponCode
        };
      } else {
        const method = form.querySelector('input[name="paymentMethod"]:checked').value;

        if (method === 'paystack') {
          submitBtn.textContent = 'Opening payment window...';
          const reference = await payWithPaystack(baseData);

          submitBtn.textContent = 'Verifying payment...';
          const verifyRes = await callBackend({ action: 'verifyPaystack', reference });
          if (!verifyRes.verified) {
            throw new Error('We could not verify your payment. If money left your account, message us on WhatsApp with your payment reference and we\'ll sort it out.');
          }
          paymentPayload = {
            paymentStatus: 'paid_paystack',
            paystackReference: reference
          };
        } else {
          paymentPayload = {
            paymentStatus: 'pending_bank_transfer',
            paymentScreenshot: screenshotBase64,
            paymentScreenshotName: screenshotName
          };
        }
      }

      submitBtn.textContent = 'Submitting registration...';
      const regRes = await callBackend({
        action: 'register',
        ...baseData,
        ...paymentPayload
      });

      if (!regRes.success) {
        throw new Error(regRes.message || 'Registration could not be saved. Please try again.');
      }

      showSuccess(baseData, paymentPayload.paymentStatus);

    } catch (err) {
      if (err.message === 'cancelled') {
        // User closed the Paystack popup — no error banner needed.
      } else {
        alert(err.message || 'Something went wrong. Please try again or reach us on WhatsApp.');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalText;
    }
  });

  /* ------------------------------------------------------------
     SUCCESS STATE + WHATSAPP CONFIRMATION LINK
  ------------------------------------------------------------- */
  function showSuccess(baseData, paymentStatus) {
    form.hidden = true;
    document.querySelector('.form-progress').hidden = true;
    successPanel.hidden = false;

    const msgEl = document.getElementById('registerSuccessMsg');
    const noteEl = document.getElementById('registerSuccessNote');

    let waMessage = `Hi! I just registered for the AI Engineering Masterclass.\nName: ${baseData.fullName}\nEmail: ${baseData.email}`;

    if (paymentStatus === 'waived') {
      msgEl.textContent = 'You\'re registered with a free seat! Tap below to confirm on WhatsApp and get added to the cohort group.';
      waMessage += `\nSeat type: FREE (coupon ${appliedCouponCode})`;
    } else if (paymentStatus === 'paid_paystack') {
      msgEl.textContent = 'Payment received and verified! Tap below to confirm on WhatsApp and get added to the cohort group.';
      waMessage += `\nPayment: Paid via Paystack (auto-verified)`;
    } else {
      msgEl.textContent = 'Registration received. We\'ve got your transfer screenshot — tap below to send us your proof on WhatsApp so we can confirm it faster.';
      waMessage += `\nPayment: Bank transfer submitted — screenshot attached in the form, please confirm and add me to the group.`;
      noteEl.hidden = false;
      noteEl.textContent = 'Note: bank transfers are verified manually, usually within a few hours. Sending your screenshot on WhatsApp speeds this up.';
    }

    const waLink = document.getElementById('whatsappLink');
    waLink.href = `https://wa.me/${CONFIG.WHATSAPP_NUMBER}?text=${encodeURIComponent(waMessage)}`;
  }

});
