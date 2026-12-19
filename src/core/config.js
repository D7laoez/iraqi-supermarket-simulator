// Central tuning constants. All money values are Iraqi Dinars (IQD).
export const CONFIG = {
  START_BALANCE: 500000,
  SAVE_KEY: 'iraqi_supermarket_save_v1',
  SAVE_VERSION: 1,

  CARRY_CAP: 8,
  SLOT_CAP: 4,
  STORAGE_CAP: 60,
  STORAGE_CAP_EXPANDED: 120,

  DAY_START_MIN: 8 * 60,
  DAY_END_MIN: 22 * 60,
  MINUTES_PER_SECOND: 1.5, // 14 game hours = 560 real seconds
  RENT_PER_DAY: 15000,
  ELECTRICITY_PER_DAY: 6000,
  WORKER_SALARY: 12000,
  CASHIER_SALARY: 15000,

  DEBT_LIMIT: 300000,
  DEBT_REPAY_RATE: 0.2,

  INTERACT_DIST: 2.6,
  PLAYER_EYE: 1.62,
  PLAYER_RADIUS: 0.32,
  WALK_SPEED: 3.4,
  RUN_SPEED: 5.6,

  PRICE_MARKUPS: [-0.1, 0, 0.1, 0.2, 0.3, 0.5],
  FAIR_PRICE_TOLERANCE: 1.2, // above fairPrice * tolerance customers complain

  START_CATEGORIES: ['drinks', 'food'],
  ALL_CATEGORIES: ['drinks', 'food', 'cleaning', 'sweets', 'household'],
  CATEGORY_NAMES: {
    drinks: 'المشروبات',
    food: 'الأغذية',
    cleaning: 'المنظفات',
    sweets: 'الحلويات',
    household: 'المنتجات المنزلية',
    any: 'عام'
  }
};

export const QUALITY_PRESETS = {
  low: { pixelRatio: 0.7, shadows: false, shadowSize: 512, pointLights: 0, fog: false, envDetail: 0 },
  medium: { pixelRatio: 1.0, shadows: true, shadowSize: 1024, pointLights: 2, fog: false, envDetail: 1 },
  high: { pixelRatio: 1.5, shadows: true, shadowSize: 2048, pointLights: 4, fog: true, envDetail: 2 }
};

export const DEFAULT_SETTINGS = {
  quality: 'medium',
  shadows: true,
  sensitivity: 1.0,
  volume: 0.7,
  muted: false,
  fpsCap: 60, // 30 | 60 | 0 (unlimited)
  autoRes: true // adaptive resolution guard: lowers render scale when FPS drops
};
