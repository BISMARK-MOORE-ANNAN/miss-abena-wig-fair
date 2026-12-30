/* Shared interface and catalogue behavior. Works from a static web server or local files. */
(function () {
  'use strict';
  const config = window.BRAND_CONFIG;
  let products = window.WIG_PRODUCTS || [];
  const page = document.body.dataset.page;
  const icons = {
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    down: '<path d="M12 4v15m-6-6 6 6 6-6"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    message: '<path d="M20 11.5a8 8 0 0 1-8 8H5l-2 2v-9.5a8.5 8.5 0 1 1 17-.5Z"/><path d="M8 11h8m-8 4h5"/>',
    sparkle: '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z"/>',
    pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
    menu: '<path d="M3 7h18M3 12h18M3 17h18"/>',
    close: '<path d="m5 5 14 14M19 5 5 19"/>'
  };
  function icon(name) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (icons[name] || '') + '</svg>';
  }
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function price(value) {
    return 'GH₵ ' + Number(value).toLocaleString('en-GH', { maximumFractionDigits: 2 });
  }
  function productImages(product) {
    if (Array.isArray(product.images) && product.images.length) {
      return product.images.filter(function (image) { return image && image.src; });
    }
    return product.image ? [{ src: product.image, label: 'Front view', alt: product.alt || product.name }] : [];
  }
  function renderIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
      el.innerHTML = icon(el.dataset.icon);
    });
  }
  function navLink(label, href, active) {
    return '<a href="' + href + '"' + (active ? ' aria-current="page"' : '') + '>' + label + '</a>';
  }
  function brand() {
    return '<a class="brand" href="index.html" aria-label="Miss Abena Wig Fair home"><span class="brand-mark"><span>MA</span></span><span class="brand-name">Miss Abena <small>WIG FAIR</small></span></a>';
  }
  function renderHeader() {
    const type = new URLSearchParams(location.search).get('type');
    const links = [
      navLink('Home', 'index.html', page === 'home'),
      navLink('Shop', 'shop.html', page === 'shop' && !type),
      navLink('Straight Styles', 'shop.html?type=Straight%20Styles', page === 'shop' && type === 'Straight Styles'),
      navLink('Bounce Styles', 'shop.html?type=Bounce%20Styles', page === 'shop' && type === 'Bounce Styles'),
      navLink('Care & Policies', 'care.html', page === 'care'),
      navLink('About', 'about.html', page === 'about'),
      navLink('Contact', 'contact.html', page === 'contact')
    ].join('');
    document.getElementById('site-header').innerHTML =
      '<div class="announcement"><span>MISS ABENA WIG FAIR</span><i></i> BEAUTY IN EVERY STRAND</div>' +
      '<header class="site-header"><div class="header-inner">' + brand() +
      '<button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-nav" aria-label="Open navigation">' + icon('menu') + '</button>' +
      '<nav id="primary-nav" class="primary-nav" aria-label="Main navigation">' + links + '</nav></div></header>';
    const toggle = document.querySelector('.menu-toggle');
    const nav = document.getElementById('primary-nav');
    function closeMenu() {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open navigation');
      toggle.innerHTML = icon('menu');
      nav.classList.remove('is-open');
    }
    toggle.addEventListener('click', function () {
      if (toggle.getAttribute('aria-expanded') === 'true') { closeMenu(); return; }
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'Close navigation');
      toggle.innerHTML = icon('close');
      nav.classList.add('is-open');
    });
    nav.addEventListener('click', function (event) { if (event.target.closest('a')) closeMenu(); });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { closeMenu(); toggle.focus(); }
    });
    window.matchMedia('(min-width: 850px)').addEventListener('change', closeMenu);
  }
  function renderFooter() {
    const typeLinks = Array.from(new Set(products.map(function (product) { return product.type || 'Other Styles'; })))
      .map(function (type) {
        return '<a href="shop.html?type=' + encodeURIComponent(type) + '">' + escapeHTML(type) + '</a>';
      }).join('');
    document.getElementById('site-footer').innerHTML =
      '<footer class="site-footer"><div class="wrap footer-grid"><div>' + brand() +
      '<p>Explore wigs and discover your personal style.</p></div>' +
      '<div><h3>Explore</h3><a href="shop.html">Shop all wigs</a>' + typeLinks + '</div>' +
      '<div><h3>Information</h3><a href="care.html">Wig care &amp; policies</a><a href="about.html">About us</a><a href="contact.html">Contact &amp; enquiries</a></div>' +
      '<div><h3>Connect</h3><p>' + escapeHTML(config.location || 'Location: to be added') + '</p><a href="contact.html">Contact details</a>' + socialLinks() + '</div></div>' +
      '<div class="wrap footer-bottom">© ' + new Date().getFullYear() + ' ' + escapeHTML(config.name) + '</div></footer>';
  }
  function socialLinks() {
    return ['instagram', 'facebook'].map(function (key) {
      const value = config[key];
      if (!value || !/^https:\/\//i.test(value)) return '';
      return '<a href="' + escapeHTML(value) + '" target="_blank" rel="noopener noreferrer">' + key[0].toUpperCase() + key.slice(1) + '</a>';
    }).join('');
  }
  function isAvailable(product) {
    return product.available !== false &&
      !(Number.isInteger(product.stockQuantity) && product.stockQuantity === 0);
  }
  function availabilityLabel(product) {
    if (!isAvailable(product)) return 'Sold out';
    const threshold = Number.isInteger(product.lowStockThreshold) ? product.lowStockThreshold : 2;
    if (Number.isInteger(product.stockQuantity) && product.stockQuantity <= threshold) {
      return 'Only ' + product.stockQuantity + ' left';
    }
    return 'Available';
  }
  function productCard(product) {
    const id = encodeURIComponent(product.id);
    const cover = productImages(product)[0] || { src: '', alt: product.name };
    const available = isAvailable(product);
    return '<article class="product-card"><a class="product-image" href="product.html?id=' + id + '">' +
      '<img src="' + escapeHTML(cover.src) + '" alt="' + escapeHTML(cover.alt) + '" loading="lazy"></a>' +
      '<div class="product-info"><div class="product-category">' + escapeHTML(product.type || product.category) + '</div>' +
      '<h3><a href="product.html?id=' + id + '">' + escapeHTML(product.name) + '</a></h3>' +
      '<p class="availability-status ' + (available ? 'is-available' : 'is-sold-out') + '">' + escapeHTML(availabilityLabel(product)) + '</p>' +
      '<p class="price">' + price(product.price) + '</p><p class="product-description">' + escapeHTML(product.description) + '</p>' +
      '<div class="card-actions"><a class="button button-outline" href="product.html?id=' + id + '">View details</a>' +
      '<button class="order-link" type="button" data-order="' + escapeHTML(product.id) + '">' + icon('message') + (available ? ' Order on WhatsApp' : ' Ask on WhatsApp') + '</button>' +
      (available ? '' : '<a class="restock-card-link" href="product.html?id=' + id + '#restock-request-form">Get a restock alert</a>') +
      '</div></div></article>';
  }
  function orderMessage(product) {
    if (!isAvailable(product)) {
      return 'Hello Miss Abena Wig Fair, I’m interested in ' + product.name + '. I see it is marked sold out. Could you let me know when it may be available again?';
    }
    return 'Hello Miss Abena Wig Fair, I’m interested in ' + product.name + ' (' + price(product.price) + '). Could you please confirm availability and tell me how to order?' +
      (config.sampleCatalogue ? ' This is a sample catalogue enquiry.' : '');
  }
  function openWhatsApp(message) {
    const number = String(config.whatsappNumber || '').trim();
    if (/^[1-9]\d{7,14}$/.test(number)) {
      window.open('https://wa.me/' + number + '?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
      return;
    }
    let dialog = document.getElementById('whatsapp-dialog');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'whatsapp-dialog';
      dialog.className = 'message-dialog';
      dialog.innerHTML = '<h2>WhatsApp contact pending</h2><p>The business number has not been configured yet. You can copy the prepared message below.</p>' +
        '<label for="prepared-message">Prepared message</label><textarea id="prepared-message" rows="5" readonly></textarea>' +
        '<div class="dialog-actions"><button class="button button-dark" type="button" id="copy-message">Copy message</button><button class="button button-outline" type="button" id="close-dialog">Close</button></div><p id="copy-status" role="status"></p>';
      document.body.appendChild(dialog);
      dialog.querySelector('#close-dialog').addEventListener('click', function () { dialog.close(); });
      dialog.querySelector('#copy-message').addEventListener('click', async function () {
        const field = dialog.querySelector('textarea');
        try {
          await navigator.clipboard.writeText(field.value);
          dialog.querySelector('#copy-status').textContent = 'Message copied.';
        } catch (_) {
          field.focus(); field.select();
          dialog.querySelector('#copy-status').textContent = 'Message selected. Copy it using your device’s copy command.';
        }
      });
    }
    dialog.querySelector('textarea').value = message;
    dialog.querySelector('#copy-status').textContent = '';
    dialog.showModal();
  }
  function renderShop() {
    const params = new URLSearchParams(location.search);
    const types = Array.from(new Set(products.map(function (product) { return product.type || 'Other Styles'; })));
    let selectedType = types.includes(params.get('type')) ? params.get('type') : 'All Wigs';
    const search = document.getElementById('product-search');
    const grid = document.getElementById('shop-products');
    const filterGroup = document.querySelector('.filter-group');
    filterGroup.innerHTML = ['All Wigs'].concat(types).map(function (type) {
      return '<button type="button" data-filter="' + escapeHTML(type) + '">' + escapeHTML(type) + '</button>';
    }).join('');
    const buttons = filterGroup.querySelectorAll('[data-filter]');
    function update() {
      const query = search.value.trim().toLowerCase();
      const matches = products.filter(function (p) {
        const details = p.details || {};
        return (selectedType === 'All Wigs' || (p.type || 'Other Styles') === selectedType) &&
          [p.name, p.type, p.category, p.description, details.length, details.laceType, details.color, details.hairType]
            .join(' ').toLowerCase().includes(query);
      });
      buttons.forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.filter === selectedType)); });
      grid.innerHTML = matches.map(productCard).join('');
      document.getElementById('result-count').textContent = matches.length + (matches.length === 1 ? ' style' : ' styles');
      document.getElementById('empty-state').hidden = matches.length > 0;
    }
    buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        selectedType = button.dataset.filter;
        const url = new URL(location.href);
        if (selectedType === 'All Wigs') url.searchParams.delete('type'); else url.searchParams.set('type', selectedType);
        history.replaceState(null, '', url);
        update();
      });
    });
    search.addEventListener('input', update);
    update();
  }
  function renderHomeCollections() {
    const target = document.getElementById('home-collection-grid');
    const types = Array.from(new Set(products.map(function (product) { return product.type || 'Other Styles'; })));
    if (!target || !types.length) return;
    target.innerHTML = types.map(function (type, index) {
      const product = products.find(function (item) { return (item.type || 'Other Styles') === type; });
      const images = product ? productImages(product) : [];
      const cover = images.find(function (image) { return image.src && !image.src.includes('catalogue-placeholder.svg'); }) || images[0];
      const hasSellerPhoto = cover && cover.src && !cover.src.includes('catalogue-placeholder.svg');
      const imageSrc = cover ? cover.src : 'images/products/catalogue-placeholder.svg';
      const imageAlt = hasSellerPhoto
        ? cover.alt || (type + ' wig')
        : 'Seller product photos coming soon for ' + type;
      return '<a class="collection-card" href="shop.html?type=' + encodeURIComponent(type) + '">' +
        '<div class="collection-copy"><span class="eyebrow">STYLE ' + String(index + 1).padStart(2, '0') + '</span>' +
        '<h3>' + escapeHTML(type) + '</h3><span class="collection-link">Explore styles <span data-icon="arrow"></span></span></div>' +
        '<img src="' + escapeHTML(imageSrc) + '" alt="' + escapeHTML(imageAlt) + '" loading="lazy"></a>';
    }).join('');
    renderIcons(target);
  }
  async function renderHomepageReviews() {
    const target = document.getElementById('homepage-reviews');
    if (!target) return;
    const status = document.getElementById('homepage-reviews-status');
    try {
      const response = await fetch('api/reviews');
      const reviews = await response.json();
      if (!response.ok) throw new Error(reviews.error || 'Could not load approved reviews.');
      if (!reviews.length) {
        status.textContent = 'No approved customer reviews yet.';
        return;
      }
      target.innerHTML = reviews.map(function (review) {
        const rating = Number(review.rating);
        const verification = review.verifiedPurchase ? ' · Verified purchase' : '';
        return '<blockquote class="customer-quote"><span class="home-review-stars" role="img" aria-label="' + rating + ' out of 5 stars">' +
          '★'.repeat(rating) + '</span><p>' + escapeHTML(review.comment) + '</p><footer>' +
          escapeHTML(review.name) + ' · ' + escapeHTML(review.productName) + escapeHTML(verification) + '</footer></blockquote>';
      }).join('');
    } catch (error) {
      status.textContent = error.message;
    }
  }
  function renderProduct() {
    const id = new URLSearchParams(location.search).get('id');
    const product = products.find(function (p) { return p.id === id; });
    const target = document.getElementById('product-detail');
    if (!product) {
      target.innerHTML = '<h1>Style not found</h1><p>Explore the collection to find an available listing.</p><a class="button button-dark" href="shop.html">Browse wigs</a>';
      return;
    }
    const images = productImages(product);
    const available = isAvailable(product);
    const details = product.details || {};
    const specifications = [
      ['Length', details.length],
      ['Lace type', details.laceType],
      ['Color', details.color],
      ['Hair type', details.hairType]
    ].filter(function (entry) { return entry[1] && String(entry[1]).trim(); });
    const initialImage = images[0] || { src: '', label: 'Product photo', alt: product.name };
    document.title = product.name + ' | Miss Abena Wig Fair';
    target.innerHTML = '<div class="detail-grid"><div class="product-gallery">' +
      '<div class="gallery-stage"><img class="gallery-main" src="' + escapeHTML(initialImage.src) + '" alt="' + escapeHTML(initialImage.alt || product.name) + '"></div>' +
      '<p class="gallery-current-label">' + escapeHTML(initialImage.label || 'Front view') + '</p>' +
      '<div class="gallery-thumbnails" role="group" aria-label="Product photo angles">' + images.map(function (image, index) {
        const label = image.label || ('View ' + (index + 1));
        return '<button class="gallery-thumbnail" type="button" data-gallery="' + index + '" aria-label="Show ' + escapeHTML(label) + '" aria-pressed="' + String(index === 0) + '">' +
          '<img src="' + escapeHTML(image.src) + '" alt="" loading="lazy"><span>' + escapeHTML(label) + '</span></button>';
      }).join('') + '</div></div>' +
      '<div class="detail-copy"><div class="eyebrow">' + escapeHTML(product.type || product.category) + '</div><h1>' + escapeHTML(product.name) + '</h1>' +
      '<p class="availability-status ' + (available ? 'is-available' : 'is-sold-out') + '">' + escapeHTML(availabilityLabel(product)) + '</p>' +
      '<p class="price">' + price(product.price) + '</p><p>' + escapeHTML(product.description) + '</p>' +
      '<h2>Wig specifications</h2>' + (specifications.length
        ? '<dl class="product-specs">' + specifications.map(function (entry) {
          return '<dt>' + escapeHTML(entry[0]) + '</dt><dd>' + escapeHTML(entry[1]) + '</dd>';
        }).join('') + '</dl>'
        : '<p class="product-specs-empty">Specifications have not been added yet. Ask Miss Abena to confirm details.</p>') +
      ((product.options || []).length
        ? '<h2>Style notes</h2><ul class="style-options">' + product.options.map(function (option) { return '<li>' + escapeHTML(option) + '</li>'; }).join('') + '</ul>'
        : '') +
      (config.sampleCatalogue ? '<p class="sample-note">Sample listing · Image, details and price are illustrative.</p>' : '') +
      '<div class="detail-actions">' + (available
        ? '<a class="button button-dark" href="checkout.html?id=' + encodeURIComponent(product.id) + '">Checkout and pay</a>'
        : '<button class="button button-dark" type="button" disabled>Sold out</button>') +
      '<button class="button button-outline" type="button" data-order="' + escapeHTML(product.id) + '">' + icon('message') + (available ? ' Enquire on WhatsApp' : ' Ask about restock') + '</button></div></div></div>' +
      (available ? '' :
        '<section class="restock-signup"><h2>Get a restock alert</h2>' +
        '<p>Leave your Ghana phone number and Miss Abena can contact you manually on WhatsApp when this wig is available. This request does not reserve the wig.</p>' +
        '<form id="restock-request-form" class="restock-request-form"><label for="restock-phone">Ghana phone number</label>' +
        '<input id="restock-phone" name="phone" type="tel" autocomplete="tel" placeholder="059 291 3124" maxlength="24" required>' +
        '<label class="review-buyer-confirm"><input name="consent" type="checkbox" required>' +
        '<span>I agree to be contacted on WhatsApp about this wig. My number will be used only for this restock request.</span></label>' +
        '<button class="button button-dark" type="submit">Request a restock alert</button>' +
        '<p class="review-status"><a class="text-link" href="care.html#privacy-title">Read the privacy notice</a>.</p>' +
        '<p id="restock-request-status" class="review-status" role="status" aria-live="polite"></p></form></section>') +
      '<section class="product-reviews" aria-labelledby="product-reviews-title"><h2 id="product-reviews-title">Customer reviews</h2>' +
      '<p id="reviews-load-status" class="review-status" role="status" aria-live="polite">Loading reviews...</p><div id="product-review-list"></div>' +
      '<form id="product-review-form" class="product-review-form"><h3>Share your experience</h3>' +
      '<p>Reviews are checked by an admin before they appear. Add your paid order reference and checkout email or phone for automatic purchase verification; otherwise your buyer-confirmed review can still be submitted for manual approval.</p>' +
      '<label for="review-name">Name to display</label><input id="review-name" name="name" maxlength="60" required>' +
      '<label for="review-rating">Rating</label><select id="review-rating" name="rating" required><option value="" selected disabled>Choose a rating</option>' +
      '<option value="5">5 stars</option><option value="4">4 stars</option><option value="3">3 stars</option><option value="2">2 stars</option><option value="1">1 star</option></select>' +
      '<label for="review-comment">Your review</label><textarea id="review-comment" name="comment" rows="4" minlength="10" maxlength="1000" required></textarea>' +
      '<label for="review-order-reference">Paid order reference (optional)</label><input id="review-order-reference" name="orderReference" maxlength="100">' +
      '<label for="review-purchase-contact">Checkout email or Ghana phone (optional)</label><input id="review-purchase-contact" name="purchaseContact" maxlength="254">' +
      '<label class="review-buyer-confirm"><input name="purchased" type="checkbox" required><span>I bought this wig from Miss Abena Wig Fair and this review is genuine.</span></label>' +
      '<button class="button button-dark" type="submit">Submit review</button><p id="review-submit-status" class="review-status" role="status" aria-live="polite"></p></form></section>';

    const restockForm = target.querySelector('#restock-request-form');
    if (restockForm) {
      const restockStatus = target.querySelector('#restock-request-status');
      if (location.hash === '#restock-request-form') restockForm.scrollIntoView({ block: 'center' });
      restockForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!restockForm.reportValidity()) return;
        const values = new FormData(restockForm);
        const button = restockForm.querySelector('button[type="submit"]');
        button.disabled = true;
        restockStatus.textContent = 'Saving your request...';
        try {
          const response = await fetch('api/products/' + encodeURIComponent(product.id) + '/restock-requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phone: String(values.get('phone')).trim(),
              consent: values.has('consent')
            })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || 'Could not save your restock request.');
          restockForm.reset();
          restockStatus.textContent = result.alreadyRequested
            ? 'Your request is already on the list. Miss Abena will contact you when possible.'
            : 'Request saved. Miss Abena can contact you on WhatsApp when this wig is available.';
        } catch (error) {
          restockStatus.textContent = error.message;
        } finally {
          button.disabled = false;
        }
      });
    }

    const reviewList = target.querySelector('#product-review-list');
    const reviewLoadStatus = target.querySelector('#reviews-load-status');
    const reviewForm = target.querySelector('#product-review-form');
    const reviewSubmitStatus = target.querySelector('#review-submit-status');
    async function loadProductReviews() {
      try {
        const response = await fetch('api/products/' + encodeURIComponent(product.id) + '/reviews');
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load reviews.');
        reviewList.innerHTML = result.length ? result.map(function (review) {
          const reviewDate = new Date(review.createdAt);
          const dateText = Number.isNaN(reviewDate.getTime()) ? '' : reviewDate.toLocaleDateString();
          return '<article class="product-review"><div class="product-review-heading"><div><h3>' + escapeHTML(review.name) +
            '</h3><p>' + escapeHTML(dateText) + (review.verifiedPurchase ? ' · Verified purchase' : '') +
            '</p></div><strong aria-label="' + Number(review.rating) + ' out of 5 stars">' + '★'.repeat(Number(review.rating)) + '</strong></div>' +
            '<p>' + escapeHTML(review.comment) + '</p></article>';
        }).join('') : '<p>No approved reviews yet. Be the first to share your experience.</p>';
        reviewLoadStatus.textContent = '';
      } catch (error) {
        reviewLoadStatus.textContent = error.message;
      }
    }

    reviewForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!reviewForm.reportValidity()) return;
      const values = new FormData(reviewForm);
      const button = reviewForm.querySelector('button[type="submit"]');
      button.disabled = true;
      reviewSubmitStatus.textContent = 'Submitting review...';
      try {
        const response = await fetch('api/products/' + encodeURIComponent(product.id) + '/reviews', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: String(values.get('name')).trim(),
            rating: Number(values.get('rating')),
            comment: String(values.get('comment')).trim(),
            purchased: values.has('purchased'),
            orderReference: String(values.get('orderReference') || '').trim(),
            purchaseContact: String(values.get('purchaseContact') || '').trim()
          })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not submit your review.');
        reviewForm.reset();
        reviewSubmitStatus.textContent = result.verifiedPurchase
          ? 'Paid order verified. Your review is waiting for admin approval.'
          : 'Review submitted. The shop will check it before it appears publicly.';
      } catch (error) {
        reviewSubmitStatus.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });
    loadProductReviews();
  }
  async function renderCarePolicy() {
    try {
      const response = await fetch('api/returns-policy');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load the current returns information.');
      document.getElementById('returns-policy-copy').textContent = result.policy;
    } catch (_) {
      document.getElementById('returns-policy-copy').textContent =
        'The latest return terms could not be loaded. Please contact Miss Abena before ordering.';
    }
  }
  function renderContact() {
    document.getElementById('general-whatsapp').addEventListener('click', function () {
      openWhatsApp('Hello Miss Abena Wig Fair, I would like to enquire about your wig collection.');
    });
    const details = document.getElementById('contact-details');
    [['Phone', config.phone], ['Email', config.email], ['Location', config.location]].forEach(function (entry) {
      const term = document.createElement('dt'); term.textContent = entry[0];
      const value = document.createElement('dd'); value.textContent = entry[1] || 'To be added';
      details.append(term, value);
    });
    document.getElementById('social-links').innerHTML = socialLinks() || '<p class="sample-note">Social media links: to be added.</p>';
    document.getElementById('contact-form').addEventListener('submit', function (event) {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      openWhatsApp('Hello Miss Abena Wig Fair, my name is ' + data.get('name').trim() + '.\nEmail: ' + data.get('email').trim() + '\n' + data.get('message').trim());
    });
  }
  async function initialise() {
    try {
      const response = await fetch('api/products');
      if (response.ok) products = await response.json();
    } catch (_) {
      // Static preview fallback: use js/products.js.
    }
    renderHeader();
    renderFooter();
    if (!config.sampleCatalogue) {
      document.querySelectorAll('[data-sample-catalogue]').forEach(function (note) { note.hidden = true; });
    }
    if (page === 'home') {
      document.getElementById('featured-products').innerHTML = products.filter(function (p) { return p.featured; }).map(productCard).join('');
      renderHomeCollections();
      renderHomepageReviews();
    }
    if (page === 'shop') renderShop();
    if (page === 'product') renderProduct();
    if (page === 'care') renderCarePolicy();
    if (page === 'contact') renderContact();
    renderIcons();
    document.addEventListener('click', function (event) {
      const thumbnail = event.target.closest('[data-gallery]');
      if (thumbnail) {
        const gallery = thumbnail.closest('.product-gallery');
        const product = products.find(function (item) { return item.id === new URLSearchParams(location.search).get('id'); });
        const image = product && productImages(product)[Number(thumbnail.dataset.gallery)];
        if (image) {
          gallery.querySelector('.gallery-main').src = image.src;
          gallery.querySelector('.gallery-main').alt = image.alt || product.name;
          gallery.querySelector('.gallery-current-label').textContent = image.label || 'Product view';
          gallery.querySelectorAll('[data-gallery]').forEach(function (button) {
            button.setAttribute('aria-pressed', String(button === thumbnail));
          });
        }
        return;
      }
      const button = event.target.closest('[data-order]');
      if (!button) return;
      const product = products.find(function (p) { return p.id === button.dataset.order; });
      if (product) openWhatsApp(orderMessage(product));
    });
  }
  initialise();
})();
