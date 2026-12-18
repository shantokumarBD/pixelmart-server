export const USER_ROLES = ["ADMIN", "SELLER", "BUYER"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "BLOCKED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const SELLER_APPLICATION_STATUSES = [
  "NONE",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;
export type SellerApplicationStatus =
  (typeof SELLER_APPLICATION_STATUSES)[number];

export const PRODUCT_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "ARCHIVED",
] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const ORDER_STATUSES = [
  "PENDING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_GATEWAYS = ["STRIPE"] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

export const DIGITAL_FILE_TYPES = [
  "ZIP",
  "PDF",
  "FIG",
  "PSD",
  "AI",
  "SKETCH",
  "HTML",
  "MP4",
  "EPUB",
] as const;
export type DigitalFileType = (typeof DIGITAL_FILE_TYPES)[number];

export const MIN_PRODUCT_PRICE_PAISA = 10000; // 100 BDT (Stripe minimum buffer)
export const PLATFORM_COMMISSION_RATE = 0.1;
export const SELLER_NET_RATE = 0.9;
export const MAX_PRODUCT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface SeedCategoryItem {
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export const SEED_CATEGORIES: readonly SeedCategoryItem[] = [
  {
    name: "Website Templates",
    slug: "website-templates",
    description: "Responsive landing pages, portfolios, and SaaS templates.",
    sortOrder: 1,
  },
  {
    name: "UI Kits",
    slug: "ui-kits",
    description: "Design systems, component libraries, and Figma wireframes.",
    sortOrder: 2,
  },
  {
    name: "Source-Code Packages",
    slug: "source-code-packages",
    description: "Full-stack starter kits, scripts, and reusable code modules.",
    sortOrder: 3,
  },
  {
    name: "Graphics",
    slug: "graphics",
    description: "Icons, mockups, social media kits, and brand assets.",
    sortOrder: 4,
  },
  {
    name: "Illustrations",
    slug: "illustrations",
    description: "Vector characters, scenes, and custom digital artwork.",
    sortOrder: 5,
  },
  {
    name: "E-Books",
    slug: "e-books",
    description: "Technical guides, handbooks, and digital publications.",
    sortOrder: 6,
  },
  {
    name: "Presentation Templates",
    slug: "presentation-templates",
    description: "Pitch decks and clean slide templates.",
    sortOrder: 7,
  },
  {
    name: "Creative Assets",
    slug: "creative-assets",
    description: "Fonts, brushes, LUTs, and downloadable creative resources.",
    sortOrder: 8,
  },
];