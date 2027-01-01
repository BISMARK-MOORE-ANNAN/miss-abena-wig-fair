(function () {
  'use strict';
  const keyName = 'missAbenaAdminKey';
  let key = sessionStorage.getItem(keyName) || '';
  const loginPanel = document.getElementById('login-panel');
  const workspace = document.getElementById('admin-workspace');
  const loginStatus = document.getElementById('login-status');
  const productStatus = document.getElementById('product-status');
  const productList = document.getElementById('product-list');
  const stockSummary = document.getElementById('stock-summary');
  const orderList = document.getElementById('order-list');
  const ordersStatus = document.getElementById('orders-status');
  const restockRequestList = document.getElementById('restock-request-list');
  const restockStatus = document.getElementById('restock-status');
  const deliveryDetails = document.getElementById('delivery-details');
  const deliverySettingsStatus = document.getElementById('delivery-settings-status');
  const saveDeliverySettings = document.getElementById('save-delivery-settings');
  const returnsPolicy = document.getElementById('returns-policy');
  const returnsPolicyStatus = document.getElementById('returns-policy-status');
  const saveReturnsPolicy = document.getElementById('save-returns-policy');
  const reviewList = document.getElementById('review-list');
  const reviewsStatus = document.getElementById('reviews-status');
  const whatsappConnectionStatus = document.getElementById('whatsapp-connection-status');
  const whatsappSettingsStatus = document.getElementById('whatsapp-settings-status');
  const whatsappMessage = document.getElementById('whatsapp-away-message');
  const saveWhatsAppSettings = document.getElementById('save-whatsapp-settings');

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function asJpeg(file) {
    return new Promise(function (resolve, reject) {
      const source = URL.createObjectURL(file);
      const image = new Image();
      image.onload = function () {
        const scale = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(function (blob) {
          URL.revokeObjectURL(source);
          if (!blob) {
            reject(new Error('Could not prepare this photo. Try saving it as JPG and upload again.'));
            return;
          }
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.88);
      };
      image.onerror = function () {
        URL.revokeObjectURL(source);
        reject(new Error('This photo format could not be opened. Save it as JPG, PNG or WebP and try again.'));
      };
      image.src = source;
    });
  }

  async function preparePhotos(formData) {
    const prepared = new FormData();
    for (const entry of formData.entries()) {
      const name = entry[0];
      const value = entry[1];
      if (!(value instanceof File)) {
        prepared.append(name, value);
        continue;
      }
      if (!value.name || !value.size) continue;
      const type = value.type.toLowerCase();
      const supported = ['image/jpeg', 'image/png', 'image/webp'].includes(type);
      prepared.append(name, supported && value.size <= 4 * 1024 * 1024 ? value : await asJpeg(value));
    }
    return prepared;
  }

  async function api(url, options) {
    const request = Object.assign({}, options || {});
    request.headers = Object.assign({}, request.headers || {});
    if (key) request.headers['X-Admin-Key'] = key;
    const response = await fetch(url, request);
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  function showWorkspace(account) {
    loginPanel.hidden = true;
    workspace.hidden = false;
    document.getElementById('admin-account').textContent =
      account && account.account === 'second' ? 'Signed in with the second admin account' : 'Signed in with the primary admin account';
    loadProducts();
    loadOrders();
    loadRestockRequests();
    loadDeliverySettings();
    loadReturnsPolicy();
    loadReviews();
    loadWhatsAppSettings();
  }

  async function loadWhatsAppSettings() {
    try {
      const settings = await api('api/admin/whatsapp-settings');
      whatsappMessage.value = settings.message;
      whatsappConnectionStatus.textContent = settings.configured
        ? 'Server credentials are present. Confirm that Meta has verified this webhook and subscribed to WhatsApp messages.'
        : 'Not connected yet: WhatsApp Cloud credentials and a public HTTPS site URL are required before replies can be delivered.';
      if (settings.webhookUrl) whatsappConnectionStatus.textContent += ' Webhook URL: ' + settings.webhookUrl;
    } catch (error) {
      whatsappConnectionStatus.textContent = error.message;
    }
  }

  async function loadDeliverySettings() {
    try {
      const settings = await api('api/admin/delivery-info');
      deliveryDetails.value = settings.details;
    } catch (error) {
      deliverySettingsStatus.textContent = error.message;
    }
  }

  async function loadReturnsPolicy() {
    try {
      const settings = await api('api/admin/returns-policy');
      returnsPolicy.value = settings.policy;
    } catch (error) {
      returnsPolicyStatus.textContent = error.message;
    }
  }

  function displayDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
  }

  function readableStatus(value) {
    return String(value || '').replace(/_/g, ' ');
  }

  async function loadOrders() {
    try {
      const orders = await api('api/admin/orders');
      orderList.innerHTML = orders.length ? orders.map(function (order) {
        const notifications = order.notifications || {};
        const errors = order.notificationErrors || {};
        const notificationRows = Object.keys(notifications).map(function (channel) {
          return '<li><strong>' + escapeHTML(readableStatus(channel)) + ':</strong> ' +
            escapeHTML(readableStatus(notifications[channel])) +
            (errors[channel] ? ' — ' + escapeHTML(errors[channel]) : '') + '</li>';
        }).join('');
        const paid = order.status === 'paid';
        const manualMomo = order.paymentMethod === 'manual_momo';
        const manualMomoPending = manualMomo && order.status === 'awaiting_momo_payment';
        const fulfillmentStatus = order.fulfillmentStatus || 'preparing';
        return '<article class="admin-order">' +
          '<div class="admin-order-heading"><div><h3>' + escapeHTML(order.productName) + ' × ' + Number(order.quantity) + '</h3>' +
          '<p>Order ' + escapeHTML(order.reference) + '</p></div><strong>GH₵ ' +
          Number(order.amount).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong></div>' +
          '<p><strong>Payment:</strong> ' + escapeHTML(manualMomo ? 'Manual MoMo · ' + readableStatus(order.status) : 'Paystack · ' + readableStatus(order.status)) +
          (paid && order.paidAt ? ' · Paid ' + escapeHTML(displayDate(order.paidAt)) : '') +
          (order.createdAt ? ' · Placed ' + escapeHTML(displayDate(order.createdAt)) : '') + '</p>' +
          '<div class="admin-order-customer"><p><strong>' + escapeHTML(order.customer.name) + '</strong><br>' +
          escapeHTML(order.customer.phone) + ' · ' + escapeHTML(order.customer.email) + '</p><p>' +
          escapeHTML(order.customer.address) + '</p></div>' +
          (manualMomoPending
            ? '<p class="sample-note">Check the Mobile Money account for the exact amount before confirming this payment.</p>' +
              '<button class="button button-dark" type="button" data-confirm-momo="' + escapeHTML(order.reference) + '">Confirm MoMo payment received</button>'
            : paid
            ? '<form class="admin-order-status" data-order-status="' + escapeHTML(order.reference) + '">' +
              '<label>Delivery progress<select name="fulfillmentStatus">' +
              '<option value="preparing"' + (fulfillmentStatus === 'preparing' ? ' selected' : '') + '>Preparing</option>' +
              '<option value="ready_for_delivery"' + (fulfillmentStatus === 'ready_for_delivery' ? ' selected' : '') + '>Ready for delivery</option>' +
              '<option value="dispatched"' + (fulfillmentStatus === 'dispatched' ? ' selected' : '') + '>Dispatched</option>' +
              '<option value="delivered"' + (fulfillmentStatus === 'delivered' ? ' selected' : '') + '>Delivered</option>' +
              '</select></label><button class="button button-outline" type="submit">Save progress</button></form>'
            : '<p class="sample-note">Delivery progress can be updated after payment is confirmed.</p>') +
          (notificationRows ? '<details class="admin-order-notifications"><summary>Receipt notifications</summary><ul>' + notificationRows + '</ul></details>' : '') +
          (paid && !manualMomo ? '<button class="button button-outline admin-retry-notifications" type="button" data-retry-notifications="' + escapeHTML(order.reference) + '">Retry failed receipts</button>' : '') +
          '</article>';
      }).join('') : '<p>No orders yet.</p>';
      ordersStatus.textContent = '';
    } catch (error) {
      ordersStatus.textContent = error.message;
    }
  }

  async function loadRestockRequests() {
    try {
      const requests = await api('api/admin/restock-requests');
      restockRequestList.innerHTML = requests.length ? requests.map(function (request) {
        const message = 'Hello, ' + request.productName + ' is available again at Miss Abena Wig Fair. Please contact us if you would still like to order.';
        const whatsappUrl = 'https://wa.me/' + encodeURIComponent(request.phone) + '?text=' + encodeURIComponent(message);
        const availableMessage = request.available ? 'This wig is marked available.' : 'This wig is still marked sold out.';
        const contactLink = request.status === 'pending'
          ? '<a class="button button-outline" href="' + escapeHTML(whatsappUrl) + '" target="_blank" rel="noopener noreferrer">Open WhatsApp</a>' +
            '<button class="button button-dark" type="button" data-restock-update="contacted" data-restock-id="' + escapeHTML(request.id) + '">Mark contacted</button>'
          : '';
        return '<article class="admin-restock-request"><div><h3>' + escapeHTML(request.productName) + '</h3>' +
          '<p>' + escapeHTML(request.phone) + ' · ' + escapeHTML(readableStatus(request.status)) +
          (request.createdAt ? ' · ' + escapeHTML(displayDate(request.createdAt)) : '') + '</p>' +
          '<p>' + escapeHTML(availableMessage) + '</p></div><div class="admin-restock-actions">' + contactLink +
          '<button class="button button-delete" type="button" data-restock-delete data-restock-id="' + escapeHTML(request.id) + '">Delete request</button></div></article>';
      }).join('') : '<p>No restock requests yet.</p>';
      restockStatus.textContent = '';
    } catch (error) {
      restockStatus.textContent = error.message;
    }
  }

  async function loadReviews() {
    try {
      const reviews = await api('api/admin/reviews');
      reviewList.innerHTML = reviews.length ? reviews.map(function (review) {
        const verified = review.verifiedPurchase
          ? 'Payment verified'
          : 'Buyer attested; purchase not automatically verified';
        const orderReference = review.orderReference
          ? '<p><strong>Order reference supplied:</strong> ' + escapeHTML(review.orderReference) + '</p>'
          : '';
        const actions = review.moderationStatus === 'pending'
          ? '<button class="button button-dark" type="button" data-review-action="approved" data-review-id="' + escapeHTML(review.id) + '">Approve</button>' +
            '<button class="button button-delete" type="button" data-review-action="rejected" data-review-id="' + escapeHTML(review.id) + '">Reject</button>'
          : review.moderationStatus === 'approved'
            ? '<button class="button button-outline" type="button" data-review-action="rejected" data-review-id="' + escapeHTML(review.id) + '">Hide review</button>'
            : '<button class="button button-outline" type="button" data-review-action="approved" data-review-id="' + escapeHTML(review.id) + '">Approve</button>';
        return '<article class="admin-review"><div class="admin-review-heading"><div><h3>' + escapeHTML(review.name) +
          ' · ' + escapeHTML(review.productName) + '</h3><p>' + escapeHTML(displayDate(review.createdAt)) +
          ' · ' + escapeHTML(readableStatus(review.moderationStatus)) + ' · ' + verified + '</p></div>' +
          '<strong aria-label="' + Number(review.rating) + ' out of 5 stars">' + '★'.repeat(Number(review.rating)) + '</strong></div>' +
          '<p>' + escapeHTML(review.comment) + '</p>' + orderReference +
          '<div class="admin-review-actions">' + actions + '</div></article>';
      }).join('') : '<p>No customer reviews yet.</p>';
      reviewsStatus.textContent = '';
    } catch (error) {
      reviewsStatus.textContent = error.message;
    }
  }

  async function loadProducts() {
    try {
      const products = await fetch('api/products').then(function (response) { return response.json(); });
      const trackedProducts = products.filter(function (product) { return Number.isInteger(product.stockQuantity); });
      const lowStockProducts = trackedProducts.filter(function (product) {
        const threshold = Number.isInteger(product.lowStockThreshold) ? product.lowStockThreshold : 2;
        return product.stockQuantity <= threshold;
      });
      stockSummary.textContent = trackedProducts.length
        ? lowStockProducts.length
          ? 'Low-stock warning: ' + lowStockProducts.map(function (product) {
            return product.name + ' (' + product.stockQuantity + ' left)';
          }).join(', ')
          : 'No wigs are at or below their low-stock threshold.'
        : 'Stock counts are untracked. Enter confirmed quantities to enable low-stock warnings.';
      productList.innerHTML = products.length ? products.map(function (product) {
        const stockTracked = Number.isInteger(product.stockQuantity);
        const lowStockThreshold = Number.isInteger(product.lowStockThreshold) ? product.lowStockThreshold : 2;
        const lowStock = stockTracked && product.stockQuantity > 0 && product.stockQuantity <= lowStockThreshold;
        const available = product.available !== false && product.stockQuantity !== 0;
        const stockMessage = stockTracked
          ? product.stockQuantity === 0
            ? 'Out of stock'
            : lowStock
              ? 'Low stock: ' + product.stockQuantity + ' left'
              : product.stockQuantity + ' in stock'
          : 'Stock untracked. Enter a confirmed count to enable low-stock warnings.';
        const details = product.details || {};
        const images = Array.isArray(product.images) ? product.images : [
          { src: product.image, label: 'Front view', alt: product.alt || product.name }
        ];
        return '<article class="admin-product">' +
          '<div class="admin-product-views">' + images.map(function (image, index) {
            return '<div class="admin-view"><img src="' + escapeHTML(image.src) + '" alt="' + escapeHTML(image.alt || product.name) + '">' +
              '<p>' + escapeHTML(image.label || ('View ' + (index + 1))) + '</p>' +
              '<label class="replace-image">Replace<input type="file" accept="image/*" data-replace-image="' + escapeHTML(product.id) + '" data-index="' + index + '"></label>' +
              '<button class="button button-delete" type="button" data-remove-image="' + escapeHTML(product.id) + '" data-index="' + index + '">Remove photo</button></div>';
          }).join('') + '</div>' +
          '<div class="admin-product-info"><h3>' + escapeHTML(product.name) + '</h3><p>' + escapeHTML(product.type || product.category) + ' · GH₵ ' + Number(product.price).toLocaleString('en-GH') + '</p>' +
          '<label class="admin-availability">Availability<select data-availability="' + escapeHTML(product.id) + '" data-saved-value="' + String(available) + '" aria-label="Availability for ' + escapeHTML(product.name) + '">' +
          '<option value="true"' + (available ? ' selected' : '') + '>Available</option>' +
          '<option value="false"' + (available ? '' : ' selected') + '>Sold out</option></select></label>' +
          '<p class="admin-stock-status' + (lowStock || (stockTracked && product.stockQuantity === 0) ? ' is-low-stock' : '') + '">' + escapeHTML(stockMessage) + '</p>' +
          '<form class="admin-product-details" data-product-details="' + escapeHTML(product.id) + '">' +
          '<label>Price (GH₵)<input name="price" type="number" min="0" step="0.01" value="' + escapeHTML(product.price) + '" required></label>' +
          '<label>Stock count<input name="stockQuantity" type="number" min="0" max="100000" step="1" value="' + (stockTracked ? String(product.stockQuantity) : '') + '" placeholder="Untracked"></label>' +
          '<label>Low-stock warning at or below<input name="lowStockThreshold" type="number" min="0" max="100000" step="1" value="' + String(lowStockThreshold) + '"></label>' +
          '<label>Length<input name="length" maxlength="100" value="' + escapeHTML(details.length || '') + '" placeholder="For example, 18 inches"></label>' +
          '<label>Lace type<input name="laceType" maxlength="100" value="' + escapeHTML(details.laceType || '') + '" placeholder="For example, 13x4 frontal"></label>' +
          '<label>Color<input name="color" maxlength="100" value="' + escapeHTML(details.color || '') + '" placeholder="For example, natural black"></label>' +
          '<label>Hair type<input name="hairType" maxlength="100" value="' + escapeHTML(details.hairType || '') + '" placeholder="For example, human hair"></label>' +
          '<button class="button button-outline" type="submit">Save details and stock</button></form>' +
          '<form class="admin-add-views" data-add-images="' + escapeHTML(product.id) + '">' +
          '<label>Side view<input type="file" name="sidePhoto" accept="image/*"></label>' +
          '<label>Back view<input type="file" name="backPhoto" accept="image/*"></label>' +
          '<label>Other angles<input type="file" name="otherPhotos" accept="image/*" multiple></label>' +
          '<button class="button button-outline" type="submit">Add selected photos</button></form>' +
          '<button class="button button-delete" type="button" data-delete="' + escapeHTML(product.id) + '">Delete wig</button></div></article>';
      }).join('') : '<p>No wigs have been added yet.</p>';
    } catch (error) {
      productStatus.textContent = error.message;
    }
  }

  document.getElementById('login-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    key = document.getElementById('admin-password').value;
    loginStatus.textContent = 'Signing in...';
    try {
      const account = await api('api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key }) });
      sessionStorage.setItem(keyName, key);
      showWorkspace(account);
    } catch (error) {
      key = '';
      loginStatus.textContent = error.message;
    }
  });

  document.getElementById('logout-button').addEventListener('click', function () {
    sessionStorage.removeItem(keyName);
    key = '';
    workspace.hidden = true;
    loginPanel.hidden = false;
  });

  document.getElementById('refresh-orders').addEventListener('click', loadOrders);
  document.getElementById('refresh-restock-requests').addEventListener('click', loadRestockRequests);
  restockRequestList.addEventListener('click', async function (event) {
    const button = event.target.closest('[data-restock-id]');
    if (!button) return;
    const requestId = button.dataset.restockId;
    if (button.hasAttribute('data-restock-delete') && !window.confirm('Delete this customer’s restock request and phone number?')) return;
    button.disabled = true;
    restockStatus.textContent = button.hasAttribute('data-restock-delete') ? 'Deleting request...' : 'Updating request...';
    try {
      if (button.hasAttribute('data-restock-delete')) {
        await api('api/admin/restock-requests/' + encodeURIComponent(requestId), { method: 'DELETE' });
      } else {
        await api('api/admin/restock-requests/' + encodeURIComponent(requestId), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: button.dataset.restockUpdate })
        });
      }
      await loadRestockRequests();
      restockStatus.textContent = button.hasAttribute('data-restock-delete') ? 'Request deleted.' : 'Request marked contacted.';
    } catch (error) {
      restockStatus.textContent = error.message;
    }
  });

  orderList.addEventListener('submit', async function (event) {
    const form = event.target.closest('[data-order-status]');
    if (!form) return;
    event.preventDefault();
    const values = new FormData(form);
    ordersStatus.textContent = 'Saving delivery progress...';
    try {
      await api('api/admin/orders/' + encodeURIComponent(form.dataset.orderStatus), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fulfillmentStatus: values.get('fulfillmentStatus') })
      });
      await loadOrders();
      ordersStatus.textContent = 'Order delivery progress updated.';
    } catch (error) {
      ordersStatus.textContent = error.message;
    }
  });

  orderList.addEventListener('click', async function (event) {
    const confirmMomoButton = event.target.closest('[data-confirm-momo]');
    if (confirmMomoButton) {
      if (!window.confirm('Only confirm after checking that the Mobile Money transfer was received.')) return;
      confirmMomoButton.disabled = true;
      ordersStatus.textContent = 'Confirming Mobile Money payment...';
      try {
        await api('api/admin/orders/' + encodeURIComponent(confirmMomoButton.dataset.confirmMomo), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmMomoPayment: true })
        });
        await loadOrders();
        ordersStatus.textContent = 'Mobile Money payment confirmed.';
      } catch (error) {
        ordersStatus.textContent = error.message;
        confirmMomoButton.disabled = false;
      }
      return;
    }
    const button = event.target.closest('[data-retry-notifications]');
    if (!button) return;
    button.disabled = true;
    ordersStatus.textContent = 'Retrying order receipts...';
    try {
      await api('api/orders/' + encodeURIComponent(button.dataset.retryNotifications) + '/retry-notifications', {
        method: 'POST'
      });
      await loadOrders();
      ordersStatus.textContent = 'Receipt notification retry completed. Check the channel statuses below.';
    } catch (error) {
      ordersStatus.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('refresh-reviews').addEventListener('click', loadReviews);
  reviewList.addEventListener('click', async function (event) {
    const button = event.target.closest('[data-review-action]');
    if (!button) return;
    button.disabled = true;
    reviewsStatus.textContent = 'Saving review decision...';
    try {
      await api('api/admin/reviews/' + encodeURIComponent(button.dataset.reviewId), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moderationStatus: button.dataset.reviewAction })
      });
      await loadReviews();
      reviewsStatus.textContent = 'Review moderation saved.';
    } catch (error) {
      reviewsStatus.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('product-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    productStatus.textContent = 'Preparing photos...';
    try {
      await api('api/products', { method: 'POST', body: await preparePhotos(data) });
      form.reset();
      productStatus.textContent = 'Wig uploaded successfully.';
      await loadProducts();
    } catch (error) {
      productStatus.textContent = error.message;
    }
  });

  document.getElementById('whatsapp-settings-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    saveWhatsAppSettings.disabled = true;
    whatsappSettingsStatus.textContent = 'Saving automatic reply…';
    try {
      const settings = await api('api/admin/whatsapp-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: whatsappMessage.value.trim() })
      });
      whatsappMessage.value = settings.message;
      whatsappSettingsStatus.textContent = 'Automatic reply saved. It will be used when the WhatsApp webhook receives a new customer message.';
      whatsappConnectionStatus.textContent = settings.configured
        ? 'Server credentials are present. Confirm that Meta has verified this webhook and subscribed to WhatsApp messages.'
        : 'Saved, but replies cannot be delivered until WhatsApp Cloud credentials and a public HTTPS site URL are configured.';
    } catch (error) {
      whatsappSettingsStatus.textContent = error.message;
    } finally {
      saveWhatsAppSettings.disabled = false;
    }
  });

  document.getElementById('delivery-settings-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    saveDeliverySettings.disabled = true;
    deliverySettingsStatus.textContent = 'Saving delivery information...';
    try {
      const settings = await api('api/admin/delivery-info', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ details: deliveryDetails.value.trim() })
      });
      deliveryDetails.value = settings.details;
      deliverySettingsStatus.textContent = 'Delivery information saved and shown at checkout.';
    } catch (error) {
      deliverySettingsStatus.textContent = error.message;
    } finally {
      saveDeliverySettings.disabled = false;
    }
  });

  document.getElementById('returns-policy-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    saveReturnsPolicy.disabled = true;
    returnsPolicyStatus.textContent = 'Saving returns information...';
    try {
      const settings = await api('api/admin/returns-policy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ policy: returnsPolicy.value.trim() })
      });
      returnsPolicy.value = settings.policy;
      returnsPolicyStatus.textContent = 'Returns information saved and shown on the customer policy page.';
    } catch (error) {
      returnsPolicyStatus.textContent = error.message;
    } finally {
      saveReturnsPolicy.disabled = false;
    }
  });

  productList.addEventListener('change', async function (event) {
    const availability = event.target.closest('[data-availability]');
    if (availability) {
      const previous = availability.dataset.savedValue;
      availability.disabled = true;
      productStatus.textContent = 'Updating availability...';
      try {
        const product = await api('api/products/' + encodeURIComponent(availability.dataset.availability), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ available: availability.value === 'true' })
        });
        const effectiveAvailability = product.available !== false && product.stockQuantity !== 0;
        availability.value = String(effectiveAvailability);
        availability.dataset.savedValue = String(effectiveAvailability);
        productStatus.textContent = effectiveAvailability ? 'Wig marked available.' : 'Wig marked sold out.';
        await loadRestockRequests();
      } catch (error) {
        availability.value = previous;
        productStatus.textContent = error.message;
      } finally {
        availability.disabled = false;
      }
      return;
    }
    const input = event.target.closest('[data-replace-image]');
    if (!input || !input.files.length) return;
    const data = new FormData();
    data.append('photo', input.files[0]);
    productStatus.textContent = 'Preparing photo...';
    try {
      await api('api/products/' + encodeURIComponent(input.dataset.replaceImage) + '/images/' + input.dataset.index, { method: 'PUT', body: await preparePhotos(data) });
      productStatus.textContent = 'Photo replaced successfully.';
      await loadProducts();
    } catch (error) {
      productStatus.textContent = error.message;
    }
  });

  productList.addEventListener('submit', async function (event) {
    const detailsForm = event.target.closest('[data-product-details]');
    if (detailsForm) {
      event.preventDefault();
      const values = new FormData(detailsForm);
      const rawPrice = String(values.get('price')).trim();
      const details = {
        length: String(values.get('length')).trim(),
        laceType: String(values.get('laceType')).trim(),
        color: String(values.get('color')).trim(),
        hairType: String(values.get('hairType')).trim()
      };
      const rawStockQuantity = String(values.get('stockQuantity')).trim();
      const rawLowStockThreshold = String(values.get('lowStockThreshold')).trim();
      productStatus.textContent = 'Saving wig price, details and stock...';
      try {
        await api('api/products/' + encodeURIComponent(detailsForm.dataset.productDetails), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            price: Number(rawPrice),
            details: details,
            stockQuantity: rawStockQuantity === '' ? null : Number(rawStockQuantity),
            lowStockThreshold: Number(rawLowStockThreshold)
          })
        });
        productStatus.textContent = 'Wig price, details and stock saved.';
        await loadProducts();
        await loadRestockRequests();
      } catch (error) {
        productStatus.textContent = error.message;
      }
      return;
    }
    const form = event.target.closest('[data-add-images]');
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    productStatus.textContent = 'Preparing photos...';
    try {
      await api('api/products/' + encodeURIComponent(form.dataset.addImages) + '/images', { method: 'POST', body: await preparePhotos(data) });
      productStatus.textContent = 'Photos added successfully.';
      await loadProducts();
    } catch (error) {
      productStatus.textContent = error.message;
    }
  });

  productList.addEventListener('click', async function (event) {
    const removeButton = event.target.closest('[data-remove-image]');
    if (removeButton) {
      if (!window.confirm('Remove this photo from the wig listing?')) return;
      try {
        await api('api/products/' + encodeURIComponent(removeButton.dataset.removeImage) + '/images/' + removeButton.dataset.index, { method: 'DELETE' });
        productStatus.textContent = 'Photo removed.';
        await loadProducts();
      } catch (error) {
        productStatus.textContent = error.message;
      }
      return;
    }
    const button = event.target.closest('[data-delete]');
    if (!button) return;
    if (!window.confirm('Delete this wig and its image?')) return;
    try {
      await api('api/products/' + encodeURIComponent(button.dataset.delete), { method: 'DELETE' });
      productStatus.textContent = 'Wig deleted.';
      await loadProducts();
    } catch (error) {
      productStatus.textContent = error.message;
    }
  });

  if (key) {
    api('api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key }) })
      .then(showWorkspace)
      .catch(function () {
        sessionStorage.removeItem(keyName);
        key = '';
      });
  }
})();
