// Iraqi customer names, used for nametags and receipts.
export const CUSTOMER_NAMES = [
  'أبو علي', 'أم محمد', 'حسن الجبوري', 'سارة العبيدي', 'مصطفى كاظم', 'زينب الحسيني',
  'عمر الدليمي', 'نور الهدى', 'كرار الموسوي', 'هدى التميمي', 'أبو أحمد', 'ليلى عبد الرزاق',
  'يوسف الساعدي', 'رقية الجابري', 'سجاد الشمري', 'مريم الربيعي', 'أبو حسين', 'فاطمة الزهراء',
  'علي اللامي', 'دعاء السوداني', 'حيدر العامري', 'شهد الخفاجي', 'أبو سجاد', 'إسلام النعيمي'
];

export const COMPLAINTS_PRICE = ['غالي كثير!', 'بهذا السعر أشتري من غير مكان', 'ليش السعر مرتفع؟', 'مو زين هالسعر'];
export const COMPLAINTS_WAIT = ['انتظرت كثير!', 'ماكو كاشير؟', 'خلاص أروح لمكان ثاني', 'هذا انتظار مو طبيعي'];
export const THANKS = ['شكراً', 'الله يخليك', 'علمود الله', 'تسلم'];

export function randomName(rng = Math.random) {
  return CUSTOMER_NAMES[Math.floor(rng() * CUSTOMER_NAMES.length)];
}
