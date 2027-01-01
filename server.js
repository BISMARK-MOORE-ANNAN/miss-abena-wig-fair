/* Local/Node preview server with a persistent catalogue and image uploads. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');

const root = __dirname;
const dataDir = path.join(root, 'data');
const dataFile = path.join(dataDir, 'products.json');
const ordersFile = path.join(dataDir, 'orders.json');
const reviewsFile = path.join(dataDir, 'reviews.json');
const restockRequestsFile = path.join(dataDir, 'restock-requests.json');
const awayRepliesFile = path.join(dataDir, 'whatsapp-away-replies.json');
const whatsappSettingsFile = path.join(dataDir, 'whatsapp-settings.json');
const deliverySettingsFile = path.join(dataDir, 'delivery-settings.json');
const returnsPolicyFile = path.join(dataDir, 'returns-policy.json');
const uploadDir = path.join(root, 'images', 'uploads');
const PORT = process.env.PORT || 3000;
const adminPassword = process.env.ADMIN_PASSWORD || '';
const secondAdminPassword = process.env.SECOND_ADMIN_PASSWORD || '';
const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY || '';
const publicBaseUrl = (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');
const momoPaymentNumber = '0256416073';
const momoPaymentName = 'Nurudeen Salamana';
const sellerWhatsAppNumber = '233256416073';
const paymentChecks = new Map();
const awayReplyChecks = new Map();
const app = express();
app.disable('x-powered-by');

function ensureDirectory(directory) {
  try {
    fs.mkdirSync(directory, { recursive: true });
  } catch (error) {
    if (error.code !== 'EEXIST' || !fs.statSync(directory).isDirectory()) throw error;
  }
}

ensureDirectory(dataDir);
ensureDirectory(uploadDir);

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (_) { return fallback; }
}

function writeJson(file, value) {
  ensureDirectory(path.dirname(file));
  const temporary = file + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(temporary, file);
}

function readProducts() {
  return readJson(dataFile, []);
}

function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function adminAccount(key) {
  if (adminPassword && key === adminPassword) return 'primary';
  if (secondAdminPassword && key === secondAdminPassword) return 'second';
  return null;
}

function isAdmin(req) {
  return Boolean(adminAccount(req.headers['x-admin-key']));
}

function readBody(req, maxBytes = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) { reject(new Error('Request is too large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipart(body, contentType) {
  const match = /^multipart\/form-data;\s*boundary=(.+)$/i.exec(contentType || '');
  if (!match) throw new Error('Invalid multipart request');
  const boundaryText = '--' + match[1].replace(/^"|"$/g, '');
  const boundary = Buffer.from(boundaryText);
  const fields = {};
  const files = [];
  let position = body.indexOf(boundary);
  while (position !== -1) {
    position += boundary.length;
    if (body[position] === 45 && body[position + 1] === 45) break;
    if (body[position] === 13 && body[position + 1] === 10) position += 2;
    const nextBoundary = body.indexOf(boundary, position);
    if (nextBoundary === -1) break;
    let part = body.slice(position, nextBoundary);
    if (part.length >= 2 && part[part.length - 2] === 13 && part[part.length - 1] === 10) part = part.slice(0, -2);
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd === -1) { position = nextBoundary; continue; }
    const headers = part.slice(0, headerEnd).toString('utf8');
    const content = part.slice(headerEnd + 4);
    const nameMatch = /name="([^"]+)"/i.exec(headers);
    if (!nameMatch) { position = nextBoundary; continue; }
    const name = nameMatch[1];
    const filenameMatch = /filename="([^"]*)"/i.exec(headers);
    if (filenameMatch) {
      if (filenameMatch[1]) {
        const mimeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(headers);
        files.push({
          fieldName: name,
          filename: filenameMatch[1],
          mime: mimeMatch ? mimeMatch[1].trim() : 'application/octet-stream',
          data: content
        });
      }
    } else {
      fields[name] = content.toString('utf8');
    }
    position = nextBoundary;
  }
  return { fields, files, file: files[0] || null };
}

function safeId(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

function saveUploadedFile(file) {
  const allowed = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
  if (!allowed[file.mime]) throw new Error('Please upload a JPG, PNG or WebP image');
  if (!file.data.length) throw new Error('The selected image is empty');
  const stamp = Date.now();
  const random = Math.random().toString(36).slice(2, 8);
  const filename = stamp + '-' + random + allowed[file.mime];
  ensureDirectory(uploadDir);
  fs.writeFileSync(path.join(uploadDir, filename), file.data);
  return 'images/uploads/' + filename;
}

function getProductImages(product) {
  if (Array.isArray(product.images)) {
    return product.images.filter(image => image && image.src);
  }
  return product.image ? [{ src: product.image, label: 'Front view', alt: product.alt || product.name }] : [];
}

function imageLabel(fieldName, index) {
  if (fieldName === 'frontPhoto') return 'Front view';
  if (fieldName === 'sidePhoto') return 'Side view';
  if (fieldName === 'backPhoto') return 'Back view';
  return index === 0 ? 'Front view' : 'Additional view';
}

function removeUploadedImage(src) {
  if (!src || !src.startsWith('images/uploads/')) return;
  const file = path.resolve(uploadDir, src.slice('images/uploads/'.length));
  if (file.startsWith(uploadDir + path.sep) && fs.existsSync(file)) fs.unlinkSync(file);
}

function validateUploads(files, maxCount = 6) {
  if (!files.length) throw new Error('At least one wig photo is required');
  if (files.length > maxCount) throw new Error('Upload no more than six photos at a time');
  files.forEach(file => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mime)) {
      throw new Error('Please upload JPG, PNG or WebP photos');
    }
    if (!file.data.length) throw new Error('A selected photo is empty');
  });
}

function readOrders() {
  return readJson(ordersFile, []);
}

function readReviews() {
  return readJson(reviewsFile, []);
}

function readRestockRequests() {
  return readJson(restockRequestsFile, []);
}

function getDeliveryDetails() {
  const saved = readJson(deliverySettingsFile, {});
  return String(saved.details ||
    'Delivery areas, fees, and estimated timing are confirmed by Miss Abena after you share your location.');
}

function getReturnsPolicy() {
  const saved = readJson(returnsPolicyFile, {});
  return String(saved.policy ||
    'No return or exchange terms have been confirmed yet. Please contact Miss Abena before ordering.');
}

function isProductAvailable(product) {
  return product.available !== false &&
    !(Number.isInteger(product.stockQuantity) && product.stockQuantity === 0);
}

function reviewContactMatches(order, contact) {
  const normalized = String(contact || '').trim().toLowerCase();
  const customer = order.customer || {};
  if (customer.email && normalized === String(customer.email).toLowerCase()) return true;
  let digits = normalized.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '233' + digits.slice(1);
  return Boolean(digits && digits === String(customer.phone || '').replace(/\D/g, ''));
}

function saveOrder(order) {
  const orders = readOrders();
  const index = orders.findIndex(item => item.reference === order.reference);
  if (index === -1) orders.push(order);
  else orders[index] = order;
  writeJson(ordersFile, orders);
}

function publicOrder(order) {
  return {
    reference: order.reference,
    status: order.status,
    productName: order.productName,
    quantity: order.quantity,
    amount: order.amountMinor / 100,
    currency: order.currency,
    paidAt: order.paidAt || null,
    notifications: order.notifications || {}
  };
}

function normalizeGhanaPhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '233' + digits.slice(1);
  if (!/^233\d{9}$/.test(digits)) throw new Error('Enter a valid Ghanaian phone number, such as 059 291 3124');
  return digits;
}

function createOrder(input, paymentMethod) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { status: 400, error: 'Enter valid order details' };
  }
  const product = readProducts().find(item => item.id === input.productId);
  if (!product) return { status: 404, error: 'This wig is no longer available' };
  if (!isProductAvailable(product)) {
    return { status: 409, error: 'This wig is sold out. Please contact Miss Abena about restocking.' };
  }
  const quantity = Number(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    return { status: 400, error: 'Choose a quantity between 1 and 10' };
  }
  if (Number.isInteger(product.stockQuantity) && quantity > product.stockQuantity) {
    return { status: 409, error: 'Only ' + product.stockQuantity + ' of this wig are currently listed in stock.' };
  }
  const customer = input.customer || {};
  const name = String(customer.name || '').trim();
  const email = String(customer.email || '').trim();
  const address = String(customer.address || '').trim();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !address) {
    return { status: 400, error: 'Enter your name, a valid email address, and delivery location' };
  }
  if ((paymentMethod === 'paystack' &&
      (customer.emailConsent !== true || customer.smsConsent !== true)) ||
      (customer.whatsappOptIn !== undefined && typeof customer.whatsappOptIn !== 'boolean')) {
    return { status: 400, error: paymentMethod === 'paystack'
      ? 'Consent to receive the email and SMS payment receipts is required'
      : 'Provide a valid WhatsApp receipt preference' };
  }
  let phone;
  try { phone = normalizeGhanaPhone(customer.phone); }
  catch (error) { return { status: 400, error: error.message }; }

  const quantityTotal = Math.round(Number(product.price) * quantity * 100);
  const reference = 'MWF-' + Date.now() + '-' + crypto.randomBytes(5).toString('hex');
  const order = {
    reference,
    status: paymentMethod === 'manual_momo' ? 'awaiting_momo_payment' : 'awaiting_payment',
    paymentMethod,
    createdAt: new Date().toISOString(),
    productId: product.id,
    productName: product.name,
    quantity,
    amountMinor: quantityTotal,
    currency: 'GHS',
    deliveryFee: 'confirmed_separately',
    customer: {
      name, email, phone, address,
      emailConsent: customer.emailConsent === true,
      smsConsent: customer.smsConsent === true,
      whatsappOptIn: customer.whatsappOptIn === true
    }
  };
  if (paymentMethod === 'paystack') {
    order.notifications = { email: 'pending', sms: 'pending', whatsapp: 'pending', sellerSms: 'pending' };
  }
  return { order, product };
}

function paymentsAreConfigured() {
  const required = [
    paystackSecretKey,
    process.env.PAYSTACK_WEBHOOK_SECRET,
    publicBaseUrl,
    process.env.HUBTEL_SMS_CLIENT_ID,
    process.env.HUBTEL_SMS_CLIENT_SECRET,
    process.env.HUBTEL_SMS_FROM,
    process.env.SELLER_SMS_NUMBER,
    process.env.RESEND_API_KEY,
    process.env.RESEND_FROM_EMAIL,
    process.env.WHATSAPP_ACCESS_TOKEN,
    process.env.WHATSAPP_PHONE_NUMBER_ID,
    process.env.WHATSAPP_APP_SECRET,
    process.env.WHATSAPP_VERIFY_TOKEN,
    process.env.WHATSAPP_RECEIPT_TEMPLATE
  ];
  if (required.some(value => !value)) return false;
  try {
    if (new URL(publicBaseUrl).protocol !== 'https:') return false;
  } catch (_) {
    return false;
  }
  try { normalizeGhanaPhone(process.env.SELLER_SMS_NUMBER); }
  catch (_) { return false; }
  return true;
}

function whatsappReplyIsConfigured() {
  const required = [
    process.env.WHATSAPP_ACCESS_TOKEN,
    process.env.WHATSAPP_PHONE_NUMBER_ID,
    process.env.WHATSAPP_APP_SECRET,
    process.env.WHATSAPP_VERIFY_TOKEN,
    publicBaseUrl
  ];
  if (required.some(value => !value)) return false;
  try { return new URL(publicBaseUrl).protocol === 'https:'; }
  catch (_) { return false; }
}

function getWhatsAppAwayMessage() {
  const saved = readJson(whatsappSettingsFile, {});
  return String(saved.message || process.env.WHATSAPP_AWAY_MESSAGE ||
    'Thank you for contacting Miss Abena Wig Fair. We have received your message. Please tell us which wig style you are interested in and your delivery location. Miss Abena will reply as soon as possible. We will never ask for your Mobile Money PIN or OTP.').trim();
}

function safeHexEqual(expectedHex, receivedHex) {
  if (!/^[a-f0-9]+$/i.test(receivedHex) || expectedHex.length !== receivedHex.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(receivedHex, 'hex'));
}

function verifyPaystackWebhook(req, rawBody) {
  const header = req.headers['paystack-signature'];
  const signingSecret = process.env.PAYSTACK_WEBHOOK_SECRET || paystackSecretKey;
  if (typeof header === 'string' && header.includes('t=') && signingSecret) {
    let timestamp = null;
    const signatures = [];
    for (const part of header.split(',')) {
      const separator = part.indexOf('=');
      if (separator === -1) continue;
      const key = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      if (key === 't') {
        if (timestamp !== null || !/^\d+$/.test(value)) return false;
        timestamp = Number(value);
      } else if (key === 'v1') {
        const colon = value.indexOf(':');
        if (colon !== -1) signatures.push(value.slice(colon + 1));
      }
    }
    if (timestamp === null || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
    const expected = crypto.createHmac('sha512', signingSecret)
      .update(String(timestamp) + '.').update(rawBody).digest('hex');
    return signatures.some(signature => safeHexEqual(expected, signature));
  }
  const legacy = req.headers['x-paystack-signature'];
  if (typeof legacy !== 'string' || !paystackSecretKey) return false;
  const expected = crypto.createHmac('sha512', paystackSecretKey).update(rawBody).digest('hex');
  return safeHexEqual(expected, legacy);
}

async function providerJson(url, options, provider) {
  const response = await fetch(url, Object.assign({ signal: AbortSignal.timeout(15000) }, options));
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(provider + ' returned HTTP ' + response.status + (data.message ? ': ' + data.message : ''));
  return data;
}

async function paystackRequest(pathname, options) {
  if (!paystackSecretKey) throw new Error('Paystack is not configured on the server');
  return providerJson('https://api.paystack.co' + pathname, Object.assign({}, options || {}, {
    headers: Object.assign({}, options && options.headers, {
      Authorization: 'Bearer ' + paystackSecretKey,
      'Content-Type': 'application/json'
    })
  }), 'Paystack');
}

async function sendHubtelSms(phone, message) {
  const clientId = process.env.HUBTEL_SMS_CLIENT_ID;
  const clientSecret = process.env.HUBTEL_SMS_CLIENT_SECRET;
  const sender = process.env.HUBTEL_SMS_FROM;
  if (!clientId || !clientSecret || !sender) throw new Error('Hubtel SMS is not configured on the server');
  const credentials = Buffer.from(clientId + ':' + clientSecret).toString('base64');
  const data = await providerJson('https://sms.hubtel.com/v1/messages/send', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + credentials, 'Content-Type': 'application/json' },
    body: JSON.stringify({ From: sender, To: phone, Content: message })
  }, 'Hubtel SMS');
  if (data.status !== 0) throw new Error('Hubtel did not accept the SMS: ' + (data.statusDescription || data.status));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
}

function orderReceiptText(order) {
  return 'Miss Abena Wig Fair payment receipt\n' +
    'Order: ' + order.reference + '\n' +
    'Item: ' + order.productName + ' x ' + order.quantity + '\n' +
    'Paid: GH₵ ' + (order.amountMinor / 100).toFixed(2) + '\n' +
    'Payment reference: ' + order.reference + '\n' +
    'Delivery fee and estimated timing will be confirmed separately.';
}

async function sendReceiptEmail(order) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error('Resend email is not configured on the server');
  const receipt = orderReceiptText(order);
  const html = '<h1>Payment received</h1><p>Thank you, ' + escapeHtml(order.customer.name) + '. Your payment to Miss Abena Wig Fair is confirmed.</p>' +
    '<table><tr><th align="left">Order</th><td>' + escapeHtml(order.reference) + '</td></tr>' +
    '<tr><th align="left">Wig</th><td>' + escapeHtml(order.productName) + '</td></tr>' +
    '<tr><th align="left">Quantity</th><td>' + order.quantity + '</td></tr>' +
    '<tr><th align="left">Amount paid</th><td>GH₵ ' + (order.amountMinor / 100).toFixed(2) + '</td></tr>' +
    '<tr><th align="left">Payment reference</th><td>' + escapeHtml(order.reference) + '</td></tr></table>' +
    '<p>Delivery fee and estimated timing will be confirmed separately by Miss Abena.</p>';
  await providerJson('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
      'Idempotency-Key': 'wig-fair-receipt-' + order.reference
    },
    body: JSON.stringify({
      from,
      to: [order.customer.email],
      subject: 'Payment receipt · ' + order.reference,
      text: receipt,
      html
    })
  }, 'Resend');
}

async function sendWhatsAppMessage(phone, message) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) throw new Error('WhatsApp Cloud API is not configured on the server');
  const version = process.env.WHATSAPP_GRAPH_VERSION || 'v23.0';
  return providerJson('https://graph.facebook.com/' + version + '/' + encodeURIComponent(phoneNumberId) + '/messages', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      type: 'text',
      text: { body: message }
    })
  }, 'WhatsApp Cloud API');
}

async function sendWhatsAppReceipt(order) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const template = process.env.WHATSAPP_RECEIPT_TEMPLATE;
  if (!token || !phoneNumberId || !template) throw new Error('WhatsApp receipt template is not configured on the server');
  const version = process.env.WHATSAPP_GRAPH_VERSION || 'v23.0';
  return providerJson('https://graph.facebook.com/' + version + '/' + encodeURIComponent(phoneNumberId) + '/messages', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: order.customer.phone,
      type: 'template',
      template: {
        name: template,
        language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en' },
        components: [{
          type: 'body',
          parameters: [
            { type: 'text', text: order.customer.name },
            { type: 'text', text: order.reference },
            { type: 'text', text: order.productName },
            { type: 'text', text: String(order.quantity) },
            { type: 'text', text: 'GH₵ ' + (order.amountMinor / 100).toFixed(2) }
          ]
        }]
      }
    })
  }, 'WhatsApp Cloud API');
}

async function sendOrderNotifications(order) {
  if (!order.notifications) {
    order.notifications = { email: 'pending', sms: 'pending', whatsapp: 'pending', sellerSms: 'pending' };
  }
  const customerSms = 'Payment received: ' + order.productName + ' x ' + order.quantity +
    ', GH₵ ' + (order.amountMinor / 100).toFixed(2) + '. Ref ' + order.reference +
    '. Delivery fee and estimated timing will be confirmed separately.';
  const sellerSms = 'New paid order ' + order.reference + ': ' + order.productName + ' x ' +
    order.quantity + ', GH₵ ' + (order.amountMinor / 100).toFixed(2) +
    '. Customer ' + order.customer.name + ', ' + order.customer.phone + '.';
  const tasks = {
    email: () => sendReceiptEmail(order),
    sms: () => sendHubtelSms(order.customer.phone, customerSms),
    whatsapp: () => sendWhatsAppReceipt(order),
    sellerSms: () => sendHubtelSms(normalizeGhanaPhone(process.env.SELLER_SMS_NUMBER), sellerSms)
  };
  await Promise.all(Object.keys(tasks).map(async key => {
    if (key === 'whatsapp' && !order.customer.whatsappOptIn) {
      order.notifications[key] = 'not_requested';
      saveOrder(order);
      return;
    }
    const status = order.notifications[key];
    if (status === 'sent' || (status === 'sending' && Date.now() - (order.notificationAttempts && order.notificationAttempts[key] || 0) < 60000)) return;
    order.notifications[key] = 'sending';
    order.notificationAttempts = order.notificationAttempts || {};
    order.notificationAttempts[key] = Date.now();
    saveOrder(order);
    try {
      await tasks[key]();
      order.notifications[key] = 'sent';
      order.notificationErrors = order.notificationErrors || {};
      delete order.notificationErrors[key];
    } catch (error) {
      order.notifications[key] = 'failed';
      order.notificationErrors = order.notificationErrors || {};
      order.notificationErrors[key] = error.message;
      console.error('Order notification failed (' + key + ', ' + order.reference + '): ' + error.message);
    }
    saveOrder(order);
  }));
}

async function verifyAndCompletePayment(reference) {
  if (paymentChecks.has(reference)) return paymentChecks.get(reference);
  const operation = (async () => {
    const orders = readOrders();
    const order = orders.find(item => item.reference === reference);
    if (!order) throw new Error('Order not found');
    if (order.paymentMethod === 'manual_momo') {
      throw new Error('This order uses manual Mobile Money confirmation');
    }
    const response = await paystackRequest('/transaction/verify/' + encodeURIComponent(reference), { method: 'GET' });
    const transaction = response.data;
    if (!response.status || !transaction || transaction.reference !== reference) throw new Error('Paystack could not verify this payment');
    if (transaction.status !== 'success') {
      order.status = transaction.status === 'failed' ? 'payment_failed' : 'awaiting_payment';
      saveOrder(order);
      return publicOrder(order);
    }
    if (transaction.amount !== order.amountMinor || transaction.currency !== 'GHS') {
      throw new Error('Payment amount or currency did not match the order');
    }
    order.status = 'paid';
    order.paidAt = transaction.paid_at || new Date().toISOString();
    order.fulfillmentStatus = order.fulfillmentStatus || 'preparing';
    saveOrder(order);
    await sendOrderNotifications(order);
    return publicOrder(order);
  })();
  paymentChecks.set(reference, operation);
  try { return await operation; }
  finally { paymentChecks.delete(reference); }
}

function sendAwayReplyOnce(phone) {
  if (awayReplyChecks.has(phone)) return awayReplyChecks.get(phone);
  const operation = (async () => {
    const replies = readJson(awayRepliesFile, {});
    const lastReply = Number(replies[phone] || 0);
    if (Date.now() - lastReply < 24 * 60 * 60 * 1000) return;
    await sendWhatsAppMessage(phone, getWhatsAppAwayMessage());
    replies[phone] = Date.now();
    writeJson(awayRepliesFile, replies);
  })();
  awayReplyChecks.set(phone, operation);
  operation.then(
    () => awayReplyChecks.delete(phone),
    () => awayReplyChecks.delete(phone)
  );
  return operation;
}

function verifyWhatsAppSignature(rawBody, signature) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret || typeof signature !== 'string' || !signature.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return safeHexEqual(expected, signature.slice(7));
}

async function handleApi(req, res, pathname) {
  if (pathname === '/api/status' && req.method === 'GET') {
    return sendJson(res, 200, {
      configured: Boolean(adminPassword && secondAdminPassword),
      paymentsEnabled: paymentsAreConfigured(),
      manualMomoEnabled: true,
      whatsappReplyConfigured: whatsappReplyIsConfigured()
    });
  }
  if (pathname === '/api/login' && req.method === 'POST') {
    const body = await readBody(req);
    const key = JSON.parse(body.toString('utf8')).key;
    const account = adminAccount(key);
    return sendJson(res, account ? 200 : 401, account ? { ok: true, account: account } : { error: 'Incorrect admin password' });
  }
  if (pathname === '/api/products' && req.method === 'GET') {
    return sendJson(res, 200, readProducts());
  }
  if (pathname === '/api/delivery-info' && req.method === 'GET') {
    return sendJson(res, 200, { details: getDeliveryDetails() });
  }
  if (pathname === '/api/returns-policy' && req.method === 'GET') {
    return sendJson(res, 200, { policy: getReturnsPolicy() });
  }
  if (pathname === '/api/reviews' && req.method === 'GET') {
    const products = readProducts();
    const productNames = new Map(products.map(product => [product.id, product.name]));
    const reviews = readReviews()
      .filter(review => review.moderationStatus === 'approved' && productNames.has(review.productId))
      .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
      .slice(0, 6)
      .map(review => ({
        id: review.id,
        productId: review.productId,
        productName: productNames.get(review.productId),
        name: review.name,
        rating: review.rating,
        comment: review.comment,
        verifiedPurchase: review.verifiedPurchase,
        createdAt: review.createdAt
      }));
    return sendJson(res, 200, reviews);
  }
  if (pathname === '/api/admin/delivery-info' && req.method === 'GET') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    return sendJson(res, 200, { details: getDeliveryDetails() });
  }
  if (pathname === '/api/admin/delivery-info' && req.method === 'PUT') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const body = await readBody(req, 16 * 1024);
    const input = JSON.parse(body.toString('utf8'));
    const details = typeof input.details === 'string' ? input.details.trim() : '';
    if (details.length < 10 || details.length > 2000) {
      return sendJson(res, 400, { error: 'Delivery information must be between 10 and 2000 characters' });
    }
    writeJson(deliverySettingsFile, { details, updatedAt: new Date().toISOString() });
    return sendJson(res, 200, { details });
  }
  if (pathname === '/api/admin/returns-policy' && req.method === 'GET') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    return sendJson(res, 200, { policy: getReturnsPolicy() });
  }
  if (pathname === '/api/admin/returns-policy' && req.method === 'PUT') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const body = await readBody(req, 16 * 1024);
    const input = JSON.parse(body.toString('utf8'));
    const policy = typeof input.policy === 'string' ? input.policy.trim() : '';
    if (policy.length < 10 || policy.length > 2000) {
      return sendJson(res, 400, { error: 'Returns and exchange information must be between 10 and 2000 characters' });
    }
    writeJson(returnsPolicyFile, { policy, updatedAt: new Date().toISOString() });
    return sendJson(res, 200, { policy });
  }
  if (pathname === '/api/admin/restock-requests' && req.method === 'GET') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const products = readProducts();
    const productMap = new Map(products.map(product => [product.id, product]));
    const requests = readRestockRequests().slice().sort((left, right) =>
      String(right.createdAt).localeCompare(String(left.createdAt)));
    return sendJson(res, 200, requests.map(request => {
      const product = productMap.get(request.productId);
      return {
        id: request.id,
        productId: request.productId,
        productName: product ? product.name : 'Deleted wig',
        available: product ? isProductAvailable(product) : false,
        phone: request.phone,
        status: request.status,
        createdAt: request.createdAt,
        contactedAt: request.contactedAt || null
      };
    }));
  }
  const adminRestockMatch = /^\/api\/admin\/restock-requests\/([^/]+)$/.exec(pathname);
  if (adminRestockMatch && req.method === 'PATCH') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const requestId = decodeURIComponent(adminRestockMatch[1]);
    const requests = readRestockRequests();
    const request = requests.find(item => item.id === requestId);
    if (!request) return sendJson(res, 404, { error: 'Restock request not found' });
    const body = await readBody(req, 16 * 1024);
    const input = JSON.parse(body.toString('utf8'));
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).length !== 1 || !['pending', 'contacted', 'dismissed'].includes(input.status)) {
      return sendJson(res, 400, { error: 'Choose pending, contacted, or dismissed for this request' });
    }
    request.status = input.status;
    request.contactedAt = input.status === 'contacted' ? new Date().toISOString() : null;
    writeJson(restockRequestsFile, requests);
    return sendJson(res, 200, { id: request.id, status: request.status });
  }
  if (adminRestockMatch && req.method === 'DELETE') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const requestId = decodeURIComponent(adminRestockMatch[1]);
    const requests = readRestockRequests();
    if (!requests.some(item => item.id === requestId)) return sendJson(res, 404, { error: 'Restock request not found' });
    writeJson(restockRequestsFile, requests.filter(item => item.id !== requestId));
    return sendJson(res, 200, { ok: true });
  }
  const productRestockMatch = /^\/api\/products\/([^/]+)\/restock-requests$/.exec(pathname);
  if (productRestockMatch && req.method === 'POST') {
    const productId = decodeURIComponent(productRestockMatch[1]);
    const product = readProducts().find(item => item.id === productId);
    if (!product) return sendJson(res, 404, { error: 'Product not found' });
    if (isProductAvailable(product)) return sendJson(res, 409, { error: 'This wig is currently available. Contact the shop to order it.' });
    const body = await readBody(req, 16 * 1024);
    const input = JSON.parse(body.toString('utf8'));
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some(field => !['phone', 'consent'].includes(field)) || input.consent !== true) {
      return sendJson(res, 400, { error: 'Enter your phone number and consent to a restock message' });
    }
    let phone;
    try { phone = normalizeGhanaPhone(input.phone); }
    catch (error) { return sendJson(res, 400, { error: error.message }); }
    const requests = readRestockRequests();
    const existing = requests.find(request =>
      request.productId === productId && request.phone === phone && request.status === 'pending');
    if (existing) return sendJson(res, 200, { id: existing.id, status: existing.status, alreadyRequested: true });
    const request = {
      id: crypto.randomBytes(12).toString('hex'),
      productId,
      phone,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    requests.push(request);
    writeJson(restockRequestsFile, requests);
    return sendJson(res, 201, { id: request.id, status: request.status });
  }
  const productReviewsMatch = /^\/api\/products\/([^/]+)\/reviews$/.exec(pathname);
  if (productReviewsMatch && req.method === 'GET') {
    const productId = decodeURIComponent(productReviewsMatch[1]);
    const product = readProducts().find(item => item.id === productId);
    if (!product) return sendJson(res, 404, { error: 'Product not found' });
    const reviews = readReviews()
      .filter(review => review.productId === productId && review.moderationStatus === 'approved')
      .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
      .map(review => ({
        id: review.id,
        name: review.name,
        rating: review.rating,
        comment: review.comment,
        verifiedPurchase: review.verifiedPurchase,
        createdAt: review.createdAt
      }));
    return sendJson(res, 200, reviews);
  }
  if (productReviewsMatch && req.method === 'POST') {
    const productId = decodeURIComponent(productReviewsMatch[1]);
    const product = readProducts().find(item => item.id === productId);
    if (!product) return sendJson(res, 404, { error: 'Product not found' });
    const body = await readBody(req, 16 * 1024);
    const input = JSON.parse(body.toString('utf8'));
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some(field => !['name', 'rating', 'comment', 'purchased', 'orderReference', 'purchaseContact'].includes(field))) {
      return sendJson(res, 400, { error: 'Provide a name, rating, review, and buyer confirmation' });
    }
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const rating = Number(input.rating);
    const comment = typeof input.comment === 'string' ? input.comment.trim() : '';
    const orderReference = input.orderReference === undefined ? '' : input.orderReference;
    const purchaseContact = input.purchaseContact === undefined ? '' : input.purchaseContact;
    if (!name || name.length > 60 || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
        comment.length < 10 || comment.length > 1000 || input.purchased !== true ||
        typeof orderReference !== 'string' || orderReference.length > 100 ||
        typeof purchaseContact !== 'string' || purchaseContact.length > 254) {
      return sendJson(res, 400, { error: 'Enter a name, 1–5 star rating, review of 10–1000 characters, and confirm you bought this wig' });
    }
    const matchingOrder = orderReference.trim() && purchaseContact.trim()
      ? readOrders().find(order => order.reference === orderReference.trim() &&
        order.status === 'paid' && order.productId === productId && reviewContactMatches(order, purchaseContact))
      : null;
    const review = {
      id: crypto.randomBytes(12).toString('hex'),
      productId,
      name,
      rating,
      comment,
      verifiedPurchase: Boolean(matchingOrder),
      orderReference: orderReference.trim() || null,
      moderationStatus: 'pending',
      createdAt: new Date().toISOString()
    };
    const reviews = readReviews();
    reviews.push(review);
    writeJson(reviewsFile, reviews);
    return sendJson(res, 201, {
      id: review.id,
      verifiedPurchase: review.verifiedPurchase,
      moderationStatus: review.moderationStatus
    });
  }
  if (pathname === '/api/admin/orders' && req.method === 'GET') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const orders = readOrders().slice().sort((left, right) =>
      String(right.createdAt).localeCompare(String(left.createdAt)));
    return sendJson(res, 200, orders.map(order => ({
      reference: order.reference,
      status: order.status,
      paymentMethod: order.paymentMethod || 'paystack',
      fulfillmentStatus: order.fulfillmentStatus || (order.status === 'paid' ? 'preparing' : ''),
      createdAt: order.createdAt,
      paidAt: order.paidAt || null,
      productName: order.productName,
      quantity: order.quantity,
      amount: Number(order.amountMinor || 0) / 100,
      currency: order.currency,
      deliveryFee: order.deliveryFee || 'confirmed_separately',
      customer: {
        name: (order.customer || {}).name || '',
        email: (order.customer || {}).email || '',
        phone: (order.customer || {}).phone || '',
        address: (order.customer || {}).address || ''
      },
      notifications: order.notifications || {},
      notificationErrors: order.notificationErrors || {}
    })));
  }
  const adminOrderMatch = /^\/api\/admin\/orders\/([^/]+)$/.exec(pathname);
  if (adminOrderMatch && req.method === 'PATCH') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const reference = decodeURIComponent(adminOrderMatch[1]);
    const orders = readOrders();
    const order = orders.find(item => item.reference === reference);
    if (!order) return sendJson(res, 404, { error: 'Order not found' });
    const body = await readBody(req, 16 * 1024);
    const input = JSON.parse(body.toString('utf8'));
    if (input && typeof input === 'object' && !Array.isArray(input) &&
        Object.keys(input).length === 1 && input.confirmMomoPayment === true) {
      if (order.paymentMethod !== 'manual_momo' || order.status !== 'awaiting_momo_payment') {
        return sendJson(res, 409, { error: 'Only pending manual Mobile Money orders can be confirmed' });
      }
      order.status = 'paid';
      order.paidAt = new Date().toISOString();
      order.paymentConfirmedByAdmin = true;
      order.fulfillmentStatus = 'preparing';
      writeJson(ordersFile, orders);
      return sendJson(res, 200, { reference: order.reference, status: order.status });
    }
    if (order.status !== 'paid') return sendJson(res, 409, { error: 'Only paid orders can be updated for delivery' });
    const allowedStatuses = ['preparing', 'ready_for_delivery', 'dispatched', 'delivered'];
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).length !== 1 || !allowedStatuses.includes(input.fulfillmentStatus)) {
      return sendJson(res, 400, { error: 'Choose a valid order delivery status' });
    }
    order.fulfillmentStatus = input.fulfillmentStatus;
    order.fulfillmentUpdatedAt = new Date().toISOString();
    writeJson(ordersFile, orders);
    return sendJson(res, 200, { reference: order.reference, fulfillmentStatus: order.fulfillmentStatus });
  }
  if (pathname === '/api/admin/reviews' && req.method === 'GET') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const products = readProducts();
    const productNames = new Map(products.map(product => [product.id, product.name]));
    const reviews = readReviews().slice().sort((left, right) =>
      String(right.createdAt).localeCompare(String(left.createdAt)));
    return sendJson(res, 200, reviews.map(review => Object.assign({}, review, {
      productName: productNames.get(review.productId) || 'Deleted wig'
    })));
  }
  const adminReviewMatch = /^\/api\/admin\/reviews\/([^/]+)$/.exec(pathname);
  if (adminReviewMatch && req.method === 'PATCH') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const reviewId = decodeURIComponent(adminReviewMatch[1]);
    const reviews = readReviews();
    const review = reviews.find(item => item.id === reviewId);
    if (!review) return sendJson(res, 404, { error: 'Review not found' });
    const body = await readBody(req, 16 * 1024);
    const input = JSON.parse(body.toString('utf8'));
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).length !== 1 ||
        !['pending', 'approved', 'rejected'].includes(input.moderationStatus)) {
      return sendJson(res, 400, { error: 'Choose pending, approved, or rejected for the review' });
    }
    review.moderationStatus = input.moderationStatus;
    review.moderatedAt = new Date().toISOString();
    writeJson(reviewsFile, reviews);
    return sendJson(res, 200, { id: review.id, moderationStatus: review.moderationStatus });
  }
  if (pathname === '/api/admin/whatsapp-settings' && req.method === 'GET') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    return sendJson(res, 200, {
      message: getWhatsAppAwayMessage(),
      configured: whatsappReplyIsConfigured(),
      webhookUrl: publicBaseUrl ? publicBaseUrl + '/api/webhooks/whatsapp' : null
    });
  }
  if (pathname === '/api/admin/whatsapp-settings' && req.method === 'PUT') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const body = await readBody(req, 16 * 1024);
    const input = JSON.parse(body.toString('utf8'));
    const message = String(input.message || '').trim();
    if (message.length < 20 || message.length > 1000) {
      return sendJson(res, 400, { error: 'The automatic reply must be between 20 and 1000 characters' });
    }
    writeJson(whatsappSettingsFile, { message, updatedAt: new Date().toISOString() });
    return sendJson(res, 200, { ok: true, message, configured: whatsappReplyIsConfigured() });
  }
  if (pathname === '/api/products' && req.method === 'POST') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const body = await readBody(req);
    const { fields, files } = parseMultipart(body, req.headers['content-type']);
    if (fields.available !== undefined && !['true', 'false'].includes(fields.available)) {
      return sendJson(res, 400, { error: 'Choose whether this wig is available' });
    }
    const details = {
      length: String(fields.length || '').trim(),
      laceType: String(fields.laceType || '').trim(),
      color: String(fields.color || '').trim(),
      hairType: String(fields.hairType || '').trim()
    };
    if (Object.values(details).some(value => value.length > 100)) {
      return sendJson(res, 400, { error: 'Each wig detail must be no more than 100 characters' });
    }
    const stockQuantity = String(fields.stockQuantity || '').trim() === '' ? null : Number(fields.stockQuantity);
    const lowStockThreshold = String(fields.lowStockThreshold || '').trim() === '' ? 2 : Number(fields.lowStockThreshold);
    if ((stockQuantity !== null && (!Number.isInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 100000)) ||
        !Number.isInteger(lowStockThreshold) || lowStockThreshold < 0 || lowStockThreshold > 100000) {
      return sendJson(res, 400, { error: 'Stock quantity and low-stock threshold must be whole numbers from 0 to 100000' });
    }
    if (!fields.name || !String(fields.name).trim() || !Number.isFinite(Number(fields.price)) || Number(fields.price) < 0) {
      return sendJson(res, 400, { error: 'Name and a valid price are required' });
    }
    if (!files.length || !files.some(file => file.fieldName === 'frontPhoto')) {
      return sendJson(res, 400, { error: 'A front-view photo is required' });
    }
    validateUploads(files);
    const products = readProducts();
    let id = safeId(fields.id || fields.name);
    if (!id) return sendJson(res, 400, { error: 'Product name is required' });
    let uniqueId = id;
    let counter = 2;
    while (products.some(product => product.id === uniqueId)) uniqueId = id + '-' + counter++;
    const images = files.map((file, index) => {
      const label = imageLabel(file.fieldName, index);
      return {
        src: saveUploadedFile(file),
        label,
        alt: String(fields.alt || fields.name).trim() + ' - ' + label.toLowerCase()
      };
    });
    const product = {
      id: uniqueId,
      name: String(fields.name || '').trim(),
      category: 'Wigs',
      type: String(fields.type || 'Other Styles').trim(),
      price: Number(fields.price),
      image: images[0].src,
      images,
      alt: String(fields.alt || fields.name || 'Wig product').trim(),
      description: String(fields.description || '').trim(),
      options: String(fields.options || '').split('|').map(value => value.trim()).filter(Boolean),
      details,
      stockQuantity,
      lowStockThreshold,
      featured: fields.featured === 'true',
      available: fields.available !== 'false'
    };
    products.push(product);
    writeJson(dataFile, products);
    return sendJson(res, 201, product);
  }

  if (pathname === '/api/orders/momo' && req.method === 'POST') {
    const body = await readBody(req, 64 * 1024);
    const result = createOrder(JSON.parse(body.toString('utf8')), 'manual_momo');
    if (result.error) return sendJson(res, result.status, { error: result.error });
    const order = result.order;
    saveOrder(order);
    return sendJson(res, 201, {
      reference: order.reference,
      productName: order.productName,
      quantity: order.quantity,
      amount: order.amountMinor / 100,
      momoNumber: momoPaymentNumber,
      momoName: momoPaymentName,
      whatsappNumber: sellerWhatsAppNumber
    });
  }

  if (pathname === '/api/orders' && req.method === 'POST') {
    if (!paymentsAreConfigured()) return sendJson(res, 503, { error: 'Online payment and receipt services are not configured yet' });
    let baseUrl;
    try { baseUrl = new URL(publicBaseUrl); }
    catch (_) { return sendJson(res, 503, { error: 'The public HTTPS site URL is not configured yet' }); }
    if (baseUrl.protocol !== 'https:') return sendJson(res, 503, { error: 'Online payments require the public HTTPS site URL' });

    const body = await readBody(req, 64 * 1024);
    const result = createOrder(JSON.parse(body.toString('utf8')), 'paystack');
    if (result.error) return sendJson(res, result.status, { error: result.error });
    const order = result.order;
    const { email } = order.customer;
    const amountMinor = order.amountMinor;
    const reference = order.reference;
    const product = result.product;
    saveOrder(order);
    try {
      const response = await paystackRequest('/transaction/initialize', {
        method: 'POST',
        body: JSON.stringify({
          email,
          amount: String(amountMinor),
          currency: 'GHS',
          reference,
          callback_url: publicBaseUrl + '/payment-complete.html',
          metadata: {
            order_reference: reference,
            product_id: product.id,
            product_name: product.name,
            quantity
          }
        })
      });
      if (!response.status || !response.data || !response.data.authorization_url) {
        throw new Error(response.message || 'Paystack did not return a checkout link');
      }
      order.paymentUrl = response.data.authorization_url;
      saveOrder(order);
      return sendJson(res, 201, { reference, authorizationUrl: response.data.authorization_url });
    } catch (error) {
      order.status = 'initialization_failed';
      order.paymentError = error.message;
      saveOrder(order);
      console.error('Paystack checkout initialization failed (' + reference + '): ' + error.message);
      return sendJson(res, 502, { error: 'Could not start payment. Please try again or contact Miss Abena.' });
    }
  }

  if (pathname === '/api/payments/verify' && req.method === 'GET') {
    const reference = new URL(req.url, 'http://localhost').searchParams.get('reference');
    if (!reference) return sendJson(res, 400, { error: 'Payment reference is required' });
    try {
      const result = await verifyAndCompletePayment(reference);
      return sendJson(res, 200, result);
    } catch (error) {
      const status = error.message === 'Order not found' ? 404 : 502;
      return sendJson(res, status, { error: error.message });
    }
  }

  if (pathname === '/api/webhooks/paystack' && req.method === 'POST') {
    const rawBody = await readBody(req, 1024 * 1024);
    if (!verifyPaystackWebhook(req, rawBody)) return sendJson(res, 401, { error: 'Invalid Paystack signature' });
    let event;
    try { event = JSON.parse(rawBody.toString('utf8')); }
    catch (_) { return sendJson(res, 400, { error: 'Invalid webhook payload' }); }
    sendJson(res, 200, { received: true });
    if (event.event === 'charge.success' && event.data && event.data.reference) {
      setImmediate(() => {
        verifyAndCompletePayment(String(event.data.reference))
          .catch(error => console.error('Paystack webhook processing failed: ' + error.message));
      });
    }
    return true;
  }

  if (pathname === '/api/webhooks/whatsapp' && req.method === 'GET') {
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
    if (!verifyToken) return sendJson(res, 503, { error: 'WhatsApp webhook verification is not configured' });
    const query = new URL(req.url, 'http://localhost').searchParams;
    if (query.get('hub.mode') !== 'subscribe' || query.get('hub.verify_token') !== verifyToken) {
      return sendJson(res, 403, { error: 'Invalid WhatsApp webhook verification request' });
    }
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(query.get('hub.challenge') || '');
    return true;
  }

  if (pathname === '/api/webhooks/whatsapp' && req.method === 'POST') {
    const rawBody = await readBody(req, 1024 * 1024);
    if (!verifyWhatsAppSignature(rawBody, req.headers['x-hub-signature-256'])) {
      return sendJson(res, 401, { error: 'Invalid WhatsApp webhook signature' });
    }
    let payload;
    try { payload = JSON.parse(rawBody.toString('utf8')); }
    catch (_) { return sendJson(res, 400, { error: 'Invalid webhook payload' }); }
    sendJson(res, 200, { received: true });
    setImmediate(async () => {
      const messages = [];
      (payload.entry || []).forEach(entry => (entry.changes || []).forEach(change => {
        ((change.value || {}).messages || []).forEach(message => {
          if (message.from) messages.push(String(message.from));
        });
      }));
      for (const phone of new Set(messages)) {
        try { await sendAwayReplyOnce(phone); }
        catch (error) { console.error('WhatsApp auto-reply failed: ' + error.message); }
      }
    });
    return true;
  }

  const retryNotificationsMatch = /^\/api\/orders\/([^/]+)\/retry-notifications$/.exec(pathname);
  if (retryNotificationsMatch && req.method === 'POST') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const reference = decodeURIComponent(retryNotificationsMatch[1]);
    const order = readOrders().find(item => item.reference === reference);
    if (!order) return sendJson(res, 404, { error: 'Order not found' });
    if (order.status !== 'paid') return sendJson(res, 409, { error: 'Only paid orders can send receipts' });
    if (order.paymentMethod === 'manual_momo') {
      return sendJson(res, 409, { error: 'Manual Mobile Money orders do not send automatic payment receipts' });
    }
    await sendOrderNotifications(order);
    return sendJson(res, 200, { notifications: order.notifications });
  }

  const imagesMatch = /^\/api\/products\/([^/]+)\/images(?:\/(\d+))?$/.exec(pathname);
  if (imagesMatch && ['POST', 'PUT', 'DELETE'].includes(req.method)) {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const products = readProducts();
    const product = products.find(item => item.id === decodeURIComponent(imagesMatch[1]));
    if (!product) return sendJson(res, 404, { error: 'Product not found' });
    const images = getProductImages(product);
    const imageIndex = imagesMatch[2] === undefined ? -1 : Number(imagesMatch[2]);

    if (req.method === 'POST' && imageIndex === -1) {
      const body = await readBody(req);
      const { files } = parseMultipart(body, req.headers['content-type']);
      if (!files.length) return sendJson(res, 400, { error: 'Select at least one photo to add' });
      if (images.length + files.length > 6) return sendJson(res, 400, { error: 'A wig can have no more than six photos' });
      validateUploads(files);
      files.forEach((file, index) => {
        const label = imageLabel(file.fieldName, images.length + index);
        images.push({
          src: saveUploadedFile(file),
          label,
          alt: product.name + ' - ' + label.toLowerCase()
        });
      });
    } else if (req.method === 'PUT' && imageIndex >= 0) {
      if (imageIndex >= images.length) return sendJson(res, 404, { error: 'Photo not found' });
      const body = await readBody(req);
      const { files } = parseMultipart(body, req.headers['content-type']);
      validateUploads(files, 1);
      const oldSrc = images[imageIndex].src;
      images[imageIndex] = {
        src: saveUploadedFile(files[0]),
        label: images[imageIndex].label,
        alt: product.name + ' - ' + images[imageIndex].label.toLowerCase()
      };
      removeUploadedImage(oldSrc);
    } else if (req.method === 'DELETE' && imageIndex >= 0) {
      if (imageIndex >= images.length) return sendJson(res, 404, { error: 'Photo not found' });
      if (images.length <= 1) return sendJson(res, 400, { error: 'A wig must keep at least one photo' });
      const removed = images.splice(imageIndex, 1)[0];
      removeUploadedImage(removed.src);
    } else {
      return sendJson(res, 404, { error: 'Photo operation not found' });
    }
    product.images = images;
    product.image = images[0].src;
    writeJson(dataFile, products);
    return sendJson(res, 200, product);
  }

  const productMatch = /^\/api\/products\/([^/]+)$/.exec(pathname);
  if (productMatch && req.method === 'PATCH') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const id = decodeURIComponent(productMatch[1]);
    const products = readProducts();
    const product = products.find(item => item.id === id);
    if (!product) return sendJson(res, 404, { error: 'Product not found' });
    const body = await readBody(req, 16 * 1024);
    const input = JSON.parse(body.toString('utf8'));
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).length === 0 ||
        Object.keys(input).some(field => !['available', 'price', 'details', 'stockQuantity', 'lowStockThreshold'].includes(field))) {
      return sendJson(res, 400, { error: 'Provide availability, price, product details, or stock information to update' });
    }
    if (Object.prototype.hasOwnProperty.call(input, 'price') &&
        (!Number.isFinite(input.price) || input.price < 0)) {
      return sendJson(res, 400, { error: 'Price must be a valid amount of zero or more' });
    }
    if (Object.prototype.hasOwnProperty.call(input, 'stockQuantity') &&
        input.stockQuantity !== null &&
        (!Number.isInteger(input.stockQuantity) || input.stockQuantity < 0 || input.stockQuantity > 100000)) {
      return sendJson(res, 400, { error: 'Stock quantity must be a whole number from 0 to 100000, or null to leave it untracked' });
    }
    if (Object.prototype.hasOwnProperty.call(input, 'lowStockThreshold') &&
        (!Number.isInteger(input.lowStockThreshold) || input.lowStockThreshold < 0 || input.lowStockThreshold > 100000)) {
      return sendJson(res, 400, { error: 'Low-stock threshold must be a whole number from 0 to 100000' });
    }
    if (Object.prototype.hasOwnProperty.call(input, 'available')) {
      if (typeof input.available !== 'boolean') {
        return sendJson(res, 400, { error: 'Availability must be true or false' });
      }
      product.available = input.available;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'price')) {
      product.price = input.price;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'details')) {
      const submitted = input.details;
      if (!submitted || typeof submitted !== 'object' || Array.isArray(submitted) ||
          Object.keys(submitted).some(field => !['length', 'laceType', 'color', 'hairType'].includes(field))) {
        return sendJson(res, 400, { error: 'Provide valid length, lace type, color, or hair type details' });
      }
      const existing = product.details || {};
      const details = {};
      for (const field of ['length', 'laceType', 'color', 'hairType']) {
        const value = submitted[field] === undefined ? existing[field] || '' : submitted[field];
        if (typeof value !== 'string' || value.trim().length > 100) {
          return sendJson(res, 400, { error: 'Each wig detail must be text with no more than 100 characters' });
        }
        details[field] = value.trim();
      }
      product.details = details;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'stockQuantity')) {
      product.stockQuantity = input.stockQuantity;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'lowStockThreshold')) {
      product.lowStockThreshold = input.lowStockThreshold;
    }
    writeJson(dataFile, products);
    return sendJson(res, 200, product);
  }
  if (productMatch && req.method === 'DELETE') {
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Admin login required' });
    const id = decodeURIComponent(productMatch[1]);
    const products = readProducts();
    const product = products.find(item => item.id === id);
    if (!product) return sendJson(res, 404, { error: 'Product not found' });
    writeJson(dataFile, products.filter(item => item.id !== id));
    getProductImages(product).forEach(image => removeUploadedImage(image.src));
    return sendJson(res, 200, { ok: true });
  }
  return null;
}

app.use(async (req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  try {
    const apiHandled = await handleApi(req, res, pathname);
    if (apiHandled !== null) return;
  } catch (error) {
    sendJson(res, 400, { error: error.message || 'Unable to process the request' });
    return;
  }
  const uploadedImagePath = pathname.startsWith('/images/uploads/');
  const baseDir = uploadedImagePath ? uploadDir : root;
  const file = uploadedImagePath
    ? path.resolve(uploadDir, pathname.slice('/images/uploads/'.length))
    : path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(baseDir + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
});

app.listen(PORT, () => console.log('Miss Abena Wig Fair listening on port ' + PORT));

module.exports = app;
