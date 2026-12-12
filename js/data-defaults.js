// SHOII STORE — Default Non-Fabricated Store Data, Theme Templates & Device Catalog

export const THEME_TEMPLATES = {
  "cyber-blue": {
    label: "Cyber Blue (Default)",
    color_bg: "#030712",
    color_surface: "#0b192e",
    color_primary: "#168cff",
    color_accent: "#43d5ff",
    color_text: "#f5f8ff",
    color_text_muted: "#90a4c0",
    color_btn_bg: "#168cff",
    color_btn_text: "#ffffff"
  },
  "crimson-fire": {
    label: "Crimson Fire",
    color_bg: "#0b0408",
    color_surface: "#1a0a12",
    color_primary: "#ef4444",
    color_accent: "#fb923c",
    color_text: "#fff5f5",
    color_text_muted: "#d1a3a8",
    color_btn_bg: "#ef4444",
    color_btn_text: "#ffffff"
  },
  "emerald-tactical": {
    label: "Emerald Tactical",
    color_bg: "#030d0a",
    color_surface: "#081f18",
    color_primary: "#10b981",
    color_accent: "#34d399",
    color_text: "#ecfdf5",
    color_text_muted: "#8ab8a8",
    color_btn_bg: "#10b981",
    color_btn_text: "#03150e"
  },
  "royal-gold": {
    label: "Royal Gold",
    color_bg: "#09070d",
    color_surface: "#151120",
    color_primary: "#d97706",
    color_accent: "#fbbf24",
    color_text: "#fefce8",
    color_text_muted: "#b8ad96",
    color_btn_bg: "#d97706",
    color_btn_text: "#ffffff"
  },
  "arctic-light": {
    label: "Arctic Pro Light",
    color_bg: "#f1f5f9",
    color_surface: "#ffffff",
    color_primary: "#2563eb",
    color_accent: "#0284c7",
    color_text: "#0f172a",
    color_text_muted: "#475569",
    color_btn_bg: "#2563eb",
    color_btn_text: "#ffffff"
  }
};

export const DEFAULT_DEVICE_CATALOG = {
  android: {
    "Samsung": [
      "Samsung Galaxy A05",
      "Samsung Galaxy A15",
      "Samsung Galaxy A25",
      "Samsung Galaxy A35",
      "Samsung Galaxy A55",
      "Samsung Galaxy S21",
      "Samsung Galaxy S22",
      "Samsung Galaxy S23",
      "Samsung Galaxy S24",
      "Samsung Galaxy S25",
      "Other Model"
    ],
    "Xiaomi": [
      "Xiaomi 12",
      "Xiaomi 13",
      "Xiaomi 13T",
      "Xiaomi 14",
      "Xiaomi 14T",
      "Other Model"
    ],
    "Redmi": [
      "Redmi 12",
      "Redmi 13C",
      "Redmi Note 12",
      "Redmi Note 13",
      "Redmi Note 14",
      "Redmi Note 14 Pro",
      "Other Model"
    ],
    "POCO": [
      "POCO M6",
      "POCO X5 Pro",
      "POCO X6",
      "POCO X6 Pro",
      "POCO F5",
      "POCO F6",
      "Other Model"
    ],
    "Realme": [
      "Realme C53",
      "Realme C55",
      "Realme C65",
      "Realme Narzo 60",
      "Realme Narzo 70",
      "Realme GT 6",
      "Other Model"
    ],
    "OPPO": [
      "OPPO A18",
      "OPPO A38",
      "OPPO A58",
      "OPPO A78",
      "OPPO Reno 11",
      "OPPO Reno 12",
      "Other Model"
    ],
    "Vivo": [
      "Vivo Y17s",
      "Vivo Y27",
      "Vivo Y28",
      "Vivo Y36",
      "Vivo V29",
      "Vivo V30",
      "Other Model"
    ],
    "OnePlus": [
      "OnePlus Nord CE 3 Lite",
      "OnePlus Nord 3",
      "OnePlus Nord 4",
      "OnePlus 11",
      "OnePlus 12",
      "Other Model"
    ],
    "Google Pixel": [
      "Google Pixel 6",
      "Google Pixel 7",
      "Google Pixel 7a",
      "Google Pixel 8",
      "Google Pixel 9",
      "Other Model"
    ],
    "Other Android": [
      "Other Model"
    ]
  },
  ios: {
    "Apple": [
      "iPhone 11",
      "iPhone 12",
      "iPhone 13",
      "iPhone 14",
      "iPhone 15",
      "iPhone 16",
      "iPhone 17",
      "Other Model"
    ]
  }
};

export const DEFAULT_FEEDBACK_SCREENSHOTS = [
  {
    id: "default-fb-1",
    title: "Verified Customer Transaction & Feedback #1",
    image_url: "assets/feedback-1.jpg",
    is_visible: true,
    sort_order: 1
  },
  {
    id: "default-fb-2",
    title: "Verified Customer Transaction & Feedback #2",
    image_url: "assets/feedback-2.jpg",
    is_visible: true,
    sort_order: 2
  },
  {
    id: "default-fb-3",
    title: "Verified Customer Transaction & Feedback #3",
    image_url: "assets/feedback-3.jpg",
    is_visible: true,
    sort_order: 3
  },
  {
    id: "default-fb-4",
    title: "Verified Customer Transaction & Feedback #4",
    image_url: "assets/feedback-4.jpg",
    is_visible: true,
    sort_order: 4
  }
];

export const DEFAULT_HELP_ITEMS = [
  {
    id: "help-1",
    category: "Ordering",
    question: "How do I purchase an account?",
    answer: "Browse the Free Fire Account Store, click \"View Details\" on any listing to inspect all screenshots and the LKR price, then click \"Order via WhatsApp\". Your pre-filled message will open directly with Admin SHOII so you can confirm availability and complete the purchase.",
    sort_order: 1,
    is_visible: true
  },
  {
    id: "help-2",
    category: "WhatsApp",
    question: "How does WhatsApp ordering work?",
    answer: "All orders are confirmed directly on our official WhatsApp (075 860 0336 / +94 75 860 0336). Sending an order message does not charge you automatically—Admin SHOII will confirm stock, answer any questions, and guide you through payment and account handover.",
    sort_order: 2,
    is_visible: true
  },
  {
    id: "help-3",
    category: "Availability",
    question: "How do I check account availability?",
    answer: "Each listing displays an Available or Sold badge. Because popular accounts can be claimed quickly, always confirm live availability with Admin SHOII on WhatsApp using the Account ID before sending payment.",
    sort_order: 3,
    is_visible: true
  },
  {
    id: "help-4",
    category: "Warranty",
    question: "What warranty information applies?",
    answer: "Warranty terms and coverage conditions are provided directly by Admin SHOII at the time of purchase. Please ask on WhatsApp before ordering for the exact warranty period and terms for your chosen account. (Editable by admin in Dashboard.)",
    sort_order: 4,
    is_visible: true
  },
  {
    id: "help-5",
    category: "Support",
    question: "How does order support work?",
    answer: "If you need help before or after placing an order, message Admin SHOII on WhatsApp (075 860 0336) with your Account ID and transaction details. Never share passwords, OTPs, or recovery codes publicly.",
    sort_order: 5,
    is_visible: true
  },
  {
    id: "help-6",
    category: "Payment",
    question: "What payment instructions should I follow?",
    answer: "Only send payments to the official payment details shared directly by Admin SHOII on 075 860 0336. Always verify the account status first and keep your payment receipt screenshot. (Editable by admin in Dashboard.)",
    sort_order: 6,
    is_visible: true
  }
];

export const DEFAULT_SITE_CONTENT = {
  announcement_text: "SHOII STORE • Sri Lanka Free Fire Account Marketplace • Official WhatsApp: 075 860 0336",
  hero_badge: "SRI LANKA • OFFICIAL FREE FIRE STORE",
  hero_title: "PREMIUM FREE FIRE ACCOUNTS & PRO TOOLS",
  hero_description: "Browse verified Free Fire account listings, build a device-tailored starting sensitivity preset, and connect directly with Admin SHOII on WhatsApp.",
  featured_note: "All listings are managed directly by Admin SHOII. Confirm availability and details on WhatsApp before payment.",
  contact_phone: "075 860 0336",
  whatsapp_number: "94758600336",
  store_name: "SHOII STORE",
  site_logo_url: "assets/shoii-logo.png",
  hero_banner_url: "assets/shoii-poster.png",
  promo_poster_url: "assets/shoii-poster.png",
  design_template: "cyber-blue",
  layout_mode: "sidebar-left",
  color_bg: "#030712",
  color_surface: "#0b192e",
  color_primary: "#168cff",
  color_accent: "#43d5ff",
  color_text: "#f5f8ff",
  color_text_muted: "#90a4c0",
  color_btn_bg: "#168cff",
  color_btn_text: "#ffffff"
};
