# Asset Credits & Licenses — Iraqi Supermarket Simulator 3D

كل الأصول المستخدمة في اللعبة محلية داخل المشروع (مجلد `public/` أو مولّدة داخل الكود) ولا تُحمَّل أي أصول من الإنترنت وقت التشغيل.

## الخطوط (Fonts)

| الأصل | الملف | المصدر | الترخيص |
|---|---|---|---|
| Cairo (Arabic + Latin subsets, variable weight 400–800) | `public/assets/fonts/Cairo-Arabic.woff2`, `public/assets/fonts/Cairo-Latin.woff2` | Google Fonts — https://fonts.google.com/specimen/Cairo (المصمم: Mohamed Gaber) | SIL Open Font License 1.1 (OFL) — الاستخدام التجاري والتضمين مسموحان |

## المجسمات ثلاثية الأبعاد (3D Models)

لا توجد ملفات مجسمات خارجية. جميع المجسمات (المتجر، الرفوف، الثلاجات، المنتجات الأربعون، الكاشير، صناديق المخزن، الأفاتار، الشارع) مبنية برمجياً باستخدام Three.js (`BoxGeometry`, `CylinderGeometry`, `SphereGeometry`, `CapsuleGeometry`, `IcosahedronGeometry`) داخل:

- `src/world/World.js`
- `src/inventory/Shelf.js`
- `src/products/productVisuals.js`
- `src/customers/Customer.js`

الترخيص: ملكية المشروع (كود أصلي 100%).

## الخامات والصور (Textures)

جميع الخامات (بلاط الأرضية، الجدران، الطوب، الأسفلت، الرصيف، لافتات المتجر، شعارات الأقسام، ملصقات المنتجات وصناديق المخزن، الشاشات) مولّدة لحظياً على `Canvas 2D` في `src/world/textures.js` وتُحوَّل إلى `THREE.CanvasTexture`. لا توجد صور خارجية.

## الأصوات (Sounds)

جميع الأصوات مولّدة محلياً عبر Web Audio API (مذبذبات + ضجيج مُولَّد) في `src/audio/AudioManager.js`:

- خطوات، باب، التقاط/وضع المنتجات، مسح الباركود، صوت الكاشير، الدفع، أصوات الواجهة، تنبيه، خطأ، يوم جديد، تذمر، إعادة تعبئة، جرس.
- صوت محيطي مستمر (طنين ثلاجات + تكييف).

لا توجد ملفات صوتية خارجية.

## مكتبات البرمجيات

| المكتبة | الإصدار | الترخيص |
|---|---|---|
| three.js | 0.187.x | MIT |
| vite | 8.x | MIT |
| playwright-core (اختبارات فقط، غير مضمّنة في اللعبة) | 1.66.x | Apache-2.0 |

## ملاحظة عن المصادر البديلة

المصادر المقترحة (Kenney.nl، Poly Pizza، ambientCG، OpenGameArt، Freesound) تتطلب تنزيل أرشيفات خارجية بأحجام كبيرة وتختلف تراخيصها أصلًا بأصل. التزاماً بقاعدة «إذا لم تجد أصلاً مناسباً، أنشئ بديلاً احترافياً بنفسك» ولضمان عمل اللعبة دون إنترنت وبميزانية أداء صغيرة، اعتُمدت أصول مولّدة برمجياً 100% داخل المشروع.
