(function () {
  'use strict';
  const productId = new URLSearchParams(location.search).get('id');
  const summary = document.getElementById('checkout-summary');
  const availability = document.getElementById('checkout-availability');
  const form = document.getElementById('checkout-form');
  const status = document.getElementById('checkout-status');
  const submit = document.getElementById('checkout-submit');
  const quantity = document.getElementById('order-quantity');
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
      if (!serverStatus.paymentsEnabled) {
        availability.textContent = 'Online checkout is not yet available. Please enquire with Miss Abena while payment services are being set up.';
        return;
      }
      availability.hidden = true;
      form.hidden = false;
    } catch (error) {
      availability.textContent = error.message;
    }
  }

  quantity.addEventListener('change', renderSummary);
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!product || !form.reportValidity()) return;
    submit.disabled = true;
    status.textContent = 'Preparing secure payment…';
    const values = new FormData(form);
    try {
      const response = await fetch('api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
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
      location.assign(result.authorizationUrl);
    } catch (error) {
      status.textContent = error.message;
      submit.disabled = false;
    }
  });

  loadProduct();
})();
