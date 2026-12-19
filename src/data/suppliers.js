// Supplier order handling: 4 suppliers, each covers a set of categories and sells at wholesale.
export const SUPPLIERS = [
  { id: 'alrafidain', name: 'شركة الرافدين للمشروبات', cats: ['drinks'], discount: 0.94, color: '#1e88e5', emoji: '🥤', minOrder: 5000 },
  { id: 'dijla', name: 'تجارة دجلة للأغذية', cats: ['food'], discount: 0.95, color: '#43a047', emoji: '🍚', minOrder: 8000 },
  { id: 'babylon', name: 'بابل للمنظفات والحلويات', cats: ['cleaning', 'sweets'], discount: 0.93, color: '#8e24aa', emoji: '🧼', minOrder: 6000 },
  { id: 'zuhair', name: 'معرض الزهير للمستلزمات المنزلية', cats: ['household'], discount: 0.92, color: '#fb8c00', emoji: '🏠', minOrder: 10000 }
];

export const SUPPLIER_MAP = Object.fromEntries(SUPPLIERS.map((s) => [s.id, s]));

export function wholesalePrice(supplierId, product) {
  const s = SUPPLIER_MAP[supplierId];
  const d = s ? s.discount : 1;
  return Math.max(10, Math.round((product.buy * d) / 25) * 25);
}

export function suppliersForCategory(cat) {
  return SUPPLIERS.filter((s) => s.cats.includes(cat));
}
