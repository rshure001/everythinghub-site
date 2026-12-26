(() => {
  "use strict";
  const results = document.getElementById("results");
  if (!results || document.getElementById("eh-catalog-explorer")) return;
  const base = "https://raw.githubusercontent.com/rshure001/EverythingHub-Crawler/main/data/universal-catalog-indexes/";
  const manifestUrl = base + "manifest.json";
  const style = document.createElement("style");
  style.textContent = [
    "#eh-catalog-explorer{max-width:1100px;margin:28px auto;padding:18px;border:1px solid #39ff9a55;border-radius:18px;background:linear-gradient(145deg,#071d24,#082d2b);color:#effff8}",
    "#eh-catalog-explorer h2{margin:0 0 6px;color:#f5c66b;font-size:22px}",
    "#eh-catalog-explorer p{margin:6px 0 14px;color:#c8ded6}",
    "#eh-catalog-explorer button{border:1px solid #39ff9a;border-radius:999px;background:#063b2e;color:#eafff5;padding:9px 14px;font-weight:700;cursor:pointer}",
    "#eh-catalog-explorer button:disabled{opacity:.55;cursor:wait}",
    "#eh-catalog-explorer input{width:min(100%,520px);box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #58a98a;background:#03171d;color:#fff;margin:10px 0}",
    ".eh-catalog-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;margin-top:12px}",
    ".eh-catalog-card{padding:12px;border:1px solid #3b806a;border-radius:12px;background:#09242a;min-width:0}",
    ".eh-catalog-card strong{display:block;color:#fff;margin-bottom:5px;overflow-wrap:anywhere}",
    ".eh-catalog-meta{font-size:12px;color:#b8d5c9;margin:4px 0 10px}",
    ".eh-catalog-records{margin-top:14px;padding-top:14px;border-top:1px solid #39ff9a55}",
    ".eh-catalog-record{padding:10px 0;border-bottom:1px solid #ffffff20}",
    ".eh-catalog-record a{color:#aaff75}",
    ".eh-catalog-page-link{display:inline-block;margin-top:8px;color:#aaff75;font-size:12px;font-weight:700}",
    ".eh-entry-page-link{display:inline-block;margin:4px 10px 4px 0;color:#aaff75;font-size:12px;font-weight:700}",
    ".eh-catalog-status{font-size:13px;color:#f4d28c}",
    "@media(max-width:600px){#eh-catalog-explorer{margin:18px 10px;padding:14px}.eh-catalog-grid{grid-template-columns:1fr}}"
  ].join("");
  document.head.append(style);

  const section = document.createElement("section");
  section.id = "eh-catalog-explorer";
  section.setAttribute("aria-label", "Browse verified open-data catalogs");
  const heading = document.createElement("h2");
  heading.textContent = "Explore catalogs";
  const intro = document.createElement("p");
  intro.textContent = "Browse free, source-attributed catalogs and their searchable entries.";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = "Browse catalogs";
  const panel = document.createElement("div");
  panel.hidden = true;
  const status = document.createElement("p");
  status.className = "eh-catalog-status";
  status.setAttribute("role", "status");
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Find a catalog by name, source, or subject";
  search.setAttribute("aria-label", "Find a catalog");
  search.hidden = true;
  const recordSearch = document.createElement("input");
  recordSearch.type = "search";
  recordSearch.placeholder = "Search entries inside the selected catalog";
  recordSearch.setAttribute("aria-label", "Search catalog entries");
  recordSearch.hidden = true;
  const grid = document.createElement("div");
  grid.className = "eh-catalog-grid";
  const detail = document.createElement("div");
  detail.className = "eh-catalog-records";
  panel.append(status, search, recordSearch, grid, detail);
  section.append(heading, intro, toggle, panel);
  results.insertAdjacentElement("afterend", section);

  let manifest = null;
  let visibleCount = 24;
  let selectedCatalog = null;
  let selectedRoot = null;
  let selectedDocuments = [];
  let documentQuery = "";
  const shardCache = new Map();

  function label(value) {
    if (value && typeof value === "object") {
      for (const key of ["en", "de", "fr", "it"]) {
        const text = String(value[key] || "").trim();
        if (text) return text;
      }
      for (const text of Object.values(value)) {
        if (typeof text === "string" && text.trim()) return text.trim();
      }
      return "";
    }
    const raw = String(value ?? "").trim();
    if (raw.startsWith("{")) {
      for (const key of ["en", "de", "fr", "it"]) {
        const pos = Math.max(raw.indexOf("'" + key + "'"), raw.indexOf('"' + key + '"'));
        if (pos >= 0) {
          const colon = raw.indexOf(":", pos);
          const single = raw.indexOf("'", colon);
          const dbl = raw.indexOf('"', colon);
          const start = single < 0 ? dbl : dbl < 0 ? single : Math.min(single, dbl);
          if (start >= 0) {
            const quote = raw[start];
            const end = raw.indexOf(quote, start + 1);
            if (end > start + 1) return raw.slice(start + 1, end).trim();
          }
        }
      }
    }
    return raw;
  }
  function safeLink(value) {
    try {
      const url = new URL(String(value || ""));
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch (_) { return ""; }
  }
  function addLink(parent, value, label) {
    const href = safeLink(value);
    if (!href) return;
    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = label;
    parent.append(a);
  }
  async function loadManifest() {
    if (manifest) return manifest;
    const response = await fetch(manifestUrl, { cache: "no-store", mode: "cors" });
    if (!response.ok) throw new Error("Catalog manifest request failed: HTTP " + response.status);
    const data = await response.json();
    if (!data || !Array.isArray(data.catalog_indexes) || !Array.isArray(data.shards) ||
        !Number.isInteger(data.catalog_count) || data.catalog_indexes.length !== data.catalog_count) {
      throw new Error("Catalog manifest failed validation.");
    }
    manifest = data;
    return data;
  }
  async function loadShard(file) {
    if (shardCache.has(file)) return shardCache.get(file);
    const task = (async () => {
      const descriptor = manifest.shards.find(item => item.file === file);
      if (!descriptor || !Number.isInteger(descriptor.bytes) || !/^[a-f0-9]{64}$/i.test(descriptor.sha256 || "")) {
        throw new Error("Catalog shard is not listed in the verified manifest.");
      }
      const response = await fetch(base + file, { cache: "force-cache", mode: "cors" });
      if (!response.ok) throw new Error("Catalog shard request failed: HTTP " + response.status);
      const compressed = await response.arrayBuffer();
      if (compressed.byteLength !== descriptor.bytes) throw new Error("Catalog shard size does not match its manifest.");
      if (!crypto.subtle || typeof DecompressionStream !== "function") throw new Error("This browser cannot verify and decompress catalog shards.");
      const digest = await crypto.subtle.digest("SHA-256", compressed);
      const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      if (hash !== descriptor.sha256) throw new Error("Catalog shard integrity check failed.");
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
      const payload = JSON.parse(await new Response(stream).text());
      if (!payload || !Array.isArray(payload.catalog_indexes)) throw new Error("Catalog shard has an invalid structure.");
      return payload;
    })();
    shardCache.set(file, task);
    try { return await task; } catch (error) { shardCache.delete(file); throw error; }
  }
  function publicCatalogs() {
    return manifest.catalog_indexes.filter(item =>
      item.public_search_allowed === true &&
      item.record_level_clearance === "eligible_per_record" &&
      ["reviewed", "reviewed_per_dataset"].includes(item.source_terms_status)
    ).sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
  }
  function subcatalogsFor(root) {
    return publicCatalogs().filter(item =>
      item.catalog_level === "subcatalog" && item.parent_catalog_id === root.catalog_id
    );
  }
  function catalogMatches(item, query) {
    return [label(item.title), item.publisher, item.catalog_type, item.subject, item.geography, item.subcategory_value]
      .some(value => String(value || "").toLocaleLowerCase().includes(query));
  }
  function renderCatalogCard(item, parentRoot) {
    const card = document.createElement("article");
    card.className = "eh-catalog-card";
    const title = document.createElement("strong");
    title.textContent = label(item.title) || "Untitled catalog";
    const meta = document.createElement("div");
    meta.className = "eh-catalog-meta";
    const childCount = item.catalog_level === "root" ? subcatalogsFor(item).length : 0;
    meta.textContent = [
      item.publisher,
      item.catalog_type,
      Number(item.record_count || 0).toLocaleString() + " entries",
      item.catalog_level === "root" ? childCount.toLocaleString() + " subcatalogs" : (parentRoot ? "Under " + parentRoot.title : "")
    ].filter(Boolean).join(" · ");
    const open = document.createElement("button");
    open.type = "button";
    if (item.catalog_level === "root") {
      open.textContent = "Browse " + childCount.toLocaleString() + " subcatalogs";
      open.addEventListener("click", () => {
        selectedRoot = item;
        visibleCount = 24;
        search.value = "";
        renderCatalogs();
      });
    } else {
      open.textContent = "Open catalog";
      open.addEventListener("click", () => openCatalog(item, open));
    }
    const pageLink = document.createElement("a");
    pageLink.className = "eh-catalog-page-link";
    pageLink.href = "/catalog/?id=" + encodeURIComponent(item.catalog_id);
    pageLink.textContent = "Open catalog page";
    card.append(title, meta, open, pageLink);
    grid.append(card);
  }
  function renderCatalogs() {
    const query = search.value.trim().toLocaleLowerCase();
    grid.replaceChildren();
    if (selectedRoot && !query) {
      const back = document.createElement("button");
      back.type = "button";
      back.textContent = "← All source catalogs";
      back.addEventListener("click", () => {
        selectedRoot = null;
        visibleCount = 24;
        renderCatalogs();
      });
      grid.append(back);
      const heading = document.createElement("p");
      heading.className = "eh-catalog-status";
      heading.textContent = label(selectedRoot.title) + " · " + subcatalogsFor(selectedRoot).length.toLocaleString() + " public subcatalogs";
      grid.append(heading);
      const all = subcatalogsFor(selectedRoot);
      const shown = all.slice(0, visibleCount);
      for (const item of shown) renderCatalogCard(item, selectedRoot);
      const more = document.createElement("button");
      more.type = "button";
      more.textContent = "Show more subcatalogs (" + Math.max(0, all.length - shown.length) + " remaining)";
      more.hidden = all.length <= shown.length;
      more.addEventListener("click", () => { visibleCount += 48; renderCatalogs(); });
      grid.append(more);
      status.textContent = all.length.toLocaleString() + " public subcatalogs under " + label(selectedRoot.title);
      return;
    }
    const allEligible = publicCatalogs();
    const roots = allEligible.filter(item => item.catalog_level === "root");
    const matches = query
      ? allEligible.filter(item => catalogMatches(item, query))
      : roots;
    const shown = matches.slice(0, visibleCount);
    for (const item of shown) {
      const parent = item.catalog_level === "subcatalog"
        ? roots.find(root => root.catalog_id === item.parent_catalog_id) : null;
      renderCatalogCard(item, parent);
    }
    const more = document.createElement("button");
    more.type = "button";
    more.textContent = "Show more catalogs (" + Math.max(0, matches.length - shown.length) + " remaining)";
    more.hidden = matches.length <= shown.length;
    more.addEventListener("click", () => { visibleCount += 48; renderCatalogs(); });
    grid.append(more);
    status.textContent = query
      ? matches.length.toLocaleString() + " matching public catalogs · " + Number(manifest.unique_public_records || 0).toLocaleString() + " searchable entries"
      : roots.length.toLocaleString() + " source catalogs · " + allEligible.filter(item => item.catalog_level === "subcatalog").length.toLocaleString() + " subcatalogs · " + Number(manifest.unique_public_records || 0).toLocaleString() + " searchable entries";
  }
  function renderDocuments() {
    if (!selectedCatalog) return;
    const query = recordSearch.value.trim().toLocaleLowerCase();
    const matches = selectedDocuments.filter(doc =>
      [doc.title, doc.record_type, doc.description, doc.search_text]
        .some(value => String(value || "").toLocaleLowerCase().includes(query))
    );
    detail.replaceChildren();
    const title = document.createElement("h3");
    title.textContent = label(selectedCatalog.title) || "Catalog entries";
    const note = document.createElement("p");
    note.textContent = matches.length.toLocaleString() + " searchable entries shown from this catalog. Source attribution is retained.";
    detail.append(title, note);
    if (selectedCatalog.source_terms_url) addLink(detail, selectedCatalog.source_terms_url, "Source terms");
    const list = document.createElement("div");
    for (const doc of matches.slice(0, 50)) {
      const row = document.createElement("div");
      row.className = "eh-catalog-record";
      const name = document.createElement("strong");
      name.textContent = label(doc.title) || "Untitled entry";
      const type = document.createElement("span");
      type.textContent = " · " + String(doc.record_type || "record");
      row.append(name, type);
      const entryPage = document.createElement("a");
      entryPage.className = "eh-entry-page-link";
      entryPage.href = "/entry/?id=" + encodeURIComponent(doc.record_id);
      entryPage.textContent = "Open entry page";
      row.append(entryPage);
      const desc = document.createElement("p");
      desc.textContent = String(doc.description || "").slice(0, 320);
      row.append(desc);
      addLink(row, doc.source_url, "Open original source");
      list.append(row);
    }
    if (!matches.length) {
      const empty = document.createElement("p");
      empty.textContent = "No searchable entries are available in this catalog shard yet.";
      list.append(empty);
    } else if (matches.length > 50) {
      const limit = document.createElement("p");
      limit.textContent = "Showing the first 50 matches. Refine the search to narrow the list.";
      list.append(limit);
    }
    detail.append(list);
  }
  async function openCatalog(item, button) {
    button.disabled = true;
    button.textContent = "Loading…";
    detail.replaceChildren();
    status.textContent = "Verifying catalog shard and loading entries…";
    try {
      let rootCatalog = item;
      if (item.catalog_level !== "root" && item.parent_catalog_id) {
        rootCatalog = manifest.catalog_indexes.find(row => row.catalog_id === item.parent_catalog_id);
      }
      if (!rootCatalog) throw new Error("Parent catalog index is unavailable.");
      const shard = await loadShard(rootCatalog.file);
      const rootRow = shard.catalog_indexes.find(row => row.catalog_id === rootCatalog.catalog_id);
      if (!rootRow || !Array.isArray(rootRow.record_search_documents)) {
        throw new Error("Root catalog search documents are missing.");
      }
      const docs = item.catalog_level === "root"
        ? rootRow.record_search_documents
        : rootRow.record_search_documents.filter(doc =>
            Array.isArray(doc.catalog_ids) && doc.catalog_ids.includes(item.catalog_id)
          );
      selectedCatalog = item;
      selectedDocuments = docs.filter(doc => doc.public_search_allowed === true);
      recordSearch.value = "";
      recordSearch.hidden = false;
      renderDocuments();
      status.textContent =  "Verified " + label(item.title) + " · " + selectedDocuments.length.toLocaleString() + " searchable entries loaded.";
    } catch (error) {
      status.textContent = "Catalog could not be opened: " + (error && error.message ? error.message : "request failed");
    } finally {
      button.disabled = false;
      button.textContent = "Open catalog";
    }
  }
  async function searchPublicCatalogRecords(query, limit = 20) {
    const text = String(query || "").normalize("NFKC").trim().toLocaleLowerCase().slice(0, 160);
    const terms = Array.from(new Set(text.match(/[\p{L}\p{N}]+/gu) || [])).slice(0, 12);
    if (!terms.length) return [];
    await loadManifest();
    const roots = manifest.catalog_indexes.filter(item =>
      item.catalog_level === "root" &&
      item.public_search_allowed === true &&
      item.record_level_clearance === "eligible_per_record" &&
      ["reviewed", "reviewed_per_dataset"].includes(item.source_terms_status)
    );
    const shards = await Promise.all(roots.map(async root => {
      const payload = await loadShard(root.file);
      const row = payload.catalog_indexes.find(item => item.catalog_id === root.catalog_id);
      if (!row || !Array.isArray(row.record_search_documents)) {
        throw new Error("Verified root catalog has no record search documents.");
      }
      return { root, documents: row.record_search_documents };
    }));
    const bestById = new Map();
    for (const { root, documents } of shards) {
      for (const doc of documents) {
        if (!doc || doc.public_search_allowed !== true || !doc.record_id) continue;
        const sourceUrl = safeLink(doc.source_url);
        if (!sourceUrl) continue;
        const title = String(doc.title || "");
        const description = String(doc.description || "");
        const searchable = [title, description, doc.search_text, doc.record_type, doc.keywords]
          .map(value => String(value || "").normalize("NFKC").toLocaleLowerCase()).join(" ");
        if (!terms.every(term => searchable.includes(term))) continue;
        const titleText = title.normalize("NFKC").toLocaleLowerCase();
        const phrase = terms.join(" ");
        let score = terms.reduce((sum, term) => sum + (titleText.includes(term) ? 5 : 0) +
          (description.toLocaleLowerCase().includes(term) ? 1 : 0), 0);
        if (titleText.includes(phrase)) score += 12;
        const result = {
          record_id: String(doc.record_id),
          title: title || "Untitled catalog entry",
          url: sourceUrl,
          description: description.slice(0, 1200),
          snippet: description.slice(0, 500),
          record_type: String(doc.record_type || "dataset"),
          source: String(doc.publisher || root.publisher || "Verified open-data catalog"),
          catalog_title: label(root.title),
          catalog_id: String(root.catalog_id),
          catalog_ids: Array.isArray(doc.catalog_ids) ? doc.catalog_ids : [root.catalog_id],
          source_terms_url: String(root.source_terms_url || ""),
          attribution_required: doc.attribution_required ?? root.attribution_required ?? "per_dataset",
          license: String(doc.license || ""),
          mediaType: "web",
          origin: "Everything Hub verified catalog index",
          score
        };
        const prior = bestById.get(result.record_id);
        if (!prior || result.score > prior.score) bestById.set(result.record_id, result);
      }
    }
    return Array.from(bestById.values())
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
      .slice(0, Math.max(1, Math.min(Number(limit) || 20, 50)));
  }
  window.EHUniversalCatalogSearch = Object.freeze({
    search: searchPublicCatalogRecords,
    getCatalogCount: () => manifest ? publicCatalogs().length : 0
  });

  toggle.addEventListener("click", async () => {
    panel.hidden = !panel.hidden;
    if (panel.hidden) return;
    toggle.disabled = true;
    toggle.textContent = "Loading catalogs…";
    try {
      await loadManifest();
      search.hidden = false;
      toggle.textContent = "Browse " + publicCatalogs().length.toLocaleString() + " catalogs";
      renderCatalogs();
    } catch (error) {
      status.textContent = "Catalog directory unavailable: " + (error && error.message ? error.message : "request failed");
      toggle.textContent = "Retry catalog directory";
    } finally { toggle.disabled = false; }
  });
  search.addEventListener("input", () => { visibleCount = 24; renderCatalogs(); });
  recordSearch.addEventListener("input", renderDocuments);
  intro.textContent = "Browse free, source-attributed catalogs and their searchable entries. Only records cleared for public search are shown.";
})();
