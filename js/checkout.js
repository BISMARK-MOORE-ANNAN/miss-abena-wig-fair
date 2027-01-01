(function () {
  'use strict';
  const productId = new URLSearchParams(location.search).get('id');
  const summary = document.getElementById('checkout-summary');
  const availability = document.getElementById('checkout-availability');
  const form = document.getElementById('checkout-form');
  const status = document.getElementById('checkout-status');
  const submit = document.getElementById('checkout-submit');
  const manualInstructions = document.getElementById('manual-momo-instructions');
  const quantity = document.getElementById('order-quantity');
  const paymentMethods = Array.from(form.querySelectorAll('input[name="paymentMethod"]'));
  const paystackConsents = Array.from(form.querySelectorAll('[data-paystack-consent]'));
  const receiptConsents = [
    form.elements.emailConsent,
    form.elements.smsConsent
  ];
  let product = null;
  let deliveryDetails = 'Delivery fee is not included. Miss Abena will confirm the fee and estimated timing with you before arranging delivery.';

  function formatPrice(value) {
    return 'GH₵ ' + Number(value).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function renderSummary() {
    if (!product) return;
    const total = Number(product.price) * Number(quantity.value);
    summary.innerHTML = '<div><span class="eyebrow">SELECTED WIG</span><h2></h2></div>' +
      '<p class="checkout-price"></p><p class="checkout-delivery"></p>';
    summary.querySelector('h2').textContent = product.name;
    summary.querySelector('.checkout-price').textContent = quantity.value + ' × ' + formatPrice(product.price) + ' = ' + formatPrice(total);
    summary.querySelector('.checkout-delivery').textContent = deliveryDetails;
  }

  function selectedPaymentMethod() {
    const selected = paymentMethods.find(function (method) { return method.checked; });
    return selected ? selected.value : 'paystack';
  }

  function updatePaymentMethod() {
    const isPaystack = selectedPaymentMethod() === 'paystack';
    paystackConsents.forEach(function (label) { label.hidden = !isPaystack; });
    receiptConsents.forEach(function (checkbox) { checkbox.required = isPaystack; });
    submit.textContent = isPaystack ? 'Continue to secure payment' : 'Get Mobile Money instructions';
  }

  function showManualMomoInstructions(result) {
    manualInstructions.replaceChildren();
    const heading = document.createElement('h2');
    heading.textContent = 'Complete your Mobile Money payment';
    const amount = document.createElement('p');
    amount.textContent = 'Amount: ' + formatPrice(result.amount);
    const recipient = document.createElement('p');
    recipient.textContent = 'Send to ' + result.momoName + ' · ' + result.momoNumber;
    const reference = document.createElement('p');
    reference.textContent = 'Order reference: ' + result.reference;
    const note = document.createElement('p');
    note.textContent = 'Before approving the transfer, confirm the MoMo payee name is ' +
      result.momoName + '. Then message Miss Abena with your order reference so she can verify the transfer. ' +
      'Your order remains unconfirmed until the payment is checked. Never share your MoMo PIN or OTP.';
    const whatsapp = document.createElement('a');
    whatsapp.className = 'button button-dark';
    whatsapp.href = 'https://wa.me/' + encodeURIComponent(result.whatsappNumber) + '?text=' +
      encodeURIComponent('Hello, I am contacting you about manual Mobile Money order ' + result.reference + '.');
    whatsapp.target = '_blank';
    whatsapp.rel = 'noopener noreferrer';
    whatsapp.textContent = 'Message Miss Abena on WhatsApp';
    const shopLink = document.createElement('a');
    shopLink.className = 'button button-outline';
    shopLink.href = 'shop.html';
    shopLink.textContent = 'Return to the collection';
    manualInstructions.append(heading, amount, recipient, reference, note, whatsapp, shopLink);
    manualInstructions.hidden = false;
    form.hidden = true;
  }

  async function loadDeliveryDetails() {
    try {
      const response = await fetch('api/delivery-info');
      if (!response.ok) return;
      const result = await response.json();
      if (typeof result.details === 'string' && result.details.trim()) {
        deliveryDetails = result.details;
      }
    } catch (_) {
      // Keep the explicit quote message in static previews.
    }
  }

  async function loadProduct() {
    let apiAvailable = true;
    let products;
    try {
      const response = await fetch('api/products');
      if (!response.ok) throw new Error('Could not load the current wig catalogue.');
      products = await response.json();
    } catch (_) {
      products = window.WIG_PRODUCTS || [];
      apiAvailable = false;
    }
    product = products.find(function (item) { return item.id === productId; });
    if (!product) {
      summary.textContent = 'This wig is no longer available. Please choose another style.';
      availability.textContent = 'Online checkout is unavailable. Please contact Miss Abena for help.';
      return;
    }
    await loadDeliveryDetails();
    if (Number.isInteger(product.stockQuantity) && product.stockQuantity > 0) {
      Array.from(quantity.options).forEach(function (option) {
        option.disabled = Number(option.value) > product.stockQuantity;
      });
    }
    renderSummary();
    if (product.available === false || product.stockQuantity === 0) {
      availability.textContent = 'This wig is sold out. Please contact Miss Abena to ask about restocking.';
      return;
    }
    if (!apiAvailable) {
      availability.textContent = 'Online checkout is unavailable in this preview. Please enquire with Miss Abena.';
      return;
    }
    try {
      const statusResponse = await fetch('api/status');
      if (!statusResponse.ok) throw new Error('Secure checkout is temporarily unavailable.');
      const serverStatus = await statusResponse.json();
      if (!serverStatus.paymentsEnabled && !serverStatus.manualMomoEnabled) {
        availability.textContent = 'Online checkout is not yet available. Please enquire with Miss Abena while payment services are being set up.';
        return;
      }
      if (!serverStatus.paymentsEnabled) {
        const paystackMethod = paymentMethods.find(function (method) { return method.value === 'paystack'; });
        if (paystackMethod) {
          paystackMethod.disabled = true;
          paymentMethods.find(function (method) { return method.value === 'manual_momo'; }).checked = true;
        }
      }
      updatePaymentMethod();
      availability.hidden = true;
      form.hidden = false;
    } catch (error) {
      availability.textContent = error.message;
    }
  }

  paymentMethods.forEach(function (method) {
    method.addEventListener('change', updatePaymentMethod);
  });
  quantity.addEventListener('change', renderSummary);
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!product || !form.reportValidity()) return;
    submit.disabled = true;
    const paymentMethod = selectedPaymentMethod();
    const isPaystack = paymentMethod === 'paystack';
    status.textContent = isPaystack ? 'Preparing secure payment…' : 'Creating your Mobile Money order…';
    const values = new FormData(form);
    try {
      const response = await fetch(isPaystack ? 'api/orders' : 'api/orders/momo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          paymentMethod: paymentMethod,
          quantity: Number(values.get('quantity')),
          customer: {
            name: String(values.get('name')).trim(),
            email: String(values.get('email')).trim(),
            phone: String(values.get('phone')).trim(),
            address: String(values.get('address')).trim(),
            emailConsent: values.has('emailConsent'),
            smsConsent: values.has('smsConsent'),
            whatsappOptIn: values.has('whatsappOptIn')
          }
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not start payment.');
      if (isPaystack) {
        location.assign(result.authorizationUrl);
      } else {
        showManualMomoInstructions(result);
      }
    } catch (error) {
      status.textContent = error.message;
      submit.disabled = false;
    }
  });

  loadProduct();
})();
