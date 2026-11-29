(function () {
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var header = document.querySelector('[data-header]');
  var menu = document.querySelector('[data-menu]');

  function onScroll() {
    if (!header) return;
    if (window.scrollY > 12) header.classList.add('is-solid');
    else header.classList.remove('is-solid');
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  function openMenu() {
    if (!menu) return;
    menu.removeAttribute('hidden');
    document.body.classList.add('menu-open');
    var closeBtn = menu.querySelector('[data-menu-close]');
    if (closeBtn) closeBtn.focus();
  }

  function closeMenu() {
    if (!menu) return;
    menu.setAttribute('hidden', '');
    document.body.classList.remove('menu-open');
  }

  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-menu-open]')) {
      event.preventDefault();
      openMenu();
      return;
    }
    if (event.target.closest('[data-menu-close]')) {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.target.closest('[data-menu] a')) closeMenu();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeMenu();
  });

  document.querySelectorAll('[data-qty]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var wrap = btn.closest('.stepper');
      var input = wrap && wrap.querySelector('input');
      if (!input) return;
      var next = Math.max(1, (Number(input.value) || 1) + Number(btn.getAttribute('data-qty')));
      input.value = String(next);
    });
  });

  function syncProduct(root) {
    var selected = root.querySelector('input[name="id"]:checked');
    if (!selected) return;
    var title = selected.dataset.title || '';
    var role = selected.dataset.role || '';
    var copy = selected.dataset.copy || '';
    var price = selected.dataset.price || 'Tarif configuré sur Shopify';
    var focus = selected.dataset.focus || 'center';
    var titleEl = root.querySelector('[data-product-title]');
    var roleEl = root.querySelector('[data-product-role]');
    var textEl = root.querySelector('[data-product-text]');
    var priceEl = root.querySelector('[data-price]');
    var photo = root.querySelector('[data-variant-photo]');
    if (titleEl && title) titleEl.textContent = title;
    if (roleEl) roleEl.textContent = role;
    if (textEl && copy) textEl.textContent = copy;
    if (priceEl) priceEl.textContent = price;
    if (photo) photo.setAttribute('data-focus', focus);
    var stickyTitle = document.querySelector('[data-sticky-title]');
    var stickyPrice = document.querySelector('[data-sticky-price]');
    if (stickyTitle && title) stickyTitle.textContent = title;
    if (stickyPrice) stickyPrice.textContent = price;
  }

  document.querySelectorAll('[data-product-buy]').forEach(function (root) {
    root.querySelectorAll('input[name="id"]').forEach(function (input) {
      input.addEventListener('change', function () { syncProduct(root); });
    });
    syncProduct(root);

    var form = root.querySelector('[data-product-form], form.product-form');
    if (!form) return;
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var selected = root.querySelector('input[name="id"]:checked');
      var qtyInput = form.querySelector('[name="quantity"]');
      var qty = Math.max(1, Number(qtyInput && qtyInput.value) || 1);
      var status = root.querySelector('[data-form-status]');
      var submit = form.querySelector('[type="submit"]');
      if (!selected || !window.HaircutCart) return;
      if (submit) submit.disabled = true;
      if (status) status.textContent = '';

      var preview = document.body.dataset.preview === 'true';
      var done = function () {
        if (status) status.textContent = 'Ajouté au panier.';
        window.HaircutCart.open();
      };
      var fail = function (err) {
        if (status) status.textContent = err && err.message ? err.message : 'Ajout impossible.';
      };
      var always = function () {
        if (submit) submit.disabled = false;
      };

      if (preview) {
        window.HaircutCart.addPreview({
          key: selected.value,
          title: selected.dataset.title || selected.value,
          subtitle: selected.dataset.role || '',
          image: selected.dataset.image || '',
          priceLabel: selected.dataset.price || 'Tarif configuré sur Shopify'
        }, qty).then(done).catch(fail).then(always);
        return;
      }

      if (!/^\d+$/.test(selected.value)) {
        if (status) status.textContent = 'Associez un produit Shopify pour activer l’achat.';
        always();
        return;
      }
      window.HaircutCart.addShopify(selected.value, qty).then(done).catch(fail).then(always);
    });
  });

  document.querySelectorAll('[data-choose]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var handle = btn.getAttribute('data-choose');
      var input = document.querySelector('[data-product-buy] input[data-handle="' + handle + '"]');
      if (input) {
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      var target = document.getElementById('produit');
      if (target) target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    });
  });

  var stickyAdd = document.querySelector('[data-sticky-add]');
  if (stickyAdd) {
    stickyAdd.addEventListener('click', function () {
      var submit = document.querySelector('[data-product-buy] [data-add]');
      if (submit) submit.click();
    });
  }

  var sticky = document.querySelector('[data-sticky-cta]');
  var addBtn = document.querySelector('[data-product-buy] [data-add]');
  var footer = document.querySelector('.site-footer');
  var heroTrack = document.querySelector('[data-hero-track]');
  if (sticky) {
    var hideFor = new Set();
    var syncSticky = function () {
      var heroStill = false;
      var arena = document.getElementById('arena');
      if (arena) {
        var arenaRect = arena.getBoundingClientRect();
        if (arenaRect.bottom > window.innerHeight * 0.55) heroStill = true;
      }
      if (heroTrack) {
        var rect = heroTrack.getBoundingClientRect();
        heroStill = heroStill || rect.bottom > window.innerHeight * 0.72;
      }
      sticky.classList.toggle('is-dormant', heroStill);
      sticky.classList.toggle('is-hidden', !heroStill && hideFor.size > 0);
    };
    if ('IntersectionObserver' in window) {
      var watcher = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) hideFor.add(entry.target);
          else hideFor.delete(entry.target);
        });
        syncSticky();
      }, { threshold: 0.35 });
      if (addBtn) watcher.observe(addBtn);
      if (footer) watcher.observe(footer);
    }
    window.addEventListener('scroll', syncSticky, { passive: true });
    syncSticky();
  }

  document.querySelectorAll('img[data-fallback-text]').forEach(function (img) {
    img.addEventListener('error', function () {
      var span = document.createElement('span');
      span.className = 'brand-text';
      span.textContent = img.getAttribute('data-fallback-text') || img.alt || 'HAIRCUT';
      img.replaceWith(span);
    });
  });
})();
