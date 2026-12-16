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
          r
