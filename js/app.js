const $ = (id) => document.getElementById(id);

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/ё/g, "е");

const escapeHtml = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function highlight(text, query) {
  const safe = escapeHtml(text);
  if (!query) return safe;
  const q = escapeHtml(query).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return safe.replace(new RegExp(`(${q})`, "gi"), "<mark>$1</mark>");
}

function itemMatches(item, q) {
  if (!q) return true;
  const hay = norm(
    [item.id, item.title, item.summary, ...(item.points || [])].join(" ")
  );
  return hay.includes(q);
}

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Не удалось загрузить ${path}`);
  return res.json();
}

function roleFromHash(site) {
  const id = location.hash.replace("#/", "") || "photographer";
  return site.roles.find((r) => r.id === id) || site.roles[0];
}

function renderRoles(site, current) {
  $("roles").innerHTML = site.roles
    .map((role) => {
      const currentAttr = role.id === current.id ? 'aria-current="page"' : "";
      const disabled = role.ready ? "" : "disabled";
      const title = role.ready ? "" : 'title="Раздел в подготовке"';
      return `<button class="role" data-id="${role.id}" ${currentAttr} ${disabled} ${title}>${escapeHtml(
        role.label
      )}</button>`;
    })
    .join("");
}

function renderItem(item, accent, query) {
  const open = query ? "open" : "";
  const points = (item.points || [])
    .map((p) => `<li>${highlight(p, query)}</li>`)
    .join("");
  return `
    <details class="card ${accent}" ${open} data-item="${item.id}">
      <summary>
        <span class="card-id">${highlight(item.id, query)}</span>
        <span class="card-title">${highlight(item.title, query)}</span>
        <span class="card-summary">${highlight(item.summary, query)}</span>
      </summary>
      <ul>${points}</ul>
    </details>
  `;
}

function renderRegulation(data, query) {
  const q = norm(query);
  const blocks = data.blocks
    .map((block) => {
      const items = block.items.filter((item) => itemMatches(item, q));
      if (!items.length) return "";
      return `
        <section class="block">
          <h2>${escapeHtml(block.title)}</h2>
          ${items.map((item) => renderItem(item, block.accent, query.trim())).join("")}
        </section>
      `;
    })
    .join("");

  const total = data.blocks.reduce((n, b) => n + b.items.length, 0);
  const shown = data.blocks.reduce(
    (n, b) => n + b.items.filter((item) => itemMatches(item, q)).length,
    0
  );

  const meta = q
    ? `<p class="search-meta">Найдено пунктов: ${shown} из ${total}</p>`
    : "";

  const empty = !blocks
    ? `<p class="empty">Ничего не найдено по запросу «${escapeHtml(query)}»</p>`
    : "";

  return `
    <article class="hero">
      <p class="kicker">Раздел ${escapeHtml(data.section)}</p>
      <h1>${escapeHtml(data.title)}</h1>
      <p>${escapeHtml(data.lead)}</p>
      <p class="golden">${escapeHtml(data.goldenRule)}</p>
    </article>
    ${meta}
    ${blocks || empty}
  `;
}

function renderSoon(role) {
  return `
    <div class="soon">
      <h1>${escapeHtml(role.label)}</h1>
      <p>Раздел в подготовке. HR добавит файл в <code>content/</code>.</p>
    </div>
  `;
}

async function boot() {
  const site = await loadJson("content/site.json");
  const search = $("search");
  const cache = new Map();
  let paintSeq = 0;

  async function roleData(role) {
    if (!cache.has(role.id)) {
      cache.set(role.id, loadJson(`content/${role.file}`));
    }
    return cache.get(role.id);
  }

  async function paint() {
    const seq = ++paintSeq;
    const query = search.value;
    const role = roleFromHash(site);
    renderRoles(site, role);
    try {
      if (!role.ready || !role.file) {
        if (seq === paintSeq) $("content").innerHTML = renderSoon(role);
        return;
      }
      const data = await roleData(role);
      if (seq !== paintSeq) return;
      $("content").innerHTML = renderRegulation(data, query);
    } catch (err) {
      if (seq !== paintSeq) return;
      $("content").innerHTML = `<p class="empty">${escapeHtml(err.message)}. Откройте сайт через локальный сервер, не как file://.</p>`;
    }
  }

  $("roles").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-id]");
    if (!btn || btn.disabled) return;
    location.hash = `#/${btn.dataset.id}`;
  });

  search.addEventListener("input", paint);
  search.addEventListener("change", paint);
  search.addEventListener("search", paint);
  window.addEventListener("hashchange", paint);
  window.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== search) {
      e.preventDefault();
      search.focus();
    }
  });

  if (!location.hash) location.hash = "#/photographer";
  else await paint();
}

boot().catch((err) => {
  $("content").innerHTML = `<p class="empty">${escapeHtml(err.message)}</p>`;
});
