export const PERMISSIONS = [
  'users.read',
  'users.create',
  'users.update',
  'users.delete',
  'roles.read',
  'roles.manage',
  'branches.read',
  'branches.manage',
  'branches.access-all',
  'categories.manage',
  'products.create',
  'products.update',
  'products.delete',
  'products.cost.read',
  'metal-rates.history',
  'metal-rates.manage',
  'warehouses.read',
  'warehouses.manage',
  'inventory.read',
  'inventory.stock-in',
  'inventory.stock-out',
  'inventory.adjust',
  'inventory.transfer',
  'orders.read',
  'orders.manage',
  'banners.manage',
  'offers.manage',
  'uploads.manage',
  'suppliers.read',
  'suppliers.manage',
  'purchases.read',
  'purchases.manage',
  'workshop.read',
  'workshop.manage',
  'finance.read',
  'finance.manage',
  'schemes.manage',
  'support.manage',
  'analytics.read',
  'notifications.read',
  'settings.manage',
  'audit.read',
];

export const CUSTOMER_ROLE = 'customer';
export const ALLOWED_ROLE_NAMES = ['admin', 'manager', CUSTOMER_ROLE];

const inventory = ['inventory.read', 'inventory.stock-in', 'inventory.stock-out', 'inventory.adjust', 'inventory.transfer'];

export const ADMIN_SIDEBAR_PAGE_PERMISSIONS = {
  '/': ['analytics.read', 'metal-rates.history', 'notifications.read', 'orders.read'],
  '/business-analytics': ['analytics.read', 'orders.read', 'branches.read'],
  '/notifications': ['notifications.read'],
  '/activity-logs': ['audit.read'],

  '/all-users': ['users.read', 'users.create', 'users.update', 'users.delete', 'roles.read', 'branches.read'],
  '/customers': ['users.read', 'orders.read'],
  '/managers': ['users.read', 'users.create', 'users.update', 'roles.read', 'branches.read'],
  '/role-and-permissions': ['roles.read', 'roles.manage', 'users.read', 'users.update'],
  '/support-and-complaints': ['support.manage'],

  '/products': [
    'products.create',
    'products.update',
    'products.delete',
    'products.cost.read',
    'categories.manage',
    'uploads.manage',
    'branches.read',
    'warehouses.read',
    'inventory.read',
    'inventory.stock-in',
    'inventory.adjust',
  ],
  '/products/new': [
    'products.create',
    'categories.manage',
    'uploads.manage',
    'branches.read',
    'warehouses.read',
    'inventory.read',
    'inventory.stock-in',
  ],
  '/product-reviews': ['products.update', 'products.delete'],
  '/categories': ['categories.manage', 'uploads.manage'],
  '/collections': ['categories.manage', 'uploads.manage'],
  '/home-page': ['settings.manage', 'banners.manage', 'categories.manage', 'uploads.manage'],
  '/home-banners': ['banners.manage', 'uploads.manage'],
  '/website-navigation': ['settings.manage', 'categories.manage', 'uploads.manage'],
  '/product-attributes': ['products.update', 'categories.manage'],
  '/barcode-management': ['products.update', 'inventory.read'],
  '/product-pricing': ['products.update', 'products.cost.read', 'metal-rates.history'],
  '/metal-purity': ['products.update', 'metal-rates.history'],

  '/stock-overview': ['inventory.read', 'warehouses.read', 'branches.read'],
  '/stock-in-out': ['inventory.read', 'inventory.stock-in', 'inventory.stock-out', 'warehouses.read'],
  '/stock-transfers': ['inventory.read', 'inventory.transfer', 'warehouses.read', 'branches.read'],
  '/low-stock-alerts': ['inventory.read', 'notifications.read'],
  '/stock-adjustment': ['inventory.read', 'inventory.adjust', 'warehouses.read'],
  '/physical-stock-audit': ['inventory.read', 'inventory.adjust', 'audit.read'],
  '/damaged-jewellery': ['inventory.read', 'inventory.adjust', 'workshop.read'],

  '/orders': ['orders.read', 'orders.manage', 'users.read'],
  '/offers-and-coupons': ['offers.manage', 'products.update', 'categories.manage', 'orders.read'],
  '/sales-returns': ['orders.read', 'orders.manage'],
  '/purchase-orders': ['purchases.read', 'purchases.manage', 'suppliers.read'],
  '/purchase-history': ['purchases.read', 'suppliers.read'],
  '/supplier-management': ['suppliers.read', 'suppliers.manage'],
  '/repair-orders': ['workshop.read', 'workshop.manage'],
  '/exchange-management': ['workshop.read', 'workshop.manage'],

  '/transactions': ['finance.read', 'finance.manage', 'orders.read'],
  '/payments': ['finance.read', 'finance.manage', 'orders.read'],
  '/expenses': ['finance.read', 'finance.manage'],
  '/cash-book': ['finance.read', 'finance.manage'],
  '/bank-accounts': ['finance.read', 'finance.manage'],
  '/gst-reports': ['finance.read', 'orders.read'],
  '/profit-and-loss': ['finance.read', 'analytics.read'],
  '/outstanding-payments': ['finance.read', 'finance.manage', 'orders.read'],

  '/store-settings': ['settings.manage', 'branches.read', 'uploads.manage'],
  '/gold-rate-settings': ['metal-rates.history', 'metal-rates.manage'],
  '/invoice-settings': ['settings.manage'],
  '/notification-settings': ['settings.manage', 'notifications.read'],
  '/backup-and-security': ['settings.manage', 'audit.read'],
};

export const DEFAULT_MANAGER_SIDEBAR_PAGES = [
  '/',
  '/business-analytics',
  '/notifications',
  '/customers',
  '/support-and-complaints',
  '/products',
  '/products/new',
  '/categories',
  '/collections',
  '/home-banners',
  '/stock-overview',
  '/low-stock-alerts',
  '/stock-transfers',
  '/orders',
  '/sales-returns',
  '/purchase-orders',
  '/supplier-management',
  '/repair-orders',
  '/exchange-management',
  '/expenses',
];

export function sanitizeSidebarPages(pages) {
  if (!Array.isArray(pages)) return [];
  return Array.from(
    new Set(
      pages
        .map((page) => String(page ?? '').trim())
        .filter((page) => page.startsWith('/')),
    ),
  );
}

export function derivePermissionsFromSidebarPages(pages = []) {
  const valid = new Set(PERMISSIONS);
  const derived = new Set();
  for (const href of sanitizeSidebarPages(pages)) {
    const mapped = ADMIN_SIDEBAR_PAGE_PERMISSIONS[href];
    if (!Array.isArray(mapped)) continue;
    for (const perm of mapped) {
      if (valid.has(perm)) derived.add(perm);
    }
  }
  return Array.from(derived);
}

export const SYSTEM_ROLES = [
  { name: 'admin', label: 'Admin', permissions: ['*'], sidebarPages: ['*'] },
  {
    name: 'manager',
    label: 'Manager',
    sidebarPages: DEFAULT_MANAGER_SIDEBAR_PAGES,
    permissions: [
      'users.read',
      'branches.read',
      'categories.manage',
      'products.create',
      'products.update',
      'products.cost.read',
      'metal-rates.history',
      'warehouses.read',
      'orders.read',
      'orders.manage',
      'banners.manage',
      'offers.manage',
      'uploads.manage',
      'suppliers.read',
      'suppliers.manage',
      'purchases.read',
      'purchases.manage',
      'workshop.read',
      'workshop.manage',
      'finance.read',
      'support.manage',
      'analytics.read',
      'notifications.read',
      ...inventory,
    ],
  },
  { name: CUSTOMER_ROLE, label: 'Customer', permissions: [], sidebarPages: [] },
];
