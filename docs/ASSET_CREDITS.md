# Asset Credits & Licenses — Iraqi Supermarket Simulator 3D

كل الأصول المستخدمة في اللعبة محلية داخل المشروع (مجلد `public/` أو مولّدة داخل الكود) ولا تُحمَّل أي أصول من الإنترنت وقت التشغيل.

## الخطوط (Fonts)

| الأصل | الملف | المصدر | الترخيص |
|---|---|---|---|
| Cairo (Arabic + Latin subsets, variable weight 400–800) | `public/assets/fonts/Cairo-Arabic.woff2`, `public/assets/fonts/Cairo-Latin.woff2` | Google Fonts — https://fonts.google.com/specimen/Cairo (المصمم: Mohamed Gaber) | SIL Open Font License 1.1 (OFL) — الاستخدام التجاري والتضمين مسموحان |

## نماذج ثلاثية الأبعاد خارجية — CC0 (Kenney.nl)

| الحزمة | المصدر | الترخيص | الاستخدام في اللعبة | الملفات داخل المشروع |
|---|---|---|---|---|
| Food Kit 2.0 | https://kenney.nl/assets/food-kit | CC0 1.0 (Creative Commons Zero) | 24 مجسماً للمنتجات: عبوات ماء/كولا/عصير/لبن/زيت، معلبات، خبز، بيض، جبن، حلويات، أوانٍ (انظر `model:` في `src/data/products.js`) | `public/assets/models/models.bin` (مفاتيح `food/*`) + `food-colormap.png` |
| Car Kit 3.1 | https://kenney.nl/assets/car-kit | CC0 1.0 | 6 سيارات: `sedan`, `hatchback-sports`, `suv`, `van`, `taxi`, `delivery` (4 واقفة + 2 متحركتان) | `models.bin` (مفاتيح `car/*`) + `car-colormap.png` |
| Mini Characters 2.0 | https://kenney.nl/assets/mini-characters | CC0 1.0 | 10 شخصيات بهياكل عظمية وحركات (idle, walk, sprint, holding, emote…) للزبائن والعامل والكاشير | `public/assets/models/characters/*.glb` + `characters/Textures/colormap.png` |

- نُسخ تراخيص Kenney الأصلية محفوظة في `public/assets/models/licenses/kenney-{food-kit,car-kit,mini-characters}-License.txt`.
- النماذج المجمّعة (`models.bin`, 936 KB) نتجت عن دمج شبكات كل مجسم وتطبيعها (أكبر بُعد = 1، القاعدة على y=0، إزالة TANGENT) عبر `scripts/build-models.mjs`؛ التنزيل الأصلي عبر `scripts/fetch-assets.mjs` (يُخزَّن في `.cache/` غير المرفوع).
- النماذج تُجمَّع للعرض بـ InstancedMesh لكل منتج (نفس عدد نداءات الرسم السابقة) وبمواد لوحة ألوان مشتركة (texture واحدة لكل حزمة، NearestFilter).

## المجسمات ثلاثية الأبعاد المولّدة برمجياً (3D Models)

ما عدا نماذج Kenney المذكورة أعلاه، جميع المجسمات الأخرى (المتجر، الرفوف، الثلاجات، المنتجات بلا نموذج Kenney، الكاشير، صناديق المخزن، السلة والعربة، الشارع، الأبواب) مبنية برمجياً باستخدام Three.js (`BoxGeometry`, `CylinderGeometry`, `SphereGeometry`, `CapsuleGeometry`, `IcosahedronGeometry`) داخل:

- `src/world/World.js` (المتجر، المخزن، الملحق، الشارع، السيارات، المباني المجاورة، الأبواب)
- `src/world/geoUtil.js` (دمج هندسة ملوّنة بـVertex Colors: الشخصيات والسيارات والأبواب)
- `src/inventory/Shelf.js` (رفوف وثلاجات)
- `src/products/productVisuals.js` (المنتجات الأربعون)
- `src/customers/avatar.js` (مجسمات الزبائن: رجال/نساء/أطفال + سلة + عربة)
- `src/customers/StaffNpc.js` (العامل والكاشير)

الترخيص: ملكية المشروع (كود أصلي 100%).

## الخامات والصور (Textures)

جميع الخامات (بلاط الأرضية، الجدران، الطوب، الأسفلت، الرصيف، لافتات المتجر والمحال المجاورة، شعارات الأقسام، ملصقات المنتجات، أطلس ملصقات صناديق المخزن 8×5، ملمس المصاريع المعدنية، المظلة المخططة، لافتتا «مفتوح/مغلق» و«ادخل»، إشارة السرعة 40، الشاشات) مولّدة لحظياً على `Canvas 2D` في `src/world/textures.js` وتُحوَّل إلى `THREE.CanvasTexture`. لا توجد صور خارجية.

## الأصوات (Sounds)

جميع الأصوات مولّدة محلياً عبر Web Audio API (مذبذبات + ضجيج مُولَّد) في `src/audio/AudioManager.js`:

- خطوات، باب (فتح/إغلاق لباب المتجر وباب المخزن)، التقاط/وضع المنتجات، مسح الباركود، صوت الكاشير، الدفع، أصوات الواجهة، تنبيه، خطأ، يوم جديد، تذمر، إعادة تعبئة، جرس دخول الزبائن.
- صوت محيطي مستمر: طنين الثلاجات والتكييف داخل المتجر، يُخالَط تدريجياً مع ضجيج الشارع (ضجيج مُرشَّح بتردد منخفض مع تموّج بطيء) كلما خرج اللاعب إلى الرصيف أو الطريق.

لا توجد ملفات صوتية خارجية.

## مكتبات البرمجيات

| المكتبة | الإصدار | الترخيص |
|---|---|---|
| three.js | 0.187.x | MIT |
| vite | 8.x | MIT |
| playwright-core (اختبارات فقط، غير مضمّنة في اللعبة) | 1.66.x | Apache-2.0 |

## ملاحظة عن المصادر البديلة

المصادر المقترحة (Kenney.nl، Poly Pizza، ambientCG، OpenGameArt، Freesound) تتطلب تنزيل أرشيفات خارجية بأحجام كبيرة وتختلف تراخيصها أصلًا بأصل. التزاماً بقاعدة «إذا لم تجد أصلاً مناسباً، أنشئ بديلاً احترافياً بنفسك» ولضمان عمل اللعبة دون إنترنت وبميزانية أداء صغيرة، اعتُمدت أصول مولّدة برمجياً 100% داخل المشروع.
