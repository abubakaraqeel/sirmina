/* Sirmina theme.js - vanilla, no dependencies */
(() => {
  'use strict';

  const S = window.Sirmina || { routes: {}, strings: {} };
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------------- utils */
  const debounce = (fn, wait = 300) => {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
  };

  const formatMoney = (cents, format = S.moneyFormat || '{{amount}}') => {
    if (typeof cents === 'string') cents = cents.replace('.', '');
    const value = Number(cents) / 100;
    const fmt = (n, decimals, thousands = ',', dec = '.') => {
      const parts = n.toFixed(decimals).split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
      return decimals ? parts.join(dec) : parts[0];
    };
    return format.replace(/\{\{\s*(\w+)\s*\}\}/, (_, key) => {
      switch (key) {
        case 'amount_no_decimals': return fmt(value, 0);
        case 'amount_with_comma_separator': return fmt(value, 2, '.', ',');
        case 'amount_no_decimals_with_comma_separator': return fmt(value, 0, '.');
        case 'amount_with_apostrophe_separator': return fmt(value, 2, "'");
        case 'amount_with_space_separator': return fmt(value, 2, ' ', ',');
        default: return fmt(value, 2);
      }
    });
  };

  const toast = (msg) => {
    const el = $('[data-toast]');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('is-visible'), 2600);
  };

  const parseSection = (html, sectionId) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return doc.querySelector(`[data-section-render="${sectionId}"]`) || doc.body.firstElementChild;
  };

  /* ---------------------------------------------------- overlay & focus */
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  document.body.appendChild(overlay);
  let openLayer = null;
  let lastFocus = null;

  const focusable = (el) => $$('a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])', el)
    .filter((n) => n.offsetParent !== null || n === document.activeElement);

  const openLayerEl = (el, { focusSel } = {}) => {
    if (!el) return;
    if (openLayer && openLayer !== el) closeLayer();
    lastFocus = document.activeElement;
    openLayer = el;
    el.classList.add('is-open');
    el.removeAttribute('aria-hidden');
    overlay.classList.add('is-visible');
    document.documentElement.style.overflow = 'hidden';
    const target = (focusSel && $(focusSel, el)) || focusable(el)[0];
    if (target) setTimeout(() => target.focus({ preventScroll: true }), 80);
    $$(`[aria-controls="${el.id}"]`).forEach((b) => b.setAttribute('aria-expanded', 'true'));
  };

  const closeLayer = () => {
    if (!openLayer) return;
    const el = openLayer;
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
    overlay.classList.remove('is-visible');
    document.documentElement.style.overflow = '';
    $$(`[aria-controls="${el.id}"]`).forEach((b) => b.setAttribute('aria-expanded', 'false'));
    openLayer = null;
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  };

  overlay.addEventListener('click', closeLayer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLayer();
    if (e.key === 'Tab' && openLayer) {
      const items = focusable(openLayer);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-open]');
    if (opener) {
      const target = document.getElementById(opener.dataset.open);
      if (target) {
        e.preventDefault();
        openLayerEl(target, { focusSel: opener.dataset.focus });
      }
      return;
    }
    if (e.target.closest('[data-close]')) {
      e.preventDefault();
      closeLayer();
    }
  });

  /* ------------------------------------------------------------- header */
  const initHeader = () => {
    const wrap = $('[data-header]');
    if (!wrap) return;
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      wrap.classList.toggle('is-scrolled', y > 30);
      if (wrap.dataset.sticky === 'smart') {
        wrap.classList.toggle('is-hidden', y > lastY && y > 400 && !openLayer);
      }
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  };

  /* --------------------------------------------------- predictive search */
  const initSearch = () => {
    const input = $('[data-predictive-input]');
    const results = $('[data-predictive-results]');
    if (!input || !results) return;
    let controller;
    const run = debounce(async () => {
      const q = input.value.trim();
      if (!q) { results.innerHTML = ''; return; }
      if (controller) controller.abort();
      controller = new AbortController();
      try {
        const url = `${S.routes.predictiveSearch}?q=${encodeURIComponent(q)}&resources[type]=product,collection,page,query&resources[limit]=6&section_id=predictive-search`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(res.status);
        const html = await res.text();
        const node = parseSection(html, 'predictive-search');
        results.innerHTML = node ? node.innerHTML : '';
      } catch (err) {
        if (err.name !== 'AbortError') results.innerHTML = '';
      }
    }, 260);
    input.addEventListener('input', run);
  };

  /* ---------------------------------------------------------------- cart */
  const Cart = {
    sectionIds() {
      return $$('[data-cart-section]').map((n) => n.dataset.sectionRender).filter((v, i, a) => v && a.indexOf(v) === i);
    },

    render(sections) {
      if (!sections) return;
      Object.entries(sections).forEach(([id, html]) => {
        if (!html) return;
        const fresh = parseSection(html, id);
        $$(`[data-section-render="${id}"]`).forEach((el) => {
          if (fresh) el.innerHTML = fresh.innerHTML;
        });
      });
      Cart.bindNote();
    },

    async refreshCount(count) {
      if (typeof count !== 'number') {
        const res = await fetch(`${S.routes.cart}.js`);
        const cart = await res.json();
        count = cart.item_count;
      }
      $$('[data-cart-count]').forEach((el) => {
        el.textContent = count > 0 ? count : '';
        el.dataset.count = count;
        el.classList.remove('is-bumped');
        void el.offsetWidth;
        el.classList.add('is-bumped');
        setTimeout(() => el.classList.remove('is-bumped'), 400);
      });
    },

    async post(url, body) {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok || data.status) throw data;
      return data;
    },

    async add(form, button) {
      const fd = new FormData(form);
      const ids = Cart.sectionIds();
      if (ids.length) {
        fd.append('sections', ids.join(','));
        fd.append('sections_url', window.location.pathname);
      }
      button && button.classList.add('is-loading');
      try {
        const res = await fetch(`${S.routes.cartAdd}.js`, {
          method: 'POST',
          headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
          body: fd
        });
        const data = await res.json();
        if (!res.ok || data.status) throw data;
        if (S.cartType !== 'drawer' || !$('#CartDrawer')) {
          window.location.href = S.routes.cart;
          return;
        }
        Cart.render(data.sections);
        await Cart.refreshCount();
        openLayerEl($('#CartDrawer'));
        if (button) {
          const label = button.querySelector('[data-label]');
          if (label) {
            const prev = label.textContent;
            label.textContent = S.strings.added;
            setTimeout(() => { label.textContent = prev; }, 1800);
          }
        }
      } catch (err) {
        toast((err && (err.description || err.message)) || S.strings.error);
      } finally {
        button && button.classList.remove('is-loading');
      }
    },

    async change(line, quantity, lineEl) {
      lineEl && lineEl.classList.add('is-updating');
      try {
        const data = await Cart.post(`${S.routes.cartChange}.js`, {
          line, quantity,
          sections: Cart.sectionIds(),
          sections_url: window.location.pathname
        });
        Cart.render(data.sections);
        Cart.refreshCount(data.item_count);
        const original = lineEl && Number(lineEl.dataset.quantity);
        if (lineEl && quantity > 0) {
          const updated = data.items[line - 1];
          if (updated && updated.quantity < quantity) toast(S.strings.error);
        }
        return original;
      } catch (err) {
        toast((err && err.description) || S.strings.error);
        lineEl && lineEl.classList.remove('is-updating');
      }
    },

    async update(payload) {
      const data = await Cart.post(`${S.routes.cartUpdate}.js`, {
        ...payload,
        sections: Cart.sectionIds(),
        sections_url: window.location.pathname
      });
      Cart.render(data.sections);
      return data;
    },

    bindNote() {
      $$('[data-cart-note]').forEach((ta) => {
        if (ta.dataset.bound) return;
        ta.dataset.bound = '1';
        ta.addEventListener('input', debounce(() => {
          fetch(`${S.routes.cartUpdate}.js`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ note: ta.value })
          });
        }, 500));
      });
    }
  };

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (form.matches('form[action*="/cart/add"]') && !form.hasAttribute('data-no-ajax')) {
      e.preventDefault();
      const button = form.querySelector('[type="submit"]');
      Cart.add(form, button);
    }
    if (form.matches('[data-discount-form]')) {
      e.preventDefault();
      const input = form.querySelector('input');
      const code = input.value.trim();
      if (!code) return;
      const existing = $$('[data-discount-code]').map((n) => n.dataset.discountCode);
      const codes = [...new Set([...existing, code])].join(',');
      Cart.update({ discount: codes }).then((cart) => {
        const applied = (cart.discount_codes || []).find((d) => d.code.toLowerCase() === code.toLowerCase());
        if (applied && !applied.applicable) toast(form.dataset.invalid || S.strings.error);
      }).catch(() => toast(S.strings.error));
    }
  });

  document.addEventListener('click', (e) => {
    const remove = e.target.closest('[data-line-remove]');
    if (remove) {
      e.preventDefault();
      Cart.change(Number(remove.dataset.lineRemove), 0, remove.closest('[data-line]'));
      return;
    }
    const step = e.target.closest('[data-line-step]');
    if (step) {
      e.preventDefault();
      const lineEl = step.closest('[data-line]');
      const current = Number(lineEl.dataset.quantity);
      const next = Math.max(0, current + Number(step.dataset.lineStep));
      Cart.change(Number(lineEl.dataset.index), next, lineEl);
      return;
    }
    const removeCode = e.target.closest('[data-discount-remove]');
    if (removeCode) {
      e.preventDefault();
      const code = removeCode.dataset.discountRemove;
      const codes = $$('[data-discount-code]').map((n) => n.dataset.discountCode).filter((c) => c !== code).join(',');
      Cart.update({ discount: codes }).catch(() => toast(S.strings.error));
      return;
    }
    const back = e.target.closest('[data-back]');
    if (back) {
      let sameSite = false;
      try { sameSite = document.referrer && new URL(document.referrer).origin === window.location.origin; } catch (_) { /* ignore */ }
      if (sameSite && window.history.length > 1) {
        e.preventDefault();
        window.history.back();
      }
      return;
    }
    const cartLink = e.target.closest('[data-cart-toggle]');
    if (cartLink && S.cartType === 'drawer' && $('#CartDrawer')) {
      e.preventDefault();
      openLayerEl($('#CartDrawer'));
    }
  });

  document.addEventListener('change', (e) => {
    const input = e.target.closest('[data-line-qty]');
    if (input) {
      const lineEl = input.closest('[data-line]');
      Cart.change(Number(lineEl.dataset.index), Math.max(0, parseInt(input.value, 10) || 0), lineEl);
    }
  });

  /* -------------------------------------------------- quantity steppers */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-qty-step]');
    if (!btn) return;
    const input = btn.closest('[data-qty]').querySelector('input');
    const min = Number(input.min) || 1;
    const max = input.max ? Number(input.max) : Infinity;
    const next = Math.min(max, Math.max(min, (parseInt(input.value, 10) || min) + Number(btn.dataset.qtyStep)));
    input.value = next;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });

  /* ------------------------------------------------------ variant picker */
  const initProduct = (root) => {
    const dataEl = $('[data-product-json]', root);
    if (!dataEl) return;
    const product = JSON.parse(dataEl.textContent);
    const form = $('[data-buy] form', root);
    const idInput = form && form.querySelector('[name="id"]');
    const picker = $('[data-variant-picker]', root);
    const priceEl = $('[data-price]', root);
    const buttons = $$('[data-atc]', document);
    const stock = $('[data-stock]', root);
    const sku = $('[data-sku]', root);

    const render = (variant) => {
      buttons.forEach((btn) => {
        const label = btn.querySelector('[data-label]');
        if (!variant) {
          btn.disabled = true;
          if (label) label.textContent = S.strings.unavailable;
        } else {
          btn.disabled = !variant.available;
          if (label) label.textContent = variant.available ? S.strings.addToCart : S.strings.soldOut;
        }
      });
      if (!variant) return;
      if (idInput) idInput.value = variant.id;
      $$('[data-sticky-id]').forEach((i) => { i.value = variant.id; });
      if (priceEl) {
        const compare = variant.compare_at_price > variant.price
          ? `<s class="price__compare">${formatMoney(variant.compare_at_price)}</s>` : '';
        const save = variant.compare_at_price > variant.price
          ? `<span class="price__save">${priceEl.dataset.saveLabel || 'Save'} ${formatMoney(variant.compare_at_price - variant.price)}</span>` : '';
        priceEl.innerHTML = `<span class="price">${compare}${formatMoney(variant.price)}</span>${save}`;
      }
      $$('[data-sticky-price]').forEach((n) => { n.textContent = formatMoney(variant.price); });
      if (sku) sku.textContent = variant.sku || '';
      if (stock) {
        stock.classList.toggle('is-out', !variant.available);
        stock.textContent = variant.available ? stock.dataset.in : stock.dataset.out;
      }
      const shots = $$('[data-gallery-variant]', root);
      if (shots.length) {
        shots.forEach((m) => { m.hidden = m.dataset.galleryVariant !== String(variant.id); });
        const first = shots.find((m) => !m.hidden);
        if (first && window.innerWidth < 990) first.parentElement.scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
      $$('[data-variant-art]', root).forEach((img) => {
        try {
          const map = JSON.parse(img.dataset.variantArt);
          if (map[variant.id]) img.src = map[variant.id];
        } catch (_) { /* ignore */ }
      });
      if (variant.featured_media) {
        const media = $(`[data-media-id="${variant.featured_media.id}"]`, root);
        if (media && window.innerWidth < 990) media.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
      }
      const url = new URL(window.location.href);
      url.searchParams.set('variant', variant.id);
      window.history.replaceState({}, '', url.toString());
    };

    const markAvailability = () => {
      if (!picker) return;
      const selected = $$('fieldset', picker).map((fs) => (fs.querySelector('input:checked') || {}).value);
      $$('fieldset', picker).forEach((fs, idx) => {
        $$('input', fs).forEach((input) => {
          const probe = selected.slice();
          probe[idx] = input.value;
          const match = product.variants.find((v) => v.options.every((o, i) => o === probe[i]));
          input.classList.toggle('is-unavailable', !match || !match.available);
        });
      });
    };

    if (picker) {
      picker.addEventListener('change', () => {
        const selected = $$('fieldset', picker).map((fs) => (fs.querySelector('input:checked') || {}).value);
        $$('fieldset', picker).forEach((fs) => {
          const out = fs.querySelector('[data-selected-value]');
          const checked = fs.querySelector('input:checked');
          if (out && checked) out.textContent = checked.value;
        });
        const variant = product.variants.find((v) => v.options.every((o, i) => o === selected[i]));
        render(variant);
        markAvailability();
      });
      markAvailability();
    }

    // Sticky add-to-cart bar
    const sticky = $('[data-sticky-atc]');
    const mainBuy = $('[data-buy]', root);
    if (sticky && mainBuy && 'IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        sticky.classList.toggle('is-visible', !entry.isIntersecting && entry.boundingClientRect.top < 0);
      }).observe(mainBuy);
    }
  };

  /* ---------------------------------------------- product recommendations */
  const initRecommendations = () => {
    $$('[data-recommendations]').forEach(async (el) => {
      try {
        const res = await fetch(el.dataset.url);
        const html = await res.text();
        const fresh = parseSection(html, el.dataset.sectionRender);
        if (fresh && fresh.querySelector('.card')) {
          el.innerHTML = fresh.innerHTML;
          initReveal(el);
        } else {
          el.closest('.shopify-section')?.setAttribute('hidden', '');
        }
      } catch (_) { /* silent */ }
    });
  };

  /* -------------------------------------------------------------- facets */
  const initFacets = () => {
    const form = $('[data-facets-form]');
    if (!form) return;
    const sectionId = form.dataset.sectionId;
    const results = $('[data-results]');
    const load = async (qs) => {
      results && results.classList.add('is-loading');
      const url = `${window.location.pathname}?${qs}`;
      try {
        const res = await fetch(`${url}${qs ? '&' : ''}section_id=${sectionId}`);
        const html = await res.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        ['[data-results]', '[data-active-filters]', '[data-facets-body]', '[data-result-count]'].forEach((sel) => {
          const fresh = doc.querySelector(sel);
          const current = $(sel);
          if (fresh && current) current.innerHTML = fresh.innerHTML;
        });
        window.history.replaceState({}, '', url);
        initReveal(results);
      } finally {
        results && results.classList.remove('is-loading');
      }
    };
    const serialize = () => {
      const fd = new FormData(form);
      const params = new URLSearchParams();
      for (const [k, v] of fd.entries()) if (v !== '') params.append(k, v);
      const sort = $('[data-sort]');
      if (sort && sort.value) params.set('sort_by', sort.value);
      return params.toString();
    };
    const run = debounce(() => load(serialize()), 350);
    form.addEventListener('change', run);
    form.addEventListener('submit', (e) => { e.preventDefault(); load(serialize()); closeLayer(); });
    const sort = $('[data-sort]');
    if (sort) sort.addEventListener('change', () => load(serialize()));
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-facet-link]');
      if (!a) return;
      e.preventDefault();
      const u = new URL(a.href, window.location.origin);
      load(u.searchParams.toString()).then(() => {
        // keep form inputs in sync with the fresh state
      });
    });
  };

  /* -------------------------------------------------------------- reveal */
  let io;
  const initReveal = (scope = document) => {
    if (!document.body.classList.contains('has-reveal') || reduceMotion || !('IntersectionObserver' in window)) {
      $$('[data-reveal], [data-reveal-lines]', scope).forEach((el) => el.classList.add('is-in'));
      return;
    }
    if (!io) {
      io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    }
    $$('[data-reveal-group]', scope).forEach((group) => {
      $$(':scope > [data-reveal]', group).forEach((el, i) => el.style.setProperty('--i', i));
    });
    $$('[data-reveal-lines]', scope).forEach((el) => {
      $$('.split-line > span', el).forEach((s, i) => s.style.setProperty('--i', i));
    });
    $$('[data-reveal]:not(.is-in), [data-reveal-lines]:not(.is-in)', scope).forEach((el) => io.observe(el));
  };

  /* ------------------------------------------------- hero pointer drift */
  const initDrift = () => {
    if (reduceMotion || window.matchMedia('(hover: none)').matches) return;
    $$('[data-drift]').forEach((scene) => {
      const items = $$('[data-depth]', scene);
      scene.addEventListener('pointermove', (e) => {
        const r = scene.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        items.forEach((it) => {
          const d = Number(it.dataset.depth) || 1;
          it.style.setProperty('--dx', `${(x * 14 * d).toFixed(1)}px`);
          it.style.setProperty('--dy', `${(y * 8 * d).toFixed(1)}px`);
        });
      });
      scene.addEventListener('pointerleave', () => items.forEach((it) => { it.style.removeProperty('--dx'); it.style.removeProperty('--dy'); }));
    });
  };

  /* ---------------------------------------------------------------- boot */
  const boot = () => {
    initHeader();
    initSearch();
    $$('[data-product-root]').forEach(initProduct);
    initRecommendations();
    initFacets();
    initReveal();
    initDrift();
    Cart.bindNote();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // Theme editor support
  document.addEventListener('shopify:section:load', (e) => {
    $$('[data-product-root]', e.target).forEach(initProduct);
    initReveal(e.target);
    initDrift();
  });
  document.addEventListener('shopify:section:select', (e) => initReveal(e.target));
})();
