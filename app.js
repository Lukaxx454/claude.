/* ════════════════════════════════════════════════
   SOULFORE — app.js  (front-end principal)
   API Base: http://localhost:3000/api
═════════════════════════════════════════════════ */

const API = 'http://localhost:3000/api';

/* ──────────────── Estado global ──────────────── */
let cart          = JSON.parse(localStorage.getItem('sf_cart'))    || [];
let favIds        = [];
let currentUser   = JSON.parse(localStorage.getItem('sf_user'))    || null;
let selectedPayment  = '';
let selectedDelivery = 'retirada';
let selectedCaucao   = '';
let appliedCoupon    = null;
let allProducts      = [];
let pendingView      = null;   // view para redirecionar após login

/* ──────────────── Utilidades ──────────────── */
function getToken() { return localStorage.getItem('sf_token'); }

function authHeader() {
  const t = getToken();
  return { 'Content-Type': 'application/json', ...(t ? { 'Authorization': `Bearer ${t}` } : {}) };
}

function money(v) {
  return 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function fmt(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('pt-BR');
}

function loading(on) {
  document.getElementById('loading-overlay').classList.toggle('active', on);
}

/* ──────────────── Toast ──────────────── */
function toast(msg, type = 'info') {
  const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><span>${msg}</span>`;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => { el.style.animation = 'slideOut .3s ease forwards'; setTimeout(() => el.remove(), 300); }, 3500);
}

/* ──────────────── Views ──────────────── */
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const el = document.getElementById('view-' + name);
  if (el) {
    el.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  onViewChange(name);
}

function onViewChange(name) {
  if (name === 'home')      loadHomeProducts();
  if (name === 'catalog')   loadCatalog();
  if (name === 'cart')      renderCart();
  if (name === 'checkout')  renderCheckoutSummary();
  if (name === 'account')   loadAccount();
  if (name === 'favorites') loadFavorites();
  if (name === 'admin')     loadAdmin();
}

function requireAuth(targetView) {
  if (!currentUser) {
    pendingView = targetView;
    showView('login');
  } else {
    showView(targetView);
  }
}

/* ──────────────── Auth ──────────────── */
async function doLogin() {
  const email = document.getElementById('login-email').value.trim();
  const senha = document.getElementById('login-senha').value;
  if (!email || !senha) { toast('Preencha e-mail e senha.', 'warning'); return; }

  loading(true);
  try {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    localStorage.setItem('sf_token', data.token);
    localStorage.setItem('sf_user', JSON.stringify(data.user));
    currentUser = data.user;
    toast(`Bem-vindo(a), ${data.user.nome.split(' ')[0]}! 🎉`, 'success');
    updateUserUI();
    if (pendingView) { showView(pendingView); pendingView = null; }
    else showView('account');
  } catch (e) {
    toast(e.message, 'error');
  } finally { loading(false); }
}

async function doRegister() {
  const nome    = document.getElementById('reg-nome').value.trim();
  const cpf     = document.getElementById('reg-cpf').value;
  const nasc    = document.getElementById('reg-nasc').value;
  const tel     = document.getElementById('reg-tel').value;
  const email   = document.getElementById('reg-email').value.trim();
  const senha   = document.getElementById('reg-senha').value;
  const conf    = document.getElementById('reg-conf').value;
  const termos  = document.getElementById('reg-termos').checked;

  if (!nome || !cpf || !email || !senha) { toast('Preencha todos os campos obrigatórios.', 'warning'); return; }
  if (senha !== conf)  { toast('As senhas não conferem.', 'warning'); return; }
  if (senha.length < 6){ toast('A senha deve ter pelo menos 6 caracteres.', 'warning'); return; }
  if (!termos)         { toast('Aceite os termos para continuar.', 'warning'); return; }

  loading(true);
  try {
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, cpf: cpf.replace(/\D/g,''), data_nascimento: nasc||null, telefone: tel||null, email, senha })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    localStorage.setItem('sf_token', data.token);
    localStorage.setItem('sf_user', JSON.stringify(data.user));
    currentUser = data.user;
    toast('Conta criada com sucesso! Bem-vinda à Soulfore 🌸', 'success');
    updateUserUI();
    if (pendingView) { showView(pendingView); pendingView = null; }
    else showView('account');
  } catch (e) {
    toast(e.message, 'error');
  } finally { loading(false); }
}

async function doForgot() {
  const email = document.getElementById('forgot-email').value.trim();
  if (!email) { toast('Informe seu e-mail.', 'warning'); return; }
  toast('Link enviado para ' + email + ' (funcionalidade de e-mail a implementar)', 'info');
  setTimeout(() => showView('login'), 2000);
}

function logout() {
  localStorage.removeItem('sf_token');
  localStorage.removeItem('sf_user');
  currentUser = null;
  favIds = [];
  updateUserUI();
  showView('home');
  toast('Até logo! 👋', 'info');
}

function authKeyEnter(e, type) {
  if (e.key === 'Enter') { if (type === 'login') doLogin(); }
}

function updateUserUI() {
  const btn = document.getElementById('btn-account');
  const adminLink = document.getElementById('admin-nav-link');
  if (currentUser) {
    btn.innerHTML = `<i class="fas fa-user" style="color:var(--rosegold)"></i>`;
    if (adminLink) adminLink.style.display = currentUser.tipo === 'admin' ? 'flex' : 'none';
  } else {
    btn.innerHTML = `<i class="fas fa-user"></i>`;
    if (adminLink) adminLink.style.display = 'none';
  }
}

/* ──────────────── Produtos ──────────────── */
async function fetchProducts(params = {}) {
  const q = new URLSearchParams(params).toString();
  const res = await fetch(`${API}/produtos${q ? '?'+q : ''}`);
  return await res.json();
}

async function loadHomeProducts() {
  const grid = document.getElementById('home-grid');
  if (!grid) return;
  grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--charcoal-light);padding:40px">Carregando...</div>';
  try {
    const products = await fetchProducts();
    allProducts = products;
    await loadFavIds();
    grid.innerHTML = '';
    const featured = products.slice(0, 8);
    if (!featured.length) { grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--charcoal-light);padding:40px">Nenhum produto disponível.</div>'; return; }
    featured.forEach(p => grid.appendChild(buildProductCard(p)));
  } catch (e) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--error);padding:40px">Erro ao carregar produtos. Verifique se o servidor está rodando.</div>`;
  }
}

async function loadCatalog() {
  await applyCatalogFilters();
}

async function applyCatalogFilters() {
  const grid  = document.getElementById('catalog-grid');
  const count = document.getElementById('catalog-count');
  if (!grid) return;

  const params = {};
  const cat  = document.getElementById('f-categoria')?.value;
  const evt  = document.getElementById('f-evento')?.value;
  const tam  = document.getElementById('f-tamanho')?.value;
  const pmin = document.getElementById('f-pmin')?.value;
  const pmax = document.getElementById('f-pmax')?.value;
  const sort = document.getElementById('catalog-sort')?.value;
  const busca = document.getElementById('search-input')?.value;

  if (cat)  params.categoria  = cat;
  if (evt)  params.tipo_evento = evt;
  if (tam)  params.tamanho    = tam;
  if (pmin) params.preco_min  = pmin;
  if (pmax) params.preco_max  = pmax;
  if (busca) params.busca     = busca;

  grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--charcoal-light);padding:40px">Buscando...</div>';

  try {
    let products = await fetchProducts(params);
    if (sort === 'preco_asc')  products.sort((a,b) => a.preco_aluguel - b.preco_aluguel);
    if (sort === 'preco_desc') products.sort((a,b) => b.preco_aluguel - a.preco_aluguel);
    if (sort === 'nome')       products.sort((a,b) => a.nome.localeCompare(b.nome));

    allProducts = products;
    await loadFavIds();
    count.textContent = `${products.length} peça${products.length !== 1 ? 's' : ''} encontrada${products.length !== 1 ? 's' : ''}`;
    grid.innerHTML = '';
    if (!products.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--charcoal-light);padding:60px">Nenhuma peça encontrada com esses filtros.</div>';
      return;
    }
    products.forEach(p => grid.appendChild(buildProductCard(p)));
  } catch (e) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--error);padding:40px">Erro ao carregar catálogo.</div>`;
  }
}

function clearFilters() {
  ['f-categoria','f-evento','f-tamanho','f-pmin','f-pmax'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  applyCatalogFilters();
}

function buildProductCard(p) {
  const isFav = favIds.includes(p.id);
  const low   = p.estoque > 0 && p.estoque <= 2;
  const card  = document.createElement('div');
  card.className = 'product-card';
  card.innerHTML = `
    <div class="product-card-img">
      <img src="${p.imagem || 'https://via.placeholder.com/300x400/F7F0EA/C49A7A?text=Soulfore'}"
           alt="${p.nome}" loading="lazy"
           onerror="this.src='https://via.placeholder.com/300x400/F7F0EA/C49A7A?text=Soulfore'">
      <button class="fav-btn ${isFav ? 'active' : ''}" onclick="toggleFav(${p.id},event)" title="${isFav ? 'Remover dos favoritos' : 'Favoritar'}">
        <i class="fa${isFav ? 's' : 'r'} fa-heart"></i>
      </button>
      <span class="badge-estoque ${low ? 'low' : ''}">
        ${p.estoque <= 0 ? 'Indisponível' : low ? `Última${p.estoque > 1 ? 's' : ''} ${p.estoque}` : `${p.estoque} disponíve${p.estoque > 1 ? 'is' : 'l'}`}
      </span>
    </div>
    <div class="product-card-body">
      <div class="product-category">${p.categoria || ''} ${p.tipo_evento ? '· '+p.tipo_evento : ''}</div>
      <div class="product-name">${p.nome}</div>
      <div class="product-size">${p.tamanho ? 'Tam. '+p.tamanho : ''} ${p.cor ? '· '+p.cor : ''}</div>
      <div class="product-price">${money(p.preco_aluguel)} <small>/ locação</small></div>
      <div class="product-card-actions">
        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="showProductDetail(${p.id})">Ver detalhes</button>
        ${p.estoque > 0 ? `<button class="btn btn-primary btn-sm" onclick="addToCart(${p.id},event)"><i class="fas fa-bag-shopping"></i></button>` : ''}
      </div>
    </div>`;
  return card;
}

function filterCategory(cat) {
  document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
  event?.target?.classList?.add('active');
  showView('catalog');
  setTimeout(() => {
    const el = document.getElementById('f-categoria');
    if (el) { el.value = cat; applyCatalogFilters(); }
  }, 100);
}

function doSearch() {
  showView('catalog');
  setTimeout(() => applyCatalogFilters(), 100);
}

function onSearchKey(e) { if (e.key === 'Enter') doSearch(); }

/* ──────────────── Product Detail ──────────────── */
async function showProductDetail(id) {
  loading(true);
  try {
    const p = await fetch(`${API}/produtos/${id}`).then(r => r.json());
    const isFav = favIds.includes(p.id);
    const imgs = [p.imagem, p.imagem2, p.imagem3].filter(Boolean);
    const placeholder = 'https://via.placeholder.com/400x500/F7F0EA/C49A7A?text=Soulfore';
    if (!imgs.length) imgs.push(placeholder);

    const thumbs = imgs.map((img, i) => `
      <div class="gallery-thumb ${i===0?'active':''}" onclick="changeMainImg('${img}',this)">
        <img src="${img}" alt="" onerror="this.src='${placeholder}'">
      </div>`).join('');

    const today = new Date().toISOString().split('T')[0];
    const tomorrow = new Date(Date.now()+86400000).toISOString().split('T')[0];

    const html = `
      <div class="product-gallery">
        <div class="gallery-main"><img id="gallery-main-img" src="${imgs[0]}" alt="${p.nome}" onerror="this.src='${placeholder}'"></div>
        ${imgs.length > 1 ? `<div class="gallery-thumbs">${thumbs}</div>` : ''}
      </div>
      <div class="detail-info">
        <div class="detail-category">${p.categoria||''} ${p.tipo_evento ? '· '+p.tipo_evento : ''}</div>
        <h1 class="detail-name">${p.nome}</h1>
        <div class="detail-price">${money(p.preco_aluguel)} <small>/ locação</small></div>
        <p class="detail-desc">${p.descricao || 'Peça sofisticada do acervo Soulfore. Ideal para eventos sociais e festivos.'}</p>
        <div class="detail-attrs">
          ${p.tamanho ? `<span class="attr-tag">📏 Tam. ${p.tamanho}</span>` : ''}
          ${p.cor ? `<span class="attr-tag">🎨 ${p.cor}</span>` : ''}
          ${p.estoque > 0 ? `<span class="attr-tag" style="color:var(--success)">✓ ${p.estoque} disponível</span>` : `<span class="attr-tag" style="color:var(--error)">Esgotado</span>`}
        </div>
        <div class="date-picker-group">
          <div><label>Data de Retirada</label><input type="date" id="detail-retirada" min="${today}" value="${today}"></div>
          <div><label>Data de Devolução</label><input type="date" id="detail-devolucao" min="${tomorrow}" value="${tomorrow}"></div>
        </div>
        ${p.politica_uso ? `<div class="detail-policy"><strong>Política de uso</strong>${p.politica_uso}</div>` : ''}
        <div class="highlight-rn">
          <strong>Sinal de reserva:</strong> ${money(p.preco_aluguel * 0.3)} (30%) + Caução: ${money(p.valor_reposicao * 0.4)} (40% do valor de reposição)
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:16px">
          ${p.estoque > 0 ? `
            <button class="btn btn-primary" onclick="addToCartFromDetail(${p.id})" style="flex:1">
              <i class="fas fa-shopping-bag"></i> Adicionar ao carrinho
            </button>
            <button class="btn btn-secondary" onclick="addToCartFromDetail(${p.id},true)" style="flex:1">
              <i class="fas fa-bolt"></i> Reservar agora
            </button>` : `<button class="btn btn-ghost btn-full" disabled>Indisponível</button>`}
          <button class="btn btn-icon btn-ghost fav-btn ${isFav?'active':''}" onclick="toggleFav(${p.id},event)" title="Favoritar">
            <i class="fa${isFav?'s':'r'} fa-heart" style="font-size:18px;color:${isFav?'var(--error)':'var(--charcoal-light)'}"></i>
          </button>
        </div>
      </div>`;
    document.getElementById('product-detail-content').innerHTML = html;
    showView('product');
  } catch (e) {
    toast('Erro ao carregar produto.', 'error');
  } finally { loading(false); }
}

function changeMainImg(src, el) {
  document.getElementById('gallery-main-img').src = src;
  document.querySelectorAll('.gallery-thumb').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
}

function addToCartFromDetail(id, goCheckout = false) {
  addToCart(id);
  if (goCheckout) {
    setTimeout(() => { showView('cart'); }, 300);
  }
}

/* ──────────────── Carrinho ──────────────── */
function addToCart(productId, e) {
  if (e) e.stopPropagation();
  const product = allProducts.find(p => p.id === productId);
  if (!product) { toast('Produto não encontrado.', 'error'); return; }
  if (product.estoque <= 0) { toast('Produto sem estoque.', 'warning'); return; }

  const existing = cart.find(c => c.id === productId);
  if (existing) {
    if (existing.quantity >= product.estoque) { toast('Quantidade máxima atingida.', 'warning'); return; }
    existing.quantity++;
  } else {
    cart.push({ id: product.id, nome: product.nome, preco: product.preco_aluguel, imagem: product.imagem, categoria: product.categoria, tamanho: product.tamanho, estoque: product.estoque, quantity: 1 });
  }
  saveCart();
  toast(`"${product.nome}" adicionado ao carrinho! 🛍️`, 'success');
}

function saveCart() {
  localStorage.setItem('sf_cart', JSON.stringify(cart));
  updateCartCount();
}

function updateCartCount() {
  const total = cart.reduce((s, c) => s + c.quantity, 0);
  const badge = document.getElementById('cart-count');
  if (total > 0) { badge.textContent = total; badge.style.display = 'flex'; }
  else badge.style.display = 'none';
}

function renderCart() {
  const list = document.getElementById('cart-items-list');
  if (!list) return;
  if (!cart.length) {
    list.innerHTML = `<div class="cart-empty"><i class="fas fa-shopping-bag"></i><p>Seu carrinho está vazio</p><small>Explore o catálogo e adicione peças</small><br><br><button class="btn btn-primary" onclick="showView('catalog')" style="margin-top:12px">Ver catálogo</button></div>`;
    updateCartSummary();
    return;
  }
  list.innerHTML = cart.map(item => `
    <div class="cart-item">
      <img class="cart-item-img" src="${item.imagem || 'https://via.placeholder.com/80x100/F7F0EA/C49A7A?text=S'}" alt="${item.nome}" onerror="this.src='https://via.placeholder.com/80x100/F7F0EA/C49A7A?text=S'">
      <div class="cart-item-info">
        <div class="cart-item-name">${item.nome}</div>
        <div class="cart-item-meta">${item.categoria||''} ${item.tamanho ? '· Tam. '+item.tamanho : ''}</div>
        <div class="cart-item-price">${money(item.preco * item.quantity)}</div>
        <div class="cart-qty">
          <button class="qty-btn" onclick="changeQty(${item.id},-1)"><i class="fas fa-minus"></i></button>
          <span class="qty-value">${item.quantity}</span>
          <button class="qty-btn" onclick="changeQty(${item.id},1)"><i class="fas fa-plus"></i></button>
          <span style="font-size:12px;color:var(--charcoal-light);margin-left:4px">${money(item.preco)} / unid.</span>
        </div>
      </div>
      <button class="cart-item-remove" onclick="removeFromCart(${item.id})" title="Remover"><i class="fas fa-trash"></i></button>
    </div>`).join('');
  updateCartSummary();
}

function changeQty(id, delta) {
  const item = cart.find(c => c.id === id);
  if (!item) return;
  item.quantity += delta;
  if (item.quantity <= 0) { removeFromCart(id); return; }
  if (item.quantity > item.estoque) { toast('Limite de estoque atingido.', 'warning'); item.quantity = item.estoque; }
  saveCart();
  renderCart();
}

function removeFromCart(id) {
  cart = cart.filter(c => c.id !== id);
  saveCart();
  renderCart();
  toast('Item removido do carrinho.', 'info');
}

function updateCartSummary() {
  let subtotal = cart.reduce((s, c) => s + c.preco * c.quantity, 0);
  if (appliedCoupon) subtotal *= (1 - appliedCoupon.pct/100);
  const sinal   = subtotal * 0.3;
  const saldo   = subtotal - sinal;
  const itemsEl = document.getElementById('summary-items');
  const totalEl = document.getElementById('summary-total');
  const sinalEl = document.getElementById('summary-sinal');
  const saldoEl = document.getElementById('summary-saldo');
  const rnEl    = document.getElementById('rn-info');

  if (itemsEl) itemsEl.innerHTML = cart.map(c => `<div class="summary-row"><span>${c.nome} ×${c.quantity}</span><span>${money(c.preco*c.quantity)}</span></div>`).join('');
  if (totalEl) { totalEl.innerHTML = `<span>Total</span><span>${money(subtotal)}</span>`; }
  if (cart.length && sinalEl) {
    sinalEl.style.display = 'flex';
    sinalEl.innerHTML = `<span>Sinal agora (30%)</span><span>${money(sinal)}</span>`;
    saldoEl.style.display = 'flex';
    saldoEl.innerHTML = `<span>Restante (até 48h antes)</span><span>${money(saldo)}</span>`;
    rnEl.style.display = 'block';
  }
}

async function applyCoupon() {
  const code = document.getElementById('coupon-field').value.trim().toUpperCase();
  const fb   = document.getElementById('coupon-feedback');
  if (!code) return;
  // Simula validação local (real seria no backend no checkout)
  if (code === 'SOULFORE10') {
    appliedCoupon = { code, pct: 10 };
    fb.style.display = 'block';
    fb.style.color = 'var(--success)';
    fb.textContent = '✓ Cupom aplicado: 10% de desconto!';
    toast('Cupom aplicado com sucesso!', 'success');
    updateCartSummary();
  } else {
    fb.style.display = 'block';
    fb.style.color = 'var(--error)';
    fb.textContent = 'Cupom inválido ou expirado.';
    appliedCoupon = null;
    updateCartSummary();
  }
}

function goToCheckout() {
  if (!cart.length) { toast('Seu carrinho está vazio.', 'warning'); return; }
  if (!currentUser) { pendingView = 'checkout'; showView('login'); toast('Faça login para finalizar a reserva.', 'info'); return; }
  showView('checkout');
}

/* ──────────────── Checkout ──────────────── */
function renderCheckoutSummary() {
  const el = document.getElementById('checkout-summary-items');
  if (!el) return;

  let subtotal = cart.reduce((s, c) => s + c.preco * c.quantity, 0);
  let desconto = appliedCoupon ? subtotal * (appliedCoupon.pct/100) : 0;
  let total    = subtotal - desconto;
  let sinal    = total * 0.3;
  let restante = total - sinal;

  // Caução total
  // (será calculado pelo backend com os valores de reposição reais)
  let caucaoEstimado = 0;
  allProducts.forEach(p => {
    const item = cart.find(c => c.id === p.id);
    if (item) caucaoEstimado += p.valor_reposicao * item.quantity * 0.4;
  });

  el.innerHTML = cart.map(c => `<div class="summary-row"><span>${c.nome} ×${c.quantity}</span><span>${money(c.preco*c.quantity)}</span></div>`).join('');

  const dr = document.getElementById('co-desconto-row');
  if (desconto > 0 && dr) {
    dr.style.display = 'flex';
    document.getElementById('co-desconto').textContent = '- ' + money(desconto);
  }
  if (document.getElementById('co-subtotal')) document.getElementById('co-subtotal').textContent = money(subtotal);
  if (document.getElementById('co-total'))    document.getElementById('co-total').textContent    = money(total);
  if (document.getElementById('co-sinal'))    document.getElementById('co-sinal').textContent    = money(sinal);
  if (document.getElementById('co-restante')) document.getElementById('co-restante').textContent = money(restante);
  if (document.getElementById('caucao-valor'))document.getElementById('caucao-valor').textContent= money(caucaoEstimado);
  if (document.getElementById('co-caucao-res'))document.getElementById('co-caucao-res').textContent = money(caucaoEstimado);

  const today    = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now()+86400000).toISOString().split('T')[0];
  const retEl = document.getElementById('co-retirada');
  const devEl = document.getElementById('co-devolucao');
  if (retEl && !retEl.value) retEl.value = today;
  if (devEl && !devEl.value) devEl.value = tomorrow;
  if (retEl) retEl.min = today;
  if (devEl) devEl.min = tomorrow;
}

function selectPayment(type, el) {
  document.querySelectorAll('.payment-opt').forEach(o => o.classList.remove('active'));
  el.classList.add('active');
  selectedPayment = type;
}

function selectDelivery(type, el) {
  document.querySelectorAll('.delivery-opt').forEach(o => o.classList.remove('active'));
  el.classList.add('active');
  selectedDelivery = type;
  const grp = document.getElementById('endereco-entrega-group');
  if (grp) grp.style.display = type === 'entrega' ? 'block' : 'none';
}

function selectCaucao(type, el) {
  document.querySelectorAll('.caucao-opt').forEach(o => o.classList.remove('active'));
  el.classList.add('active');
  selectedCaucao = type;
}

async function confirmarReserva() {
  const retirada   = document.getElementById('co-retirada')?.value;
  const devolucao  = document.getElementById('co-devolucao')?.value;
  const endereco   = document.getElementById('co-endereco')?.value;
  const termos     = document.getElementById('co-termos')?.checked;

  if (!retirada || !devolucao)   { toast('Informe as datas de retirada e devolução.', 'warning'); return; }
  if (new Date(retirada) >= new Date(devolucao)) { toast('A data de devolução deve ser após a retirada.', 'warning'); return; }
  if (!selectedPayment)          { toast('Selecione a forma de pagamento.', 'warning'); return; }
  if (!selectedCaucao)           { toast('Selecione a modalidade de caução.', 'warning'); return; }
  if (!termos)                   { toast('Aceite os termos e condições.', 'warning'); return; }
  if (!cart.length)              { toast('Seu carrinho está vazio.', 'warning'); return; }

  const itens = cart.map(c => ({ id_produto: c.id, quantidade: c.quantity }));

  loading(true);
  try {
    const res = await fetch(`${API}/locacoes`, {
      method: 'POST',
      headers: authHeader(),
      body: JSON.stringify({
        itens,
        data_retirada: retirada,
        data_devolucao: devolucao,
        forma_pagamento: selectedPayment,
        modalidade_caucao: selectedCaucao,
        opcao_entrega: selectedDelivery,
        endereco_entrega: endereco || null,
        cupom_desconto: appliedCoupon?.code || null
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    cart = [];
    saveCart();
    appliedCoupon = null;

    toast(`🎉 Reserva #${data.id} criada! Sinal: ${money(data.valor_sinal)}`, 'success');
    showView('account');
    setTimeout(() => switchAccountTab('reservas', document.querySelector('.account-nav-item:nth-child(2)')), 500);
  } catch (e) {
    toast(e.message, 'error');
  } finally { loading(false); }
}

/* ──────────────── Favoritos ──────────────── */
async function loadFavIds() {
  if (!currentUser) { favIds = []; return; }
  try {
    const res = await fetch(`${API}/favoritos/ids`, { headers: authHeader() });
    favIds = await res.json();
  } catch { favIds = []; }
}

async function toggleFav(productId, e) {
  if (e) e.stopPropagation();
  if (!currentUser) { toast('Faça login para favoritar.', 'info'); pendingView = 'favorites'; showView('login'); return; }
  try {
    const res = await fetch(`${API}/favoritos/toggle/${productId}`, { method: 'POST', headers: authHeader() });
    const data = await res.json();
    if (data.favorito) { favIds.push(productId); toast('Adicionado aos favoritos! ❤️', 'success'); }
    else               { favIds = favIds.filter(id => id !== productId); toast('Removido dos favoritos.', 'info'); }
    // Atualizar ícones visíveis
    document.querySelectorAll(`.fav-btn`).forEach(btn => {
      const onclick = btn.getAttribute('onclick') || '';
      if (onclick.includes(`toggleFav(${productId}`)) {
        btn.classList.toggle('active', data.favorito);
        btn.querySelector('i').className = `fa${data.favorito ? 's' : 'r'} fa-heart`;
      }
    });
  } catch (e) { toast('Erro ao alterar favorito.', 'error'); }
}

async function loadFavorites() {
  const grid = document.getElementById('favorites-grid');
  const empty = document.getElementById('favorites-empty');
  if (!grid || !currentUser) return;

  loading(true);
  try {
    const res = await fetch(`${API}/favoritos`, { headers: authHeader() });
    const products = await res.json();
    await loadFavIds();

    if (!products.length) {
      grid.innerHTML = '';
      if (empty) empty.style.display = 'block';
      return;
    }
    if (empty) empty.style.display = 'none';
    grid.innerHTML = '';
    products.forEach(p => grid.appendChild(buildProductCard(p)));
  } catch (e) {
    toast('Erro ao carregar favoritos.', 'error');
  } finally { loading(false); }
}

/* ──────────────── Account ──────────────── */
async function loadAccount() {
  if (!currentUser) { showView('login'); return; }
  document.getElementById('profile-name-el').textContent  = currentUser.nome;
  document.getElementById('profile-email-el').textContent = currentUser.email;
  document.getElementById('profile-badge-el').textContent = currentUser.tipo;

  try {
    const res = await fetch(`${API}/usuarios/me`, { headers: authHeader() });
    const u = await res.json();
    document.getElementById('acc-nome').value      = u.nome || '';
    document.getElementById('acc-email').value     = u.email || '';
    document.getElementById('acc-cpf').value       = formatCPF(u.cpf || '');
    document.getElementById('acc-telefone').value  = u.telefone || '';
    document.getElementById('acc-endereco').value  = u.endereco || '';
  } catch {}
}

async function saveProfile() {
  const nome     = document.getElementById('acc-nome').value.trim();
  const telefone = document.getElementById('acc-telefone').value;
  const endereco = document.getElementById('acc-endereco').value;
  if (!nome) { toast('Nome é obrigatório.', 'warning'); return; }

  loading(true);
  try {
    const res = await fetch(`${API}/usuarios/me`, {
      method: 'PUT',
      headers: authHeader(),
      body: JSON.stringify({ nome, telefone, endereco })
    });
    if (!res.ok) throw new Error();
    currentUser.nome = nome;
    localStorage.setItem('sf_user', JSON.stringify(currentUser));
    document.getElementById('profile-name-el').textContent = nome;
    toast('Perfil atualizado!', 'success');
  } catch { toast('Erro ao salvar perfil.', 'error'); }
  finally { loading(false); }
}

async function changePassword() {
  const atual = document.getElementById('pwd-atual').value;
  const nova  = document.getElementById('pwd-nova').value;
  const conf  = document.getElementById('pwd-conf').value;
  if (!atual || !nova) { toast('Preencha todos os campos.', 'warning'); return; }
  if (nova !== conf)   { toast('As senhas não conferem.', 'warning'); return; }
  if (nova.length < 6) { toast('Mínimo 6 caracteres.', 'warning'); return; }

  loading(true);
  try {
    const res = await fetch(`${API}/usuarios/me/senha`, {
      method: 'PUT',
      headers: authHeader(),
      body: JSON.stringify({ senha_atual: atual, nova_senha: nova })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    toast('Senha alterada com sucesso!', 'success');
    document.getElementById('pwd-atual').value = '';
    document.getElementById('pwd-nova').value  = '';
    document.getElementById('pwd-conf').value  = '';
  } catch (e) { toast(e.message, 'error'); }
  finally { loading(false); }
}

function switchAccountTab(tab, el) {
  document.querySelectorAll('.account-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.account-nav-item').forEach(n => n.classList.remove('active'));
  const sec = document.getElementById('acc-' + tab);
  if (sec) sec.classList.add('active');
  if (el)  el.classList.add('active');
  if (tab === 'reservas') loadMyReservations();
}

async function loadMyReservations() {
  const el = document.getElementById('my-reservations-list');
  if (!el || !currentUser) return;
  el.innerHTML = '<div style="text-align:center;color:var(--charcoal-light);padding:40px">Carregando...</div>';

  try {
    const res = await fetch(`${API}/locacoes/minhas`, { headers: authHeader() });
    const list = await res.json();
    if (!list.length) {
      el.innerHTML = '<div style="text-align:center;color:var(--charcoal-light);padding:40px"><i class="fas fa-calendar" style="font-size:40px;color:var(--rosegold-light);margin-bottom:12px;display:block"></i><p style="font-family:var(--font-display);font-size:20px">Nenhuma reserva ainda</p><br><button class="btn btn-primary" onclick="showView(\'catalog\')">Explorar catálogo</button></div>';
      return;
    }
    el.innerHTML = list.map(r => `
      <div class="reservation-card">
        <div class="reservation-header">
          <div>
            <div class="reservation-id">Reserva #${r.id}</div>
            <div class="reservation-date">Criada em ${fmt(r.data_criacao)}</div>
          </div>
          <span class="status-badge status-${r.status}">${statusLabel(r.status)}</span>
        </div>
        <div class="reservation-body">
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;font-size:13px;margin-bottom:12px">
            <div><span style="color:var(--charcoal-light);font-size:11px;display:block">Retirada</span>${fmt(r.data_retirada)}</div>
            <div><span style="color:var(--charcoal-light);font-size:11px;display:block">Devolução</span>${fmt(r.data_devolucao_prevista)}</div>
            <div><span style="color:var(--charcoal-light);font-size:11px;display:block">Entrega</span>${r.opcao_entrega === 'entrega' ? 'Em domicílio' : 'Retirada na loja'}</div>
          </div>
        </div>
        <div class="reservation-footer">
          <div class="reservation-total">${money(r.valor_total)} <small>· sinal pago: ${money(r.valor_sinal_pago)}</small></div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-ghost btn-sm" onclick="viewReservation(${r.id})">Ver detalhes</button>
            ${r.status === 'pendente' || r.status === 'confirmado' ? `<button class="btn btn-danger btn-sm" onclick="cancelReservation(${r.id})">Cancelar</button>` : ''}
          </div>
        </div>
      </div>`).join('');
  } catch { el.innerHTML = '<div style="color:var(--error);padding:20px">Erro ao carregar reservas.</div>'; }
}

async function viewReservation(id) {
  loading(true);
  try {
    const res = await fetch(`${API}/locacoes/${id}`, { headers: authHeader() });
    const r = await res.json();
    const itensHtml = (r.itens||[]).map(i => `
      <div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--border)">
        <img src="${i.imagem||'https://via.placeholder.com/50x60/F7F0EA/C49A7A?text=S'}" style="width:50px;height:60px;object-fit:cover;border-radius:6px" onerror="this.src='https://via.placeholder.com/50x60/F7F0EA/C49A7A?text=S'">
        <div style="flex:1"><div style="font-weight:500">${i.nome}</div><div style="font-size:12px;color:var(--charcoal-light)">${i.categoria||''} · Qtd: ${i.quantidade}</div></div>
        <div style="font-weight:500">${money(i.valor_unitario * i.quantidade)}</div>
      </div>`).join('');

    document.getElementById('modal-res-title').textContent = `Reserva #${r.id}`;
    document.getElementById('modal-res-content').innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px;font-size:13px">
        <div><strong style="color:var(--charcoal-light);font-size:11px;display:block;margin-bottom:4px">Status</strong><span class="status-badge status-${r.status}">${statusLabel(r.status)}</span></div>
        <div><strong style="color:var(--charcoal-light);font-size:11px;display:block;margin-bottom:4px">Pagamento</strong>${r.forma_pagamento||'—'}</div>
        <div><strong style="color:var(--charcoal-light);font-size:11px;display:block;margin-bottom:4px">Retirada</strong>${fmt(r.data_retirada)}</div>
        <div><strong style="color:var(--charcoal-light);font-size:11px;display:block;margin-bottom:4px">Devolução prevista</strong>${fmt(r.data_devolucao_prevista)}</div>
      </div>
      <h4 style="font-family:var(--font-display);font-size:16px;font-weight:400;margin-bottom:8px">Itens</h4>
      ${itensHtml}
      <div style="margin-top:16px;padding:16px;background:var(--off-white);border-radius:var(--radius)">
        <div class="summary-row"><span>Total</span><span>${money(r.valor_total)}</span></div>
        <div class="summary-row"><span>Sinal pago (30%)</span><span>${money(r.valor_sinal_pago)}</span></div>
        <div class="summary-row"><span>Caução</span><span>${money(r.valor_caucao)}</span></div>
        ${r.valor_multa_atraso > 0 ? `<div class="summary-row" style="color:var(--error)"><span>Multa atraso</span><span>${money(r.valor_multa_atraso)}</span></div>` : ''}
        ${r.valor_taxa_limpeza > 0 ? `<div class="summary-row" style="color:var(--warning)"><span>Taxa limpeza</span><span>${money(r.valor_taxa_limpeza)}</span></div>` : ''}
      </div>`;
    openModal('modal-reserva');
  } catch { toast('Erro ao carregar reserva.', 'error'); }
  finally { loading(false); }
}

async function cancelReservation(id) {
  if (!confirm('Deseja cancelar esta reserva? Verifique a política de cancelamento.')) return;
  loading(true);
  try {
    const res = await fetch(`${API}/locacoes/${id}/cancelar`, { method: 'PUT', headers: authHeader() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    toast(data.message, data.estorno_total ? 'success' : 'warning');
    loadMyReservations();
  } catch (e) { toast(e.message, 'error'); }
  finally { loading(false); }
}

function statusLabel(s) {
  const map = { pendente:'Pendente', confirmado:'Confirmado', em_andamento:'Em andamento', finalizado:'Finalizado', cancelado:'Cancelado' };
  return map[s] || s;
}

/* ──────────────── Admin ──────────────── */
async function loadAdmin() {
  if (!currentUser || currentUser.tipo !== 'admin') { toast('Acesso restrito.', 'error'); showView('home'); return; }
  await loadAdminStats();
  await loadAdminProducts();
}

async function loadAdminStats() {
  try {
    const [prods, locs, users] = await Promise.all([
      fetch(`${API}/produtos?disponivel=true`, {headers:authHeader()}).then(r=>r.json()),
      fetch(`${API}/locacoes`, {headers:authHeader()}).then(r=>r.json()),
      fetch(`${API}/usuarios`, {headers:authHeader()}).then(r=>r.json())
    ]);

    const totalRev = locs.filter(l=>l.status!=='cancelado').reduce((s,l) => s + (l.valor_sinal_pago||0), 0);
    const statsEl = document.getElementById('admin-stats');
    if (statsEl) statsEl.innerHTML = `
      <div class="stat-card"><div class="stat-label">Produtos ativos</div><div class="stat-value">${prods.length}</div></div>
      <div class="stat-card"><div class="stat-label">Total de locações</div><div class="stat-value">${locs.length}</div></div>
      <div class="stat-card"><div class="stat-label">Clientes cadastrados</div><div class="stat-value">${users.length}</div></div>
      <div class="stat-card"><div class="stat-label">Sinais recebidos</div><div class="stat-value"><small>R$</small> ${totalRev.toFixed(0)}</div></div>`;
  } catch {}
}

async function loadAdminProducts() {
  try {
    const res = await fetch(`${API}/produtos?disponivel=false`, {headers:authHeader()});
    const products = await res.json();
    const tbody = document.getElementById('admin-produtos-tbody');
    if (!tbody) return;
    tbody.innerHTML = products.map(p => `
      <tr>
        <td><img src="${p.imagem||'https://via.placeholder.com/40x50/F7F0EA/C49A7A?text=S'}" style="width:40px;height:50px;object-fit:cover;border-radius:4px" onerror="this.src='https://via.placeholder.com/40x50/F7F0EA/C49A7A?text=S'"></td>
        <td><strong>${p.nome}</strong></td>
        <td>${p.categoria||'—'}</td>
        <td>${p.tamanho||'—'}</td>
        <td>${money(p.preco_aluguel)}</td>
        <td>${p.disponivel ? p.estoque : '<span style="color:var(--error)">Inativo</span>'}</td>
        <td>
          <div style="display:flex;gap:6px">
            <button class="btn btn-ghost btn-sm" onclick="openProductModal(${p.id})"><i class="fas fa-edit"></i></button>
            <button class="btn btn-danger btn-sm" onclick="deleteProduct(${p.id})"><i class="fas fa-trash"></i></button>
          </div>
        </td>
      </tr>`).join('');
  } catch {}
}

async function loadAdminLocacoes() {
  try {
    const res = await fetch(`${API}/locacoes`, {headers:authHeader()});
    const list = await res.json();
    const tbody = document.getElementById('admin-locacoes-tbody');
    if (!tbody) return;
    tbody.innerHTML = list.map(l => `
      <tr>
        <td>#${l.id}</td>
        <td><strong>${l.cliente_nome||'—'}</strong><br><small style="color:var(--charcoal-light)">${l.cliente_email||''}</small></td>
        <td>${fmt(l.data_retirada)}</td>
        <td>${fmt(l.data_devolucao_prevista)}</td>
        <td><span class="status-badge status-${l.status}">${statusLabel(l.status)}</span></td>
        <td>${money(l.valor_total)}</td>
        <td>
          <button class="btn btn-ghost btn-sm" onclick="openStatusModal(${l.id},'${l.status}')"><i class="fas fa-edit"></i> Status</button>
        </td>
      </tr>`).join('');
  } catch {}
}

async function loadAdminClientes() {
  try {
    const res = await fetch(`${API}/usuarios`, {headers:authHeader()});
    const list = await res.json();
    const tbody = document.getElementById('admin-clientes-tbody');
    if (!tbody) return;
    tbody.innerHTML = list.map(u => `
      <tr>
        <td><strong>${u.nome}</strong></td>
        <td>${u.email}</td>
        <td>${formatCPF(u.cpf)}</td>
        <td><span class="status-badge ${u.status_cadastro==='ativo'?'status-confirmado':'status-cancelado'}">${u.status_cadastro}</span></td>
        <td>${fmt(u.data_cadastro)}</td>
        <td>
          <button class="btn btn-sm ${u.status_cadastro==='ativo'?'btn-danger':'btn-ghost'}"
            onclick="toggleClienteStatus(${u.id},'${u.status_cadastro}')">
            ${u.status_cadastro === 'ativo' ? 'Bloquear' : 'Reativar'}
          </button>
        </td>
      </tr>`).join('');
  } catch {}
}

function switchAdminTab(tab, el) {
  document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.admin-tab-content').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  const content = document.getElementById('admin-' + tab);
  if (content) content.classList.add('active');
  if (tab === 'locacoes') loadAdminLocacoes();
  if (tab === 'clientes') loadAdminClientes();
}

async function openProductModal(id = null) {
  document.getElementById('modal-product-title').textContent = id ? 'Editar Produto' : 'Novo Produto';
  ['prod-id','prod-nome','prod-tamanho','prod-cor','prod-preco','prod-reposicao','prod-descricao','prod-politica','prod-imagem'].forEach(f => {
    const el = document.getElementById(f);
    if (el) el.value = '';
  });
  ['prod-categoria','prod-evento'].forEach(f => { const el = document.getElementById(f); if(el) el.value=''; });
  document.getElementById('prod-estoque').value = '1';

  if (id) {
    try {
      const p = await fetch(`${API}/produtos/${id}`).then(r => r.json());
      document.getElementById('prod-id').value          = p.id;
      document.getElementById('prod-nome').value        = p.nome;
      document.getElementById('prod-categoria').value   = p.categoria||'';
      document.getElementById('prod-tamanho').value     = p.tamanho||'';
      document.getElementById('prod-cor').value         = p.cor||'';
      document.getElementById('prod-evento').value      = p.tipo_evento||'';
      document.getElementById('prod-preco').value       = p.preco_aluguel;
      document.getElementById('prod-reposicao').value   = p.valor_reposicao;
      document.getElementById('prod-estoque').value     = p.estoque;
      document.getElementById('prod-imagem').value      = p.imagem||'';
      document.getElementById('prod-descricao').value   = p.descricao||'';
      document.getElementById('prod-politica').value    = p.politica_uso||'';
    } catch {}
  }
  openModal('modal-product');
}

async function saveProduct() {
  const id = document.getElementById('prod-id').value;
  const body = {
    nome:          document.getElementById('prod-nome').value,
    categoria:     document.getElementById('prod-categoria').value,
    tamanho:       document.getElementById('prod-tamanho').value,
    cor:           document.getElementById('prod-cor').value,
    tipo_evento:   document.getElementById('prod-evento').value,
    preco_aluguel: document.getElementById('prod-preco').value,
    valor_reposicao: document.getElementById('prod-reposicao').value,
    estoque:       document.getElementById('prod-estoque').value,
    imagem:        document.getElementById('prod-imagem').value,
    descricao:     document.getElementById('prod-descricao').value,
    politica_uso:  document.getElementById('prod-politica').value
  };
  if (!body.nome || !body.preco_aluguel) { toast('Nome e preço são obrigatórios.', 'warning'); return; }

  loading(true);
  try {
    const url    = id ? `${API}/produtos/${id}` : `${API}/produtos`;
    const method = id ? 'PUT' : 'POST';
    const res = await fetch(url, { method, headers: authHeader(), body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    toast(id ? 'Produto atualizado!' : 'Produto cadastrado!', 'success');
    closeModal('modal-product');
    loadAdminProducts();
  } catch (e) { toast(e.message, 'error'); }
  finally { loading(false); }
}

async function deleteProduct(id) {
  if (!confirm('Remover este produto do catálogo?')) return;
  loading(true);
  try {
    const res = await fetch(`${API}/produtos/${id}`, { method: 'DELETE', headers: authHeader() });
    if (!res.ok) throw new Error();
    toast('Produto removido.', 'success');
    loadAdminProducts();
  } catch { toast('Erro ao remover.', 'error'); }
  finally { loading(false); }
}

function openStatusModal(id, status) {
  document.getElementById('status-locacao-id').value = id;
  document.getElementById('status-novo').value = status;
  document.getElementById('status-obs').value  = '';
  const devGrp = document.getElementById('devolucao-group');
  if (devGrp) devGrp.style.display = status === 'finalizado' ? 'block' : 'none';
  document.getElementById('status-novo').onchange = function() {
    if (devGrp) devGrp.style.display = this.value === 'finalizado' ? 'block' : 'none';
  };
  openModal('modal-status');
}

async function saveStatus() {
  const id           = document.getElementById('status-locacao-id').value;
  const status       = document.getElementById('status-novo').value;
  const devolucao    = document.getElementById('status-devolucao')?.value || null;
  const taxa_limpeza = document.getElementById('status-limpeza')?.checked || false;
  const observacoes  = document.getElementById('status-obs').value;

  loading(true);
  try {
    const res = await fetch(`${API}/locacoes/${id}/status`, {
      method: 'PUT',
      headers: authHeader(),
      body: JSON.stringify({ status, data_devolucao_real: devolucao, taxa_limpeza, observacoes })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    if (data.multa_calculada > 0) toast(`⚠️ Multa de atraso: ${money(data.multa_calculada)} (RN02)`, 'warning');
    if (data.taxa_limpeza > 0)   toast(`🧹 Taxa de limpeza: ${money(data.taxa_limpeza)} (RN09)`, 'warning');
    toast('Status atualizado!', 'success');
    closeModal('modal-status');
    loadAdminLocacoes();
  } catch (e) { toast(e.message, 'error'); }
  finally { loading(false); }
}

async function toggleClienteStatus(id, current) {
  const novoStatus = current === 'ativo' ? 'bloqueado' : 'ativo';
  if (!confirm(`${novoStatus === 'bloqueado' ? 'Bloquear' : 'Reativar'} este cliente?`)) return;
  loading(true);
  try {
    const res = await fetch(`${API}/usuarios/${id}/bloquear`, {
      method: 'PUT',
      headers: authHeader(),
      body: JSON.stringify({ status_cadastro: novoStatus })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    toast(data.message, 'success');
    loadAdminClientes();
  } catch (e) { toast(e.message, 'error'); }
  finally { loading(false); }
}

/* ──────────────── Modais ──────────────── */
function openModal(id)  { document.getElementById(id)?.classList.add('active'); }
function closeModal(id) { document.getElementById(id)?.classList.remove('active'); }

document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active'));
  }
});

function showTermsModal() { openModal('modal-terms'); }

/* ──────────────── Máscaras ──────────────── */
function maskCPF(input) {
  let v = input.value.replace(/\D/g,'');
  v = v.replace(/(\d{3})(\d)/, '$1.$2');
  v = v.replace(/(\d{3})(\d)/, '$1.$2');
  v = v.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  input.value = v;
}

function maskPhone(input) {
  let v = input.value.replace(/\D/g,'');
  v = v.replace(/(\d{2})(\d)/, '($1) $2');
  v = v.replace(/(\d{5})(\d)/, '$1-$2');
  input.value = v;
}

function formatCPF(cpf) {
  if (!cpf) return '';
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

/* ──────────────── Init ──────────────── */
document.addEventListener('DOMContentLoaded', () => {
  updateCartCount();
  updateUserUI();
  loadHomeProducts();
});
