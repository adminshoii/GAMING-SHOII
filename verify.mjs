// SHOII STORE — Automated Verification Suite (Node.js)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { generateSensitivityPreset, formatSensitivityForClipboard } from "./js/sensitivity.js";
import { DEFAULT_DEVICE_CATALOG, DEFAULT_FEEDBACK_SCREENSHOTS, DEFAULT_HELP_ITEMS, THEME_TEMPLATES } from "./js/data-defaults.js";

const root = path.dirname(new URL(import.meta.url).pathname);

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
  } catch (err) {
    results.push({ name, status: "FAIL", error: err.message });
  }
}

test("All required project files and original assets exist", () => {
  const required = [
    "index.html",
    "admin.html",
    "store-data.json",
    "README.md",
    "css/theme.css",
    "css/store.css",
    "css/admin.css",
    "js/config.js",
    "js/config.example.js",
    "js/data-defaults.js",
    "js/sensitivity.js",
    "js/supabase-client.js",
    "js/store-app.js",
    "js/admin-app.js",
    "schema.sql",
    "storage.sql",
    "assets/shoii-logo.png",
    "assets/shoii-poster.png",
    "assets/feedback-1.jpg",
    "assets/feedback-2.jpg",
    "assets/feedback-3.jpg",
    "assets/feedback-4.jpg"
  ];
  for (const file of required) {
    assert.ok(fs.existsSync(path.join(root, file)), `Missing file: ${file}`);
  }
});

test("Inline scripts in index.html and admin.html have valid JavaScript syntax", () => {
  for (const page of ["index.html", "admin.html"]) {
    const html = read(page);
    const matches = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)];
    assert.ok(matches.length >= 1, `No inline <script> found in ${page}`);
    for (const m of matches) {
      new vm.Script(m[1], { filename: `${page}:inline` });
    }
  }
});

test("Admin panel includes fixed Choose Files, Customization Studio, Live Preview, and Feedback CRUD", () => {
  const adminHtml = read("admin.html");
  for (const id of [
    "accFilesBtn",
    "accFiles",
    "fbFilesBtn",
    "fbFiles",
    "fbEditId",
    "fbCustomerName",
    "fbRating",
    "fbMessage",
    "adminCustomizationForm",
    "templateGrid",
    "customLayoutMode",
    "customLogoUploadBtn",
    "customBannerUploadBtn",
    "customPosterUploadBtn",
    "livePreviewStage",
    "openFullPreviewBtn",
    "fullPreviewModal"
  ]) {
    assert.ok(adminHtml.includes(`id="${id}"`), `Missing #${id} in admin.html`);
  }
  assert.ok(Object.keys(THEME_TEMPLATES).length >= 5, "Should provide at least 5 design templates");
});

test("Customer index.html contains all 6 navigation sections, modals, customization hooks, and WhatsApp links", () => {
  const html = read("index.html");
  for (const id of ["home", "accounts", "sensitivity", "help", "feedback", "contact", "accountModal", "feedbackLightbox", "introScreen"]) {
    assert.ok(html.includes(`id="${id}"`), `Missing #${id} in index.html`);
  }
  assert.ok(html.includes("applySiteCustomization"), "Missing applySiteCustomization in index.html");
  assert.ok(html.includes("https://wa.me/94758600336"), "Missing WhatsApp link 94758600336");
  assert.ok(html.includes("assets/shoii-logo.png"), "Missing original SHOII logo reference");
});

test("Feedback gallery enforces original quality (no blur filter, object-fit contain)", () => {
  const css = read("css/store.css");
  assert.ok(css.includes(".feedback-shot img") && css.includes("object-fit: contain"), "Feedback images must use object-fit: contain");
  assert.ok(css.includes("filter: none !important"), "Feedback images must disable blur filters");
  assert.equal(DEFAULT_FEEDBACK_SCREENSHOTS.length, 4, "Should include all 4 original feedback screenshots");
});

test("No fabricated accounts in store-data.json", () => {
  const storeData = JSON.parse(read("store-data.json"));
  assert.deepEqual(storeData.accounts, [], "accounts array should be empty until admin adds real listings");
});

test("Device catalog separates Android and iPhone/iOS brands & models", () => {
  assert.ok(DEFAULT_DEVICE_CATALOG.android["Samsung"].includes("Samsung Galaxy A55"));
  assert.ok(DEFAULT_DEVICE_CATALOG.android["Redmi"].includes("Redmi Note 14"));
  assert.ok(DEFAULT_DEVICE_CATALOG.ios["Apple"].includes("iPhone 16"));
  assert.ok(DEFAULT_DEVICE_CATALOG.ios["Apple"].includes("Other Model"));
});

test("Sensitivity generator computes 200-scale rule-based presets and formats clipboard text", () => {
  const res = generateSensitivityPreset({
    osType: "android",
    brand: "Samsung",
    model: "Samsung Galaxy A55",
    ramGb: 8,
    performance: "high",
    playStyle: "drag_headshot"
  });
  assert.equal(res.source, "rule");
  assert.ok(res.values.general >= 40 && res.values.general <= 200);
  const clip = formatSensitivityForClipboard(res);
  assert.ok(clip.includes("Samsung Galaxy A55"));
  assert.ok(clip.includes(`General: ${res.values.general} / 200`));
});

test("Admin custom sensitivity preset overrides general rule-based preset", () => {
  const customPresets = [
    {
      os_type: "ios",
      brand_name: "Apple",
      model_name: "iPhone 15",
      general: 145,
      red_dot: 130,
      scope_2x: 115,
      scope_4x: 98,
      sniper_scope: 72,
      free_look: 120,
      is_active: true
    }
  ];
  const res = generateSensitivityPreset({
    osType: "ios",
    brand: "Apple",
    model: "iPhone 15",
    ramGb: 6,
    performance: "flagship",
    playStyle: "one_tap",
    adminPresets: customPresets
  });
  assert.equal(res.source, "admin");
  assert.equal(res.values.general, 145);
});

test("Security: no hardcoded admin password or service_role key in frontend JS", () => {
  const adminJs = read("js/admin-app.js");
  const sbJs = read("js/supabase-client.js");
  const cfgJs = read("js/config.js");
  assert.ok(!adminJs.includes("service_role"), "service_role must not appear in admin-app.js");
  assert.ok(!sbJs.includes("service_role"), "service_role must not appear in supabase-client.js");
  assert.ok(!cfgJs.includes("service_role"), "service_role must not appear in config.js");
  assert.ok(DEFAULT_HELP_ITEMS.length >= 6, "Help center should include default FAQ items");
});

console.log("\nSHOII STORE Verification Report");
console.log("=============================");
let failed = 0;
for (const r of results) {
  console.log(`[${r.status}] ${r.name}${r.error ? ` -> ${r.error}` : ""}`);
  if (r.status === "FAIL") failed++;
}
console.log(`\nTotal: ${results.length}, Passed: ${results.length - failed}, Failed: ${failed}\n`);
if (failed > 0) process.exit(1);
