// 40 products. Prices in Iraqi Dinars. `fair` = price customers consider fair (base sell).
// Markup adjustments are applied on top of `sell` and stored in Inventory.markups.
export const PRODUCTS = [
  // ---------------- drinks (10) ----------------
  { id: 'water', name: 'ماء صحي 500مل', cat: 'drinks', buy: 150, sell: 250, color: '#3fa7ff', color2: '#e8f4ff', model: 'soda-bottle', shape: 'bottle', size: 1.0, icon: '💧' },
  { id: 'cola', name: 'مشروب غازي كولا', cat: 'drinks', buy: 500, sell: 750, color: '#c81e1e', color2: '#ffffff', model: 'wine-red', shape: 'bottle', size: 1.05, icon: '🥤' },
  { id: 'orange_soda', name: 'مشروب برتقال غازي', cat: 'drinks', buy: 450, sell: 750, color: '#ff8a1f', color2: '#fff3e0', model: 'bottle-oil', shape: 'bottle', size: 1.05, icon: '🍊' },
  { id: 'juice', name: 'عصير برتقال 1 لتر', cat: 'drinks', buy: 900, sell: 1500, color: '#ffb300', color2: '#fff8e1', model: 'carton', shape: 'carton', size: 1.1, icon: '🧃' },
  { id: 'laban', name: 'لبن رايب', cat: 'drinks', buy: 700, sell: 1000, color: '#e8f1f5', color2: '#2f7fb5', model: 'wine-white', shape: 'bottle', size: 1.0, icon: '🥛' },
  { id: 'tea', name: 'شاي علبة 400غ', cat: 'drinks', buy: 1500, sell: 2250, color: '#8d1f1f', color2: '#f5d76e', model: 'carton-small', shape: 'box', size: 1.0, icon: '🫖' },
  { id: 'coffee', name: 'قهوة سريعة التحضير', cat: 'drinks', buy: 2000, sell: 3000, color: '#4a2c1d', color2: '#e0b07a', model: 'honey', shape: 'jar', size: 0.95, icon: '☕' },
  { id: 'energy', name: 'مشروب طاقة', cat: 'drinks', buy: 1250, sell: 2000, color: '#1c9a4b', color2: '#d9ffe6', model: 'soda-can', shape: 'can', size: 1.15, icon: '⚡' },
  { id: 'yogurt_drink', name: 'عصير لبن بالفراولة', cat: 'drinks', buy: 750, sell: 1250, color: '#ff7aa2', color2: '#ffffff', model: 'bottle-musterd', shape: 'bottle', size: 0.95, icon: '🍓' },
  { id: 'soda_can', name: 'مشروب غازي معدن', cat: 'drinks', buy: 350, sell: 500, color: '#2b6fd6', color2: '#ffffff', model: 'soda-can', shape: 'can', size: 0.95, icon: '🥫' },

  // ---------------- food (12) ----------------
  { id: 'bread', name: 'خبز صمون (ربطة)', cat: 'food', buy: 250, sell: 500, color: '#d9a35b', color2: '#8b5a2b', model: 'loaf-round', shape: 'bag', size: 1.0, icon: '🥖' },
  { id: 'rice', name: 'رز عنبر 1 كغ', cat: 'food', buy: 1750, sell: 2500, color: '#e8d9b0', color2: '#8a6d2f', model: 'bag', shape: 'bag', size: 1.05, icon: '🍚' },
  { id: 'oil', name: 'زيت طبخ 1 لتر', cat: 'food', buy: 2250, sell: 3250, color: '#f2c230', color2: '#2f7d32', model: 'bottle-oil', shape: 'bottle', size: 1.15, icon: '🫗' },
  { id: 'sugar', name: 'سكر 1 كغ', cat: 'food', buy: 900, sell: 1400, color: '#f7f3e8', color2: '#c0392b', model: 'bag-flat', shape: 'bag', size: 1.0, icon: '🧂' },
  { id: 'flour', name: 'طحين 1 كغ', cat: 'food', buy: 750, sell: 1250, color: '#f3ead6', color2: '#3d7cc9', model: 'bag', shape: 'bag', size: 1.0, icon: '🌾' },
  { id: 'eggs', name: 'طبق بيض', cat: 'food', buy: 3500, sell: 5000, color: '#f0d9a8', color2: '#b8860b', model: 'egg', shape: 'pack', size: 1.1, icon: '🥚' },
  { id: 'tomato_paste', name: 'معجون طماطم', cat: 'food', buy: 750, sell: 1250, color: '#c62828', color2: '#ffe0b2', model: 'paprika', shape: 'jar', size: 0.85, icon: '🍅' },
  { id: 'tuna', name: 'تونة معلبة', cat: 'food', buy: 1500, sell: 2250, color: '#2b7bb9', color2: '#e3f2fd', model: 'can-small', shape: 'can', size: 0.95, icon: '🐟' },
  { id: 'cheese', name: 'جبن مثلثات', cat: 'food', buy: 1250, sell: 2000, color: '#ffd54f', color2: '#2b5fa8', model: 'cheese', shape: 'box', size: 0.9, icon: '🧀' },
  { id: 'milk', name: 'حليب طويل الأمد', cat: 'food', buy: 1000, sell: 1500, color: '#f5f7fa', color2: '#1e88e5', model: 'carton', shape: 'carton', size: 1.0, icon: '🥛' },
  { id: 'lentils', name: 'عدس 500غ', cat: 'food', buy: 800, sell: 1250, color: '#c96f2e', color2: '#fbe9d0', model: 'bag-flat', shape: 'bag', size: 0.95, icon: '🫘' },
  { id: 'chips', name: 'رقائق بطاطا', cat: 'food', buy: 500, sell: 1000, color: '#f9a825', color2: '#d32f2f', model: 'bag-flat', shape: 'bag', size: 1.05, icon: '🍟' },

  // ---------------- cleaning (6) ----------------
  { id: 'detergent', name: 'مسحوق غسيل 1 كغ', cat: 'cleaning', buy: 2500, sell: 4000, color: '#1565c0', color2: '#e3f2fd', model: 'pizza-box', shape: 'box', size: 1.15, icon: '🧴' },
  { id: 'dish_soap', name: 'سائل جلي', cat: 'cleaning', buy: 1000, sell: 1750, color: '#26a69a', color2: '#e0f2f1', model: 'bottle-musterd', shape: 'bottle', size: 1.0, icon: '🧼' },
  { id: 'bleach', name: 'كلور 1 لتر', cat: 'cleaning', buy: 750, sell: 1250, color: '#f5f5f5', color2: '#d32f2f', model: 'soda-bottle', shape: 'bottle', size: 1.1, icon: '🫧' },
  { id: 'shampoo', name: 'شامبو', cat: 'cleaning', buy: 2000, sell: 3250, color: '#6a1b9a', color2: '#f3e5f5', model: 'bottle-oil', shape: 'bottle', size: 1.05, icon: '🧴' },
  { id: 'tissue', name: 'مناديل ورقية', cat: 'cleaning', buy: 750, sell: 1250, color: '#ffffff', color2: '#26a69a', shape: 'roll', size: 0.95, icon: '🧻' },
  { id: 'garbage_bags', name: 'أكياس نفايات', cat: 'cleaning', buy: 1000, sell: 1750, color: '#2e3b4e', color2: '#ffffff', shape: 'roll', size: 0.9, icon: '🗑️' },

  // ---------------- sweets (6) ----------------
  { id: 'chocolate', name: 'شوكولاتة', cat: 'sweets', buy: 750, sell: 1250, color: '#5d3a1a', color2: '#f2c14e', model: 'chocolate', shape: 'pack', size: 0.9, icon: '🍫' },
  { id: 'candy', name: 'سكاكر', cat: 'sweets', buy: 250, sell: 500, color: '#e91e63', color2: '#fff0f5', model: 'candy-bar', shape: 'pouch', size: 0.85, icon: '🍬' },
  { id: 'biscuit', name: 'بسكويت', cat: 'sweets', buy: 350, sell: 750, color: '#d7a04c', color2: '#7b1fa2', model: 'cookie', shape: 'box', size: 0.9, icon: '🍪' },
  { id: 'wafer', name: 'ويفر', cat: 'sweets', buy: 350, sell: 750, color: '#8d6e63', color2: '#ffeb3b', model: 'chocolate-wrapper', shape: 'pack', size: 0.85, icon: '🧇' },
  { id: 'juice_small', name: 'عصير صغير', cat: 'sweets', buy: 250, sell: 500, color: '#ff7043', color2: '#ffffff', model: 'carton-small', shape: 'pack', size: 0.8, icon: '🧃' },
  { id: 'icecream', name: 'مثلجات', cat: 'sweets', buy: 1000, sell: 1750, color: '#81d4fa', color2: '#f48fb1', model: 'ice-cream-cup', shape: 'box', size: 0.9, icon: '🍦' },

  // ---------------- household (6) ----------------
  { id: 'kettle', name: 'غلاية كهربائية', cat: 'household', buy: 12000, sell: 18000, color: '#cfd8dc', color2: '#37474f', model: 'pot', shape: 'box', size: 1.3, icon: '🫖' },
  { id: 'plate_set', name: 'طقم صحون', cat: 'household', buy: 6000, sell: 9500, color: '#f5f5f5', color2: '#1565c0', model: 'plate', shape: 'box', size: 1.25, icon: '🍽️' },
  { id: 'light_bulb', name: 'لمبة ليد', cat: 'household', buy: 1500, sell: 2500, color: '#fff176', color2: '#546e7a', shape: 'bottle', size: 0.8, icon: '💡' },
  { id: 'sponge', name: 'إسفنج جلي', cat: 'household', buy: 250, sell: 500, color: '#ffd54f', color2: '#2e7d32', shape: 'pouch', size: 0.8, icon: '🧽' },
  { id: 'hangers', name: 'علاقات ملابس (10)', cat: 'household', buy: 500, sell: 1000, color: '#90a4ae', color2: '#ffffff', shape: 'box', size: 0.85, icon: '🧥' },
  { id: 'fan', name: 'مروحة صغيرة', cat: 'household', buy: 8000, sell: 13000, color: '#eceff1', color2: '#0288d1', shape: 'box', size: 1.35, icon: '🌀' }
];

export const PRODUCT_MAP = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

export function getProduct(pid) {
  return PRODUCT_MAP[pid];
}

export function priceOf(pid, markups) {
  const p = PRODUCT_MAP[pid];
  if (!p) return 0;
  const m = markups?.[pid] ?? 0;
  return Math.max(50, Math.round((p.sell * (1 + m)) / 50) * 50);
}

export function marginOf(pid, markups) {
  const p = PRODUCT_MAP[pid];
  const price = priceOf(pid, markups);
  return price - p.buy;
}
