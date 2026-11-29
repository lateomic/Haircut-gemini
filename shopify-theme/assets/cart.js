/* Cart drawer. Shopify Cart AJAX on the storefront, local state in the preview. */
(function () {
  var preview = document.body && document.body.dataset.preview === 'true';
  var drawer = document.querySelector('[data-cart-drawer]');
  var bodyEl = document.querySelector('[data-cart-body]');
  var foot = document.querySelector('[data-cart-foot]');
  var totalEl = document.querySelector('[data-cart-total]');
  var countEls = document.querySelectorAll('[data-cart-count]');
  var lastFocus = null;

  var previewState = { count: 0, totalLabel: 'Calculé dans Shopify', items: [] };

  function routesRoot() {
    var routes = window.Shopify && window.Shopify.routes;
    var root = routes && routes.root ? routes.root : '/';
    return root.endsWith('/') ? root : root + '/';
  }

  function formatMoney(cents, currency) {
    var value = (Number(cents) || 0) / 100;
    try {
      return new Intl.NumberFormat('fr-FR', {
        style: 'currency',
        currency: currency || 'EUR'
      }).format(value);
    } catch (err) {
      return value.toFixed(2) + ' ' + (currency || '');
    }
  }

  function normalize(cart) {
    var currency = cart.currency || 'EUR';
    return {
      count: cart.item_count || 0,
      totalLabel: formatMoney(cart.total_price || 0, currency),
      items: (cart.items || []).map(function (item) {
        var subtitle = item.variant_title && item.variant_title !== 'Default Title' ? item.variant_title : '';
        var cents = item.final_line_price != null ? item.final_line_price : item.line_price;
        return {
          key: item.key,
          title: item.product_title || item.title || '',
          subtitle: subtitle,
          quantity: item.quantity,
          image: item.image || '',
          priceLabel: formatMoney(cents, currency),
          url: item.url || ''
        };
      })
    };
  }

  function setCount(n) {
    countEls.forEach(function (el) {
      el.textContent = String(n);
      if (n > 0) el.removeAttribute('hidden');
      else el.setAttribute('hidden', '');
    });
  }

  function lineMarkup(item) {
    var img = item.image
      ? '<img src="' + escapeAttr(item.image) + '" alt="">'
      : '<span class="line__ph" aria-hidden="true"></span>';
    var sub = item.subtitle ? '<p class="line__sub">' + escapeHtml(item.subtitle) + '</p>' : '';
    return (
      '<article class="line" data-line="' + escapeAttr(item.key) + '">' +
        img +
        '<div class="line__copy">' +
          '<h3>' + escapeHtml(item.title) + '</h3>' +
          sub +
          '<p class="line__price">' + escapeHtml(item.priceLabel) + '</p>' +
        '</div>' +
        '<div class="stepper stepper--mini">' +
          '<button type="button" data-line-qty="-1" aria-label="Diminuer la quantité">−</button>' +
          '<span>' + item.quantity + '</span>' +
          '<button type="button" data-line-qty="1" aria-label="Augmenter la quantité">+</button>' +
        '</div>' +
        '<button type="button" class="line__remove" data-line-remove>Retirer</button>' +
      '</article>'
    );
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/"/g, '&quot;');
  }

  function render(state) {
    if (!bodyEl) return;
    setCount(state.count || 0);
    if (!state.items.length) {
      bodyEl.innerHTML =
        '<div class="drawer__empty">' +
          '<p>Votre panier est vide.</p>' +
          '<a href="#produit" data-cart-close>Continuer</a>' +
        '</div>';
      if (foot) foot.setAttribute('hidden', '');
      return;
    }
    bodyEl.innerHTML = state.items.map(lineMarkup).join('');
    if (foot) foot.removeAttribute('hidden');
    if (totalEl) totalEl.textContent = state.totalLabel || 'Calculé dans Shopify';
  }

  async function refresh() {
    if (preview) {
      previewState.count = previewState.items.reduce(function (sum, item) { return sum + item.quantity; }, 0);
      previewState.totalLabel = 'Calculé dans Shopify';
      render(previewState);
      return previewState;
    }
    var res = await fetch(routesRoot() + 'cart.js', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('Panier indisponible.');
    var state = normalize(await res.json());
    render(state);
    return state;
  }

  async function change(key, quantity) {
    if (preview) {
      previewState.items = previewState.items
        .map(function (item) {
          if (item.key !== key) return item;
          return Object.assign({}, item, { quantity: quantity });
        })
        .filter(function (item) { return item.quantity > 0; });
      await refresh();
      return;
    }
    var res = await fetch(routesRoot() + 'cart/change.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ id: key, quantity: quantity })
    });
    if (!res.ok) {
      var err = await res.json().catch(function () { return {}; });
      throw new Error(err.description || err.message || 'Quantité impossible.');
    }
    render(normalize(await res.json()));
  }

  function focusable() {
    if (!drawer) return [];
    return Array.prototype.slice.call(
      drawer.querySelectorAll('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')
    ).filter(function (el) { return !el.hasAttribute('hidden'); });
  }

  function open() {
    if (!drawer) return;
    lastFocus = document.activeElement;
    drawer.removeAttribute('hidden');
    document.body.classList.add('drawer-open');
    requestAnimationFrame(function () { drawer.classList.add('is-open'); });
    var closeBtn = drawer.querySelector('[data-cart-close].drawer__close');
    if (closeBtn) closeBtn.focus();
  }

  function close() {
    if (!drawer || drawer.hasAttribute('hidden')) return;
    drawer.classList.remove('is-open');
    document.body.classList.remove('drawer-open');
    var done = function () {
      drawer.setAttribute('hidden', '');
      drawer.removeEventListener('transitionend', done);
    };
    drawer.addEventListener('transitionend', done);
    window.setTimeout(done, 500);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  async function addShopify(id, quantity) {
    var res = await fetch(routesRoot() + 'cart/add.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ items: [{ id: Number(id), quantity: quantity }] })
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.description || data.message || 'Impossible d’ajouter cet article.');
    await refresh();
  }

  function addPreview(item, quantity) {
    var found = previewState.items.find(function (entry) { return entry.key === item.key; });
    if (found) found.quantity += quantity;
    else previewState.items.push(Object.assign({}, item, { quantity: quantity }));
    return refresh();
  }

  document.addEventListener('click', function (event) {
    var openBtn = event.target.closest('[data-cart-open]');
    if (openBtn) {
      event.preventDefault();
      open();
      return;
    }
    if (event.target.closest('[data-cart-close]')) {
      event.preventDefault();
      close();
      return;
    }
    var qtyBtn = event.target.closest('[data-line-qty]');
    var removeBtn = event.target.closest('[data-line-remove]');
    if (!qtyBtn && !removeBtn) return;
    var line = event.target.closest('[data-line]');
    if (!line) return;
    var key = line.getAttribute('data-line');
    var stateItems = preview ? previewState.items : null;
    var currentQty = 1;
    var qtyNode = line.querySelector('.stepper span');
    if (qtyNode) currentQty = Number(qtyNode.textContent) || 1;
    if (!preview && stateItems == null) {
      /* quantity text is the source of truth for the next request */
    }
    var next = removeBtn ? 0 : currentQty + Number(qtyBtn.getAttribute('data-line-qty'));
    if (next < 0) next = 0;
    change(key, next).catch(function (err) {
      var empty = bodyEl && bodyEl.querySelector('.drawer__empty p');
      if (empty) empty.textContent = err.message;
    });
  });

  document.addEventListener('keydown', function (event) {
    if (!drawer || drawer.hasAttribute('hidden')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    var nodes = focusable();
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  window.HaircutCart = {
    open: open,
    close: close,
    refresh: refresh,
    addShopify: addShopify,
    addPreview: addPreview
  };

  refresh().catch(function () { render({ count: 0, items: [], totalLabel: '' }); });
})();
