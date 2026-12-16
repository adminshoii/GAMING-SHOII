// SHOII STORE — Complete Admin Dashboard Controller
import { DEFAULT_FEEDBACK_SCREENSHOTS, DEFAULT_SITE_CONTENT, THEME_TEMPLATES } from "./data-defaults.js";
import {
  dbDelete,
  dbInsert,
  dbUpdate,
  dbUpsert,
  fetchStoreData,
  getActiveAdminSession,
  getConfig,
  isSupabaseConfigured,
  signInWithPassword,
  signOut,
  uploadOriginalFile
} from "./supabase-client.js";

const adminState = {
  session: null,
  data: null,
  activeTab: "overview",
  editingAccountImages: [],
  pendingAccountFiles: [],
  editingFeedbackImage: null,
  pendingFeedbackFiles: [],
  customDraft: { ...DEFAULT_SITE_CONTENT },
  submitting: false,
  formsBound: false
};

function hydrateLocalAssets() {
  const embedded = typeof window !== "undefined" && window.SHOII_EMBEDDED_ASSETS;
  if (!embedded) return;
  const isLocalFile = location.protocol === "file:" || location.protocol === "content:";
  document.querySelectorAll("img").forEach((img) => {
    const raw = img.getAttribute("src");
    if (raw && embedded[raw]) {
      if (isLocalFile) img.src = embedded[raw];
      else img.addEventListener("error", () => { if (img.src !== embedded[raw]) img.src = embedded[raw]; }, { once: true });
    }
  });
}

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function showBanner(elId, message, type = "info") {
  const el = document.getElementById(elId);
  if (!el) return;
  if (!message) {
    el.className = "hidden";
    el.textContent = "";
    return;
  }
  el.className = `admin-alert admin-alert-${type}`;
  el.textContent = message;
  if (elId === "adminStatusBanner") {
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function switchTab(tabId) {
  adminState.activeTab = tabId;
  document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.adminTab === tabId);
  });
  document.querySelectorAll("[data-admin-panel]").forEach((panel) => {
    panel.classList.toggle("hidden", panel.dataset.adminPanel !== tabId);
  });
  document.getElementById("adminSidebar")?.classList.remove("open");
}

function setupDropZone(boxId, inputId, btnId, onFiles) {
  const box = document.getElementById(boxId);
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (!input) return;

  btn?.addEventListener("click", (e) => {
    e.preventDefault();
    input.click();
  });

  input.addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) onFiles(files);
    e.target.value = "";
  });

  if (box) {
    box.addEventListener("dragover", (e) => {
      e.preventDefault();
      box.classList.add("drag-over");
    });
    box.addEventListener("dragleave", () => box.classList.remove("drag-over"));
    box.addEventListener("drop", (e) => {
      e.preventDefault();
      box.classList.remove("drag-over");
      const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.type.startsWith("image/") || /\.(jpg|jpeg|png|webp)$/i.test(f.name));
      if (files.length > 0) onFiles(files);
    });
  }
}

async function refreshData() {
  adminState.data = await fetchStoreData({ includeHidden: true });
  adminState.customDraft = { ...DEFAULT_SITE_CONTENT, ...(adminState.data?.siteContent || {}) };
  renderAll();
}

function renderAll() {
  const d = adminState.data;
  if (!d) return;

  const totalAcc = d.accounts.length;
  const availAcc = d.accounts.filter((a) => String(a.status).toLowerCase() === "available").length;
  const soldAcc = d.accounts.filter((a) => String(a.status).toLowerCase() === "sold").length;
  const fbCount = (d.allFeedbackItems || d.feedbackScreenshots || []).length;

  document.getElementById("statTotalAccounts").textContent = String(totalAcc);
  document.getElementById("statAvailableAccounts").textContent = String(availAcc);
  document.getElementById("statSoldAccounts").textContent = String(soldAcc);
  document.getElementById("statFeedbackCount").textContent = String(fbCount);

  renderAccountsList();
  renderFeedbackList();
  renderSensitivityAdmin();
  renderHelpList();
  renderContentForm();
  renderCustomizationForm();
}

/* ======================== ACCOUNTS ======================== */
function renderAccountImagePreviews() {
  const wrap = document.getElementById("accImagePreviews");
  const countLabel = document.getElementById("accFilesStatus");
  if (countLabel) {
    const total = adminState.editingAccountImages.length + adminState.pendingAccountFiles.length;
    countLabel.textContent = total > 0
      ? `${adminState.editingAccountImages.length} saved, ${adminState.pendingAccountFiles.length} ready to upload`
      : "No files selected yet (JPG, PNG, WebP • Max 10MB each)";
  }
  if (!wrap) return;

  const existing = adminState.editingAccountImages.map((img, i) => `
    <div class="image-preview-item">
      <img src="${esc(typeof img === "string" ? img : img.url)}" alt="">
      ${i === 0
        ? `<span class="image-preview-badge">Cover</span>`
        : `<button type="button" class="image-preview-cover-btn" data-cover-existing-img="${i}">Cover</button>`}
      <button type="button" class="image-preview-remove" data-remove-existing-img="${i}" title="Remove">×</button>
    </div>
  `);
  const pending = adminState.pendingAccountFiles.map((file, i) => `
    <div class="image-preview-item">
      <img src="${URL.createObjectURL(file)}" alt="">
      <span class="image-preview-badge" style="background:#059669">New</span>
      <button type="button" class="image-preview-remove" data-remove-pending-img="${i}" title="Remove">×</button>
    </div>
  `);
  wrap.innerHTML = [...existing, ...pending].join("");

  wrap.querySelectorAll("[data-cover-existing-img]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.coverExistingImg);
      const [chosen] = adminState.editingAccountImages.splice(idx, 1);
      if (chosen) adminState.editingAccountImages.unshift(chosen);
      renderAccountImagePreviews();
    });
  });
  wrap.querySelectorAll("[data-remove-existing-img]").forEach((btn) => {
    btn.addEventListener("click", () => {
      adminState.editingAccountImages.splice(Number(btn.dataset.removeExistingImg), 1);
      renderAccountImagePreviews();
    });
  });
  wrap.querySelectorAll("[data-remove-pending-img]").forEach((btn) => {
    btn.addEventListener("click", () => {
      adminState.pendingAccountFiles.splice(Number(btn.dataset.removePendingImg), 1);
      renderAccountImagePreviews();
    });
  });
}

function resetAccountForm() {
  document.getElementById("adminAccountForm")?.reset();
  const editEl = document.getElementById("accEditId");
  if (editEl) editEl.value = "";
  const labelEl = document.getElementById("accFormModeLabel");
  if (labelEl) labelEl.textContent = "Add New Account";
  adminState.editingAccountImages = [];
  adminState.pendingAccountFiles = [];
  renderAccountImagePreviews();
}

function renderAccountsList() {
  const list = document.getElementById("adminAccountList");
  if (!list) return;
  const accounts = adminState.data?.accounts || [];
  if (accounts.length === 0) {
    list.innerHTML = `<p class="admin-panel-sub">No accounts in database yet. Use the form above to add your first listing.</p>`;
    return;
  }

  list.innerHTML = accounts.map((a, idx) => {
    const firstImg = Array.isArray(a.images) && a.images[0] ? (typeof a.images[0] === "string" ? a.images[0] : a.images[0]?.url) : null;
    const thumb = firstImg || a.image || "assets/shoii-logo.png";
    const price = (a.price_lkr !== null && a.price_lkr !== undefined && a.price_lkr !== "")
      ? `LKR ${Number(a.price_lkr).toLocaleString("en-LK")}`
      : (a.price_label || "Ask for price");
    const isSold = String(a.status).toLowerCase() === "sold";
    return `
      <div class="admin-row">
        <div class="admin-row-main">
          <img class="admin-row-thumb" src="${esc(thumb)}" alt="">
          <div class="admin-row-meta">
            <strong>${esc(a.title)} ${a.is_featured ? `<span class="badge badge-cyan">Featured</span>` : ""}</strong>
            <small>${esc(a.account_code || "Auto ID")} • ${esc(a.status)} • ${esc(price)} • ${Array.isArray(a.images) ? a.images.length : 0} photo(s)</small>
          </div>
        </div>
        <div class="admin-row-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-toggle-acc-status="${esc(a.id)}" data-next-status="${isSold ? "Available" : "Sold"}">
            Mark ${isSold ? "Available" : "Sold"}
          </button>
          <button type="button" class="btn btn-secondary btn-sm" data-move-acc="${esc(a.id)}" data-dir="-1" ${idx === 0 ? "disabled" : ""} title="Move Up">↑</button>
          <button type="button" class="btn btn-secondary btn-sm" data-move-acc="${esc(a.id)}" data-dir="1" ${idx === accounts.length - 1 ? "disabled" : ""} title="Move Down">↓</button>
          <button type="button" class="btn btn-secondary btn-sm" data-edit-acc="${esc(a.id)}">Edit</button>
          <button type="button" class="btn btn-danger btn-sm" data-del-acc="${esc(a.id)}">Delete</button>
        </div>
      </div>
    `;
  }).join("");

  list.querySelectorAll("[data-edit-acc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const acc = accounts.find((x) => String(x.id) === btn.dataset.editAcc);
      if (!acc) return;
      document.getElementById("accEditId").value = acc.id;
      document.getElementById("accCode").value = acc.account_code || "";
      document.getElementById("accTitle").value = acc.title || "";
      document.getElementById("accPrice").value = acc.price_lkr ?? "";
      const priceLabelEl = document.getElementById("accPriceLabel");
      if (priceLabelEl) priceLabelEl.value = acc.price_label || "";
      document.getElementById("accStatus").value = acc.status || "Available";
      document.getElementById("accDesc").value = acc.description || "";
      document.getElementById("accFeatured").checked = Boolean(acc.is_featured);
      const labelEl = document.getElementById("accFormModeLabel");
      if (labelEl) labelEl.textContent = `Editing: ${acc.title}`;
      adminState.editingAccountImages = Array.isArray(acc.images) ? [...acc.images] : [];
      adminState.pendingAccountFiles = [];
      renderAccountImagePreviews();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  list.querySelectorAll("[data-toggle-acc-status]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        btn.disabled = true;
        await dbUpdate("accounts", `id=eq.${encodeURIComponent(btn.dataset.toggleAccStatus)}`, {
          status: btn.dataset.nextStatus
        });
        await refreshData();
        showBanner("adminStatusBanner", `Account status updated to ${btn.dataset.nextStatus}.`, "success");
      } catch (err) {
        showBanner("adminStatusBanner", `Failed to update status: ${err.message}`, "error");
      } finally {
        btn.disabled = false;
      }
    });
  });

  list.querySelectorAll("[data-del-acc]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this account listing permanently?")) return;
      try {
        btn.disabled = true;
        await dbDelete("accounts", `id=eq.${encodeURIComponent(btn.dataset.delAcc)}`);
        if (document.getElementById("accEditId").value === btn.dataset.delAcc) {
          resetAccountForm();
        }
        await refreshData();
        showBanner("adminStatusBanner", "Account listing deleted.", "success");
      } catch (err) {
        showBanner("adminStatusBanner", `Failed to delete account: ${err.message}`, "error");
      } finally {
        btn.disabled = false;
      }
    });
  });

  list.querySelectorAll("[data-move-acc]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = accounts.findIndex((x) => String(x.id) === btn.dataset.moveAcc);
      const swapIdx = idx + Number(btn.dataset.dir);
      if (idx < 0 || swapIdx < 0 || swapIdx >= accounts.length) return;
      try {
        const reordered = [...accounts];
        const [moved] = reordered.splice(idx, 1);
        reordered.splice(swapIdx, 0, moved);
        await Promise.all(
          reordered.map((item, orderIdx) =>
            dbUpdate("accounts", `id=eq.${encodeURIComponent(item.id)}`, { sort_order: orderIdx })
          )
        );
        await refreshData();
        showBanner("adminStatusBanner", "Account order updated.", "success");
      } catch (err) {
        showBanner("adminStatusBanner", `Failed to reorder account: ${err.message}`, "error");
      }
    });
  });
}

/* ======================== FEEDBACK ======================== */
function renderFeedbackImagePreviews() {
  const wrap = document.getElementById("fbImagePreviews");
  const statusEl = document.getElementById("fbFilesStatus");
  if (statusEl) {
    if (adminState.pendingFeedbackFiles.length > 0) {
      statusEl.textContent = `${adminState.pendingFeedbackFiles.length} review image(s) ready to upload`;
    } else if (adminState.editingFeedbackImage) {
      statusEl.textContent = "Using current image (choose a new file to replace it)";
    } else {
      statusEl.textContent = "Optional: choose 1 or more review images (JPG, PNG, WebP)";
    }
  }
  if (!wrap) return;

  const items = [];
  if (adminState.editingFeedbackImage && adminState.pendingFeedbackFiles.length === 0) {
    items.push(`
      <div class="image-preview-item">
        <img src="${esc(adminState.editingFeedbackImage)}" alt="">
        <span class="image-preview-badge">Current</span>
        <button type="button" class="image-preview-remove" id="fbRemoveCurrentImg" title="Remove Image">×</button>
      </div>
    `);
  }
  adminState.pendingFeedbackFiles.forEach((file, i) => {
    items.push(`
      <div class="image-preview-item">
        <img src="${URL.createObjectURL(file)}" alt="">
        <span class="image-preview-badge" style="background:#059669">New</span>
        <button type="button" class="image-preview-remove" data-remove-pending-fb="${i}" title="Remove">×</button>
      </div>
    `);
  });

  wrap.innerHTML = items.join("");

  document.getElementById("fbRemoveCurrentImg")?.addEventListener("click", () => {
    adminState.editingFeedbackImage = null;
    renderFeedbackImagePreviews();
  });

  wrap.querySelectorAll("[data-remove-pending-fb]").forEach((btn) => {
    btn.addEventListener("click", () => {
      adminState.pendingFeedbackFiles.splice(Number(btn.dataset.removePendingFb), 1);
      renderFeedbackImagePreviews();
    });
  });
}

function resetFeedbackForm() {
  document.getElementById("adminFeedbackForm")?.reset();
  const editEl = document.getElementById("fbEditId");
  if (editEl) editEl.value = "";
  const visEl = document.getElementById("fbVisible");
  if (visEl) visEl.checked = true;
  const labelEl = document.getElementById("fbFormModeLabel");
  if (labelEl) labelEl.textContent = "Add Customer Feedback";
  adminState.editingFeedbackImage = null;
  adminState.pendingFeedbackFiles = [];
  renderFeedbackImagePreviews();
}

function renderFeedbackList() {
  const list = document.getElementById("adminFeedbackList");
  const defaultNotice = document.getElementById("fbDefaultNotice");
  if (!list) return;
  const items = adminState.data?.allFeedbackItems || adminState.data?.feedbackScreenshots || [];
  const hasDbRows = Boolean(adminState.data?.hasCustomFeedbackInDb);

  if (defaultNotice) {
    defaultNotice.classList.toggle("hidden", hasDbRows);
  }

  if (items.length === 0) {
    list.innerHTML = `<p class="admin-panel-sub">No customer feedback entries yet.</p>`;
    return;
  }

  list.innerHTML = items.map((fb, idx) => {
    const thumbHtml = fb.image_url
      ? `<img class="admin-row-thumb contain" src="${esc(fb.image_url)}" alt="">`
      : `<div class="admin-row-thumb" style="display:flex;align-items:center;justify-content:center;font-size:18px;color:var(--neon-cyan)">★</div>`;
    const stars = fb.rating ? `${"★".repeat(Math.max(1, Math.min(5, Number(fb.rating))))} • ` : "";
    const customer = fb.customer_name ? `${fb.customer_name} • ` : "";
    return `
      <div class="admin-row">
        <div class="admin-row-main">
          ${thumbHtml}
          <div class="admin-row-meta">
            <strong>${esc(fb.title)}</strong>
            <small>${esc(customer)}${stars}${fb.is_visible === false ? "Hidden" : "Visible"} • Order #${idx + 1}</small>
            ${fb.message ? `<small style="color:var(--text-muted)">"${esc(fb.message.slice(0, 120))}${fb.message.length > 120 ? "…" : ""}"</small>` : ""}
          </div>
        </div>
        <div class="admin-row-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-edit-fb="${esc(fb.id)}">Edit</button>
          <button type="button" class="btn btn-secondary btn-sm" data-toggle-fb="${esc(fb.id)}" data-vis="${fb.is_visible === false ? "true" : "false"}">
            ${fb.is_visible === false ? "Show" : "Hide"}
          </button>
          <button type="button" class="btn btn-danger btn-sm" data-del-fb="${esc(fb.id)}">Delete</button>
        </div>
      </div>
    `;
  }).join("");

  list.querySelectorAll("[data-edit-fb]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const fb = items.find((x) => String(x.id) === btn.dataset.editFb);
      if (!fb) return;
      const isDefault = String(fb.id).startsWith("default-");
      document.getElementById("fbEditId").value = isDefault ? "" : fb.id;
      document.getElementById("fbTitle").value = fb.title || "";
      document.getElementById("fbCustomerName").value = fb.customer_name || "";
      document.getElementById("fbRating").value = fb.rating ? String(fb.rating) : "5";
      document.getElementById("fbMessage").value = fb.message || "";
      document.getElementById("fbVisible").checked = fb.is_visible !== false;
      adminState.editingFeedbackImage = fb.image_url || null;
      adminState.pendingFeedbackFiles = [];
      const labelEl = document.getElementById("fbFormModeLabel");
      if (labelEl) {
        labelEl.textContent = isDefault
          ? `Saving Copy of Default Proof: ${fb.title}`
          : `Editing Feedback: ${fb.title}`;
      }
      renderFeedbackImagePreviews();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  list.querySelectorAll("[data-toggle-fb]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (String(btn.dataset.toggleFb).startsWith("default-")) {
        showBanner("adminStatusBanner", "Default bundled proofs are shown until you save feedback to the database. Click 'Import Default Proofs' or add new feedback first.", "info");
        return;
      }
      try {
        btn.disabled = true;
        await dbUpdate("feedback_items", `id=eq.${encodeURIComponent(btn.dataset.toggleFb)}`, {
          is_visible: btn.dataset.vis === "true"
        });
        await refreshData();
        showBanner("adminStatusBanner", "Feedback visibility updated.", "success");
      } catch (err) {
        showBanner("adminStatusBanner", `Failed to update feedback: ${err.message}`, "error");
      } finally {
        btn.disabled = false;
      }
    });
  });

  list.querySelectorAll("[data-del-fb]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (String(btn.dataset.delFb).startsWith("default-")) {
        showBanner("adminStatusBanner", "Default bundled proofs cannot be deleted directly—add or import feedback to the database to replace them.", "info");
        return;
      }
      if (!confirm("Delete this customer feedback permanently?")) return;
      try {
        btn.disabled = true;
        await dbDelete("feedback_items", `id=eq.${encodeURIComponent(btn.dataset.delFb)}`);
        if (document.getElementById("fbEditId").value === btn.dataset.delFb) {
          resetFeedbackForm();
        }
        await refreshData();
        showBanner("adminStatusBanner", "Customer feedback deleted.", "success");
      } catch (err) {
        showBanner("adminStatusBanner", `Failed to delete feedback: ${err.message}`, "error");
      } finally {
        btn.disabled = false;
      }
    });
  });
}

/* ======================== SENSITIVITY PRESETS ======================== */
function renderSensitivityAdmin() {
  const list = document.getElementById("adminPresetList");
  if (!list) return;
  const presets = adminState.data?.sensitivityPresets || [];
  if (presets.length === 0) {
    list.innerHTML = `<p class="admin-panel-sub">No custom model presets added yet. General rule-based presets are active.</p>`;
    return;
  }

  list.innerHTML = presets.map((p) => `
    <div class="admin-row">
      <div class="admin-row-meta">
        <strong>${esc(p.brand_name)} — ${esc(p.model_name)} (${esc(String(p.os_type || "").toUpperCase())})</strong>
        <small>Gen ${p.general} | Red ${p.red_dot} | 2X ${p.scope_2x} | 4X ${p.scope_4x} | Sniper ${p.sniper_scope} | Free ${p.free_look}</small>
      </div>
      <div class="admin-row-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-edit-preset="${esc(p.id)}">Edit</button>
        <button type="button" class="btn btn-danger btn-sm" data-del-preset="${esc(p.id)}">Delete</button>
      </div>
    </div>
  `).join("");

  list.querySelectorAll("[data-edit-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = presets.find((x) => String(x.id) === btn.dataset.editPreset);
      if (!p) return;
      document.getElementById("presetEditId").value = p.id;
      document.getElementById("presetOs").value = p.os_type || "android";
      document.getElementById("presetBrand").value = p.brand_name || "";
      document.getElementById("presetModel").value = p.model_name || "";
      document.getElementById("presetGeneral").value = p.general ?? 95;
      document.getElementById("presetRed").value = p.red_dot ?? 92;
      document.getElementById("preset2x").value = p.scope_2x ?? 86;
      document.getElementById("preset4x").value = p.scope_4x ?? 76;
      document.getElementById("presetSniper").value = p.sniper_scope ?? 55;
      document.getElementById("presetFree").value = p.free_look ?? 84;
      document.getElementById("presetNotes").value = p.notes || "";
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  list.querySelectorAll("[data-del-preset]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this custom sensitivity preset?")) return;
      try {
        btn.disabled = true;
        await dbDelete("sensitivity_presets", `id=eq.${encodeURIComponent(btn.dataset.delPreset)}`);
        await refreshData();
        showBanner("adminStatusBanner", "Sensitivity preset deleted.", "success");
      } catch (err) {
        showBanner("adminStatusBanner", `Failed to delete preset: ${err.message}`, "error");
      } finally {
        btn.disabled = false;
      }
    });
  });
}

/* ======================== HELP CENTER ======================== */
function renderHelpList() {
  const list = document.getElementById("adminHelpList");
  if (!list) return;
  const items = adminState.data?.helpItems || [];
  list.innerHTML = items.map((h) => `
    <div class="admin-row">
      <div class="admin-row-meta" style="flex:1">
        <strong>[${esc(h.category)}] ${esc(h.question)}</strong>
        <small>${esc(h.answer)}</small>
      </div>
      <div class="admin-row-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-edit-help="${esc(h.id)}">Edit</button>
        <button type="button" class="btn btn-danger btn-sm" data-del-help="${esc(h.id)}">Delete</button>
      </div>
    </div>
  `).join("");

  list.querySelectorAll("[data-edit-help]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = items.find((x) => String(x.id) === btn.dataset.editHelp);
      if (!item) return;
      document.getElementById("helpEditId").value = item.id;
      document.getElementById("helpCategory").value = item.category || "General";
      document.getElementById("helpQuestion").value = item.question || "";
      document.getElementById("helpAnswer").value = item.answer || "";
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  list.querySelectorAll("[data-del-help]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (String(btn.dataset.delHelp).startsWith("help-")) {
        showBanner("adminStatusBanner", "Default help items are shown until you save custom items in Supabase.", "info");
        return;
      }
      if (!confirm("Delete this help item?")) return;
      try {
        btn.disabled = true;
        await dbDelete("help_items", `id=eq.${encodeURIComponent(btn.dataset.delHelp)}`);
        await refreshData();
        showBanner("adminStatusBanner", "Help Center item deleted.", "success");
      } catch (err) {
        showBanner("adminStatusBanner", `Failed to delete help item: ${err.message}`, "error");
      } finally {
        btn.disabled = false;
      }
    });
  });
}

/* ======================== WEBSITE CONTENT ======================== */
function renderContentForm() {
  const c = adminState.data?.siteContent || {};
  const fields = {
    contentAnnouncement: c.announcement_text,
    contentHeroBadge: c.hero_badge,
    contentHeroTitle: c.hero_title,
    contentHeroDesc: c.hero_description,
    contentFeaturedNote: c.featured_note,
    contentPhone: c.contact_phone
  };
  Object.entries(fields).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el && val !== undefined) el.value = val;
  });
}

/* ======================== WEBSITE CUSTOMIZATION & LIVE PREVIEW ======================== */
function syncColorPair(colorInputId, hexInputId, value) {
  const cEl = document.getElementById(colorInputId);
  const hEl = document.getElementById(hexInputId);
  if (cEl && /^#[0-9a-f]{6}$/i.test(value)) cEl.value = value;
  if (hEl) hEl.value = value;
}

function updateLivePreview() {
  const d = adminState.customDraft;
  const stage = document.getElementById("livePreviewStage");
  const header = document.getElementById("previewMiniHeader");
  const logoImg = document.getElementById("previewMiniLogo");
  const storeNameEl = document.getElementById("previewMiniStoreName");
  const primaryBtn = document.getElementById("previewMiniBtn");
  const badgeEl = document.getElementById("previewMiniBadge");
  const heroCard = document.getElementById("previewMiniHero");
  const bannerImg = document.getElementById("previewMiniBanner");
  const titleEl = document.getElementById("previewMiniTitle");
  const descEl = document.getElementById("previewMiniDesc");
  const layoutBadge = document.getElementById("previewLayoutBadge");

  if (stage) {
    stage.style.backgroundColor = d.color_bg || "#030712";
    stage.style.color = d.color_text || "#f5f8ff";
  }
  if (header) {
    header.style.backgroundColor = d.color_surface || "#0b192e";
    header.style.border = `1px solid ${d.color_primary || "#168cff"}44`;
  }
  if (heroCard) {
    heroCard.style.backgroundColor = d.color_surface || "#0b192e";
    heroCard.style.border = `1px solid ${d.color_accent || "#43d5ff"}44`;
  }
  if (logoImg) logoImg.src = d.site_logo_url || "assets/shoii-logo.png";
  if (bannerImg) bannerImg.src = d.hero_banner_url || "assets/shoii-poster.png";
  if (storeNameEl) storeNameEl.textContent = d.store_name || "SHOII STORE";
  if (primaryBtn) {
    primaryBtn.style.backgroundColor = d.color_btn_bg || d.color_primary || "#168cff";
    primaryBtn.style.color = d.color_btn_text || "#ffffff";
  }
  if (badgeEl) {
    badgeEl.style.color = d.color_accent || "#43d5ff";
    badgeEl.style.borderColor = `${d.color_accent || "#43d5ff"}55`;
  }
  if (titleEl) titleEl.textContent = d.hero_title || "PREMIUM FREE FIRE ACCOUNTS";
  if (descEl) {
    descEl.textContent = d.hero_description || "";
    descEl.style.color = d.color_text_muted || "#90a4c0";
  }
  if (layoutBadge) {
    const layoutLabels = {
      "sidebar-left": "Sidebar Layout",
      "topnav-modern": "Top Nav Layout",
      "compact-grid": "Compact Grid"
    };
    layoutBadge.textContent = layoutLabels[d.layout_mode] || "Sidebar Layout";
  }

  // Update asset thumbnails in customization panel
  const logoThumb = document.getElementById("customLogoPreview");
  const bannerThumb = document.getElementById("customBannerPreview");
  const posterThumb = document.getElementById("customPosterPreview");
  if (logoThumb) logoThumb.src = d.site_logo_url || "assets/shoii-logo.png";
  if (bannerThumb) bannerThumb.src = d.hero_banner_url || "assets/shoii-poster.png";
  if (posterThumb) posterThumb.src = d.promo_poster_url || "assets/shoii-poster.png";

  // Broadcast live update to full preview iframe if open
  const iframe = document.getElementById("fullPreviewIframe");
  if (iframe && iframe.contentWindow) {
    try {
      localStorage.setItem("shoii_theme_preview", JSON.stringify(d));
      iframe.contentWindow.postMessage({ type: "SHOII_THEME_PREVIEW", payload: d }, "*");
    } catch {
      // Ignore cross-origin or storage restriction
    }
  }
}

function renderCustomizationForm() {
  const d = adminState.customDraft;
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el && v !== undefined) el.value = v;
  };

  setVal("customStoreName", d.store_name || "SHOII STORE");
  setVal("customLogoUrl", d.site_logo_url || "assets/shoii-logo.png");
  setVal("customBannerUrl", d.hero_banner_url || "assets/shoii-poster.png");
  setVal("customPosterUrl", d.promo_poster_url || "assets/shoii-poster.png");
  setVal("customLayoutMode", d.layout_mode || "sidebar-left");

  syncColorPair("colorBgPicker", "colorBgHex", d.color_bg || "#030712");
  syncColorPair("colorSurfacePicker", "colorSurfaceHex", d.color_surface || "#0b192e");
  syncColorPair("colorPrimaryPicker", "colorPrimaryHex", d.color_primary || "#168cff");
  syncColorPair("colorAccentPicker", "colorAccentHex", d.color_accent || "#43d5ff");
  syncColorPair("colorTextPicker", "colorTextHex", d.color_text || "#f5f8ff");
  syncColorPair("colorTextMutedPicker", "colorTextMutedHex", d.color_text_muted || "#90a4c0");
  syncColorPair("colorBtnBgPicker", "colorBtnBgHex", d.color_btn_bg || "#168cff");
  syncColorPair("colorBtnTextPicker", "colorBtnTextHex", d.color_btn_text || "#ffffff");

  const tplGrid = document.getElementById("templateGrid");
  if (tplGrid) {
    const activeTpl = d.design_template || "cyber-blue";
    tplGrid.innerHTML = Object.entries(THEME_TEMPLATES).map(([key, tpl]) => `
      <button type="button" class="template-card ${key === activeTpl ? "active" : ""}" data-theme="${esc(key)}" data-select-template="${esc(key)}" style="--preview-bg:${tpl.color_bg};--preview-surface:${tpl.color_surface};--preview-primary:${tpl.color_primary};--preview-accent:${tpl.color_accent};--preview-text:${tpl.color_text}">
        <div class="template-preview" aria-label="${esc(tpl.label)} website preview">
          <div class="tp-top"><span class="tp-brand"></span><span class="tp-menu"><i></i><i></i><i></i></span></div>
          <div class="tp-hero"><div class="tp-copy"><div class="tp-line big"></div><div class="tp-line"></div><div class="tp-line small"></div><div class="tp-cta"></div></div><div class="tp-art"></div></div>
          <div class="tp-label">FEATURED ACCOUNTS</div>
          <div class="tp-products"><div class="tp-product"></div><div class="tp-product"></div><div class="tp-product"></div></div>
        </div>
        <strong>${esc(tpl.label)}</strong>
        <span class="muted" style="font-size:10px">${esc(tpl.description || "Full storefront design")}</span>
      </button>
    `).join("");

    tplGrid.querySelectorAll("[data-select-template]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.selectTemplate;
        const tpl = THEME_TEMPLATES[key];
        if (!tpl) return;
        adminState.customDraft = {
          ...adminState.customDraft,
          design_template: key,
          color_bg: tpl.color_bg,
          color_surface: tpl.color_surface,
          color_primary: tpl.color_primary,
          color_accent: tpl.color_accent,
          color_text: tpl.color_text,
          color_text_muted: tpl.color_text_muted,
          color_btn_bg: tpl.color_btn_bg,
          color_btn_text: tpl.color_btn_text
        };
        renderCustomizationForm();
      });
    });
  }

  updateLivePreview();
}

/* ======================== FORM BINDINGS ======================== */
function bindForms() {
  if (adminState.formsBound) return;
  adminState.formsBound = true;

  // Account file chooser + drag-and-drop
  setupDropZone("accDropZone", "accFiles", "accFilesBtn", (files) => {
    adminState.pendingAccountFiles.push(...files);
    renderAccountImagePreviews();
  });

  // Save Account
  document.getElementById("adminAccountForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (adminState.submitting) return;
    adminState.submitting = true;
    const submitBtn = e.target.querySelector("button[type='submit']");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Saving...";
    }

    try {
      const uploaded = [];
      for (let i = 0; i < adminState.pendingAccountFiles.length; i++) {
        showBanner("adminStatusBanner", `Uploading account image ${i + 1} of ${adminState.pendingAccountFiles.length}...`, "info");
        const res = await uploadOriginalFile("account-images", adminState.pendingAccountFiles[i], "accounts");
        uploaded.push(res);
      }

      const allImages = [...adminState.editingAccountImages, ...uploaded];
      const editId = document.getElementById("accEditId").value.trim();
      const priceRaw = document.getElementById("accPrice").value.trim();
      const priceLabel = document.getElementById("accPriceLabel")?.value.trim() || "";
      const codeVal = document.getElementById("accCode").value.trim();

      const payload = {
        title: document.getElementById("accTitle").value.trim(),
        price_lkr: priceRaw !== "" && !Number.isNaN(Number(priceRaw)) ? Math.max(0, Math.round(Number(priceRaw))) : null,
        price_label: priceLabel,
        status: document.getElementById("accStatus").value,
        description: document.getElementById("accDesc").value.trim(),
        is_featured: document.getElementById("accFeatured").checked,
        images: allImages
      };
      if (codeVal) payload.account_code = codeVal;

      if (editId) {
        await dbUpdate("accounts", `id=eq.${encodeURIComponent(editId)}`, payload);
      } else {
        await dbInsert("accounts", payload);
      }

      resetAccountForm();
      await refreshData();
      showBanner("adminStatusBanner", "Account listing saved to Supabase.", "success");
    } catch (err) {
      showBanner("adminStatusBanner", `Failed to save account: ${err.message}`, "error");
    } finally {
      adminState.submitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Save Account";
      }
    }
  });

  document.getElementById("accClearBtn")?.addEventListener("click", resetAccountForm);

  // Feedback file chooser + drag-and-drop
  setupDropZone("fbDropZone", "fbFiles", "fbFilesBtn", (files) => {
    adminState.pendingFeedbackFiles.push(...files);
    renderFeedbackImagePreviews();
  });

  // Save / Update Customer Feedback
  document.getElementById("adminFeedbackForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (adminState.submitting) return;
    const editId = document.getElementById("fbEditId").value.trim();
    const baseTitle = document.getElementById("fbTitle").value.trim();
    const customerName = document.getElementById("fbCustomerName").value.trim() || null;
    const ratingRaw = document.getElementById("fbRating").value;
    const rating = ratingRaw ? Number(ratingRaw) : null;
    const message = document.getElementById("fbMessage").value.trim() || null;
    const isVisible = document.getElementById("fbVisible").checked;
    const files = adminState.pendingFeedbackFiles;

    if (!editId && files.length === 0 && !message) {
      showBanner("adminStatusBanner", "Please select at least one review image or write a customer review message.", "error");
      return;
    }

    adminState.submitting = true;
    const submitBtn = e.target.querySelector("button[type='submit']");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Saving...";
    }

    try {
      if (editId) {
        const updatePayload = {
          title: baseTitle,
          customer_name: customerName,
          rating,
          message,
          is_visible: isVisible
        };
        if (files.length > 0) {
          showBanner("adminStatusBanner", "Uploading updated feedback image...", "info");
          const res = await uploadOriginalFile("feedback-images", files[0], "screenshots");
          updatePayload.image_url = res.url;
          updatePayload.storage_path = res.path;
        } else {
          updatePayload.image_url = adminState.editingFeedbackImage || "";
        }
        await dbUpdate("feedback_items", `id=eq.${encodeURIComponent(editId)}`, updatePayload);
        showBanner("adminStatusBanner", "Customer feedback updated.", "success");
      } else if (files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          showBanner("adminStatusBanner", `Uploading feedback image ${i + 1} of ${files.length}...`, "info");
          const res = await uploadOriginalFile("feedback-images", files[i], "screenshots");
          await dbInsert("feedback_items", {
            title: files.length > 1 ? `${baseTitle} (${i + 1})` : baseTitle,
            image_url: res.url,
            storage_path: res.path,
            customer_name: customerName,
            rating,
            message,
            is_visible: isVisible
          });
        }
        showBanner("adminStatusBanner", `${files.length} feedback item(s) saved and published.`, "success");
      } else {
        await dbInsert("feedback_items", {
          title: baseTitle,
          image_url: adminState.editingFeedbackImage || "",
          customer_name: customerName,
          rating,
          message,
          is_visible: isVisible
        });
        showBanner("adminStatusBanner", "Customer review saved and published.", "success");
      }

      resetFeedbackForm();
      await refreshData();
    } catch (err) {
      showBanner("adminStatusBanner", `Feedback save failed: ${err.message}`, "error");
    } finally {
      adminState.submitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Save Feedback";
      }
    }
  });

  document.getElementById("fbClearBtn")?.addEventListener("click", resetFeedbackForm);

  document.getElementById("fbImportDefaultsBtn")?.addEventListener("click", async () => {
    try {
      for (const item of DEFAULT_FEEDBACK_SCREENSHOTS) {
        await dbInsert("feedback_items", {
          title: item.title,
          image_url: item.image_url,
          is_visible: true,
          sort_order: item.sort_order
        });
      }
      await refreshData();
      showBanner("adminStatusBanner", "Default feedback proofs imported to database. You can now edit or delete each item.", "success");
    } catch (err) {
      showBanner("adminStatusBanner", `Import failed: ${err.message}`, "error");
    }
  });

  // Save Custom Sensitivity Preset
  document.getElementById("adminPresetForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const editId = document.getElementById("presetEditId")?.value.trim();
      const payload = {
        os_type: document.getElementById("presetOs").value,
        brand_name: document.getElementById("presetBrand").value.trim(),
        model_name: document.getElementById("presetModel").value.trim(),
        general: Number(document.getElementById("presetGeneral").value),
        red_dot: Number(document.getElementById("presetRed").value),
        scope_2x: Number(document.getElementById("preset2x").value),
        scope_4x: Number(document.getElementById("preset4x").value),
        sniper_scope: Number(document.getElementById("presetSniper").value),
        free_look: Number(document.getElementById("presetFree").value),
        notes: document.getElementById("presetNotes").value.trim(),
        is_active: true
      };
      if (editId) {
        await dbUpdate("sensitivity_presets", `id=eq.${encodeURIComponent(editId)}`, payload);
      } else {
        await dbInsert("sensitivity_presets", payload);
      }
      e.target.reset();
      if (document.getElementById("presetEditId")) document.getElementById("presetEditId").value = "";
      await refreshData();
      showBanner("adminStatusBanner", "Custom sensitivity preset saved.", "success");
    } catch (err) {
      showBanner("adminStatusBanner", `Failed to save preset: ${err.message}`, "error");
    }
  });

  // Save Help Item
  document.getElementById("adminHelpForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const id = document.getElementById("helpEditId").value.trim();
      const payload = {
        category: document.getElementById("helpCategory").value.trim() || "General",
        question: document.getElementById("helpQuestion").value.trim(),
        answer: document.getElementById("helpAnswer").value.trim(),
        is_visible: true
      };
      if (id && !id.startsWith("help-")) {
        await dbUpdate("help_items", `id=eq.${encodeURIComponent(id)}`, payload);
      } else {
        await dbInsert("help_items", payload);
      }
      e.target.reset();
      document.getElementById("helpEditId").value = "";
      await refreshData();
      showBanner("adminStatusBanner", "Help Center item saved.", "success");
    } catch (err) {
      showBanner("adminStatusBanner", `Failed to save Help item: ${err.message}`, "error");
    }
  });

  document.getElementById("helpClearBtn")?.addEventListener("click", () => {
    document.getElementById("adminHelpForm")?.reset();
    document.getElementById("helpEditId").value = "";
  });

  // Save Website Content
  document.getElementById("adminContentForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const pairs = [
        { key: "announcement_text", value: document.getElementById("contentAnnouncement").value.trim() },
        { key: "hero_badge", value: document.getElementById("contentHeroBadge").value.trim() },
        { key: "hero_title", value: document.getElementById("contentHeroTitle").value.trim() },
        { key: "hero_description", value: document.getElementById("contentHeroDesc").value.trim() },
        { key: "featured_note", value: document.getElementById("contentFeaturedNote").value.trim() },
        { key: "contact_phone", value: document.getElementById("contentPhone").value.trim() }
      ];
      await dbUpsert("site_content", pairs);
      await refreshData();
      showBanner("adminStatusBanner", "Website content updated across all devices.", "success");
    } catch (err) {
      showBanner("adminStatusBanner", `Failed to update site content: ${err.message}`, "error");
    }
  });

  // Website Customization Controls
  const bindColorPair = (pickerId, hexId, draftKey) => {
    const picker = document.getElementById(pickerId);
    const hex = document.getElementById(hexId);
    picker?.addEventListener("input", () => {
      adminState.customDraft[draftKey] = picker.value;
      if (hex) hex.value = picker.value;
      updateLivePreview();
    });
    hex?.addEventListener("input", () => {
      const val = hex.value.trim();
      adminState.customDraft[draftKey] = val;
      if (picker && /^#[0-9a-f]{6}$/i.test(val)) picker.value = val;
      updateLivePreview();
    });
  };

  bindColorPair("colorBgPicker", "colorBgHex", "color_bg");
  bindColorPair("colorSurfacePicker", "colorSurfaceHex", "color_surface");
  bindColorPair("colorPrimaryPicker", "colorPrimaryHex", "color_primary");
  bindColorPair("colorAccentPicker", "colorAccentHex", "color_accent");
  bindColorPair("colorTextPicker", "colorTextHex", "color_text");
  bindColorPair("colorTextMutedPicker", "colorTextMutedHex", "color_text_muted");
  bindColorPair("colorBtnBgPicker", "colorBtnBgHex", "color_btn_bg");
  bindColorPair("colorBtnTextPicker", "colorBtnTextHex", "color_btn_text");

  document.getElementById("customStoreName")?.addEventListener("input", (e) => {
    adminState.customDraft.store_name = e.target.value;
    updateLivePreview();
  });
  document.getElementById("customLogoUrl")?.addEventListener("input", (e) => {
    adminState.customDraft.site_logo_url = e.target.value.trim();
    updateLivePreview();
  });
  document.getElementById("customBannerUrl")?.addEventListener("input", (e) => {
    adminState.customDraft.hero_banner_url = e.target.value.trim();
    updateLivePreview();
  });
  document.getElementById("customPosterUrl")?.addEventListener("input", (e) => {
    adminState.customDraft.promo_poster_url = e.target.value.trim();
    updateLivePreview();
  });
  document.getElementById("customLayoutMode")?.addEventListener("change", (e) => {
    adminState.customDraft.layout_mode = e.target.value;
    updateLivePreview();
  });

  // Uploaders for Logo, Banner, Poster
  setupDropZone(null, "customLogoFile", "customLogoUploadBtn", async (files) => {
    try {
      showBanner("adminStatusBanner", "Uploading website logo...", "info");
      const res = await uploadOriginalFile("site-assets", files[0], "branding");
      adminState.customDraft.site_logo_url = res.url;
      document.getElementById("customLogoUrl").value = res.url;
      updateLivePreview();
      showBanner("adminStatusBanner", "Logo uploaded! Click 'Publish Customization' to make it live.", "success");
    } catch (err) {
      showBanner("adminStatusBanner", `Logo upload failed: ${err.message}`, "error");
    }
  });

  setupDropZone(null, "customBannerFile", "customBannerUploadBtn", async (files) => {
    try {
      showBanner("adminStatusBanner", "Uploading hero banner...", "info");
      const res = await uploadOriginalFile("site-assets", files[0], "banners");
      adminState.customDraft.hero_banner_url = res.url;
      document.getElementById("customBannerUrl").value = res.url;
      updateLivePreview();
      showBanner("adminStatusBanner", "Hero banner uploaded! Click 'Publish Customization' to make it live.", "success");
    } catch (err) {
      showBanner("adminStatusBanner", `Banner upload failed: ${err.message}`, "error");
    }
  });

  setupDropZone(null, "customPosterFile", "customPosterUploadBtn", async (files) => {
    try {
      showBanner("adminStatusBanner", "Uploading promo poster...", "info");
      const res = await uploadOriginalFile("site-assets", files[0], "posters");
      adminState.customDraft.promo_poster_url = res.url;
      document.getElementById("customPosterUrl").value = res.url;
      updateLivePreview();
      showBanner("adminStatusBanner", "Promo poster uploaded! Click 'Publish Customization' to make it live.", "success");
    } catch (err) {
      showBanner("adminStatusBanner", `Poster upload failed: ${err.message}`, "error");
    }
  });

  // Publish Customization
  document.getElementById("adminCustomizationForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = adminState.customDraft;
    const keys = [
      "store_name",
      "site_logo_url",
      "hero_banner_url",
      "promo_poster_url",
      "design_template",
      "layout_mode",
      "color_bg",
      "color_surface",
      "color_primary",
      "color_accent",
      "color_text",
      "color_text_muted",
      "color_btn_bg",
      "color_btn_text"
    ];
    try {
      const pairs = keys.map((key) => ({ key, value: String(d[key] ?? DEFAULT_SITE_CONTENT[key] ?? "") }));
      await dbUpsert("site_content", pairs);
      await refreshData();
      showBanner("adminStatusBanner", "Website customization published! Changes are now live across all devices.", "success");
    } catch (err) {
      showBanner("adminStatusBanner", `Failed to publish customization: ${err.message}`, "error");
    }
  });

  document.getElementById("resetCustomizationBtn")?.addEventListener("click", () => {
    adminState.customDraft = {
      ...adminState.customDraft,
      store_name: DEFAULT_SITE_CONTENT.store_name,
      site_logo_url: DEFAULT_SITE_CONTENT.site_logo_url,
      hero_banner_url: DEFAULT_SITE_CONTENT.hero_banner_url,
      promo_poster_url: DEFAULT_SITE_CONTENT.promo_poster_url,
      design_template: DEFAULT_SITE_CONTENT.design_template,
      layout_mode: DEFAULT_SITE_CONTENT.layout_mode,
      color_bg: DEFAULT_SITE_CONTENT.color_bg,
      color_surface: DEFAULT_SITE_CONTENT.color_surface,
      color_primary: DEFAULT_SITE_CONTENT.color_primary,
      color_accent: DEFAULT_SITE_CONTENT.color_accent,
      color_text: DEFAULT_SITE_CONTENT.color_text,
      color_text_muted: DEFAULT_SITE_CONTENT.color_text_muted,
      color_btn_bg: DEFAULT_SITE_CONTENT.color_btn_bg,
      color_btn_text: DEFAULT_SITE_CONTENT.color_btn_text
    };
    renderCustomizationForm();
    showBanner("adminStatusBanner", "Default theme loaded in preview. Click 'Publish Customization' to apply.", "info");
  });

  // Full Preview Modal
  const fullPreviewModal = document.getElementById("fullPreviewModal");
  const fullPreviewIframe = document.getElementById("fullPreviewIframe");
  const previewShell = document.getElementById("previewIframeShell");

  document.getElementById("openFullPreviewBtn")?.addEventListener("click", () => {
    if (!fullPreviewModal || !fullPreviewIframe) return;
    try {
      localStorage.setItem("shoii_theme_preview", JSON.stringify(adminState.customDraft));
    } catch {
      // Ignore storage error
    }
    fullPreviewIframe.src = "index.html?preview=1";
    fullPreviewModal.classList.add("open");
  });

  document.getElementById("closeFullPreviewBtn")?.addEventListener("click", () => {
    fullPreviewModal?.classList.remove("open");
    if (fullPreviewIframe) fullPreviewIframe.src = "about:blank";
  });

  document.getElementById("previewDesktopBtn")?.addEventListener("click", () => {
    previewShell?.classList.remove("mobile");
  });
  document.getElementById("previewMobileBtn")?.addEventListener("click", () => {
    previewShell?.classList.add("mobile");
  });

  // Export JSON Backup
  document.getElementById("exportBackupBtn")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(adminState.data || {}, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shoii-store-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

async function enterAdminShell(session, fallbackEmail = "Owner") {
  adminState.session = session;
  document.getElementById("adminLoginScreen")?.classList.add("hidden");
  document.getElementById("adminAppShell")?.classList.remove("hidden");
  const roleLabel = session.adminRole ? ` (${session.adminRole})` : "";
  document.getElementById("adminUserEmail").textContent = `${session.user?.email || fallbackEmail}${roleLabel}`;
  document.getElementById("settingsConnectionStatus").textContent = `Connected (${getConfig().supabaseUrl})`;
  bindForms();
  await refreshData();
}

async function bootAdmin() {
  hydrateLocalAssets();
  const cfgNotice = document.getElementById("loginConfigNotice");
  const loginForm = document.getElementById("adminLoginForm");
  const loginBtn = document.getElementById("adminLoginBtn");

  document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.adminTab));
  });

  document.getElementById("adminMobileMenuBtn")?.addEventListener("click", () => {
    document.getElementById("adminSidebar")?.classList.toggle("open");
  });

  document.getElementById("adminLogoutBtn")?.addEventListener("click", async () => {
    await signOut();
    location.reload();
  });

  if (!isSupabaseConfigured()) {
    cfgNotice?.classList.remove("hidden");
    if (loginBtn) loginBtn.disabled = true;
    document.getElementById("settingsConnectionStatus").textContent = "Not Configured (Static Mode)";
    return;
  }

  const session = await getActiveAdminSession();
  if (session) {
    await enterAdminShell(session);
  } else {
    loginForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("loginEmail").value.trim();
      const password = document.getElementById("loginPassword").value;
      showBanner("loginErrorBanner", "");
      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = "Signing In...";
      }

      try {
        const auth = await signInWithPassword(email, password);
        await enterAdminShell(auth, email);
      } catch (err) {
        showBanner("loginErrorBanner", err.message || "Invalid admin credentials.", "error");
      } finally {
        if (loginBtn) {
          loginBtn.disabled = false;
          loginBtn.textContent = "Sign In to Admin Dashboard";
        }
      }
    });
  }
}

bootAdmin();
