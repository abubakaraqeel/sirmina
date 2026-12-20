/* Preview only: stands in for Shopify's cart and search endpoints so the design can be clicked through. */
(function () {
  var P = [{"t":"Advanced Hair Growth Serum","u":"product-advanced-hair-growth-serum.html","p":"Rs 650","f":true},{"t":"Deep Cleansing Shampoo","u":"product-deep-cleansing-shampoo.html","p":"Rs 550","f":false},{"t":"Zafrani Skin Polish","u":"product-zafrani-skin-polish.html","p":"Rs 750","f":true},{"t":"Gold Skin Polish","u":"product-gold-skin-polish.html","p":"Rs 950","f":true},{"t":"Hair Starter Ritual","u":"product-hair-starter-ritual.html","p":"Rs 1,050","f":false},{"t":"Hair Ritual","u":"product-hair-ritual.html","p":"Rs 1,250","f":false},{"t":"Glow Duo","u":"product-glow-duo.html","p":"Rs 1,900","f":false},{"t":"Complete Ritual","u":"product-complete-ritual.html","p":"Rs 2,350","f":false}];
  var note = function () { setTimeout(function () { var t = document.querySelector('[data-toast]'); if (!t) return; t.textContent = 'Preview: cart and checkout go live on Shopify'; t.classList.add('is-visible'); setTimeout(function () { t.classList.remove('is-visible'); }, 3200); }, 2000); };
  var json = function (o) { return Promise.resolve(new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } })); };
  var html = function (h) { return Promise.resolve(new Response(h, { status: 200, headers: { 'Content-Type': 'text/html' } })); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  window.fetch = function (u) {
    var url = String(u);
    if (url.indexOf('/cart/add') === 0) { note(); return json({ sections: null }); }
    if (url.indexOf('/cart/change') === 0 || url.indexOf('/cart/update') === 0) { note(); return json({ sections: null, item_count: 2, items: [] }); }
    if (url.indexOf('/cart') === 0) return json({ item_count: 2 });
    if (url.indexOf('/search/suggest') === 0) {
      var q = decodeURIComponent((url.match(/q=([^&]*)/) || [])[1] || '').toLowerCase();
      var hits = P.filter(function (p) { return p.t.toLowerCase().indexOf(q) > -1; });
      var out = '<div data-section-render="predictive-search"><p class="mono muted">Products</p><div class="predictive__grid">' + hits.map(function (p) {
        return '<a class="predictive__item" href="' + p.u + '"><span><span class="line__title">' + esc(p.t) + '</span><span class="price">' + (p.f ? 'From ' : '') + esc(p.p) + '</span></span></a>';
      }).join('') + '</div>' + (hits.length ? '' : '<p class="muted">No results for "' + esc(q) + '".</p>') + '</div>';
      return html(out);
    }
    if (url.indexOf('/recommendations') === 0) return Promise.reject(new Error('preview'));
    return Promise.reject(new Error('preview'));
  };
})();
