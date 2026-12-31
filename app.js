(() => {
  'use strict';

  /* ================= CONSTANTS ================= */
  const TYPES = [
    { id: 'all', label: 'Tất cả' },
    { id: 'mod', label: 'Mod' },
    { id: 'modpack', label: 'Modpack' },
    { id: 'shader', label: 'Shader' },
    { id: 'resourcepack', label: 'Resource Pack' },
    { id: 'addon', label: 'Addon Bedrock' }
  ];

  const TYPE_META = {
    mod: { label: 'MOD', cls: 'type-mod' },
    modpack: { label: 'MODPACK', cls: 'type-modpack' },
    shader: { label: 'SHADER', cls: 'type-shader' },
    resourcepack: { label: 'RESOURCE', cls: 'type-resourcepack' },
    addon: { label: 'ADDON', cls: 'type-addon' }
  };

  const LOADERS = ['Fabric', 'Forge', 'NeoForge', 'Quilt', 'Bedrock'];
  const MC_VERSIONS = ['1.21.4', '1.21.1', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.16.5'];
  const CATEGORIES = ['Công nghệ', 'Phiêu lưu', 'Tối ưu FPS', 'Thế giới mới', 'Sinh tồn', 'Trang trí', 'Phép thuật', 'Tiện ích'];

  const ALLOWED_MOD_EXTS = ['.jar', '.zip', '.mcaddon', '.mcpack', '.mrpack', '.litemod'];
  const ALLOWED_COVER_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'];
  const MAX_MOD_BYTES = 100 * 1024 * 1024;
  const MAX_COVER_BYTES = 10 * 1024 * 1024;

  const LIKES_KEY = 'craftvault_liked_ids';
  const IDB_NAME = 'craftvault_local_db';
  const IDB_VERSION = 1;

  /* ================= STATE ================= */
  const state = {
    mods: [],
    view: 'discover', // 'discover' | 'mine' | 'guide'
    layout: 'grid', // 'grid' | 'list'
    filters: {
      search: '',
      type: 'all',
      loader: 'all',
      mcVersion: 'all',
      category: 'all',
      sort: 'popular'
    },
    likedIds: loadLikedIds(),
    selectedModId: null,
    pendingConfirm: null,
    // Upload form state
    upload: {
      file: null,
      uploadedModResult: null,
      coverFile: null,
      coverPreviewUrl: null,
      selectedLoaders: new Set(['Fabric']),
      selectedMc: new Set(['1.21.4'])
    }
  };

  /* ================= HELPERS ================= */
  const $ = (id) => document.getElementById(id);

  function loadLikedIds() {
    try {
      const raw = localStorage.getItem(LIKES_KEY);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  }

  function saveLikedIds() {
    try {
      localStorage.setItem(LIKES_KEY, JSON.stringify([...state.likedIds]));
    } catch {}
  }

  function toArray(val) {
    if (Array.isArray(val)) return val;
    if (val === null || val === undefined || val === '') return [];
    return [val];
  }

  function normalizeMod(m) {
    if (!m) return null;
    const versions = toArray(m.versions).map((v) => ({
      ...v,
      mcVersions: toArray(v.mcVersions),
      loaders: toArray(v.loaders),
      downloads: Number(v.downloads || 0),
      fileSize: Number(v.fileSize || 0)
    }));
    const comments = toArray(m.comments).map((c) => ({
      ...c,
      rating: Number(c.rating || 5)
    }));
    return {
      ...m,
      loaders: toArray(m.loaders),
      mcVersions: toArray(m.mcVersions),
      versions,
      comments,
      downloads: Number(m.downloads || 0),
      likes: Number(m.likes || 0),
      userCreated: Boolean(m.userCreated)
    };
  }

  function resolveAssetUrl(url) {
    if (!url) return './public/covers/default-emerald.svg';
    if (/^(https?:|data:|blob:)/.test(url)) return url;
    if (url.startsWith('./public/covers/')) return url;
    if (url.startsWith('/public/covers/')) return `.${url}`;
    if (url.startsWith('/covers/')) return `./public${url}`;
    if (url.startsWith('./covers/')) return `./public/${url.slice(2)}`;
    return url;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderMarkdown(md) {
    const safe = escapeHtml(md || 'Chưa có mô tả chi tiết cho mod này.');
    const lines = safe.split(/\r?\n/);
    const out = [];
    let inList = false;

    const inlineFormat = (txt) => txt
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (inList) { out.push('</ul>'); inList = false; }
        continue;
      }
      if (line.startsWith('### ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h3>${inlineFormat(line.slice(4))}</h3>`);
      } else if (line.startsWith('## ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h2>${inlineFormat(line.slice(3))}</h2>`);
      } else if (line.startsWith('# ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h2>${inlineFormat(line.slice(2))}</h2>`);
      } else if (line.startsWith('&gt; ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<blockquote>${inlineFormat(line.slice(5))}</blockquote>`);
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push(`<li>${inlineFormat(line.slice(2))}</li>`);
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<p>${inlineFormat(line)}</p>`);
      }
    }
    if (inList) out.push('</ul>');
    return out.join('\n');
  }

  function formatNumber(n) {
    const num = Number(n || 0);
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    return num.toLocaleString('vi-VN');
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b === 0) return '0 B';
    const k = 1024;
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(b) / Math.log(k)));
    return `${(b / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }

  function normalizeExternalLink(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return null;
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    if (!/^https?:$/i.test(parsed.protocol)) return null;

    const host = parsed.hostname.toLowerCase();
    // Convert Google Drive share link to direct download link
    if (host === 'drive.google.com') {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      const idParam = parsed.searchParams.get('id');
      const fileId = fileMatch ? fileMatch[1] : idParam;
      const directUrl = fileId
        ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
        : parsed.toString();
      return { url: directUrl, originalUrl: parsed.toString(), source: 'Google Drive', cls: 'source-gdrive' };
    }
    if (host === 'github.com' || host.endsWith('.githubusercontent.com')) {
      return { url: parsed.toString(), originalUrl: parsed.toString(), source: 'GitHub Releases', cls: 'source-github' };
    }
    if (host === 'mediafire.com' || host.endsWith('.mediafire.com')) {
      return { url: parsed.toString(), originalUrl: parsed.toString(), source: 'MediaFire', cls: 'source-mediafire' };
    }
    return { url: parsed.toString(), originalUrl: parsed.toString(), source: 'Link trực tiếp', cls: 'source-external' };
  }

  function guessFileNameFromUrl(rawUrl, fallback = 'mod-package.jar') {
    try {
      const u = new URL(rawUrl);
      const seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
      if (seg && /\.(jar|zip|mcaddon|mcpack|mrpack|litemod)$/i.test(seg)) return seg;
    } catch {}
    return fallback;
  }

  function parseApproxBytes(text) {
    const m = String(text || '').trim().match(/^(\d+(?:[.,]\d+)?)\s*(b|kb|mb|gb)?$/i);
    if (!m) return 0;
    const val = parseFloat(m[1].replace(',', '.'));
    const unit = (m[2] || 'MB').toLowerCase();
    const mul = unit === 'gb' ? 1024 ** 3 : unit === 'mb' ? 1024 ** 2 : unit === 'kb' ? 1024 : 1;
    return Math.round(val * mul);
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function getFileExt(name) {
    const idx = name.lastIndexOf('.');
    return idx >= 0 ? name.slice(idx).toLowerCase() : '';
  }

  function shortId() {
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }

  async function computeSha256(file) {
    if (!window.crypto || !window.crypto.subtle) return 'sha256-unavailable';
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function toast(message, type = 'success') {
    const stack = $('toastStack');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(14px)';
      el.style.transition = '200ms ease';
      setTimeout(() => el.remove(), 220);
    }, 3600);
  }

  /* ================= INDEXEDDB FALLBACK ================= */
  function openLocalDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('mods')) {
          db.createObjectStore('mods', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGetAll(storeName) {
    const db = await openLocalDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPut(storeName, value) {
    const db = await openLocalDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(value);
      req.onsuccess = () => resolve(value);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(storeName, key) {
    const db = await openLocalDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbDelete(storeName, key) {
    const db = await openLocalDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function initLocalStore() {
    let mods = await idbGetAll('mods');
    const seedList = Array.isArray(window.CRAFTVAULT_SEED_MODS) ? window.CRAFTVAULT_SEED_MODS : [];

    if (mods.length === 0 && seedList.length > 0) {
      for (const m of seedList) {
        await idbPut('mods', m);
      }
      return seedList.map(normalizeMod);
    }

    // Smart seed sync: add new mods or newer versions from seed.js for returning visitors
    if (seedList.length > 0) {
      const byId = new Map(mods.map((m) => [m.id, m]));
      for (const seedMod of seedList) {
        const existing = byId.get(seedMod.id);
        if (!existing) {
          await idbPut('mods', seedMod);
          mods.push(seedMod);
        } else {
          const seedTime = new Date(seedMod.updatedAt || seedMod.createdAt || 0).getTime();
          const existTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
          if (seedTime > existTime) {
            await idbPut('mods', seedMod);
            const idx = mods.findIndex((m) => m.id === seedMod.id);
            if (idx >= 0) mods[idx] = seedMod;
          }
        }
      }
    }

    return mods.map(normalizeMod);
  }

  /* ================= LOCAL STORAGE (INDEXEDDB) ================= */
  async function fetchMods() {
    state.mods = await initLocalStore();
    state.mods.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  }

  async function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  /* ================= RENDERING ================= */
  function initStaticControls() {
    // Filter chips: Type
    $('typeFilters').innerHTML = TYPES.map((t) =>
      `<button class="filter-chip ${t.id === 'all' ? 'active' : ''}" data-filter-type="${t.id}">${t.label}</button>`
    ).join('');

    // Filter chips: Loaders
    $('loaderFilters').innerHTML =
      `<button class="filter-chip active" data-filter-loader="all">Tất cả</button>` +
      LOADERS.map((l) => `<button class="filter-chip" data-filter-loader="${l}">${l}</button>`).join('');

    // Filter select: MC Versions
    $('mcVersionSelect').innerHTML =
      `<option value="all">Tất cả phiên bản</option>` +
      MC_VERSIONS.map((v) => `<option value="${v}">Minecraft ${v}</option>`).join('');

    // Filter chips: Categories
    $('categoryFilters').innerHTML =
      `<button class="filter-chip active" data-filter-category="all">Tất cả</button>` +
      CATEGORIES.map((c) => `<button class="filter-chip" data-filter-category="${c}">${c}</button>`).join('');

    // Upload form: Category select
    $('modCategoryInput').innerHTML = CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('');

    // Upload form: Loader pills
    $('uploadLoaderPicker').innerHTML = LOADERS.map((l) =>
      `<button type="button" class="pick-pill ${state.upload.selectedLoaders.has(l) ? 'selected' : ''}" data-pick-loader="${l}">${l}</button>`
    ).join('');

    // Upload form: MC Version pills
    $('uploadMcPicker').innerHTML = MC_VERSIONS.map((v) =>
      `<button type="button" class="pick-pill ${state.upload.selectedMc.has(v) ? 'selected' : ''}" data-pick-mc="${v}">${v}</button>`
    ).join('');
  }

  function renderStats() {
    const totalMods = state.mods.length;
    const totalDownloads = state.mods.reduce((sum, m) => sum + (m.downloads || 0), 0);
    const totalFiles = state.mods.reduce((sum, m) => sum + m.versions.length, 0);
    const totalLikes = state.mods.reduce((sum, m) => sum + (m.likes || 0), 0);
    const myCount = state.mods.filter((m) => m.userCreated).length;

    $('statTotalMods').textContent = formatNumber(totalMods);
    $('statTotalDownloads').textContent = formatNumber(totalDownloads);
    $('statTotalFiles').textContent = formatNumber(totalFiles);
    $('statTotalLikes').textContent = formatNumber(totalLikes);
    $('myModsCount').textContent = String(myCount);
  }

  function getFilteredMods() {
    const q = state.filters.search.trim().toLowerCase();
    let list = state.mods.filter((m) => {
      if (state.view === 'mine' && !m.userCreated) return false;
      if (state.filters.type !== 'all' && m.type !== state.filters.type) return false;
      if (state.filters.loader !== 'all' && !m.loaders.includes(state.filters.loader)) return false;
      if (state.filters.mcVersion !== 'all' && !m.mcVersions.includes(state.filters.mcVersion)) return false;
      if (state.filters.category !== 'all' && m.category !== state.filters.category) return false;
      if (q) {
        const hay = [m.name, m.author, m.summary, m.category, m.type, ...m.loaders, ...m.mcVersions]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    switch (state.filters.sort) {
      case 'downloads':
        list.sort((a, b) => b.downloads - a.downloads);
        break;
      case 'newest':
        list.sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));
        break;
      case 'likes':
        list.sort((a, b) => b.likes - a.likes);
        break;
      default:
        list.sort((a, b) => (b.downloads + b.likes * 18) - (a.downloads + a.likes * 18));
    }
    return list;
  }

  function renderActiveFilterPills() {
    const pills = [];
    if (state.filters.search) pills.push({ key: 'search', label: `Từ khóa: "${state.filters.search}"` });
    if (state.filters.type !== 'all') {
      const t = TYPES.find((x) => x.id === state.filters.type);
      pills.push({ key: 'type', label: `Loại: ${t ? t.label : state.filters.type}` });
    }
    if (state.filters.loader !== 'all') pills.push({ key: 'loader', label: `Loader: ${state.filters.loader}` });
    if (state.filters.mcVersion !== 'all') pills.push({ key: 'mcVersion', label: `MC ${state.filters.mcVersion}` });
    if (state.filters.category !== 'all') pills.push({ key: 'category', label: state.filters.category });

    $('activeFiltersBar').innerHTML = pills.map((p) =>
      `<span class="active-pill">${escapeHtml(p.label)} <button data-clear-filter="${p.key}" aria-label="Bỏ lọc">&times;</button></span>`
    ).join('');
  }

  function renderLoaderTag(loader) {
    const slug = String(loader || '').toLowerCase();
    return `<span class="loader-tag loader-${escapeHtml(slug)}">${escapeHtml(loader)}</span>`;
  }

  function renderMods() {
    renderStats();
    renderActiveFilterPills();

    const list = getFilteredMods();
    const grid = $('modGrid');
    const empty = $('emptyState');

    $('catalogHeading').textContent = state.view === 'mine' ? 'Mod bạn đã đăng' : 'Khám phá Mod';
    $('resultCount').textContent = `${list.length} kết quả`;
    grid.classList.toggle('list-view', state.layout === 'list');

    if (list.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      if (state.view === 'mine') {
        $('emptyTitle').textContent = 'Bạn chưa đăng mod nào';
        $('emptyDesc').textContent = 'Nhấn nút "Đăng Mod" để tải lên tệp .jar, .zip, .mcaddon hoặc .mrpack đầu tiên của bạn!';
      } else {
        $('emptyTitle').textContent = 'Không tìm thấy mod phù hợp';
        $('emptyDesc').textContent = 'Hãy thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.';
      }
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = list.map((mod) => {
      const tm = TYPE_META[mod.type] || TYPE_META.mod;
      const latestVer = mod.versions[0];
      const cover = resolveAssetUrl(mod.coverUrl);
      const mcTags = mod.mcVersions.slice(0, 2).map((v) => `<span class="mc-tag">${escapeHtml(v)}</span>`).join('');
      const moreMc = mod.mcVersions.length > 2 ? `<span class="mc-tag">+${mod.mcVersions.length - 2}</span>` : '';

      return `
        <article class="mod-card" data-open-mod="${escapeHtml(mod.id)}">
          <div class="mod-cover">
            <img src="${escapeHtml(cover)}" alt="${escapeHtml(mod.name)}" loading="lazy" onerror="this.src='./public/covers/default-emerald.svg'" />
            <span class="type-badge ${tm.cls}">${tm.label}</span>
            ${mod.userCreated ? '<span class="user-badge">Của bạn</span>' : ''}
          </div>
          <div class="mod-body">
            <div class="mod-title-row">
              <h3>${escapeHtml(mod.name)}</h3>
            </div>
            <p class="mod-author">bởi <strong>${escapeHtml(mod.author)}</strong> · ${escapeHtml(mod.category)}</p>
            <p class="mod-summary">${escapeHtml(mod.summary || 'Chưa có mô tả ngắn.')}</p>
            <div class="mod-tags">
              ${mod.loaders.map(renderLoaderTag).join('')}
              ${mcTags}${moreMc}
            </div>
            <div class="mod-footer">
              <div class="mod-metrics">
                <span title="Lượt tải">⬇ ${formatNumber(mod.downloads)}</span>
                <span title="Yêu thích">♥ ${formatNumber(mod.likes)}</span>
                ${latestVer ? `<span title="Dung lượng">${formatBytes(latestVer.fileSize)}</span>` : ''}
              </div>
              <button type="button" class="btn btn-primary card-dl-btn" data-quick-download="${escapeHtml(mod.id)}">
                Tải về
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function syncFilterChipsUI() {
    document.querySelectorAll('[data-filter-type]').forEach((b) =>
      b.classList.toggle('active', b.dataset.filterType === state.filters.type)
    );
    document.querySelectorAll('[data-filter-loader]').forEach((b) =>
      b.classList.toggle('active', b.dataset.filterLoader === state.filters.loader)
    );
    document.querySelectorAll('[data-filter-category]').forEach((b) =>
      b.classList.toggle('active', b.dataset.filterCategory === state.filters.category)
    );
    $('mcVersionSelect').value = state.filters.mcVersion;
    $('sortSelect').value = state.filters.sort;
    $('globalSearch').value = state.filters.search;
  }

  function switchView(view) {
    state.view = view;
    document.querySelectorAll('.nav-btn').forEach((b) =>
      b.classList.toggle('active', b.dataset.view === view)
    );
    $('heroSection').classList.toggle('hidden', view !== 'discover');
    $('catalogSection').classList.toggle('hidden', view === 'guide');
    $('guideSection').classList.toggle('hidden', view !== 'guide');
    if (view !== 'guide') renderMods();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ================= MOD DETAIL MODAL ================= */
  function openDetailModal(modId) {
    const mod = state.mods.find((m) => m.id === modId);
    if (!mod) return;
    state.selectedModId = modId;

    const tm = TYPE_META[mod.type] || TYPE_META.mod;
    $('detailCover').src = resolveAssetUrl(mod.coverUrl);
    $('detailTitle').textContent = mod.name;
    $('detailBadges').innerHTML =
      `<span class="type-badge ${tm.cls}">${tm.label}</span>` +
      mod.loaders.map(renderLoaderTag).join('') +
      mod.mcVersions.map((v) => `<span class="mc-tag">${escapeHtml(v)}</span>`).join('');

    $('detailMetaLine').innerHTML = `
      <span>Tác giả: <strong>${escapeHtml(mod.author)}</strong></span>
      <span>Danh mục: <strong>${escapeHtml(mod.category)}</strong></span>
      <span>Lượt tải: <strong>${mod.downloads.toLocaleString('vi-VN')}</strong></span>
      <span>Cập nhật: <strong>${formatDate(mod.updatedAt || mod.createdAt)}</strong></span>
    `;

    // Like state
    const liked = state.likedIds.has(mod.id);
    $('detailLikeIcon').textContent = liked ? '♥' : '♡';
    $('detailLikeBtn').style.color = liked ? '#fb7185' : '';
    $('detailLikeCount').textContent = formatNumber(mod.likes);

    // Tab counts
    $('detailVerCount').textContent = String(mod.versions.length);
    $('detailCmtCount').textContent = String(mod.comments.length);

    // About tab
    $('detailDescription').innerHTML = renderMarkdown(mod.description || mod.summary);
    const latest = mod.versions[0];
    const latestExtInfo = latest && latest.externalUrl ? normalizeExternalLink(latest.externalUrl) : null;
    $('detailFileInfo').innerHTML = latest ? `
      <div><dt>Tệp mới nhất</dt><dd><code>${escapeHtml(latest.fileName)}</code></dd></div>
      <div><dt>Phiên bản</dt><dd>${escapeHtml(latest.versionNumber)}</dd></div>
      <div><dt>Dung lượng</dt><dd>${latest.fileSize ? formatBytes(latest.fileSize) : 'Tải từ link ngoài'}</dd></div>
      ${latestExtInfo ? `<div><dt>Nguồn tải</dt><dd><span class="source-badge ${latestExtInfo.cls}">${escapeHtml(latestExtInfo.source)}</span></dd></div>` : ''}
      <div><dt>Ngày đăng</dt><dd>${formatDate(latest.createdAt)}</dd></div>
      <div><dt>SHA-256</dt><dd><code>${escapeHtml(latest.sha256 || 'N/A')}</code></dd></div>
    ` : '<p class="text-muted">Chưa có tệp tải về.</p>';

    // Versions tab
    renderVersionsList(mod);
    $('addVersionForm').classList.add('hidden');

    // Comments tab
    renderCommentsList(mod);

    // Default to About tab
    switchDetailTab('about');
    openModal('detailModal');
  }

  function renderVersionsList(mod) {
    if (!mod.versions.length) {
      $('detailVersionsList').innerHTML = '<p style="color:var(--text-muted)">Chưa có phiên bản nào.</p>';
      return;
    }
    $('detailVersionsList').innerHTML = mod.versions.map((v, idx) => {
      const extInfo = v.externalUrl ? normalizeExternalLink(v.externalUrl) : null;
      return `
      <div class="version-row">
        <div class="ver-main">
          <div class="ver-title">
            <strong>v${escapeHtml(v.versionNumber)}</strong>
            ${idx === 0 ? '<span class="loader-tag loader-fabric">Mới nhất</span>' : ''}
            ${extInfo ? `<span class="source-badge ${extInfo.cls}">${escapeHtml(extInfo.source)}</span>` : ''}
            ${v.loaders.map(renderLoaderTag).join('')}
            ${v.mcVersions.map((mv) => `<span class="mc-tag">${escapeHtml(mv)}</span>`).join('')}
          </div>
          <p class="ver-changelog">${escapeHtml(v.changelog || 'Không có ghi chú.')}</p>
          <div class="ver-meta">
            <span>Tệp: <code>${escapeHtml(v.fileName)}</code></span>
            <span>Dung lượng: ${v.fileSize ? formatBytes(v.fileSize) : '—'}</span>
            <span>Lượt tải: ${formatNumber(v.downloads)}</span>
            <span>${formatDate(v.createdAt)}</span>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-download-ver="${escapeHtml(v.id)}">
          ${extInfo ? 'Tải từ link' : 'Tải xuống'}
        </button>
      </div>
    `;
    }).join('');
  }

  function renderCommentsList(mod) {
    if (!mod.comments.length) {
      $('detailCommentsList').innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:1.2rem">Chưa có bình luận nào. Hãy là người đầu tiên nhận xét!</p>';
      return;
    }
    $('detailCommentsList').innerHTML = mod.comments.map((c) => {
      const stars = '★'.repeat(c.rating) + '☆'.repeat(Math.max(0, 5 - c.rating));
      return `
        <article class="comment-card">
          <div class="comment-head">
            <div><strong>${escapeHtml(c.author)}</strong> · <span style="color:var(--text-dim)">${formatDate(c.createdAt)}</span></div>
            <span class="comment-stars" aria-label="${c.rating} sao">${stars}</span>
          </div>
          <p>${escapeHtml(c.text)}</p>
        </article>
      `;
    }).join('');
  }

  function switchDetailTab(tab) {
    document.querySelectorAll('.tab-btn').forEach((b) =>
      b.classList.toggle('active', b.dataset.tab === tab)
    );
    document.querySelectorAll('.tab-panel').forEach((p) =>
      p.classList.toggle('hidden', p.id !== `tab-${tab}`)
    );
  }

  /* ================= DOWNLOAD HANDLER ================= */
  async function downloadModVersion(modId, versionId = null) {
    const mod = state.mods.find((m) => m.id === modId);
    if (!mod) return;
    const ver = versionId ? mod.versions.find((v) => v.id === versionId) : mod.versions[0];
    if (!ver) {
      toast('Mod này chưa có tệp để tải xuống.', 'warning');
      return;
    }

    const stored = ver.localFileKey ? await idbGet('files', ver.localFileKey) : null;
    if (stored && stored.blob) {
      const blobUrl = URL.createObjectURL(stored.blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = ver.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } else if (ver.externalUrl) {
      const info = normalizeExternalLink(ver.externalUrl);
      const targetUrl = info ? info.url : ver.externalUrl;
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      // Sample demo download info file
      const sampleText = [
        '=== CraftVault Demo Mod Info ===',
        `Tên mod: ${mod.name}`,
        `Tác giả: ${mod.author}`,
        `Phiên bản: v${ver.versionNumber}`,
        `Tệp mẫu: ${ver.fileName}`,
        `Loader: ${mod.loaders.join(', ')}`,
        `Minecraft: ${ver.mcVersions.join(', ')}`,
        `SHA-256: ${ver.sha256 || 'N/A'}`,
        '',
        'Đây là mod mẫu trưng bày. Hãy bấm "Đăng Mod" để tải lên tệp .jar / .zip / .mcaddon thật của bạn và tải về nguyên vẹn!'
      ].join('\n');
      const blob = new Blob([sampleText], { type: 'text/plain;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${ver.fileName}-info.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    }

    mod.downloads += 1;
    ver.downloads += 1;
    await idbPut('mods', mod);
    renderMods();
    if (state.selectedModId === mod.id && !$('detailModal').classList.contains('hidden')) {
      renderVersionsList(mod);
    }
    toast(`Đã bắt đầu tải "${ver.fileName}"!`);
  }

  /* ================= UPLOAD FORM ================= */
  function updateLivePreview() {
    const title = $('modNameInput').value.trim() || 'Tên mod của bạn';
    const author = $('modAuthorInput').value.trim() || 'Tác giả';
    const summary = $('modSummaryInput').value.trim() || 'Mô tả ngắn gọn sẽ hiển thị ở đây...';
    const type = $('modTypeInput').value;
    const tm = TYPE_META[type] || TYPE_META.mod;

    $('pvTitle').textContent = title;
    $('pvAuthor').textContent = author;
    $('pvSummary').textContent = summary;
    $('pvType').textContent = tm.label;
    $('pvType').className = `type-badge ${tm.cls}`;
    $('pvCover').src = state.upload.coverPreviewUrl || './public/covers/default-emerald.svg';

    const loadersHtml = [...state.upload.selectedLoaders].map(renderLoaderTag).join('');
    const mcHtml = [...state.upload.selectedMc].slice(0, 2).map((v) => `<span class="mc-tag">${escapeHtml(v)}</span>`).join('');
    $('pvTags').innerHTML = loadersHtml + mcHtml;
  }

  function resetUploadForm() {
    $('uploadForm').reset();
    state.upload.file = null;
    state.upload.uploadedModResult = null;
    state.upload.coverFile = null;
    if (state.upload.coverPreviewUrl && state.upload.coverPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(state.upload.coverPreviewUrl);
    }
    state.upload.coverPreviewUrl = null;
    state.upload.selectedLoaders = new Set(['Fabric']);
    state.upload.selectedMc = new Set(['1.21.4']);

    $('modDropIdle').classList.remove('hidden');
    $('modDropSelected').classList.add('hidden');
    $('detectedMetaBadge').classList.add('hidden');
    $('coverPreviewImg').src = './public/covers/default-emerald.svg';
    $('clearCoverBtn').classList.add('hidden');
    $('externalSourceBadge').classList.add('hidden');
    $('uploadProgressWrap').classList.add('hidden');
    $('uploadProgressFill').style.width = '0%';
    $('submitModBtn').disabled = false;

    document.querySelectorAll('[data-pick-loader]').forEach((b) =>
      b.classList.toggle('selected', state.upload.selectedLoaders.has(b.dataset.pickLoader))
    );
    document.querySelectorAll('[data-pick-mc]').forEach((b) =>
      b.classList.toggle('selected', state.upload.selectedMc.has(b.dataset.pickMc))
    );
    updateLivePreview();
  }

  function applyInspectedMetadata(inspect) {
    if (!inspect) return;
    const hints = [];
    if (inspect.name && !$('modNameInput').value.trim()) {
      $('modNameInput').value = inspect.name;
      hints.push(`Tên: ${inspect.name}`);
    }
    if (inspect.version && ($('modVersionInput').value === '1.0.0' || !$('modVersionInput').value.trim())) {
      $('modVersionInput').value = inspect.version;
      hints.push(`v${inspect.version}`);
    }
    if (inspect.authors && inspect.authors.length && !$('modAuthorInput').value.trim()) {
      $('modAuthorInput').value = inspect.authors.join(', ');
    }
    if (inspect.description && !$('modSummaryInput').value.trim()) {
      $('modSummaryInput').value = String(inspect.description).slice(0, 155);
    }
    if (inspect.detectedType && TYPE_META[inspect.detectedType]) {
      $('modTypeInput').value = inspect.detectedType;
      hints.push(TYPE_META[inspect.detectedType].label);
    }
    if (inspect.detectedLoader && LOADERS.includes(inspect.detectedLoader)) {
      state.upload.selectedLoaders = new Set([inspect.detectedLoader]);
      document.querySelectorAll('[data-pick-loader]').forEach((b) =>
        b.classList.toggle('selected', state.upload.selectedLoaders.has(b.dataset.pickLoader))
      );
      hints.push(inspect.detectedLoader);
    }
    if (inspect.mcVersion && MC_VERSIONS.includes(inspect.mcVersion)) {
      state.upload.selectedMc = new Set([inspect.mcVersion]);
      document.querySelectorAll('[data-pick-mc]').forEach((b) =>
        b.classList.toggle('selected', state.upload.selectedMc.has(b.dataset.pickMc))
      );
      hints.push(`MC ${inspect.mcVersion}`);
    }

    if (hints.length) {
      const badge = $('detectedMetaBadge');
      badge.textContent = `Đã tự nhận diện: ${hints.join(' • ')}`;
      badge.classList.remove('hidden');
      toast('Đã tự động đọc thông tin từ tệp mod!', 'success');
    }
    updateLivePreview();
  }

  async function handleModFilePicked(file) {
    if (!file) return;
    const ext = getFileExt(file.name);
    if (!ALLOWED_MOD_EXTS.includes(ext)) {
      toast(`Định dạng "${ext}" chưa hỗ trợ. Chỉ nhận: ${ALLOWED_MOD_EXTS.join(', ')}`, 'error');
      return;
    }
    if (file.size > MAX_MOD_BYTES) {
      toast('Tệp vượt quá giới hạn tối đa 100 MB.', 'error');
      return;
    }

    state.upload.file = file;
    state.upload.uploadedModResult = null;
    $('modDropIdle').classList.add('hidden');
    $('modDropSelected').classList.remove('hidden');
    $('selectedFileName').textContent = file.name;
    $('selectedFileMeta').textContent = `${formatBytes(file.size)} • ${ext.toUpperCase()}`;
    $('detectedMetaBadge').classList.add('hidden');

    // Quick extension guess for type
    if (ext === '.mcaddon' || ext === '.mcpack') {
      $('modTypeInput').value = 'addon';
      state.upload.selectedLoaders = new Set(['Bedrock']);
      document.querySelectorAll('[data-pick-loader]').forEach((b) =>
        b.classList.toggle('selected', state.upload.selectedLoaders.has(b.dataset.pickLoader))
      );
    } else if (ext === '.mrpack') {
      $('modTypeInput').value = 'modpack';
    }

    // Guess mod name from filename if empty
    if (!$('modNameInput').value.trim()) {
      const cleaned = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\b\d+\.\d+(\.\d+)?\b/g, '')
        .trim();
      if (cleaned) $('modNameInput').value = cleaned;
    }
    updateLivePreview();
  }

  function handleCoverFilePicked(file) {
    if (!file) return;
    const ext = getFileExt(file.name);
    if (!ALLOWED_COVER_EXTS.includes(ext)) {
      toast('Chỉ hỗ trợ ảnh bìa: PNG, JPG, WEBP, GIF, SVG.', 'error');
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      toast('Ảnh bìa vượt quá giới hạn 10 MB.', 'error');
      return;
    }
    if (state.upload.coverPreviewUrl && state.upload.coverPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(state.upload.coverPreviewUrl);
    }
    state.upload.coverFile = file;
    state.upload.coverPreviewUrl = URL.createObjectURL(file);
    $('coverPreviewImg').src = state.upload.coverPreviewUrl;
    $('clearCoverBtn').classList.remove('hidden');
    updateLivePreview();
  }

  async function handleUploadSubmit(ev) {
    ev.preventDefault();
    const rawExternal = $('modExternalUrlInput').value.trim();
    const externalInfo = rawExternal ? normalizeExternalLink(rawExternal) : null;
    if (rawExternal && !externalInfo) {
      toast('Link tải không hợp lệ. Vui lòng nhập URL bắt đầu bằng https:// hoặc http://', 'error');
      return;
    }
    if (!state.upload.file && !externalInfo) {
      toast('Vui lòng chọn tệp mod HOẶC dán link tải trực tiếp (Google Drive / GitHub Releases / MediaFire)!', 'warning');
      return;
    }
    if (state.upload.selectedLoaders.size === 0) {
      toast('Vui lòng chọn ít nhất 1 Mod Loader.', 'warning');
      return;
    }
    if (state.upload.selectedMc.size === 0) {
      toast('Vui lòng chọn ít nhất 1 phiên bản Minecraft.', 'warning');
      return;
    }

    const submitBtn = $('submitModBtn');
    submitBtn.disabled = true;

    const payload = {
      name: $('modNameInput').value.trim(),
      author: $('modAuthorInput').value.trim(),
      versionNumber: $('modVersionInput').value.trim() || '1.0.0',
      type: $('modTypeInput').value,
      category: $('modCategoryInput').value,
      loaders: [...state.upload.selectedLoaders],
      mcVersions: [...state.upload.selectedMc],
      summary: $('modSummaryInput').value.trim(),
      description: $('modDescInput').value.trim() || $('modSummaryInput').value.trim(),
      changelog: $('modChangelogInput').value.trim() || 'Phát hành phiên bản đầu tiên.'
    };

    try {
      let sha256 = 'external-link';
      let fileKey = null;
      let fileName = $('modExternalFileNameInput').value.trim();
      let fileSize = parseApproxBytes($('modExternalSizeInput').value);

      if (state.upload.file) {
        $('uploadProgressWrap').classList.remove('hidden');
        $('uploadProgressLabel').textContent = 'Đang tính SHA-256 & lưu vào trình duyệt...';
        $('uploadProgressFill').style.width = '50%';
        $('uploadProgressPct').textContent = '50%';

        sha256 = await computeSha256(state.upload.file);
        fileKey = `modfile-${shortId()}`;
        await idbPut('files', { key: fileKey, blob: state.upload.file, name: state.upload.file.name });
        fileName = fileName || state.upload.file.name;
        fileSize = state.upload.file.size;
      } else if (externalInfo) {
        fileName = fileName || guessFileNameFromUrl(externalInfo.originalUrl, `${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${payload.versionNumber}.jar`);
      }

      let coverUrl = './public/covers/default-emerald.svg';
      if (state.upload.coverFile) {
        coverUrl = await fileToDataUrl(state.upload.coverFile);
      }

      const now = new Date().toISOString();
      const versionObj = {
        id: `v-${shortId()}`,
        versionNumber: payload.versionNumber,
        changelog: payload.changelog,
        mcVersions: payload.mcVersions,
        loaders: payload.loaders,
        fileName,
        fileSize,
        sha256,
        downloads: 0,
        createdAt: now
      };
      if (fileKey) versionObj.localFileKey = fileKey;
      if (externalInfo) {
        versionObj.externalUrl = externalInfo.url;
        versionObj.externalSource = externalInfo.source;
      }

      const newMod = {
        id: `mod-${shortId()}`,
        ...payload,
        coverUrl,
        downloads: 0,
        likes: 0,
        createdAt: now,
        updatedAt: now,
        userCreated: true,
        versions: [versionObj],
        comments: []
      };
      await idbPut('mods', newMod);
      await fetchMods();
      if (state.upload.file) {
        $('uploadProgressFill').style.width = '100%';
        $('uploadProgressPct').textContent = '100%';
      }

      closeModal('uploadModal');
      resetUploadForm();
      renderMods();
      toast(externalInfo
        ? `Đã đăng "${payload.name}"! Bấm "Xuất dữ liệu" để cập nhật seed.js cho bạn bè.`
        : `Đã đăng "${payload.name}" thành công! 🎉`);
    } catch (err) {
      toast(err.message || 'Có lỗi xảy ra khi đăng mod.', 'error');
      submitBtn.disabled = false;
    }
  }

  /* ================= ADD NEW VERSION ================= */
  async function handleAddVersionSubmit(ev) {
    ev.preventDefault();
    const mod = state.mods.find((m) => m.id === state.selectedModId);
    if (!mod) return;
    const fileInput = $('newVerFile');
    const file = fileInput.files && fileInput.files[0];
    const rawExternal = $('newVerExternalUrl').value.trim();
    const externalInfo = rawExternal ? normalizeExternalLink(rawExternal) : null;

    if (rawExternal && !externalInfo) {
      toast('Link tải không hợp lệ (cần bắt đầu bằng https:// hoặc http://).', 'error');
      return;
    }
    if (!file && !externalInfo) {
      toast('Vui lòng chọn tệp mod hoặc dán link tải trực tiếp.', 'warning');
      return;
    }
    if (file) {
      const ext = getFileExt(file.name);
      if (!ALLOWED_MOD_EXTS.includes(ext)) {
        toast(`Định dạng "${ext}" không hỗ trợ.`, 'error');
        return;
      }
    }

    const versionNumber = $('newVerNumber').value.trim();
    const changelog = $('newVerChangelog').value.trim() || 'Cập nhật phiên bản mới.';
    const mcRaw = $('newVerMc').value.trim();
    const mcVersions = mcRaw ? mcRaw.split(',').map((s) => s.trim()).filter(Boolean) : mod.mcVersions;

    const btn = $('submitNewVersionBtn');
    btn.disabled = true;

    try {
      const now = new Date().toISOString();
      const verObj = {
        id: `v-${shortId()}`,
        versionNumber,
        changelog,
        mcVersions,
        loaders: mod.loaders,
        fileName: file
          ? file.name
          : guessFileNameFromUrl(externalInfo.originalUrl, `${mod.id}-${versionNumber}.jar`),
        fileSize: file ? file.size : 0,
        sha256: file ? await computeSha256(file) : 'external-link',
        downloads: 0,
        createdAt: now
      };
      if (file) {
        const fileKey = `modfile-${shortId()}`;
        await idbPut('files', { key: fileKey, blob: file, name: file.name });
        verObj.localFileKey = fileKey;
      }
      if (externalInfo) {
        verObj.externalUrl = externalInfo.url;
        verObj.externalSource = externalInfo.source;
      }

      mod.versions.unshift(verObj);
      mod.updatedAt = now;
      mod.mcVersions = [...new Set([...mcVersions, ...mod.mcVersions])];
      await idbPut('mods', mod);

      $('addVersionForm').reset();
      $('addVersionForm').classList.add('hidden');
      renderMods();
      openDetailModal(mod.id);
      switchDetailTab('versions');
      toast(`Đã thêm phiên bản v${versionNumber}!`);
    } catch (err) {
      toast(err.message || 'Lỗi khi thêm phiên bản mới.', 'error');
    } finally {
      btn.disabled = false;
    }
  }

  /* ================= LIKE / COMMENT / DELETE ================= */
  async function handleLikeToggle() {
    const mod = state.mods.find((m) => m.id === state.selectedModId);
    if (!mod) return;
    const already = state.likedIds.has(mod.id);
    const delta = already ? -1 : 1;

    if (already) state.likedIds.delete(mod.id);
    else state.likedIds.add(mod.id);
    saveLikedIds();

    mod.likes = Math.max(0, mod.likes + delta);
    $('detailLikeIcon').textContent = !already ? '♥' : '♡';
    $('detailLikeBtn').style.color = !already ? '#fb7185' : '';
    $('detailLikeCount').textContent = formatNumber(mod.likes);
    renderMods();
    await idbPut('mods', mod);
  }

  async function handleCommentSubmit(ev) {
    ev.preventDefault();
    const mod = state.mods.find((m) => m.id === state.selectedModId);
    if (!mod) return;
    const author = $('commentAuthor').value.trim() || 'Người chơi Minecraft';
    const rating = Number($('commentRating').value || 5);
    const text = $('commentText').value.trim();
    if (!text) return;

    try {
      mod.comments.unshift({
        id: `c-${shortId()}`,
        author,
        rating,
        text,
        createdAt: new Date().toISOString()
      });
      await idbPut('mods', mod);
      $('commentText').value = '';
      $('detailCmtCount').textContent = String(mod.comments.length);
      renderCommentsList(mod);
      toast('Cảm ơn bạn đã để lại bình luận!');
    } catch (err) {
      toast(err.message || 'Lỗi gửi bình luận.', 'error');
    }
  }

  function requestDeleteMod() {
    const mod = state.mods.find((m) => m.id === state.selectedModId);
    if (!mod) return;
    $('confirmTitle').textContent = 'Xóa mod khỏi kho?';
    $('confirmMessage').textContent = `Bạn có chắc muốn xóa "${mod.name}" cùng toàn bộ tệp phiên bản liên quan? Thao tác này không thể hoàn tác.`;
    state.pendingConfirm = async () => {
      try {
        for (const v of mod.versions) {
          if (v.localFileKey) await idbDelete('files', v.localFileKey);
        }
        await idbDelete('mods', mod.id);
        state.mods = state.mods.filter((m) => m.id !== mod.id);
        closeModal('confirmModal');
        closeModal('detailModal');
        renderMods();
        toast(`Đã xóa "${mod.name}".`);
      } catch (err) {
        toast(err.message || 'Lỗi khi xóa mod.', 'error');
      }
    };
    openModal('confirmModal');
  }

  /* ================= EXPORT DATA (seed.js / JSON) ================= */
  function buildCleanExportMods() {
    let localOnlyCount = 0;
    const clean = state.mods.map((m) => {
      const copy = { ...m };
      copy.versions = m.versions.map((v) => {
        const vc = { ...v };
        if (vc.localFileKey && !vc.externalUrl) localOnlyCount += 1;
        delete vc.localFileKey; // Browser-only IndexedDB key cannot be shared across visitors
        return vc;
      });
      return copy;
    });
    return { clean, localOnlyCount };
  }

  function openExportModal() {
    const { localOnlyCount } = buildCleanExportMods();
    const note = $('exportWarningNote');
    if (localOnlyCount > 0) {
      note.textContent = `Lưu ý: Có ${localOnlyCount} phiên bản mod chỉ tải tệp lên trình duyệt (chưa có link Google Drive / GitHub Releases / MediaFire). Bạn bè vẫn thấy mod nhưng hãy gắn thêm link tải trực tiếp để họ tải được tệp gốc!`;
    } else {
      note.textContent = '';
    }
    openModal('exportModal');
  }

  function downloadExport(format) {
    const { clean } = buildCleanExportMods();
    const json = JSON.stringify(clean, null, 2);
    const isSeedJs = format === 'seed';
    const content = isSeedJs ? `window.CRAFTVAULT_SEED_MODS = ${json};\n` : json;
    const mime = isSeedJs ? 'application/javascript;charset=utf-8' : 'application/json;charset=utf-8';
    const fileName = isSeedJs ? 'seed.js' : 'mods.json';

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    closeModal('exportModal');
    toast(isSeedJs
      ? 'Đã tải seed.js! Chép đè vào thư mục dự án rồi push lên GitHub nhé.'
      : 'Đã tải tệp mods.json thành công!');
  }

  /* ================= MODAL HELPERS ================= */
  function openModal(id) {
    $(id).classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
    const anyOpen = document.querySelector('.modal-backdrop:not(.hidden)');
    if (!anyOpen) document.body.style.overflow = '';
  }

  function bindDropzone(zoneEl, inputEl, onFile) {
    zoneEl.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      inputEl.click();
    });
    zoneEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        inputEl.click();
      }
    });
    inputEl.addEventListener('change', () => {
      if (inputEl.files && inputEl.files[0]) onFile(inputEl.files[0]);
      inputEl.value = '';
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      zoneEl.addEventListener(evt, (e) => {
        e.preventDefault();
        zoneEl.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      zoneEl.addEventListener(evt, (e) => {
        e.preventDefault();
        zoneEl.classList.remove('dragover');
      });
    });
    zoneEl.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) onFile(file);
    });
  }

  /* ================= EVENTS ================= */
  function bindEvents() {
    // Navigation
    document.querySelectorAll('.nav-btn').forEach((btn) =>
      btn.addEventListener('click', () => switchView(btn.dataset.view))
    );
    $('brandLink').addEventListener('click', (e) => {
      e.preventDefault();
      switchView('discover');
    });

    // Export data modal
    $('exportDataBtn').addEventListener('click', openExportModal);
    $('downloadSeedJsBtn').addEventListener('click', () => downloadExport('seed'));
    $('downloadRawJsonBtn').addEventListener('click', () => downloadExport('json'));

    // Live detect external link source
    $('modExternalUrlInput').addEventListener('input', (e) => {
      const info = normalizeExternalLink(e.target.value);
      const badge = $('externalSourceBadge');
      if (info) {
        badge.textContent = info.source;
        badge.className = `source-badge ${info.cls}`;
        badge.classList.remove('hidden');
        if (!$('modExternalFileNameInput').value.trim()) {
          const guessed = guessFileNameFromUrl(info.originalUrl, '');
          if (guessed) $('modExternalFileNameInput').value = guessed;
        }
      } else {
        badge.classList.add('hidden');
      }
    });

    // Hero buttons
    $('heroUploadBtn').addEventListener('click', () => { resetUploadForm(); openModal('uploadModal'); });
    $('openUploadBtn').addEventListener('click', () => { resetUploadForm(); openModal('uploadModal'); });
    $('emptyUploadBtn').addEventListener('click', () => { resetUploadForm(); openModal('uploadModal'); });
    $('heroExploreBtn').addEventListener('click', () => {
      $('catalogSection').scrollIntoView({ behavior: 'smooth' });
    });

    // Search & keyboard shortcuts
    $('globalSearch').addEventListener('input', (e) => {
      state.filters.search = e.target.value;
      if (state.view === 'guide') switchView('discover');
      renderMods();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        e.preventDefault();
        $('globalSearch').focus();
      }
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach((m) => closeModal(m.id));
      }
    });

    // Filters
    $('typeFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter-type]');
      if (!btn) return;
      state.filters.type = btn.dataset.filterType;
      syncFilterChipsUI();
      renderMods();
    });
    $('loaderFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter-loader]');
      if (!btn) return;
      state.filters.loader = btn.dataset.filterLoader;
      syncFilterChipsUI();
      renderMods();
    });
    $('categoryFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter-category]');
      if (!btn) return;
      state.filters.category = btn.dataset.filterCategory;
      syncFilterChipsUI();
      renderMods();
    });
    $('mcVersionSelect').addEventListener('change', (e) => {
      state.filters.mcVersion = e.target.value;
      renderMods();
    });
    $('sortSelect').addEventListener('change', (e) => {
      state.filters.sort = e.target.value;
      renderMods();
    });

    const resetAllFilters = () => {
      state.filters = { search: '', type: 'all', loader: 'all', mcVersion: 'all', category: 'all', sort: 'popular' };
      syncFilterChipsUI();
      renderMods();
    };
    $('resetFiltersBtn').addEventListener('click', resetAllFilters);
    $('emptyResetBtn').addEventListener('click', resetAllFilters);

    $('activeFiltersBar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-clear-filter]');
      if (!btn) return;
      const k = btn.dataset.clearFilter;
      state.filters[k] = k === 'search' ? '' : 'all';
      syncFilterChipsUI();
      renderMods();
    });

    $('toggleFiltersBtn').addEventListener('click', () => $('filterSidebar').classList.toggle('open'));

    // Layout toggle
    document.querySelectorAll('[data-layout]').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.layout = btn.dataset.layout;
        document.querySelectorAll('[data-layout]').forEach((b) => b.classList.toggle('active', b === btn));
        renderMods();
      })
    );

    // Mod grid clicks (open detail / quick download)
    $('modGrid').addEventListener('click', (e) => {
      const dlBtn = e.target.closest('[data-quick-download]');
      if (dlBtn) {
        e.stopPropagation();
        downloadModVersion(dlBtn.dataset.quickDownload);
        return;
      }
      const card = e.target.closest('[data-open-mod]');
      if (card) openDetailModal(card.dataset.openMod);
    });

    // Modal closing
    document.querySelectorAll('[data-close-modal]').forEach((btn) =>
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal))
    );
    document.querySelectorAll('.modal-backdrop').forEach((bd) =>
      bd.addEventListener('click', (e) => {
        if (e.target === bd) closeModal(bd.id);
      })
    );

    // Upload form bindings
    bindDropzone($('modDropzone'), $('modFileInput'), handleModFilePicked);
    bindDropzone($('coverDropzone'), $('coverFileInput'), handleCoverFilePicked);

    $('clearModFileBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      state.upload.file = null;
      state.upload.uploadedModResult = null;
      $('modDropIdle').classList.remove('hidden');
      $('modDropSelected').classList.add('hidden');
      $('detectedMetaBadge').classList.add('hidden');
      $('uploadProgressWrap').classList.add('hidden');
    });

    $('clearCoverBtn').addEventListener('click', () => {
      state.upload.coverFile = null;
      if (state.upload.coverPreviewUrl && state.upload.coverPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(state.upload.coverPreviewUrl);
      }
      state.upload.coverPreviewUrl = null;
      $('coverPreviewImg').src = './public/covers/default-emerald.svg';
      $('clearCoverBtn').classList.add('hidden');
      updateLivePreview();
    });

    $('uploadLoaderPicker').addEventListener('click', (e) => {
      const pill = e.target.closest('[data-pick-loader]');
      if (!pill) return;
      const val = pill.dataset.pickLoader;
      if (state.upload.selectedLoaders.has(val)) {
        if (state.upload.selectedLoaders.size > 1) state.upload.selectedLoaders.delete(val);
      } else {
        state.upload.selectedLoaders.add(val);
      }
      pill.classList.toggle('selected', state.upload.selectedLoaders.has(val));
      updateLivePreview();
    });

    $('uploadMcPicker').addEventListener('click', (e) => {
      const pill = e.target.closest('[data-pick-mc]');
      if (!pill) return;
      const val = pill.dataset.pickMc;
      if (state.upload.selectedMc.has(val)) {
        if (state.upload.selectedMc.size > 1) state.upload.selectedMc.delete(val);
      } else {
        state.upload.selectedMc.add(val);
      }
      pill.classList.toggle('selected', state.upload.selectedMc.has(val));
      updateLivePreview();
    });

    ['modNameInput', 'modAuthorInput', 'modSummaryInput', 'modTypeInput'].forEach((id) => {
      $(id).addEventListener('input', updateLivePreview);
      $(id).addEventListener('change', updateLivePreview);
    });

    $('uploadForm').addEventListener('submit', handleUploadSubmit);

    // Detail modal events
    document.querySelectorAll('.tab-btn').forEach((btn) =>
      btn.addEventListener('click', () => switchDetailTab(btn.dataset.tab))
    );
    $('detailDownloadBtn').addEventListener('click', () => {
      if (state.selectedModId) downloadModVersion(state.selectedModId);
    });
    $('detailVersionsList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-download-ver]');
      if (btn && state.selectedModId) downloadModVersion(state.selectedModId, btn.dataset.downloadVer);
    });
    $('detailLikeBtn').addEventListener('click', handleLikeToggle);
    $('detailShareBtn').addEventListener('click', async () => {
      const mod = state.mods.find((m) => m.id === state.selectedModId);
      if (!mod) return;
      const shareUrl = `${location.origin}${location.pathname}#mod=${encodeURIComponent(mod.id)}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast('Đã sao chép đường dẫn chia sẻ mod!');
      } catch {
        toast(`Đường dẫn: ${shareUrl}`, 'warning');
      }
    });
    $('detailDeleteBtn').addEventListener('click', requestDeleteMod);
    $('confirmYesBtn').addEventListener('click', () => {
      if (typeof state.pendingConfirm === 'function') state.pendingConfirm();
    });

    $('openAddVersionBtn').addEventListener('click', () => $('addVersionForm').classList.toggle('hidden'));
    $('cancelAddVersionBtn').addEventListener('click', () => $('addVersionForm').classList.add('hidden'));
    $('addVersionForm').addEventListener('submit', handleAddVersionSubmit);
    $('commentForm').addEventListener('submit', handleCommentSubmit);

    // Copy buttons in guide
    document.querySelectorAll('.copy-btn').forEach((btn) =>
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copy);
          toast(`Đã sao chép: ${btn.dataset.copy}`);
        } catch {
          toast(btn.dataset.copy, 'warning');
        }
      })
    );
  }

  /* ================= BOOT ================= */
  async function boot() {
    initStaticControls();
    bindEvents();
    await fetchMods();
    renderMods();

    // Open mod directly if hash contains #mod=...
    const match = location.hash.match(/#mod=([^&]+)/);
    if (match) {
      const id = decodeURIComponent(match[1]);
      if (state.mods.some((m) => m.id === id)) openDetailModal(id);
    }
  }

  boot();
})();
