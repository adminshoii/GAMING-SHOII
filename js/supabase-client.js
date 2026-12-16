
// SHOII STORE — Supabase REST, Auth & Storage Client with Static Fallback & Auto Token Refresh
import {
  DEFAULT_DEVICE_CATALOG,
  DEFAULT_FEEDBACK_SCREENSHOTS,
  DEFAULT_HELP_ITEMS,
  DEFAULT_SITE_CONTENT
} from "./data-defaults.js";

const SESSION_KEY = "shoii_supabase_session";

export function getConfig() {
  const cfg = (typeof window !== "undefined" && window.SHOII_CONFIG) || {};
  return {
    supabaseUrl: (cfg.SUPABASE_URL || "").replace(/\/+$/, ""),
    supabaseAnonKey: cfg.SUPABASE_ANON_KEY || "",
    whatsappNumber: cfg.WHATSAPP_NUMBER || "94758600336",
    whatsappDisplay: cfg.WHATSAPP_DISPLAY || "075 860 0336"
  };
}

export function isSupabaseConfigured() {
  const { supabaseUrl, supabaseAnonKey } = getConfig();
  return Boolean(
    supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes("YOUR_PROJECT_REF") &&
    !supabaseAnonKey.includes("YOUR_SUPABASE")
  );
}

export function getStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.access_token) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setStoredSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
}

let refreshPromise = null;

export async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const session = getStoredSession();
    if (!session?.refresh_token || !isSupabaseConfigured()) return null;

    const { supabaseUrl, supabaseAnonKey } = getConfig();

    try {
      const res = await fetch(
        `${supabaseUrl}/auth/v1/token?grant_type=refresh_token`,
        {
          method: "POST",
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            refresh_token: session.refresh_token
          })
        }
      );

      if (!res.ok) return null;

      const data = await res.json();

      if (data && data.access_token) {
        setStoredSession(data);
        return data;
      }

      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function sbFetch(
  path,
  {
    method = "GET",
    body,
    headers = {},
    authToken,
    _retried = false
  } = {}
) {
  const { supabaseUrl, supabaseAnonKey } = getConfig();
  const stored = getStoredSession();
  const token = authToken || stored?.access_token || supabaseAnonKey;

  const finalHeaders = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${token}`,
    ...headers
  };

  if (
    body &&
    !(body instanceof FormData) &&
    !(body instanceof Blob) &&
    !(body instanceof File)
  ) {
    finalHeaders["Content-Type"] = "application/json";
  }

  const res = await fetch(`${supabaseUrl}${path}`, {
    method,
    headers: finalHeaders,
    body:
      body &&
      typeof body === "object" &&
      !(body instanceof FormData) &&
      !(body instanceof Blob) &&
      !(body instanceof File)
        ? JSON.stringify(body)
        : body
  });

  const text = await res.text();

  let json = null;

  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { message: text };
  }

  if (!res.ok) {
    const rawMsg =
      json?.msg ||
      json?.message ||
      json?.error_description ||
      json?.error ||
      `HTTP ${res.status}`;

    const isJwtExpired =
      res.status === 401 ||
      /jwt expired|invalid jwt|token.*expired/i.test(String(rawMsg));

    if (
      isJwtExpired &&
      !_retried &&
      !authToken &&
      stored?.refresh_token
    ) {
      const refreshed = await refreshAccessToken();

      if (refreshed?.access_token) {
        return sbFetch(path, {
          method,
          body,
          headers,
          _retried: true
        });
      }
    }

    throw new Error(rawMsg);
  }

  return json;
}

export async function signInWithPassword(email, password) {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY to js/config.js."
    );
  }

  const data = await sbFetch(
    "/auth/v1/token?grant_type=password",
    {
      method: "POST",
      body: { email, password },
      authToken: getConfig().supabaseAnonKey
    }
  );

  setStoredSession(data);

  const adminRecord = await verifyAdminRole(
    data.access_token,
    data.user?.id
  );

  if (!adminRecord) {
    setStoredSession(null);
    throw new Error(
      "This account does not have admin permissions in public.admin_users."
    );
  }

  return {
    ...data,
    adminRole: adminRecord.role || "owner"
  };
}

export async function signOut() {
  const session = getStoredSession();

  if (session?.access_token && isSupabaseConfigured()) {
    try {
      await sbFetch("/auth/v1/logout", {
        method: "POST",
        authToken: session.access_token
      });
    } catch {
      // Clear local session regardless
    }
  }

  setStoredSession(null);
}

export async function verifyAdminRole(accessToken, userId) {
  if (!accessToken || !userId || !isSupabaseConfigured()) {
    return null;
  }

  try {
    const rows = await sbFetch(
      `/rest/v1/admin_users?user_id=eq.${encodeURIComponent(userId)}&select=user_id,email,role`,
      { authToken: accessToken }
    );

    return Array.isArray(rows) && rows.length > 0
      ? rows[0]
      : null;
  } catch {
    return null;
  }
}

export async function getActiveAdminSession() {
  if (!isSupabaseConfigured()) return null;

  let session = getStoredSession();

  if (!session?.access_token) return null;

  try {
    let user;

    try {
      user = await sbFetch("/auth/v1/user", {
        authToken: session.access_token
      });
    } catch {
      const refreshed = await refreshAccessToken();

      if (!refreshed?.access_token) {
        setStoredSession(null);
        return null;
      }

      session = refreshed;

      user = await sbFetch("/auth/v1/user", {
        authToken: session.access_token
      });
    }

    const adminRecord = await verifyAdminRole(
      session.access_token,
      user.id
    );

    if (!adminRecord) {
      setStoredSession(null);
      return null;
    }

    return {
      ...session,
      user,
      adminRole: adminRecord.role || "owner"
    };
  } catch {
    setStoredSession(null);
    return null;
  }
}

/**
 * Loads public store data from Supabase
 * or static fallback store-data.json + defaults.
 */
export async function fetchStoreData({ includeHidden = false } = {}) {
  if (!isSupabaseConfigured()) {
    let staticJson = {
      accounts: [],
      proofs: [],
      feedback: []
    };

    try {
      const res = await fetch("store-data.json", {
        cache: "no-store"
      });

      if (res.ok) {
        staticJson = await res.json();
      }
    } catch {
      // Use empty defaults
    }

    const accounts = Array.isArray(staticJson.accounts)
      ? staticJson.accounts
      : [];

    const customProofs =
      Array.isArray(staticJson.proofs) &&
      staticJson.proofs.length > 0
        ? staticJson.proofs.map((p, idx) => ({
            id: p.id || `proof-${idx}`,
            title: p.title || `Customer Feedback #${idx + 1}`,
            image_url: p.image_url || p.image,
            is_visible: true,
            sort_order: idx + 1
          }))
        : DEFAULT_FEEDBACK_SCREENSHOTS;

    return {
      mode: "static",
      accounts,
      feedbackScreenshots: customProofs,
      textReviews: Array.isArray(staticJson.feedback)
        ? staticJson.feedback
        : [],
      allFeedbackItems: customProofs,
      hasCustomFeedbackInDb: false,
      helpItems: DEFAULT_HELP_ITEMS,
      siteContent: { ...DEFAULT_SITE_CONTENT },
      deviceCatalog: DEFAULT_DEVICE_CATALOG,
      sensitivityPresets: []
    };
  }

  const visibleFilter = includeHidden
    ? ""
    : "&is_visible=eq.true";

  const [
    accounts,
    feedbackRows,
    helpRows,
    contentRows,
    brandRows,
    modelRows,
    presetRows
  ] = await Promise.all([
    sbFetch(
      "/rest/v1/accounts?select=*&order=sort_order.asc,created_at.desc"
    ),
    sbFetch(
      `/rest/v1/feedback_items?select=*${visibleFilter}&order=sort_order.asc,created_at.desc`
    ),
    sbFetch(
      `/rest/v1/help_items?select=*${visibleFilter}&order=sort_order.asc`
    ),
    sbFetch("/rest/v1/site_content?select=*"),
    sbFetch(
      "/rest/v1/device_brands?select=*&is_active=eq.true&order=sort_order.asc,name.asc"
    ),
    sbFetch(
      "/rest/v1/device_models?select=*&is_active=eq.true&order=sort_order.asc,name.asc"
    ),
    sbFetch(
      "/rest/v1/sensitivity_presets?select=*&order=created_at.desc"
    )
  ]);

  const siteContent = { ...DEFAULT_SITE_CONTENT };

  for (const row of contentRows || []) {
    if (row.key) {
      siteContent[row.key] = row.value;
    }
  }

  // Start with the COMPLETE default catalog.
  // Database entries are merged into it instead of replacing it.
  const deviceCatalog = {
    android: Object.fromEntries(
      Object.entries(DEFAULT_DEVICE_CATALOG.android || {}).map(
        ([brand, models]) => [
          brand,
          [...models]
        ]
      )
    ),
    ios: Object.fromEntries(
      Object.entries(DEFAULT_DEVICE_CATALOG.ios || {}).map(
        ([brand, models]) => [
          brand,
          [...models]
        ]
      )
    )
  };

  // Add active brands and models managed through the admin panel.
  for (const brandRow of brandRows || []) {
    const osType = String(
      brandRow.os_type || ""
    ).trim().toLowerCase();

    const brandName = String(
      brandRow.name || ""
    ).trim();

    if (
      !brandName ||
      !Object.prototype.hasOwnProperty.call(deviceCatalog, osType)
    ) {
      continue;
    }

    const databaseModels = (modelRows || [])
      .filter(
        (modelRow) =>
          String(modelRow.brand_id) === String(brandRow.id)
      )
      .map((modelRow) =>
        String(modelRow.name || "").trim()
      )
      .filter(Boolean);

    const existingModels =
      deviceCatalog[osType][brandName] || [];

    deviceCatalog[osType][brandName] = [
      ...new Set([
        ...existingModels,
        ...databaseModels,
        "Other Model"
      ])
    ];
  }

  const rawFeedback = feedbackRows || [];

  const screenshots = rawFeedback.filter(
    (f) => f.image_url
  );

  const textReviews = rawFeedback.filter(
    (f) => f.message && !f.image_url
  );

  return {
    mode: "supabase",
    accounts: accounts || [],
    feedbackScreenshots:
      screenshots.length > 0
        ? screenshots
        : (
            includeHidden && rawFeedback.length > 0
              ? []
              : DEFAULT_FEEDBACK_SCREENSHOTS
          ),
    textReviews,
    allFeedbackItems:
      rawFeedback.length > 0
        ? rawFeedback
        : DEFAULT_FEEDBACK_SCREENSHOTS,
    hasCustomFeedbackInDb: rawFeedback.length > 0,
    helpItems:
      helpRows && helpRows.length > 0
        ? helpRows
        : DEFAULT_HELP_ITEMS,
    siteContent,
    deviceCatalog,
    sensitivityPresets: presetRows || [],
    rawBrands: brandRows || [],
    rawModels: modelRows || []
  };
}

function inferImageMime(file) {
  if (
    file.type &&
    ["image/jpeg", "image/png", "image/webp"].includes(
      file.type.toLowerCase()
    )
  ) {
    return file.type.toLowerCase();
  }

  const ext = (file.name.split(".").pop() || "")
    .toLowerCase();

  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";

  if (ext === "jpg" || ext === "jpeg") {
    return "image/jpeg";
  }

  return file.type || "image/jpeg";
}

/**
 * Uploads an original file directly to Supabase Storage
 * WITHOUT recompressing or resizing.
 */
export async function uploadOriginalFile(
  bucket,
  file,
  folder = ""
) {
  if (!file) {
    throw new Error("No file selected for upload.");
  }

  const { supabaseUrl } = getConfig();
  const mime = inferImageMime(file);

  if (
    !["image/jpeg", "image/png", "image/webp"].includes(mime)
  ) {
    throw new Error(
      `Unsupported image format (${file.name}). Please use JPG, PNG, or WebP.`
    );
  }

  const maxBytes =
    bucket === "feedback-images"
      ? 15 * 1024 * 1024
      : 10 * 1024 * 1024;

  if (file.size > maxBytes) {
    throw new Error(
      `${file.name} exceeds the ${Math.round(
        maxBytes / (1024 * 1024)
      )}MB limit.`
    );
  }

  const ext =
    mime === "image/png"
      ? "png"
      : mime === "image/webp"
        ? "webp"
        : "jpg";

  const safeName =
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const cleanFolder = folder
    ? folder.replace(/^\/+|\/+$/g, "")
    : "";

  const objectPath = cleanFolder
    ? `${cleanFolder}/${safeName}`
    : safeName;

  const encodedPath = objectPath
    .split("/")
    .map(encodeURIComponent)
    .join("/");

  await sbFetch(
    `/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`,
    {
      method: "POST",
      body: file,
      headers: {
        "Content-Type": mime,
        "x-upsert": "true"
      }
    }
  );

  return {
    path: objectPath,
    url: `${supabaseUrl}/storage/v1/object/public/${bucket}/${encodedPath}`
  };
}

export async function dbInsert(table, payload) {
  return sbFetch(`/rest/v1/${table}`, {
    method: "POST",
    body: payload,
    headers: {
      Prefer: "return=representation"
    }
  });
}

export async function dbUpdate(table, matchQuery, payload) {
  return sbFetch(
    `/rest/v1/${table}?${matchQuery}`,
    {
      method: "PATCH",
      body: payload,
      headers: {
        Prefer: "return=representation"
      }
    }
  );
}

export async function dbUpsert(table, payload) {
  return sbFetch(`/rest/v1/${table}`, {
    method: "POST",
    body: payload,
    headers: {
      Prefer: "resolution=merge-duplicates,return=representation"
    }
  });
}

export async function dbDelete(table, matchQuery) {
  return sbFetch(
    `/rest/v1/${table}?${matchQuery}`,
    {
      method: "DELETE"
    }
  );
    }
  
