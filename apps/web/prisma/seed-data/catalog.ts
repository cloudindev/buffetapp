/**
 * Seed catalog for BuffetApp: allergens, dietary tags, KDS stations, categories,
 * products (food, drinks, desserts) and holidays (Spain + Principado de Asturias + Oviedo).
 *
 * Pure data module: no Prisma imports so it can be unit-tested and reused by the seed script.
 * Code identifiers are in English; customer-facing text is Spanish-first with en/fr/de/zh translations.
 */

export type I18n = { es: string; en: string; fr: string; de: string; zh: string };

export const ALLERGEN_CODES = [
  "gluten",
  "crustaceans",
  "eggs",
  "fish",
  "peanuts",
  "soy",
  "milk",
  "nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
] as const;
export type AllergenCode = (typeof ALLERGEN_CODES)[number];

export const TAG_CODES = [
  "vegetarian",
  "vegan",
  "gluten_free",
  "spicy_1",
  "spicy_2",
  "spicy_3",
  "new",
  "recommended",
] as const;
export type TagCode = (typeof TAG_CODES)[number];

/** `icon` is a lucide-react component name (the Allergen/DietaryTag models require one). */
export type AllergenSeed = { code: AllergenCode; name: I18n; sortOrder: number; icon: string };
export type TagSeed = { code: TagCode; name: I18n; sortOrder: number; icon: string };
export type StationKey = "sushi" | "hot" | "bar";
export type KdsStationSeed = { key: StationKey; name: string; color: string; sortOrder: number };
export type CategoryKindSeed = "FOOD" | "DRINK" | "DESSERT";
export type CategorySeed = {
  key: string;
  kind: CategoryKindSeed;
  name: I18n;
  /** lucide-react icon name */
  icon: string;
  station: StationKey;
  /** Inclusive menu-number range. A narrower range nested inside a wider one wins (Onigiri inside Carpaccio y Tataki). */
  range?: [number, number];
};
export type ProductSeed = {
  categoryKey: string;
  number: number | null;
  name: I18n;
  description: I18n;
  allergens: AllergenCode[];
  tags: TagCode[];
  unitsLabel?: string;
  /** cents */
  aLaCartePrice?: number;
  countsAsDishes?: number;
  isMixed?: boolean;
};
export type HolidayScopeSeed = "NATIONAL" | "REGIONAL" | "LOCAL";
export type HolidaySeed = { date: string; name: string; scope: HolidayScopeSeed };

const t = (es: string, en: string, fr: string, de: string, zh: string): I18n => ({ es, en, fr, de, zh });

// ---------------------------------------------------------------------------
// Allergens — Regulation (EU) No 1169/2011, Annex II (official wording per language version)
// ---------------------------------------------------------------------------

export const ALLERGENS: AllergenSeed[] = (
  [
  { code: "gluten", icon: "Wheat", name: t("Cereales con gluten", "Cereals containing gluten", "Céréales contenant du gluten", "Glutenhaltiges Getreide", "含麸质谷物") },
  { code: "crustaceans", icon: "Shrimp", name: t("Crustáceos", "Crustaceans", "Crustacés", "Krebstiere", "甲壳类") },
  { code: "eggs", icon: "Egg", name: t("Huevos", "Eggs", "Œufs", "Eier", "蛋类") },
  { code: "fish", icon: "Fish", name: t("Pescado", "Fish", "Poissons", "Fische", "鱼类") },
  { code: "peanuts", icon: "Bean", name: t("Cacahuetes", "Peanuts", "Arachides", "Erdnüsse", "花生") },
  { code: "soy", icon: "Sprout", name: t("Soja", "Soybeans", "Soja", "Soja", "大豆") },
  { code: "milk", icon: "Milk", name: t("Leche", "Milk", "Lait", "Milch", "乳及乳制品") },
  { code: "nuts", icon: "Nut", name: t("Frutos de cáscara", "Nuts", "Fruits à coque", "Schalenfrüchte", "坚果") },
  { code: "celery", icon: "LeafyGreen", name: t("Apio", "Celery", "Céleri", "Sellerie", "芹菜") },
  { code: "mustard", icon: "Droplet", name: t("Mostaza", "Mustard", "Moutarde", "Senf", "芥末") },
  { code: "sesame", icon: "CircleDot", name: t("Granos de sésamo", "Sesame seeds", "Graines de sésame", "Sesamsamen", "芝麻") },
  { code: "sulphites", icon: "Wine", name: t("Dióxido de azufre y sulfitos", "Sulphur dioxide and sulphites", "Anhydride sulfureux et sulfites", "Schwefeldioxid und Sulphite", "二氧化硫和亚硫酸盐") },
  { code: "lupin", icon: "Flower2", name: t("Altramuces", "Lupin", "Lupin", "Lupinen", "羽扇豆") },
  { code: "molluscs", icon: "Shell", name: t("Moluscos", "Molluscs", "Mollusques", "Weichtiere", "软体动物") },
  ] satisfies Omit<AllergenSeed, "sortOrder">[]
).map((a, i) => ({ ...a, sortOrder: i + 1 }));

// ---------------------------------------------------------------------------
// Dietary tags
// ---------------------------------------------------------------------------

export const DIETARY_TAGS: TagSeed[] = (
  [
  { code: "vegetarian", icon: "Leaf", name: t("Vegetariano", "Vegetarian", "Végétarien", "Vegetarisch", "素食") },
  { code: "vegan", icon: "Vegan", name: t("Vegano", "Vegan", "Végan", "Vegan", "纯素") },
  { code: "gluten_free", icon: "WheatOff", name: t("Sin gluten", "Gluten-free", "Sans gluten", "Glutenfrei", "无麸质") },
  { code: "spicy_1", icon: "Flame", name: t("Picante", "Spicy", "Épicé", "Scharf", "微辣") },
  { code: "spicy_2", icon: "Flame", name: t("Muy picante", "Very spicy", "Très épicé", "Sehr scharf", "中辣") },
  { code: "spicy_3", icon: "Flame", name: t("Extra picante", "Extra spicy", "Extra épicé", "Extra scharf", "特辣") },
  { code: "new", icon: "Sparkles", name: t("Nuevo", "New", "Nouveau", "Neu", "新品") },
  { code: "recommended", icon: "ThumbsUp", name: t("Recomendado", "Recommended", "Recommandé", "Empfohlen", "推荐") },
  ] satisfies Omit<TagSeed, "sortOrder">[]
).map((tag, i) => ({ ...tag, sortOrder: i + 1 }));

// ---------------------------------------------------------------------------
// KDS stations
// ---------------------------------------------------------------------------

export const KDS_STATIONS: KdsStationSeed[] = [
  { key: "sushi", name: "Barra de sushi", color: "#0ea5e9", sortOrder: 1 },
  { key: "hot", name: "Cocina caliente", color: "#f97316", sortOrder: 2 },
  { key: "bar", name: "Barra", color: "#8b5cf6", sortOrder: 3 },
];

// ---------------------------------------------------------------------------
// Categories (menu order)
// ---------------------------------------------------------------------------

export const CATEGORIES: CategorySeed[] = [
  { key: "entrantes", kind: "FOOD", station: "hot", range: [1, 9], icon: "Salad", name: t("Entrantes", "Starters", "Entrées", "Vorspeisen", "前菜") },
  { key: "sopas", kind: "FOOD", station: "hot", range: [21, 23], icon: "Soup", name: t("Sopas", "Soups", "Soupes", "Suppen", "汤类") },
  { key: "poke", kind: "FOOD", station: "sushi", range: [31, 33], icon: "Salad", name: t("Poke", "Poke", "Poke", "Poke", "波奇饭") },
  { key: "chirashi", kind: "FOOD", station: "sushi", range: [34, 36], icon: "Fish", name: t("Chirashi", "Chirashi", "Chirashi", "Chirashi", "散寿司") },
  { key: "tartar", kind: "FOOD", station: "sushi", range: [39, 44], icon: "Fish", name: t("Tartar", "Tartare", "Tartare", "Tatar", "鞑靼生拌") },
  { key: "temaki", kind: "FOOD", station: "sushi", range: [50, 59], icon: "IceCreamCone", name: t("Temaki", "Temaki", "Temaki", "Temaki", "手卷") },
  // 61–82 in the printed menu, but 71–73 belong to Onigiri: carpaccio/tataki use 61–70 and 74–82.
  { key: "carpaccio_tataki", kind: "FOOD", station: "sushi", range: [61, 82], icon: "Fish", name: t("Carpaccio y Tataki", "Carpaccio & Tataki", "Carpaccio et Tataki", "Carpaccio & Tataki", "薄切与炙烤") },
  { key: "onigiri", kind: "FOOD", station: "sushi", range: [71, 73], icon: "Triangle", name: t("Onigiri", "Onigiri", "Onigiri", "Onigiri", "饭团") },
  { key: "uramaki", kind: "FOOD", station: "sushi", range: [91, 118], icon: "Torus", name: t("Uramaki", "Uramaki", "Uramaki", "Uramaki", "里卷") },
  { key: "maki", kind: "FOOD", station: "sushi", range: [130, 144], icon: "Torus", name: t("Maki", "Maki", "Maki", "Maki", "细卷") },
  { key: "gunkan", kind: "FOOD", station: "sushi", range: [150, 163], icon: "Cylinder", name: t("Gunkan", "Gunkan", "Gunkan", "Gunkan", "军舰寿司") },
  { key: "especiales", kind: "FOOD", station: "sushi", range: [171, 192], icon: "Sparkles", name: t("Especiales", "Specials", "Spécialités", "Spezialitäten", "特色菜") },
  { key: "nigiri", kind: "FOOD", station: "sushi", range: [193, 215], icon: "Fish", name: t("Nigiri", "Nigiri", "Nigiri", "Nigiri", "握寿司") },
  { key: "dim_sum", kind: "FOOD", station: "hot", range: [301, 308], icon: "CookingPot", name: t("Dim sum", "Dim sum", "Dim sum", "Dim Sum", "点心") },
  { key: "arroz", kind: "FOOD", station: "hot", range: [321, 326], icon: "Wheat", name: t("Arroz", "Rice", "Riz", "Reis", "饭类") },
  { key: "tallarines", kind: "FOOD", station: "hot", range: [331, 336], icon: "Soup", name: t("Tallarines", "Noodles", "Nouilles", "Nudeln", "面类") },
  { key: "fritos", kind: "FOOD", station: "hot", range: [340, 369], icon: "Drumstick", name: t("Fritos", "Fried dishes", "Fritures", "Frittiertes", "炸物") },
  { key: "teppanyaki", kind: "FOOD", station: "hot", range: [370, 378], icon: "Flame", name: t("Teppanyaki", "Teppanyaki", "Teppanyaki", "Teppanyaki", "铁板烧") },
  { key: "salteados", kind: "FOOD", station: "hot", range: [380, 390], icon: "CookingPot", name: t("Salteados", "Stir-fries", "Sautés au wok", "Wokgerichte", "炒菜") },
  { key: "refrescos", kind: "DRINK", station: "bar", icon: "CupSoda", name: t("Refrescos", "Soft drinks", "Boissons fraîches", "Erfrischungsgetränke", "软饮") },
  { key: "cervezas", kind: "DRINK", station: "bar", icon: "Beer", name: t("Cervezas", "Beers", "Bières", "Biere", "啤酒") },
  { key: "vinos", kind: "DRINK", station: "bar", icon: "Wine", name: t("Vinos", "Wines", "Vins", "Weine", "葡萄酒与清酒") },
  { key: "aguas", kind: "DRINK", station: "bar", icon: "GlassWater", name: t("Aguas", "Water", "Eaux", "Wasser", "矿泉水") },
  { key: "cafes", kind: "DRINK", station: "bar", icon: "Coffee", name: t("Cafés e infusiones", "Coffee & tea", "Cafés et infusions", "Kaffee & Tee", "咖啡与茶饮") },
  // Desserts are plated at the bar in most buffets.
  { key: "postres", kind: "DESSERT", station: "bar", icon: "CakeSlice", name: t("Postres", "Desserts", "Desserts", "Desserts", "甜品") },
];

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

type Opts = Pick<ProductSeed, "unitsLabel" | "aLaCartePrice" | "countsAsDishes" | "isMixed">;

function food(
  categoryKey: string,
  number: number,
  name: I18n,
  description: I18n,
  allergens: AllergenCode[],
  tags: TagCode[] = [],
  opts: Opts = {},
): ProductSeed {
  return { categoryKey, number, name, description, allergens, tags, ...opts };
}

function item(
  categoryKey: string,
  aLaCartePrice: number,
  name: I18n,
  description: I18n,
  allergens: AllergenCode[],
  tags: TagCode[] = [],
  opts: Omit<Opts, "aLaCartePrice"> = {},
): ProductSeed {
  return { categoryKey, number: null, name, description, allergens, tags, aLaCartePrice, ...opts };
}

/** Mixed platters: count as 2 dishes and are excluded from the takeaway menu. */
const MIXED: Opts = { isMixed: true, countsAsDishes: 2 };

const FOOD_PRODUCTS: ProductSeed[] = [
  // --- Entrantes (1–9) ---
  food("entrantes", 1, t("Edamame", "Edamame", "Edamame", "Edamame", "毛豆"),
    t("Vainas de soja verde al vapor con escamas de sal marina.", "Steamed green soybean pods with sea salt flakes.", "Fèves de soja vertes à la vapeur et fleur de sel.", "Gedämpfte grüne Sojabohnen mit Meersalzflocken.", "清蒸毛豆荚，撒上海盐片。"),
    ["soy"], ["vegan", "vegetarian", "gluten_free"]),
  food("entrantes", 2, t("Ensalada de algas wakame", "Wakame seaweed salad", "Salade d'algues wakamé", "Wakame-Algensalat", "裙带菜沙拉"),
    t("Algas wakame marinadas con aceite de sésamo y semillas tostadas.", "Wakame seaweed marinated in sesame oil with toasted seeds.", "Algues wakamé marinées à l'huile de sésame et graines grillées.", "Marinierte Wakame-Algen mit Sesamöl und gerösteten Samen.", "芝麻油腌拌裙带菜，撒上烘烤籽粒。"),
    ["sesame", "soy", "gluten"], ["vegan", "vegetarian"]),
  food("entrantes", 3, t("Ensalada de cangrejo", "Crab stick salad", "Salade de surimi", "Surimi-Salat", "蟹柳沙拉"),
    t("Surimi desmigado con mayonesa japonesa, pepino y huevas de pez volador.", "Shredded crab sticks with Japanese mayonnaise, cucumber and flying-fish roe.", "Surimi effiloché, mayonnaise japonaise, concombre et œufs de poisson volant.", "Gezupfter Surimi mit japanischer Mayonnaise, Gurke und Fliegenfischrogen.", "手撕蟹柳拌日式蛋黄酱、黄瓜和飞鱼籽。"),
    ["fish", "gluten", "eggs"]),
  food("entrantes", 4, t("Pan bao de cerdo", "Pork bao bun", "Pain bao au porc", "Bao-Bun mit Schwein", "猪肉刈包"),
    t("Pan al vapor relleno de panceta glaseada con salsa hoisin y pepino.", "Steamed bun filled with glazed pork belly, hoisin sauce and cucumber.", "Pain vapeur garni de poitrine de porc laquée, sauce hoisin et concombre.", "Gedämpftes Brötchen mit glasiertem Schweinebauch, Hoisinsauce und Gurke.", "蒸包夹入蜜汁五花肉、海鲜酱和黄瓜。"),
    ["gluten", "soy", "sesame"], [], { unitsLabel: "1 ud" }),
  food("entrantes", 5, t("Pan bao de pollo crujiente", "Crispy chicken bao bun", "Pain bao au poulet croustillant", "Bao-Bun mit knusprigem Hähnchen", "脆皮鸡刈包"),
    t("Pan al vapor con pollo crujiente, mayonesa picante y lombarda.", "Steamed bun with crispy chicken, spicy mayo and red cabbage.", "Pain vapeur au poulet croustillant, mayonnaise épicée et chou rouge.", "Gedämpftes Brötchen mit knusprigem Hähnchen, scharfer Mayo und Rotkohl.", "蒸包夹入脆皮鸡、香辣蛋黄酱和紫甘蓝。"),
    ["gluten", "eggs", "soy"], ["spicy_1"], { unitsLabel: "1 ud" }),
  food("entrantes", 6, t("Rollitos de primavera", "Spring rolls", "Rouleaux de printemps", "Frühlingsrollen", "春卷"),
    t("Rollitos crujientes de verduras con salsa agridulce.", "Crispy vegetable rolls served with sweet and sour sauce.", "Rouleaux croustillants aux légumes, sauce aigre-douce.", "Knusprige Gemüserollen mit süßsaurer Sauce.", "酥脆蔬菜春卷，配酸甜酱。"),
    ["gluten", "soy", "celery"], ["vegan", "vegetarian"], { unitsLabel: "2 uds" }),
  food("entrantes", 7, t("Tostadas de langostino", "Prawn toast", "Toasts aux crevettes", "Garnelentoast", "虾多士"),
    t("Pan crujiente cubierto de pasta de langostino y sésamo.", "Crispy toast topped with prawn paste and sesame.", "Pain croustillant nappé de farce de crevettes et de sésame.", "Knuspriges Brot mit Garnelenfarce und Sesam.", "酥脆吐司铺上虾胶和芝麻。"),
    ["gluten", "crustaceans", "eggs", "sesame"], [], { unitsLabel: "4 uds" }),
  food("entrantes", 8, t("Alitas de pollo glaseadas", "Glazed chicken wings", "Ailes de poulet laquées", "Glasierte Hähnchenflügel", "蜜汁鸡翅"),
    t("Alitas de pollo caramelizadas con soja, miel y sésamo.", "Chicken wings caramelised with soy, honey and sesame.", "Ailes de poulet caramélisées au soja, miel et sésame.", "Mit Soja, Honig und Sesam karamellisierte Hähnchenflügel.", "以酱油、蜂蜜焦糖化的鸡翅，撒上芝麻。"),
    ["soy", "gluten", "sesame"], [], { unitsLabel: "4 uds" }),
  food("entrantes", 9, t("Ensalada de pepino sunomono", "Sunomono cucumber salad", "Salade de concombre sunomono", "Sunomono-Gurkensalat", "日式醋拌黄瓜"),
    t("Pepino fresco en vinagreta de arroz con sésamo tostado.", "Fresh cucumber in rice vinegar dressing with toasted sesame.", "Concombre frais en vinaigrette de riz et sésame grillé.", "Frische Gurke in Reisessig-Dressing mit geröstetem Sesam.", "新鲜黄瓜拌米醋汁，撒上烤芝麻。"),
    ["sesame", "soy", "gluten"], ["vegan", "vegetarian"]),

  // --- Sopas (21–23) ---
  food("sopas", 21, t("Sopa miso", "Miso soup", "Soupe miso", "Misosuppe", "味噌汤"),
    t("Caldo dashi con pasta de miso, tofu, alga wakame y cebolleta.", "Dashi broth with miso paste, tofu, wakame and spring onion.", "Bouillon dashi au miso, tofu, wakamé et ciboule.", "Dashi-Brühe mit Misopaste, Tofu, Wakame und Frühlingszwiebel.", "鲣鱼高汤加味噌，配豆腐、裙带菜和葱花。"),
    ["soy", "fish", "gluten"]),
  food("sopas", 22, t("Sopa wonton", "Wonton soup", "Soupe wonton", "Wan-Tan-Suppe", "馄饨汤"),
    t("Caldo ligero con raviolis wonton de cerdo y langostino.", "Light broth with pork and prawn wonton dumplings.", "Bouillon léger aux raviolis wonton porc et crevettes.", "Leichte Brühe mit Wan-Tans aus Schwein und Garnelen.", "清汤配猪肉鲜虾馄饨。"),
    ["gluten", "eggs", "soy", "crustaceans"]),
  food("sopas", 23, t("Sopa agripicante", "Hot and sour soup", "Soupe aigre-piquante", "Sauer-scharf-Suppe", "酸辣汤"),
    t("Sopa espesa con setas, tofu, bambú y huevo, entre ácida y picante.", "Thick soup with mushrooms, tofu, bamboo and egg, both tangy and spicy.", "Soupe épaisse aux champignons, tofu, bambou et œuf, acidulée et relevée.", "Gebundene Suppe mit Pilzen, Tofu, Bambus und Ei, säuerlich und scharf.", "加入菌菇、豆腐、竹笋和蛋花的浓汤，酸中带辣。"),
    ["soy", "gluten", "eggs"], ["spicy_1"]),

  // --- Poke (31–33) ---
  food("poke", 31, t("Poke de salmón", "Salmon poke", "Poke au saumon", "Lachs-Poke", "三文鱼波奇饭"),
    t("Bol de arroz con salmón marinado, aguacate, edamame, mango y sésamo.", "Rice bowl with marinated salmon, avocado, edamame, mango and sesame.", "Bol de riz au saumon mariné, avocat, edamame, mangue et sésame.", "Reisbowl mit mariniertem Lachs, Avocado, Edamame, Mango und Sesam.", "米饭碗配腌三文鱼、牛油果、毛豆、芒果和芝麻。"),
    ["fish", "soy", "gluten", "sesame"], ["recommended"]),
  food("poke", 32, t("Poke de atún picante", "Spicy tuna poke", "Poke au thon épicé", "Scharfe Thunfisch-Poke", "香辣金枪鱼波奇饭"),
    t("Bol de arroz con atún, mayonesa picante, pepino, alga y cebolla crujiente.", "Rice bowl with tuna, spicy mayo, cucumber, seaweed and crispy onion.", "Bol de riz au thon, mayonnaise épicée, concombre, algues et oignon frit.", "Reisbowl mit Thunfisch, scharfer Mayo, Gurke, Algen und Röstzwiebeln.", "米饭碗配金枪鱼、香辣蛋黄酱、黄瓜、海藻和脆炸洋葱。"),
    ["fish", "soy", "gluten", "sesame", "eggs"], ["spicy_1"]),
  food("poke", 33, t("Poke de tofu", "Tofu poke", "Poke au tofu", "Tofu-Poke", "豆腐波奇饭"),
    t("Bol de arroz con tofu marinado, aguacate, wakame, zanahoria y sésamo.", "Rice bowl with marinated tofu, avocado, wakame, carrot and sesame.", "Bol de riz au tofu mariné, avocat, wakamé, carotte et sésame.", "Reisbowl mit mariniertem Tofu, Avocado, Wakame, Karotte und Sesam.", "米饭碗配腌豆腐、牛油果、裙带菜、胡萝卜和芝麻。"),
    ["soy", "gluten", "sesame"], ["vegan", "vegetarian"]),

  // --- Chirashi (34–36) ---
  food("chirashi", 34, t("Chirashi de salmón", "Salmon chirashi", "Chirashi au saumon", "Lachs-Chirashi", "三文鱼散寿司"),
    t("Arroz de sushi cubierto de láminas de salmón fresco y huevas.", "Sushi rice topped with slices of fresh salmon and roe.", "Riz à sushi garni de tranches de saumon frais et d'œufs de saumon.", "Sushireis mit frischen Lachsscheiben und Lachskaviar.", "寿司饭铺满新鲜三文鱼片和鱼籽。"),
    ["fish"], ["gluten_free"]),
  food("chirashi", 35, t("Chirashi de atún", "Tuna chirashi", "Chirashi au thon", "Thunfisch-Chirashi", "金枪鱼散寿司"),
    t("Arroz de sushi con láminas de atún rojo, aguacate y cebollino.", "Sushi rice with slices of bluefin tuna, avocado and chives.", "Riz à sushi au thon rouge, avocat et ciboulette.", "Sushireis mit rotem Thunfisch, Avocado und Schnittlauch.", "寿司饭配蓝鳍金枪鱼片、牛油果和细香葱。"),
    ["fish"], ["gluten_free"]),
  food("chirashi", 36, t("Chirashi de anguila", "Eel chirashi", "Chirashi à l'anguille", "Aal-Chirashi", "鳗鱼散寿司"),
    t("Arroz de sushi con anguila asada, salsa kabayaki y sésamo.", "Sushi rice with grilled eel, kabayaki sauce and sesame.", "Riz à sushi à l'anguille grillée, sauce kabayaki et sésame.", "Sushireis mit gegrilltem Aal, Kabayaki-Sauce und Sesam.", "寿司饭配烤鳗鱼、蒲烧酱和芝麻。"),
    ["fish", "soy", "gluten", "sesame"]),

  // --- Tartar (39–44) ---
  food("tartar", 39, t("Tartar de salmón", "Salmon tartare", "Tartare de saumon", "Lachstatar", "三文鱼鞑靼"),
    t("Salmón picado a cuchillo con aguacate, cebolleta y aliño de soja.", "Hand-cut salmon with avocado, spring onion and soy dressing.", "Saumon coupé au couteau, avocat, ciboule et sauce soja.", "Handgeschnittener Lachs mit Avocado, Frühlingszwiebel und Soja-Dressing.", "手切三文鱼配牛油果、葱花和酱油汁。"),
    ["fish", "soy", "gluten", "sesame"]),
  food("tartar", 40, t("Tartar de atún", "Tuna tartare", "Tartare de thon", "Thunfischtatar", "金枪鱼鞑靼"),
    t("Atún rojo picado con aguacate, sésamo y un toque de jengibre.", "Diced bluefin tuna with avocado, sesame and a hint of ginger.", "Thon rouge en dés, avocat, sésame et une touche de gingembre.", "Gewürfelter roter Thunfisch mit Avocado, Sesam und etwas Ingwer.", "蓝鳍金枪鱼丁配牛油果、芝麻和少许姜。"),
    ["fish", "soy", "gluten", "sesame"]),
  food("tartar", 41, t("Tartar de salmón picante", "Spicy salmon tartare", "Tartare de saumon épicé", "Scharfes Lachstatar", "香辣三文鱼鞑靼"),
    t("Salmón picado con mayonesa picante, cebollino y tempura crujiente.", "Diced salmon with spicy mayo, chives and crunchy tempura flakes.", "Saumon en dés, mayonnaise épicée, ciboulette et éclats de tempura.", "Gewürfelter Lachs mit scharfer Mayo, Schnittlauch und Tempura-Crunch.", "三文鱼丁拌香辣蛋黄酱、细香葱和酥脆天妇罗碎。"),
    ["fish", "eggs", "gluten"], ["spicy_1"]),
  food("tartar", 42, t("Tartar de atún picante", "Spicy tuna tartare", "Tartare de thon épicé", "Scharfes Thunfischtatar", "香辣金枪鱼鞑靼"),
    t("Atún con salsa sriracha, aguacate y sésamo negro.", "Tuna with sriracha sauce, avocado and black sesame.", "Thon à la sauce sriracha, avocat et sésame noir.", "Thunfisch mit Sriracha-Sauce, Avocado und schwarzem Sesam.", "金枪鱼配是拉差辣椒酱、牛油果和黑芝麻。"),
    ["fish", "eggs", "sesame"], ["spicy_2"]),
  food("tartar", 43, t("Tartar de salmón y mango", "Salmon and mango tartare", "Tartare de saumon à la mangue", "Lachs-Mango-Tatar", "三文鱼芒果鞑靼"),
    t("Salmón y mango en dados con salsa ponzu y cebolleta.", "Diced salmon and mango with ponzu sauce and spring onion.", "Dés de saumon et de mangue, sauce ponzu et ciboule.", "Lachs- und Mangowürfel mit Ponzu-Sauce und Frühlingszwiebel.", "三文鱼丁和芒果丁配柚子醋和葱花。"),
    ["fish", "soy", "gluten"]),

  // --- Temaki (50–59) ---
  food("temaki", 50, t("Temaki de salmón", "Salmon temaki", "Temaki au saumon", "Lachs-Temaki", "三文鱼手卷"),
    t("Cono de alga nori relleno de arroz, salmón y aguacate.", "Nori cone filled with rice, salmon and avocado.", "Cornet d'algue nori garni de riz, saumon et avocat.", "Nori-Tüte gefüllt mit Reis, Lachs und Avocado.", "海苔卷成圆锥，内裹米饭、三文鱼和牛油果。"),
    ["fish", "sesame"], [], { unitsLabel: "1 ud" }),
  food("temaki", 51, t("Temaki de atún", "Tuna temaki", "Temaki au thon", "Thunfisch-Temaki", "金枪鱼手卷"),
    t("Cono de alga nori con arroz, atún rojo y pepino.", "Nori cone with rice, bluefin tuna and cucumber.", "Cornet de nori au riz, thon rouge et concombre.", "Nori-Tüte mit Reis, rotem Thunfisch und Gurke.", "海苔手卷，内有米饭、蓝鳍金枪鱼和黄瓜。"),
    ["fish", "sesame"], [], { unitsLabel: "1 ud" }),
  food("temaki", 52, t("Temaki california", "California temaki", "Temaki california", "California-Temaki", "加州手卷"),
    t("Cono de nori con surimi, aguacate, pepino y mayonesa japonesa.", "Nori cone with crab stick, avocado, cucumber and Japanese mayo.", "Cornet de nori au surimi, avocat, concombre et mayonnaise japonaise.", "Nori-Tüte mit Surimi, Avocado, Gurke und japanischer Mayo.", "海苔手卷，内有蟹柳、牛油果、黄瓜和日式蛋黄酱。"),
    ["fish", "gluten", "eggs", "sesame"], [], { unitsLabel: "1 ud" }),
  food("temaki", 53, t("Temaki de langostino tempura", "Prawn tempura temaki", "Temaki crevette tempura", "Garnelen-Tempura-Temaki", "天妇罗虾手卷"),
    t("Cono de nori con langostino en tempura, aguacate y salsa teriyaki.", "Nori cone with tempura prawn, avocado and teriyaki sauce.", "Cornet de nori à la crevette tempura, avocat et sauce teriyaki.", "Nori-Tüte mit Tempura-Garnele, Avocado und Teriyaki-Sauce.", "海苔手卷，内有天妇罗大虾、牛油果和照烧酱。"),
    ["crustaceans", "gluten", "eggs", "soy"], [], { unitsLabel: "1 ud" }),
  food("temaki", 54, t("Temaki de salmón picante", "Spicy salmon temaki", "Temaki saumon épicé", "Scharfes Lachs-Temaki", "香辣三文鱼手卷"),
    t("Cono de nori con salmón en salsa picante y cebollino.", "Nori cone with salmon in spicy sauce and chives.", "Cornet de nori au saumon en sauce épicée et ciboulette.", "Nori-Tüte mit Lachs in scharfer Sauce und Schnittlauch.", "海苔手卷，内有香辣酱拌三文鱼和细香葱。"),
    ["fish", "eggs"], ["spicy_1"], { unitsLabel: "1 ud" }),

  // --- Carpaccio y Tataki (61–70, 74–82) ---
  food("carpaccio_tataki", 61, t("Carpaccio de salmón", "Salmon carpaccio", "Carpaccio de saumon", "Lachs-Carpaccio", "三文鱼薄切"),
    t("Finas láminas de salmón con salsa ponzu, aceite de oliva y cebollino.", "Thin salmon slices with ponzu sauce, olive oil and chives.", "Fines tranches de saumon, sauce ponzu, huile d'olive et ciboulette.", "Hauchdünner Lachs mit Ponzu-Sauce, Olivenöl und Schnittlauch.", "三文鱼薄片淋柚子醋和橄榄油，撒上细香葱。"),
    ["fish", "soy", "gluten"]),
  food("carpaccio_tataki", 62, t("Carpaccio de atún", "Tuna carpaccio", "Carpaccio de thon", "Thunfisch-Carpaccio", "金枪鱼薄切"),
    t("Atún rojo laminado con vinagreta de soja y jengibre.", "Sliced bluefin tuna with soy and ginger vinaigrette.", "Thon rouge en lamelles, vinaigrette soja-gingembre.", "Aufgeschnittener roter Thunfisch mit Soja-Ingwer-Vinaigrette.", "蓝鳍金枪鱼薄片，淋酱油生姜油醋汁。"),
    ["fish", "soy", "gluten"]),
  food("carpaccio_tataki", 63, t("Carpaccio de pez mantequilla", "Butterfish carpaccio", "Carpaccio de poisson beurre", "Butterfisch-Carpaccio", "牛油鱼薄切"),
    t("Pez mantequilla en láminas con trufa, lima y escamas de sal.", "Sliced butterfish with truffle, lime and salt flakes.", "Poisson beurre en lamelles, truffe, citron vert et fleur de sel.", "Butterfisch in Scheiben mit Trüffel, Limette und Salzflocken.", "牛油鱼薄片配松露、青柠和海盐片。"),
    ["fish"], ["gluten_free"]),
  food("carpaccio_tataki", 64, t("Tataki de salmón", "Salmon tataki", "Tataki de saumon", "Lachs-Tataki", "炙烤三文鱼"),
    t("Salmón marcado a la llama con costra de sésamo y salsa ponzu.", "Seared salmon with a sesame crust and ponzu sauce.", "Saumon snacké en croûte de sésame, sauce ponzu.", "Kurz angebratener Lachs in Sesamkruste mit Ponzu-Sauce.", "三文鱼表面火炙，裹芝麻外层，配柚子醋。"),
    ["fish", "sesame", "soy", "gluten"]),
  food("carpaccio_tataki", 65, t("Tataki de atún", "Tuna tataki", "Tataki de thon", "Thunfisch-Tataki", "炙烤金枪鱼"),
    t("Atún rojo sellado con sésamo, reducción de soja y cebolla frita.", "Seared bluefin tuna with sesame, soy reduction and fried onion.", "Thon rouge saisi au sésame, réduction de soja et oignon frit.", "Angebratener roter Thunfisch mit Sesam, Soja-Reduktion und Röstzwiebeln.", "蓝鳍金枪鱼表面煎封，配芝麻、浓缩酱油汁和炸洋葱。"),
    ["fish", "sesame", "soy", "gluten"], ["recommended"]),
  food("carpaccio_tataki", 74, t("Carpaccio de pulpo", "Octopus carpaccio", "Carpaccio de poulpe", "Oktopus-Carpaccio", "章鱼薄切"),
    t("Pulpo cocido en láminas finas con pimentón, aceite y lima.", "Thinly sliced cooked octopus with paprika, olive oil and lime.", "Poulpe cuit en fines tranches, paprika, huile d'olive et citron vert.", "Hauchdünner gekochter Oktopus mit Paprika, Olivenöl und Limette.", "熟章鱼切成薄片，配红椒粉、橄榄油和青柠。"),
    ["molluscs"], ["gluten_free"]),
  food("carpaccio_tataki", 75, t("Tataki de ternera", "Beef tataki", "Tataki de bœuf", "Rindfleisch-Tataki", "炙烤牛肉"),
    t("Lomo de ternera sellado con salsa de soja, ajo y cebollino.", "Seared beef sirloin with soy sauce, garlic and chives.", "Faux-filet de bœuf saisi, sauce soja, ail et ciboulette.", "Angebratenes Rinderfilet mit Sojasauce, Knoblauch und Schnittlauch.", "牛里脊表面煎封，配酱油、蒜和细香葱。"),
    ["soy", "gluten", "sesame"]),

  // --- Onigiri (71–73) ---
  food("onigiri", 71, t("Onigiri de salmón", "Salmon onigiri", "Onigiri au saumon", "Lachs-Onigiri", "三文鱼饭团"),
    t("Triángulo de arroz relleno de salmón y envuelto en alga nori.", "Rice triangle filled with salmon and wrapped in nori.", "Triangle de riz farci au saumon et enveloppé de nori.", "Reisdreieck mit Lachsfüllung in Nori-Alge.", "三角饭团包三文鱼馅，外裹海苔。"),
    ["fish", "sesame"], [], { unitsLabel: "1 ud" }),
  food("onigiri", 72, t("Onigiri de atún con mayonesa", "Tuna mayo onigiri", "Onigiri thon-mayonnaise", "Thunfisch-Mayo-Onigiri", "金枪鱼蛋黄酱饭团"),
    t("Triángulo de arroz relleno de atún con mayonesa japonesa.", "Rice triangle filled with tuna and Japanese mayonnaise.", "Triangle de riz farci au thon et à la mayonnaise japonaise.", "Reisdreieck mit Thunfisch und japanischer Mayonnaise.", "三角饭团包金枪鱼和日式蛋黄酱。"),
    ["fish", "eggs"], [], { unitsLabel: "1 ud" }),
  food("onigiri", 73, t("Onigiri de alga kombu", "Kombu onigiri", "Onigiri au kombu", "Kombu-Onigiri", "昆布饭团"),
    t("Triángulo de arroz con alga kombu guisada en soja y mirin.", "Rice triangle with kombu seaweed simmered in soy and mirin.", "Triangle de riz au kombu mijoté au soja et mirin.", "Reisdreieck mit in Soja und Mirin geschmorter Kombu-Alge.", "三角饭团包酱油味醂煮昆布。"),
    ["soy", "gluten"], ["vegan", "vegetarian"], { unitsLabel: "1 ud" }),

  // --- Uramaki (91–118) ---
  food("uramaki", 91, t("Ura sake", "Ura sake", "Ura sake", "Ura Sake", "三文鱼里卷"),
    t("Uramaki de salmón y aguacate rebozado en sésamo.", "Inside-out roll with salmon and avocado coated in sesame.", "Maki inversé au saumon et avocat enrobé de sésame.", "Inside-Out-Rolle mit Lachs und Avocado in Sesam.", "三文鱼牛油果里卷，外裹芝麻。"),
    ["fish", "sesame"], ["recommended", "gluten_free"], { unitsLabel: "8 uds" }),
  food("uramaki", 92, t("Ura maguro", "Ura maguro", "Ura maguro", "Ura Maguro", "金枪鱼里卷"),
    t("Uramaki de atún rojo y aguacate con sésamo tostado.", "Inside-out roll with bluefin tuna, avocado and toasted sesame.", "Maki inversé au thon rouge, avocat et sésame grillé.", "Inside-Out-Rolle mit rotem Thunfisch, Avocado und Röstsesam.", "蓝鳍金枪鱼牛油果里卷，撒上烤芝麻。"),
    ["fish", "sesame"], ["gluten_free"], { unitsLabel: "8 uds" }),
  food("uramaki", 93, t("California roll", "California roll", "California roll", "California Roll", "加州卷"),
    t("Uramaki de surimi, pepino, aguacate y mayonesa cubierto de huevas de pez volador.", "Inside-out roll with crab stick, cucumber, avocado and mayo topped with flying-fish roe.", "Maki inversé surimi, concombre, avocat et mayonnaise, nappé d'œufs de poisson volant.", "Inside-Out-Rolle mit Surimi, Gurke, Avocado und Mayo, belegt mit Fliegenfischrogen.", "蟹柳、黄瓜、牛油果和蛋黄酱里卷，铺满飞鱼籽。"),
    ["fish", "gluten", "eggs", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 94, t("Ura ebi tempura", "Ebi tempura roll", "Ura ebi tempura", "Ura Ebi Tempura", "天妇罗虾里卷"),
    t("Uramaki de langostino en tempura y aguacate con salsa teriyaki.", "Inside-out roll with tempura prawn and avocado, drizzled with teriyaki.", "Maki inversé à la crevette tempura et avocat, sauce teriyaki.", "Inside-Out-Rolle mit Tempura-Garnele und Avocado, mit Teriyaki-Sauce.", "天妇罗大虾牛油果里卷，淋照烧酱。"),
    ["crustaceans", "gluten", "eggs", "soy", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 95, t("Ura sake cheese", "Salmon cream cheese roll", "Ura saumon fromage frais", "Ura Lachs-Frischkäse", "三文鱼芝士里卷"),
    t("Uramaki de salmón y queso crema con sésamo.", "Inside-out roll with salmon and cream cheese, coated in sesame.", "Maki inversé au saumon et fromage frais, enrobé de sésame.", "Inside-Out-Rolle mit Lachs und Frischkäse in Sesam.", "三文鱼奶油奶酪里卷，外裹芝麻。"),
    ["fish", "milk", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 96, t("Ura spicy tuna", "Spicy tuna roll", "Ura thon épicé", "Ura Spicy Tuna", "香辣金枪鱼里卷"),
    t("Uramaki de atún con mayonesa picante y cebollino.", "Inside-out roll with tuna, spicy mayo and chives.", "Maki inversé au thon, mayonnaise épicée et ciboulette.", "Inside-Out-Rolle mit Thunfisch, scharfer Mayo und Schnittlauch.", "金枪鱼里卷，配香辣蛋黄酱和细香葱。"),
    ["fish", "eggs", "sesame"], ["spicy_2"], { unitsLabel: "8 uds" }),
  food("uramaki", 97, t("Ura sake flambeado", "Flamed salmon roll", "Ura saumon flambé", "Ura mit flambiertem Lachs", "炙烧三文鱼里卷"),
    t("Uramaki cubierto de salmón flambeado con salsa teriyaki y mayonesa.", "Inside-out roll topped with torched salmon, teriyaki sauce and mayo.", "Maki inversé nappé de saumon flambé, sauce teriyaki et mayonnaise.", "Inside-Out-Rolle mit flambiertem Lachs, Teriyaki-Sauce und Mayo.", "里卷铺上炙烧三文鱼，淋照烧酱和蛋黄酱。"),
    ["fish", "soy", "gluten", "eggs", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 98, t("Ura vegetal", "Veggie roll", "Ura végétarien", "Ura Gemüse", "蔬菜里卷"),
    t("Uramaki de pepino, aguacate y zanahoria con sésamo.", "Inside-out roll with cucumber, avocado and carrot in sesame.", "Maki inversé concombre, avocat et carotte au sésame.", "Inside-Out-Rolle mit Gurke, Avocado und Karotte in Sesam.", "黄瓜、牛油果和胡萝卜里卷，外裹芝麻。"),
    ["sesame"], ["vegan", "vegetarian", "gluten_free"], { unitsLabel: "8 uds" }),
  food("uramaki", 99, t("Ura dragón", "Dragon roll", "Dragon roll", "Dragon Roll", "龙卷寿司"),
    t("Langostino en tempura cubierto de anguila y aguacate con salsa unagi.", "Tempura prawn roll topped with eel and avocado, finished with unagi sauce.", "Crevette tempura recouverte d'anguille et d'avocat, sauce unagi.", "Tempura-Garnele belegt mit Aal und Avocado, mit Unagi-Sauce.", "天妇罗虾卷铺上鳗鱼和牛油果，淋鳗鱼酱。"),
    ["crustaceans", "gluten", "eggs", "fish", "soy", "sesame"], ["recommended"], { unitsLabel: "8 uds" }),
  food("uramaki", 100, t("Ura sake mango", "Salmon mango roll", "Ura saumon mangue", "Ura Lachs-Mango", "三文鱼芒果里卷"),
    t("Uramaki de salmón y aguacate cubierto de mango y salsa de maracuyá.", "Salmon and avocado roll topped with mango and passion-fruit sauce.", "Maki inversé saumon-avocat nappé de mangue et sauce passion.", "Lachs-Avocado-Rolle mit Mango und Maracujasauce.", "三文鱼牛油果里卷，铺上芒果，淋百香果酱。"),
    ["fish", "sesame"], ["new", "gluten_free"], { unitsLabel: "8 uds" }),
  food("uramaki", 101, t("Ura pollo crujiente", "Crispy chicken roll", "Ura poulet croustillant", "Ura Knusperhähnchen", "脆皮鸡里卷"),
    t("Uramaki de pollo empanado, lechuga y mayonesa japonesa.", "Inside-out roll with breaded chicken, lettuce and Japanese mayo.", "Maki inversé au poulet pané, laitue et mayonnaise japonaise.", "Inside-Out-Rolle mit paniertem Hähnchen, Salat und japanischer Mayo.", "炸鸡排、生菜和日式蛋黄酱里卷。"),
    ["gluten", "eggs", "sesame", "soy"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 102, t("Ura unagi", "Eel roll", "Ura anguille", "Ura Aal", "鳗鱼里卷"),
    t("Uramaki de anguila asada y pepino con salsa kabayaki.", "Inside-out roll with grilled eel and cucumber, kabayaki sauce.", "Maki inversé à l'anguille grillée et concombre, sauce kabayaki.", "Inside-Out-Rolle mit gegrilltem Aal und Gurke, Kabayaki-Sauce.", "烤鳗鱼黄瓜里卷，淋蒲烧酱。"),
    ["fish", "soy", "gluten", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 103, t("Ura crunchy", "Crunchy roll", "Ura croustillant", "Ura Crunchy", "香脆里卷"),
    t("Uramaki de salmón y aguacate cubierto de cebolla crujiente.", "Salmon and avocado roll topped with crispy fried onion.", "Maki inversé saumon-avocat recouvert d'oignon croustillant.", "Lachs-Avocado-Rolle mit knusprigen Röstzwiebeln.", "三文鱼牛油果里卷，铺满脆炸洋葱。"),
    ["fish", "gluten", "sesame"], [], { unitsLabel: "8 uds" }),

  // --- Maki (130–144) ---
  food("maki", 130, t("Maki de salmón", "Salmon maki", "Maki au saumon", "Lachs-Maki", "三文鱼细卷"),
    t("Rollito fino de alga nori con salmón fresco.", "Thin nori roll filled with fresh salmon.", "Petit rouleau de nori au saumon frais.", "Dünne Nori-Rolle mit frischem Lachs.", "海苔细卷，内包新鲜三文鱼。"),
    ["fish"], ["gluten_free"], { unitsLabel: "6 uds" }),
  food("maki", 131, t("Maki de atún", "Tuna maki", "Maki au thon", "Thunfisch-Maki", "金枪鱼细卷"),
    t("Rollito fino de alga nori con atún rojo.", "Thin nori roll filled with bluefin tuna.", "Petit rouleau de nori au thon rouge.", "Dünne Nori-Rolle mit rotem Thunfisch.", "海苔细卷，内包蓝鳍金枪鱼。"),
    ["fish"], ["gluten_free"], { unitsLabel: "6 uds" }),
  food("maki", 132, t("Maki de pepino", "Cucumber maki", "Maki au concombre", "Gurken-Maki", "黄瓜细卷"),
    t("Rollito fino de nori con pepino crujiente.", "Thin nori roll with crunchy cucumber.", "Petit rouleau de nori au concombre croquant.", "Dünne Nori-Rolle mit knackiger Gurke.", "海苔细卷，内包爽脆黄瓜。"),
    [], ["vegan", "vegetarian", "gluten_free"], { unitsLabel: "6 uds" }),
  food("maki", 133, t("Maki de aguacate", "Avocado maki", "Maki à l'avocat", "Avocado-Maki", "牛油果细卷"),
    t("Rollito fino de nori con aguacate maduro.", "Thin nori roll with ripe avocado.", "Petit rouleau de nori à l'avocat mûr.", "Dünne Nori-Rolle mit reifer Avocado.", "海苔细卷，内包成熟牛油果。"),
    [], ["vegan", "vegetarian", "gluten_free"], { unitsLabel: "6 uds" }),
  food("maki", 134, t("Maki de surimi", "Crab stick maki", "Maki au surimi", "Surimi-Maki", "蟹柳细卷"),
    t("Rollito fino de nori con barrita de surimi.", "Thin nori roll with a crab stick.", "Petit rouleau de nori au surimi.", "Dünne Nori-Rolle mit Surimi.", "海苔细卷，内包蟹柳。"),
    ["fish", "gluten", "eggs"], [], { unitsLabel: "6 uds" }),
  food("maki", 135, t("Maki de salmón y queso", "Salmon and cheese maki", "Maki saumon-fromage", "Lachs-Käse-Maki", "三文鱼芝士卷"),
    t("Rollito de nori con salmón y queso crema.", "Nori roll with salmon and cream cheese.", "Rouleau de nori au saumon et fromage frais.", "Nori-Rolle mit Lachs und Frischkäse.", "海苔卷，内包三文鱼和奶油奶酪。"),
    ["fish", "milk"], ["gluten_free"], { unitsLabel: "6 uds" }),

  // --- Gunkan (150–163) ---
  food("gunkan", 150, t("Gunkan de salmón", "Salmon gunkan", "Gunkan au saumon", "Lachs-Gunkan", "三文鱼军舰"),
    t("Bocado de arroz rodeado de nori y coronado con salmón picado.", "Rice morsel wrapped in nori and topped with chopped salmon.", "Bouchée de riz entourée de nori et garnie de saumon haché.", "Reishappen im Nori-Mantel mit gehacktem Lachs.", "海苔围成小船，盛满米饭和三文鱼碎。"),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("gunkan", 151, t("Gunkan de salmón picante", "Spicy salmon gunkan", "Gunkan saumon épicé", "Scharfes Lachs-Gunkan", "香辣三文鱼军舰"),
    t("Gunkan de salmón con mayonesa picante y cebollino.", "Salmon gunkan with spicy mayo and chives.", "Gunkan au saumon, mayonnaise épicée et ciboulette.", "Lachs-Gunkan mit scharfer Mayo und Schnittlauch.", "三文鱼军舰，配香辣蛋黄酱和细香葱。"),
    ["fish", "eggs"], ["spicy_1"], { unitsLabel: "2 uds" }),
  food("gunkan", 152, t("Gunkan de atún picante", "Spicy tuna gunkan", "Gunkan thon épicé", "Scharfes Thunfisch-Gunkan", "香辣金枪鱼军舰"),
    t("Gunkan de atún picado con salsa picante y sésamo.", "Chopped tuna gunkan with spicy sauce and sesame.", "Gunkan de thon haché, sauce épicée et sésame.", "Gunkan mit gehacktem Thunfisch, scharfer Sauce und Sesam.", "金枪鱼碎军舰，配香辣酱和芝麻。"),
    ["fish", "eggs", "sesame"], ["spicy_1"], { unitsLabel: "2 uds" }),
  food("gunkan", 153, t("Gunkan de huevas de salmón", "Salmon roe gunkan", "Gunkan aux œufs de saumon", "Lachskaviar-Gunkan", "三文鱼籽军舰"),
    t("Gunkan coronado con ikura marinada en soja.", "Gunkan topped with soy-marinated salmon roe (ikura).", "Gunkan garni d'ikura marinée au soja.", "Gunkan mit in Soja marinierten Lachseiern (Ikura).", "军舰寿司铺满酱油腌渍三文鱼籽。"),
    ["fish", "soy", "gluten"], [], { unitsLabel: "2 uds" }),
  food("gunkan", 154, t("Gunkan de pez mantequilla flambeado", "Flamed butterfish gunkan", "Gunkan poisson beurre flambé", "Gunkan mit flambiertem Butterfisch", "炙烧牛油鱼军舰"),
    t("Pez mantequilla flambeado con salsa teriyaki y mayonesa.", "Torched butterfish with teriyaki sauce and mayo.", "Poisson beurre flambé, sauce teriyaki et mayonnaise.", "Flambierter Butterfisch mit Teriyaki-Sauce und Mayo.", "炙烧牛油鱼，淋照烧酱和蛋黄酱。"),
    ["fish", "soy", "gluten", "eggs"], [], { unitsLabel: "2 uds" }),
  food("gunkan", 155, t("Gunkan de vieira", "Scallop gunkan", "Gunkan à la Saint-Jacques", "Jakobsmuschel-Gunkan", "扇贝军舰"),
    t("Gunkan de vieira picada con mayonesa de yuzu y tobiko.", "Gunkan of chopped scallop with yuzu mayo and tobiko.", "Gunkan de Saint-Jacques hachée, mayonnaise au yuzu et tobiko.", "Gunkan mit gehackter Jakobsmuschel, Yuzu-Mayo und Tobiko.", "扇贝碎军舰，配柚子蛋黄酱和飞鱼籽。"),
    ["molluscs", "eggs", "fish"], ["new"], { unitsLabel: "2 uds" }),

  // --- Especiales (171–192) ---
  food("especiales", 171, t("Barco mixto 12 piezas", "Mixed sushi boat (12 pcs)", "Bateau mixte 12 pièces", "Gemischtes Sushi-Boot (12 Stück)", "综合寿司船 12 件"),
    t("Selección del chef de nigiris, uramakis y makis variados.", "Chef's selection of assorted nigiri, uramaki and maki.", "Sélection du chef de nigiris, uramakis et makis variés.", "Auswahl des Küchenchefs aus Nigiri, Uramaki und Maki.", "主厨精选握寿司、里卷和细卷。"),
    ["fish", "crustaceans", "gluten", "eggs", "sesame", "milk"], [], { unitsLabel: "12 uds", ...MIXED }),
  food("especiales", 172, t("Combinado de nigiris", "Assorted nigiri", "Assortiment de nigiris", "Nigiri-Auswahl", "握寿司拼盘"),
    t("Ocho nigiris variados de salmón, atún, pez mantequilla y langostino.", "Eight assorted nigiri of salmon, tuna, butterfish and prawn.", "Huit nigiris variés : saumon, thon, poisson beurre et crevette.", "Acht gemischte Nigiri mit Lachs, Thunfisch, Butterfisch und Garnele.", "八件握寿司，含三文鱼、金枪鱼、牛油鱼和虾。"),
    ["fish", "crustaceans"], ["gluten_free"], { unitsLabel: "8 uds", ...MIXED }),
  food("especiales", 173, t("Combinado de makis", "Assorted maki", "Assortiment de makis", "Maki-Auswahl", "细卷拼盘"),
    t("Doce makis variados de salmón, atún, surimi y pepino.", "Twelve assorted maki of salmon, tuna, crab stick and cucumber.", "Douze makis variés : saumon, thon, surimi et concombre.", "Zwölf gemischte Maki mit Lachs, Thunfisch, Surimi und Gurke.", "十二件细卷，含三文鱼、金枪鱼、蟹柳和黄瓜。"),
    ["fish", "gluten", "eggs"], [], { unitsLabel: "12 uds", ...MIXED }),
  food("especiales", 174, t("Sashimi variado", "Assorted sashimi", "Assortiment de sashimis", "Sashimi-Auswahl", "刺身拼盘"),
    t("Láminas de salmón, atún y pez mantequilla cortadas al momento.", "Freshly cut slices of salmon, tuna and butterfish.", "Tranches de saumon, thon et poisson beurre coupées minute.", "Frisch geschnittene Scheiben von Lachs, Thunfisch und Butterfisch.", "现切三文鱼、金枪鱼和牛油鱼刺身。"),
    ["fish"], ["gluten_free"], { unitsLabel: "12 uds", ...MIXED }),
  food("especiales", 175, t("Ostra con ponzu", "Oyster with ponzu", "Huître au ponzu", "Auster mit Ponzu", "柚子醋生蚝"),
    t("Ostra fresca con salsa ponzu, cebolleta y un toque de lima.", "Fresh oyster with ponzu sauce, spring onion and a touch of lime.", "Huître fraîche, sauce ponzu, ciboule et une touche de citron vert.", "Frische Auster mit Ponzu-Sauce, Frühlingszwiebel und etwas Limette.", "新鲜生蚝配柚子醋、葱花和少许青柠。"),
    ["molluscs", "soy", "gluten", "fish"], [], { unitsLabel: "1 ud" }),
  food("especiales", 176, t("Sashimi de salmón", "Salmon sashimi", "Sashimi de saumon", "Lachs-Sashimi", "三文鱼刺身"),
    t("Cinco láminas de salmón noruego cortadas al momento.", "Five slices of Norwegian salmon, freshly cut.", "Cinq tranches de saumon norvégien coupées minute.", "Fünf frisch geschnittene Scheiben norwegischer Lachs.", "现切挪威三文鱼五片。"),
    ["fish"], ["gluten_free"], { unitsLabel: "5 uds" }),
  food("especiales", 177, t("Sashimi de atún", "Tuna sashimi", "Sashimi de thon", "Thunfisch-Sashimi", "金枪鱼刺身"),
    t("Cinco láminas de atún rojo cortadas al momento.", "Five slices of bluefin tuna, freshly cut.", "Cinq tranches de thon rouge coupées minute.", "Fünf frisch geschnittene Scheiben roter Thunfisch.", "现切蓝鳍金枪鱼五片。"),
    ["fish"], ["gluten_free"], { unitsLabel: "5 uds" }),
  food("especiales", 178, t("Roll de salmón trufado", "Truffled salmon roll", "Roll au saumon truffé", "Trüffel-Lachs-Rolle", "松露三文鱼卷"),
    t("Uramaki de langostino y queso crema cubierto de salmón flambeado con mayonesa de trufa.", "Prawn and cream cheese roll topped with torched salmon and truffle mayo.", "Roll crevette-fromage frais recouvert de saumon flambé et mayonnaise à la truffe.", "Rolle mit Garnele und Frischkäse, belegt mit flambiertem Lachs und Trüffel-Mayo.", "鲜虾奶油奶酪里卷，铺上炙烧三文鱼和松露蛋黄酱。"),
    ["fish", "crustaceans", "milk", "eggs", "sesame"], ["new"], { unitsLabel: "8 uds" }),
  food("especiales", 179, t("Vieira flambeada", "Flamed scallop", "Saint-Jacques flambée", "Flambierte Jakobsmuschel", "炙烧扇贝"),
    t("Vieira en su concha flambeada con mantequilla y salsa de soja.", "Scallop in its shell, torched with butter and soy sauce.", "Saint-Jacques dans sa coquille flambée au beurre et à la sauce soja.", "Jakobsmuschel in der Schale, flambiert mit Butter und Sojasauce.", "带壳扇贝，以黄油和酱油炙烧。"),
    ["molluscs", "milk", "soy", "gluten"], [], { unitsLabel: "1 ud" }),
  food("especiales", 180, t("Usuzukuri de lubina", "Sea bass usuzukuri", "Usuzukuri de bar", "Wolfsbarsch-Usuzukuri", "鲈鱼薄造"),
    t("Lubina en láminas finísimas con ponzu y aceite de sésamo.", "Paper-thin sea bass slices with ponzu and sesame oil.", "Bar en tranches très fines, ponzu et huile de sésame.", "Hauchdünner Wolfsbarsch mit Ponzu und Sesamöl.", "极薄鲈鱼片，配柚子醋和芝麻油。"),
    ["fish", "soy", "gluten", "sesame"]),
  food("especiales", 181, t("Bombón de salmón", "Salmon bonbon", "Bonbon de saumon", "Lachs-Praline", "三文鱼芝士球"),
    t("Salmón relleno de queso crema y surimi, gratinado con salsa teriyaki.", "Salmon wrapped around cream cheese and crab stick, glazed with teriyaki.", "Saumon farci de fromage frais et surimi, gratiné à la sauce teriyaki.", "Lachs gefüllt mit Frischkäse und Surimi, mit Teriyaki gratiniert.", "三文鱼包裹奶油奶酪和蟹柳，淋照烧酱焗烤。"),
    ["fish", "milk", "gluten", "eggs", "soy"], [], { unitsLabel: "2 uds" }),

  // --- Nigiri (193–215) ---
  food("nigiri", 193, t("Nigiri de salmón", "Salmon nigiri", "Nigiri au saumon", "Lachs-Nigiri", "三文鱼握寿司"),
    t("Bola de arroz de sushi con lámina de salmón fresco.", "Hand-pressed sushi rice topped with fresh salmon.", "Riz à sushi façonné à la main surmonté de saumon frais.", "Handgeformter Sushireis mit frischem Lachs.", "手握寿司饭，铺上新鲜三文鱼。"),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 194, t("Nigiri de atún", "Tuna nigiri", "Nigiri au thon", "Thunfisch-Nigiri", "金枪鱼握寿司"),
    t("Arroz de sushi con lámina de atún rojo.", "Sushi rice topped with bluefin tuna.", "Riz à sushi surmonté de thon rouge.", "Sushireis mit rotem Thunfisch.", "寿司饭铺上蓝鳍金枪鱼。"),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 195, t("Nigiri de pez mantequilla", "Butterfish nigiri", "Nigiri au poisson beurre", "Butterfisch-Nigiri", "牛油鱼握寿司"),
    t("Arroz de sushi con pez mantequilla y escamas de sal.", "Sushi rice topped with butterfish and salt flakes.", "Riz à sushi au poisson beurre et fleur de sel.", "Sushireis mit Butterfisch und Salzflocken.", "寿司饭铺上牛油鱼，撒海盐片。"),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 196, t("Nigiri de langostino", "Prawn nigiri", "Nigiri à la crevette", "Garnelen-Nigiri", "鲜虾握寿司"),
    t("Arroz de sushi con langostino cocido abierto en mariposa.", "Sushi rice topped with a butterflied cooked prawn.", "Riz à sushi surmonté d'une crevette cuite ouverte en papillon.", "Sushireis mit aufgeschnittener gekochter Garnele.", "寿司饭铺上开背熟虾。"),
    ["crustaceans"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 197, t("Nigiri de anguila", "Eel nigiri", "Nigiri à l'anguille", "Aal-Nigiri", "鳗鱼握寿司"),
    t("Anguila asada sobre arroz con salsa kabayaki y sésamo.", "Grilled eel on rice with kabayaki sauce and sesame.", "Anguille grillée sur riz, sauce kabayaki et sésame.", "Gegrillter Aal auf Reis mit Kabayaki-Sauce und Sesam.", "烤鳗鱼铺于饭上，配蒲烧酱和芝麻。"),
    ["fish", "soy", "gluten", "sesame"], [], { unitsLabel: "2 uds" }),
  food("nigiri", 198, t("Nigiri de tamago", "Tamago nigiri", "Nigiri tamago", "Tamago-Nigiri", "玉子握寿司"),
    t("Tortilla japonesa dulce sobre arroz atada con alga nori.", "Sweet Japanese omelette on rice, tied with a nori strip.", "Omelette japonaise sucrée sur riz, nouée d'une bande de nori.", "Süßes japanisches Omelett auf Reis mit Nori-Streifen.", "日式甜玉子烧铺于饭上，以海苔带系住。"),
    ["eggs", "soy", "gluten"], ["vegetarian"], { unitsLabel: "2 uds" }),
  food("nigiri", 199, t("Nigiri de salmón flambeado", "Flamed salmon nigiri", "Nigiri saumon flambé", "Nigiri mit flambiertem Lachs", "炙烧三文鱼握寿司"),
    t("Salmón flambeado con salsa teriyaki y mayonesa sobre arroz.", "Torched salmon with teriyaki sauce and mayo on rice.", "Saumon flambé, sauce teriyaki et mayonnaise sur riz.", "Flambierter Lachs mit Teriyaki-Sauce und Mayo auf Reis.", "炙烧三文鱼配照烧酱和蛋黄酱，铺于饭上。"),
    ["fish", "soy", "gluten", "eggs"], [], { unitsLabel: "2 uds" }),
  food("nigiri", 200, t("Nigiri de pulpo", "Octopus nigiri", "Nigiri au poulpe", "Oktopus-Nigiri", "章鱼握寿司"),
    t("Pulpo cocido en lámina sobre arroz de sushi.", "Slice of cooked octopus on sushi rice.", "Tranche de poulpe cuit sur riz à sushi.", "Gekochte Oktopusscheibe auf Sushireis.", "熟章鱼片铺于寿司饭上。"),
    ["molluscs"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 201, t("Nigiri de toro", "Toro nigiri", "Nigiri de toro", "Toro-Nigiri", "金枪鱼大腹握寿司"),
    t("Ventresca de atún rojo, la parte más jugosa, sobre arroz de sushi.", "Bluefin tuna belly, the richest cut, on sushi rice.", "Ventrèche de thon rouge, la partie la plus fondante, sur riz à sushi.", "Bauchfleisch vom roten Thunfisch, das zarteste Stück, auf Sushireis.", "蓝鳍金枪鱼腹肉，最肥美的部位，铺于寿司饭上。"),
    ["fish"], ["recommended", "gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 202, t("Nigiri de pez mantequilla con trufa", "Truffled butterfish nigiri", "Nigiri poisson beurre à la truffe", "Butterfisch-Nigiri mit Trüffel", "松露牛油鱼握寿司"),
    t("Pez mantequilla flambeado con aceite de trufa y sal en escamas.", "Torched butterfish with truffle oil and flaky salt.", "Poisson beurre flambé, huile de truffe et fleur de sel.", "Flambierter Butterfisch mit Trüffelöl und Flockensalz.", "炙烧牛油鱼配松露油和海盐片。"),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 203, t("Nigiri de aguacate", "Avocado nigiri", "Nigiri à l'avocat", "Avocado-Nigiri", "牛油果握寿司"),
    t("Láminas de aguacate sobre arroz de sushi con sésamo.", "Avocado slices on sushi rice with sesame.", "Tranches d'avocat sur riz à sushi et sésame.", "Avocadoscheiben auf Sushireis mit Sesam.", "牛油果片铺于寿司饭上，撒芝麻。"),
    ["sesame"], ["vegan", "vegetarian", "gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 204, t("Nigiri de lubina", "Sea bass nigiri", "Nigiri au bar", "Wolfsbarsch-Nigiri", "鲈鱼握寿司"),
    t("Lubina fresca con ralladura de lima sobre arroz.", "Fresh sea bass with lime zest on rice.", "Bar frais au zeste de citron vert sur riz.", "Frischer Wolfsbarsch mit Limettenabrieb auf Reis.", "新鲜鲈鱼配青柠皮屑，铺于饭上。"),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 205, t("Nigiri de vieira", "Scallop nigiri", "Nigiri à la Saint-Jacques", "Jakobsmuschel-Nigiri", "扇贝握寿司"),
    t("Vieira cruda en lámina con un toque de yuzu.", "Raw scallop slice with a touch of yuzu.", "Lamelle de Saint-Jacques crue et une touche de yuzu.", "Rohe Jakobsmuschelscheibe mit etwas Yuzu.", "生扇贝片，配少许柚子。"),
    ["molluscs"], ["gluten_free"], { unitsLabel: "2 uds" }),

  // --- Dim sum (301–308) ---
  food("dim_sum", 301, t("Gyozas de pollo", "Chicken gyozas", "Gyozas au poulet", "Hähnchen-Gyoza", "鸡肉煎饺"),
    t("Empanadillas japonesas de pollo a la plancha con salsa de soja y vinagre.", "Pan-fried Japanese chicken dumplings with soy and vinegar dip.", "Raviolis japonais au poulet poêlés, sauce soja-vinaigre.", "Gebratene japanische Teigtaschen mit Hähnchen und Soja-Essig-Dip.", "日式鸡肉煎饺，配酱油醋蘸汁。"),
    ["gluten", "soy", "sesame"], ["recommended"], { unitsLabel: "4 uds" }),
  food("dim_sum", 302, t("Gyozas de cerdo", "Pork gyozas", "Gyozas au porc", "Schweinefleisch-Gyoza", "猪肉煎饺"),
    t("Empanadillas de cerdo y col a la plancha, crujientes por la base.", "Pork and cabbage dumplings, pan-fried until crisp underneath.", "Raviolis porc et chou poêlés, croustillants dessous.", "Teigtaschen mit Schwein und Kohl, unten knusprig gebraten.", "猪肉卷心菜馅煎饺，底部煎至酥脆。"),
    ["gluten", "soy", "sesame"], [], { unitsLabel: "4 uds" }),
  food("dim_sum", 303, t("Gyozas de verduras", "Vegetable gyozas", "Gyozas aux légumes", "Gemüse-Gyoza", "蔬菜煎饺"),
    t("Empanadillas de verduras de temporada y setas shiitake.", "Dumplings with seasonal vegetables and shiitake mushrooms.", "Raviolis aux légumes de saison et champignons shiitaké.", "Teigtaschen mit Saisongemüse und Shiitake-Pilzen.", "时令蔬菜和香菇馅饺子。"),
    ["gluten", "soy", "sesame", "celery"], ["vegan", "vegetarian"], { unitsLabel: "4 uds" }),
  food("dim_sum", 304, t("Har gow de langostino", "Prawn har gow", "Har gow aux crevettes", "Har Gow mit Garnelen", "水晶虾饺"),
    t("Dumplings translúcidos al vapor rellenos de langostino.", "Translucent steamed dumplings filled with prawns.", "Raviolis translucides vapeur farcis aux crevettes.", "Durchscheinende gedämpfte Teigtaschen mit Garnelen.", "晶莹剔透的鲜虾蒸饺。"),
    ["crustaceans", "gluten", "soy", "sesame"], [], { unitsLabel: "4 uds" }),
  food("dim_sum", 305, t("Siu mai de cerdo y gamba", "Pork and shrimp siu mai", "Siu mai porc et crevettes", "Siu Mai mit Schwein und Garnelen", "猪肉鲜虾烧卖"),
    t("Cestitas abiertas al vapor de cerdo y gamba.", "Open steamed baskets of pork and shrimp.", "Bouchées ouvertes vapeur au porc et aux crevettes.", "Offene gedämpfte Körbchen mit Schwein und Garnelen.", "开口蒸烧卖，猪肉鲜虾馅。"),
    ["gluten", "crustaceans", "soy", "eggs"], [], { unitsLabel: "4 uds" }),
  food("dim_sum", 306, t("Bollitos de cerdo al vapor", "Steamed char siu buns", "Brioches vapeur au porc", "Gedämpfte Char-Siu-Brötchen", "叉烧包"),
    t("Bollos esponjosos al vapor rellenos de cerdo char siu.", "Fluffy steamed buns filled with char siu pork.", "Brioches vapeur moelleuses farcies au porc char siu.", "Fluffige Dampfbrötchen mit Char-Siu-Schweinefleisch.", "松软蒸包，内含叉烧馅。"),
    ["gluten", "soy", "sesame"], [], { unitsLabel: "2 uds" }),

  // --- Arroz (321–326) ---
  food("arroz", 321, t("Arroz tres delicias", "Special fried rice", "Riz cantonais", "Gebratener Reis „Drei Köstlichkeiten“", "扬州炒饭"),
    t("Arroz salteado al wok con jamón, huevo, guisantes y zanahoria.", "Wok-fried rice with ham, egg, peas and carrot.", "Riz sauté au wok avec jambon, œuf, petits pois et carotte.", "Im Wok gebratener Reis mit Schinken, Ei, Erbsen und Karotte.", "米饭加火腿、鸡蛋、青豆和胡萝卜大火快炒。"),
    ["eggs", "soy", "gluten"]),
  food("arroz", 322, t("Arroz frito con langostinos", "Prawn fried rice", "Riz sauté aux crevettes", "Gebratener Reis mit Garnelen", "鲜虾炒饭"),
    t("Arroz salteado con langostinos, huevo y cebolleta.", "Fried rice with prawns, egg and spring onion.", "Riz sauté aux crevettes, œuf et ciboule.", "Gebratener Reis mit Garnelen, Ei und Frühlingszwiebel.", "米饭与大虾、鸡蛋和葱花同炒。"),
    ["crustaceans", "eggs", "soy", "gluten"]),
  food("arroz", 323, t("Arroz blanco", "Steamed rice", "Riz blanc", "Gedämpfter Reis", "白米饭"),
    t("Arroz japonés cocido al vapor.", "Steamed Japanese rice.", "Riz japonais cuit à la vapeur.", "Gedämpfter japanischer Reis.", "日式蒸米饭。"),
    [], ["vegan", "vegetarian", "gluten_free"]),
  food("arroz", 324, t("Arroz salteado con verduras", "Vegetable fried rice", "Riz sauté aux légumes", "Gebratener Gemüsereis", "蔬菜炒饭"),
    t("Arroz al wok con verduras crujientes y salsa de soja.", "Wok-fried rice with crunchy vegetables and soy sauce.", "Riz sauté au wok, légumes croquants et sauce soja.", "Im Wok gebratener Reis mit knackigem Gemüse und Sojasauce.", "米饭与爽脆蔬菜、酱油大火快炒。"),
    ["soy", "gluten"], ["vegan", "vegetarian"]),
  food("arroz", 325, t("Arroz frito picante con pollo", "Spicy chicken fried rice", "Riz sauté épicé au poulet", "Scharfer gebratener Reis mit Hähnchen", "香辣鸡肉炒饭"),
    t("Arroz salteado con pollo, huevo y pasta de chile.", "Fried rice with chicken, egg and chilli paste.", "Riz sauté au poulet, œuf et pâte de piment.", "Gebratener Reis mit Hähnchen, Ei und Chilipaste.", "米饭与鸡肉、鸡蛋和辣椒酱同炒。"),
    ["eggs", "soy", "gluten"], ["spicy_1"]),

  // --- Tallarines (331–336) ---
  food("tallarines", 331, t("Yakisoba de pollo", "Chicken yakisoba", "Yakisoba au poulet", "Yakisoba mit Hähnchen", "鸡肉日式炒面"),
    t("Fideos de trigo salteados con pollo, verduras y salsa yakisoba.", "Wheat noodles stir-fried with chicken, vegetables and yakisoba sauce.", "Nouilles de blé sautées au poulet, légumes et sauce yakisoba.", "Gebratene Weizennudeln mit Hähnchen, Gemüse und Yakisoba-Sauce.", "小麦面条与鸡肉、蔬菜和日式炒面酱同炒。"),
    ["gluten", "soy", "eggs"]),
  food("tallarines", 332, t("Yakisoba de langostinos", "Prawn yakisoba", "Yakisoba aux crevettes", "Yakisoba mit Garnelen", "鲜虾日式炒面"),
    t("Fideos salteados con langostinos, col y zanahoria.", "Stir-fried noodles with prawns, cabbage and carrot.", "Nouilles sautées aux crevettes, chou et carotte.", "Gebratene Nudeln mit Garnelen, Kohl und Karotte.", "炒面配大虾、卷心菜和胡萝卜。"),
    ["gluten", "soy", "eggs", "crustaceans"]),
  food("tallarines", 333, t("Udon salteado con ternera", "Beef stir-fried udon", "Udon sautés au bœuf", "Gebratene Udon mit Rind", "牛肉炒乌冬"),
    t("Fideos udon gruesos salteados con ternera y cebolleta.", "Thick udon noodles stir-fried with beef and spring onion.", "Grosses nouilles udon sautées au bœuf et ciboule.", "Dicke Udon-Nudeln, gebraten mit Rindfleisch und Frühlingszwiebel.", "粗乌冬面与牛肉、葱段同炒。"),
    ["gluten", "soy", "sesame"]),
  food("tallarines", 334, t("Pad thai de pollo", "Chicken pad thai", "Pad thaï au poulet", "Pad Thai mit Hähnchen", "鸡肉泰式炒河粉"),
    t("Tallarines de arroz con pollo, huevo, brotes de soja y cacahuete.", "Rice noodles with chicken, egg, bean sprouts and peanuts.", "Nouilles de riz au poulet, œuf, pousses de soja et cacahuètes.", "Reisnudeln mit Hähnchen, Ei, Sojasprossen und Erdnüssen.", "米粉配鸡肉、鸡蛋、豆芽和花生。"),
    ["peanuts", "eggs", "fish", "soy"]),
  food("tallarines", 335, t("Tallarines con verduras", "Vegetable noodles", "Nouilles aux légumes", "Nudeln mit Gemüse", "蔬菜炒面"),
    t("Tallarines salteados al wok con verduras variadas.", "Wok-tossed noodles with mixed vegetables.", "Nouilles sautées au wok aux légumes variés.", "Im Wok geschwenkte Nudeln mit gemischtem Gemüse.", "大火快炒面条，配什锦蔬菜。"),
    ["gluten", "soy"], ["vegan", "vegetarian"]),

  // --- Fritos (340–369) ---
  food("fritos", 340, t("Tempura de langostinos", "Prawn tempura", "Tempura de crevettes", "Garnelen-Tempura", "天妇罗炸虾"),
    t("Langostinos en tempura ligera y crujiente con salsa tentsuyu.", "Prawns in light, crispy tempura batter with tentsuyu dip.", "Crevettes en tempura légère et croustillante, sauce tentsuyu.", "Garnelen in leichtem, knusprigem Tempurateig mit Tentsuyu-Dip.", "大虾裹轻薄酥脆的天妇罗面衣，配天妇罗蘸汁。"),
    ["crustaceans", "gluten", "eggs"], ["recommended"], { unitsLabel: "4 uds" }),
  food("fritos", 341, t("Tempura de verduras", "Vegetable tempura", "Tempura de légumes", "Gemüse-Tempura", "蔬菜天妇罗"),
    t("Verduras de temporada en tempura crujiente.", "Seasonal vegetables in crispy tempura.", "Légumes de saison en tempura croustillante.", "Saisongemüse in knusprigem Tempurateig.", "时令蔬菜裹酥脆天妇罗面衣。"),
    ["gluten", "eggs"], ["vegetarian"]),
  food("fritos", 342, t("Pollo karaage", "Chicken karaage", "Poulet karaage", "Hähnchen-Karaage", "唐扬炸鸡"),
    t("Bocados de pollo marinado en soja y jengibre, fritos y jugosos.", "Juicy chicken bites marinated in soy and ginger, then fried.", "Bouchées de poulet marinées soja-gingembre, frites et juteuses.", "Saftige Hähnchenstücke, in Soja und Ingwer mariniert und frittiert.", "鸡块以酱油和姜腌制后油炸，外酥里嫩。"),
    ["gluten", "soy"], [], { unitsLabel: "6 uds" }),
  food("fritos", 343, t("Calamares a la japonesa", "Japanese-style fried squid", "Calamars frits à la japonaise", "Frittierte Calamari japanische Art", "日式炸鱿鱼"),
    t("Anillas de calamar rebozadas con mayonesa de lima.", "Battered squid rings with lime mayo.", "Anneaux de calmar frits, mayonnaise au citron vert.", "Frittierte Tintenfischringe mit Limetten-Mayo.", "裹粉炸鱿鱼圈，配青柠蛋黄酱。"),
    ["molluscs", "gluten", "eggs"]),
  food("fritos", 344, t("Langostinos con coco", "Coconut prawns", "Crevettes à la noix de coco", "Kokos-Garnelen", "椰丝炸虾"),
    t("Langostinos rebozados en coco rallado con salsa de chile dulce.", "Prawns coated in shredded coconut with sweet chilli sauce.", "Crevettes panées à la noix de coco, sauce chili douce.", "Garnelen in Kokosraspelpanade mit süßer Chilisauce.", "大虾裹椰丝，配甜辣酱。"),
    ["crustaceans", "gluten", "eggs"], [], { unitsLabel: "4 uds" }),
  food("fritos", 345, t("Takoyaki", "Takoyaki", "Takoyaki", "Takoyaki", "章鱼小丸子"),
    t("Bolitas de pulpo con salsa takoyaki, mayonesa y bonito seco.", "Octopus balls with takoyaki sauce, mayo and bonito flakes.", "Boulettes de poulpe, sauce takoyaki, mayonnaise et bonite séchée.", "Oktopusbällchen mit Takoyaki-Sauce, Mayo und Bonitoflocken.", "章鱼丸配章鱼烧酱、蛋黄酱和木鱼花。"),
    ["molluscs", "gluten", "eggs", "fish", "soy"], [], { unitsLabel: "6 uds" }),
  food("fritos", 346, t("Pollo agridulce", "Sweet and sour chicken", "Poulet aigre-doux", "Süßsaures Hähnchen", "咕咾鸡"),
    t("Pollo rebozado con piña, pimiento y salsa agridulce.", "Battered chicken with pineapple, peppers and sweet and sour sauce.", "Poulet frit, ananas, poivron et sauce aigre-douce.", "Paniertes Hähnchen mit Ananas, Paprika und süßsaurer Sauce.", "炸鸡块配菠萝、甜椒和酸甜酱。"),
    ["gluten", "eggs", "soy"]),
  food("fritos", 347, t("Wonton frito de langostino", "Fried prawn wontons", "Wontons frits aux crevettes", "Frittierte Garnelen-Wan-Tans", "炸鲜虾馄饨"),
    t("Saquitos crujientes rellenos de langostino con salsa agridulce.", "Crispy parcels filled with prawn, served with sweet and sour sauce.", "Aumônières croustillantes aux crevettes, sauce aigre-douce.", "Knusprige Teigtaschen mit Garnelenfüllung und süßsaurer Sauce.", "酥脆鲜虾馄饨，配酸甜酱。"),
    ["crustaceans", "gluten", "eggs", "soy"], [], { unitsLabel: "4 uds" }),
  food("fritos", 348, t("Tonkatsu de cerdo", "Pork tonkatsu", "Tonkatsu de porc", "Schweine-Tonkatsu", "日式炸猪排"),
    t("Lomo de cerdo empanado en panko con salsa tonkatsu.", "Panko-breaded pork loin with tonkatsu sauce.", "Longe de porc panée au panko, sauce tonkatsu.", "In Panko panierter Schweinerücken mit Tonkatsu-Sauce.", "猪里脊裹面包糠炸制，配猪排酱。"),
    ["gluten", "eggs", "soy", "celery", "mustard"]),
  food("fritos", 349, t("Pollo frito coreano", "Korean fried chicken", "Poulet frit coréen", "Koreanisches Brathähnchen", "韩式炸鸡"),
    t("Pollo doblemente frito glaseado con salsa gochujang y sésamo.", "Double-fried chicken glazed with gochujang sauce and sesame.", "Poulet frit deux fois, laqué à la sauce gochujang et sésame.", "Doppelt frittiertes Hähnchen, glasiert mit Gochujang-Sauce und Sesam.", "两次油炸的鸡块，裹韩式辣酱并撒芝麻。"),
    ["gluten", "soy", "sesame"], ["spicy_2", "new"]),
  food("fritos", 350, t("Tofu agedashi", "Agedashi tofu", "Tofu agedashi", "Agedashi-Tofu", "日式炸豆腐"),
    t("Tofu frito en caldo dashi con rábano rallado y cebolleta.", "Fried tofu in dashi broth with grated radish and spring onion.", "Tofu frit dans un bouillon dashi, radis râpé et ciboule.", "Frittierter Tofu in Dashi-Brühe mit geriebenem Rettich und Frühlingszwiebel.", "炸豆腐浸于鲣鱼高汤，配萝卜泥和葱花。"),
    ["soy", "gluten", "fish"]),

  // --- Teppanyaki (370–378) ---
  food("teppanyaki", 370, t("Pollo teriyaki a la plancha", "Grilled teriyaki chicken", "Poulet teriyaki à la plancha", "Teriyaki-Hähnchen vom Grill", "铁板照烧鸡"),
    t("Muslo de pollo a la plancha glaseado con salsa teriyaki y sésamo.", "Griddled chicken thigh glazed with teriyaki sauce and sesame.", "Haut de cuisse de poulet à la plancha laqué teriyaki et sésame.", "Hähnchenschenkel von der Platte mit Teriyaki-Glasur und Sesam.", "铁板煎鸡腿肉，淋照烧酱，撒芝麻。"),
    ["soy", "gluten", "sesame"], ["recommended"]),
  food("teppanyaki", 371, t("Salmón teriyaki a la plancha", "Grilled teriyaki salmon", "Saumon teriyaki à la plancha", "Teriyaki-Lachs vom Grill", "铁板照烧三文鱼"),
    t("Lomo de salmón a la plancha con salsa teriyaki.", "Griddled salmon fillet with teriyaki sauce.", "Pavé de saumon à la plancha, sauce teriyaki.", "Lachsfilet von der Platte mit Teriyaki-Sauce.", "铁板煎三文鱼柳，配照烧酱。"),
    ["fish", "soy", "gluten", "sesame"]),
  food("teppanyaki", 372, t("Ternera a la pimienta negra", "Black pepper beef", "Bœuf au poivre noir", "Rind mit schwarzem Pfeffer", "铁板黑椒牛柳"),
    t("Tiras de ternera a la plancha con salsa de pimienta negra y vino.", "Griddled beef strips with black pepper and wine sauce.", "Émincé de bœuf à la plancha, sauce au poivre noir et au vin.", "Rindfleischstreifen von der Platte mit Schwarzpfeffer-Weinsauce.", "铁板牛肉条，配黑胡椒葡萄酒酱汁。"),
    ["soy", "gluten", "sulphites"]),
  food("teppanyaki", 373, t("Langostinos a la plancha", "Grilled king prawns", "Gambas à la plancha", "Gegrillte Garnelen", "铁板大虾"),
    t("Langostinos a la plancha con ajo y perejil.", "Griddled king prawns with garlic and parsley.", "Gambas à la plancha, ail et persil.", "Garnelen von der Platte mit Knoblauch und Petersilie.", "铁板大虾配蒜蓉和欧芹。"),
    ["crustaceans"], ["gluten_free"], { unitsLabel: "6 uds" }),
  food("teppanyaki", 374, t("Calamar a la plancha", "Grilled squid", "Calmar à la plancha", "Gegrillter Tintenfisch", "铁板鱿鱼"),
    t("Calamar tierno a la plancha con aceite de ajo y limón.", "Tender griddled squid with garlic oil and lemon.", "Calmar tendre à la plancha, huile à l'ail et citron.", "Zarter Tintenfisch von der Platte mit Knoblauchöl und Zitrone.", "嫩鱿鱼铁板煎制，配蒜油和柠檬。"),
    ["molluscs"], ["gluten_free"]),
  food("teppanyaki", 375, t("Verduras a la plancha", "Grilled vegetables", "Légumes à la plancha", "Gegrilltes Gemüse", "铁板蔬菜"),
    t("Calabacín, pimiento, setas y cebolla a la plancha.", "Griddled courgette, peppers, mushrooms and onion.", "Courgette, poivron, champignons et oignon à la plancha.", "Zucchini, Paprika, Pilze und Zwiebeln von der Platte.", "铁板西葫芦、甜椒、菌菇和洋葱。"),
    [], ["vegan", "vegetarian", "gluten_free"]),
  food("teppanyaki", 376, t("Pato a la plancha con salsa hoisin", "Grilled duck with hoisin", "Canard à la plancha sauce hoisin", "Gegrillte Ente mit Hoisinsauce", "海鲜酱铁板鸭胸"),
    t("Magret de pato a la plancha con salsa hoisin y cebolleta.", "Griddled duck breast with hoisin sauce and spring onion.", "Magret de canard à la plancha, sauce hoisin et ciboule.", "Entenbrust von der Platte mit Hoisinsauce und Frühlingszwiebel.", "铁板鸭胸配海鲜酱和葱。"),
    ["soy", "gluten", "sesame"]),
  food("teppanyaki", 377, t("Vieiras a la plancha", "Grilled scallops", "Saint-Jacques à la plancha", "Gegrillte Jakobsmuscheln", "铁板扇贝"),
    t("Vieiras doradas a la plancha con mantequilla y soja.", "Seared scallops with butter and soy.", "Saint-Jacques dorées à la plancha, beurre et soja.", "Angebratene Jakobsmuscheln mit Butter und Soja.", "扇贝铁板煎至金黄，配黄油和酱油。"),
    ["molluscs", "milk", "soy", "gluten"]),
  food("teppanyaki", 378, t("Solomillo de cerdo con salsa de mostaza", "Pork tenderloin with mustard sauce", "Filet mignon de porc sauce moutarde", "Schweinefilet mit Senfsauce", "芥末酱猪柳"),
    t("Solomillo de cerdo a la plancha con salsa de mostaza y miel.", "Griddled pork tenderloin with honey-mustard sauce.", "Filet mignon de porc à la plancha, sauce moutarde et miel.", "Schweinefilet von der Platte mit Honig-Senf-Sauce.", "铁板猪里脊，配蜂蜜芥末酱。"),
    ["mustard"], ["gluten_free"]),

  // --- Salteados (380–390) ---
  food("salteados", 380, t("Pollo con almendras", "Chicken with almonds", "Poulet aux amandes", "Hähnchen mit Mandeln", "杏仁鸡丁"),
    t("Pollo salteado al wok con almendras tostadas y verduras.", "Wok-fried chicken with toasted almonds and vegetables.", "Poulet sauté au wok, amandes grillées et légumes.", "Im Wok gebratenes Hähnchen mit gerösteten Mandeln und Gemüse.", "鸡肉与烤杏仁、蔬菜大火快炒。"),
    ["nuts", "soy", "gluten"]),
  food("salteados", 381, t("Ternera con salsa de ostras", "Beef in oyster sauce", "Bœuf à la sauce d'huître", "Rind in Austernsauce", "蚝油牛肉"),
    t("Ternera salteada con brócoli, setas y salsa de ostras.", "Stir-fried beef with broccoli, mushrooms and oyster sauce.", "Bœuf sauté au brocoli, champignons et sauce d'huître.", "Gebratenes Rindfleisch mit Brokkoli, Pilzen und Austernsauce.", "牛肉与西兰花、菌菇以蚝油同炒。"),
    ["soy", "gluten", "molluscs"]),
  food("salteados", 382, t("Pollo kung pao", "Kung pao chicken", "Poulet kung pao", "Kung-Pao-Hähnchen", "宫保鸡丁"),
    t("Pollo salteado con cacahuetes, guindillas secas y pimienta de Sichuan.", "Chicken stir-fried with peanuts, dried chillies and Sichuan pepper.", "Poulet sauté aux cacahuètes, piments séchés et poivre du Sichuan.", "Hähnchen mit Erdnüssen, getrockneten Chilis und Szechuanpfeffer.", "鸡肉与花生、干辣椒和花椒同炒。"),
    ["peanuts", "soy", "gluten"], ["spicy_2"]),
  food("salteados", 383, t("Gambas salteadas con verduras", "Stir-fried shrimp with vegetables", "Crevettes sautées aux légumes", "Gebratene Garnelen mit Gemüse", "蔬菜炒虾仁"),
    t("Gambas al wok con tirabeques, zanahoria y salsa de soja.", "Wok-tossed shrimp with mangetout, carrot and soy sauce.", "Crevettes sautées au wok, pois gourmands, carotte et sauce soja.", "Im Wok geschwenkte Garnelen mit Zuckerschoten, Karotte und Sojasauce.", "虾仁与荷兰豆、胡萝卜和酱油大火快炒。"),
    ["crustaceans", "soy", "gluten"]),
  food("salteados", 384, t("Ternera picante con pimientos", "Spicy beef with peppers", "Bœuf épicé aux poivrons", "Scharfes Rind mit Paprika", "香辣彩椒牛肉"),
    t("Ternera salteada con pimientos, cebolla y chile.", "Beef stir-fried with peppers, onion and chilli.", "Bœuf sauté aux poivrons, oignon et piment.", "Rindfleisch, gebraten mit Paprika, Zwiebeln und Chili.", "牛肉与彩椒、洋葱和辣椒同炒。"),
    ["soy", "gluten"], ["spicy_2"]),
  food("salteados", 385, t("Mapo tofu vegetal", "Vegan mapo tofu", "Mapo tofu végétal", "Veganes Mapo-Tofu", "素麻婆豆腐"),
    t("Tofu sedoso en salsa picante de judías fermentadas y pimienta de Sichuan.", "Silken tofu in a fiery fermented bean sauce with Sichuan pepper.", "Tofu soyeux dans une sauce piquante aux fèves fermentées et poivre du Sichuan.", "Seidentofu in feuriger Sauce aus fermentierten Bohnen mit Szechuanpfeffer.", "嫩豆腐浸于麻辣豆瓣酱汁，配花椒。"),
    ["soy", "gluten"], ["vegan", "vegetarian", "spicy_3"]),
  food("salteados", 386, t("Pollo al curry japonés", "Japanese chicken curry", "Poulet au curry japonais", "Japanisches Hähnchen-Curry", "日式咖喱鸡"),
    t("Pollo con patata y zanahoria en curry japonés suave y aromático.", "Chicken with potato and carrot in a mild, aromatic Japanese curry.", "Poulet, pomme de terre et carotte dans un curry japonais doux et parfumé.", "Hähnchen mit Kartoffel und Karotte in mildem, aromatischem japanischem Curry.", "鸡肉、土豆和胡萝卜，以温和香浓的日式咖喱炖煮。"),
    ["gluten", "milk", "celery", "mustard", "soy"]),
  food("salteados", 387, t("Mejillones con salsa de judías negras", "Mussels in black bean sauce", "Moules à la sauce aux haricots noirs", "Miesmuscheln in Schwarzbohnensauce", "豉汁炒青口"),
    t("Mejillones salteados al wok con salsa de judías negras y vino de arroz.", "Wok-fried mussels with black bean sauce and rice wine.", "Moules sautées au wok, sauce aux haricots noirs et vin de riz.", "Im Wok gebratene Miesmuscheln mit Schwarzbohnensauce und Reiswein.", "青口贝以豆豉酱和米酒大火快炒。"),
    ["molluscs", "soy", "gluten", "sulphites"]),
];

const DRINK_PRODUCTS: ProductSeed[] = [
  // --- Refrescos ---
  item("refrescos", 260, t("Coca-Cola", "Coca-Cola", "Coca-Cola", "Coca-Cola", "可口可乐"),
    t("Refresco de cola, lata de 33 cl.", "Cola soft drink, 33 cl can.", "Soda au cola, canette de 33 cl.", "Cola-Erfrischungsgetränk, 33-cl-Dose.", "可乐汽水，33 cl 罐装。"), [], ["vegan", "gluten_free"]),
  item("refrescos", 260, t("Coca-Cola Zero", "Coca-Cola Zero", "Coca-Cola Zero", "Coca-Cola Zero", "零度可口可乐"),
    t("Refresco de cola sin azúcar, lata de 33 cl.", "Sugar-free cola, 33 cl can.", "Cola sans sucres, canette de 33 cl.", "Zuckerfreie Cola, 33-cl-Dose.", "无糖可乐，33 cl 罐装。"), [], ["vegan", "gluten_free"]),
  item("refrescos", 260, t("Fanta Naranja", "Fanta Orange", "Fanta Orange", "Fanta Orange", "芬达橙味"),
    t("Refresco de naranja con gas, lata de 33 cl.", "Sparkling orange soft drink, 33 cl can.", "Soda à l'orange, canette de 33 cl.", "Orangenlimonade, 33-cl-Dose.", "橙味汽水，33 cl 罐装。"), [], ["vegan", "gluten_free"]),
  item("refrescos", 260, t("Fanta Limón", "Fanta Lemon", "Fanta Citron", "Fanta Zitrone", "芬达柠檬味"),
    t("Refresco de limón con gas, lata de 33 cl.", "Sparkling lemon soft drink, 33 cl can.", "Soda au citron, canette de 33 cl.", "Zitronenlimonade, 33-cl-Dose.", "柠檬味汽水，33 cl 罐装。"), [], ["vegan", "gluten_free"]),
  item("refrescos", 270, t("Nestea", "Nestea", "Nestea", "Nestea", "Nestea 冰茶"),
    t("Té frío al limón, lata de 33 cl.", "Lemon iced tea, 33 cl can.", "Thé glacé au citron, canette de 33 cl.", "Eistee Zitrone, 33-cl-Dose.", "柠檬冰茶，33 cl 罐装。"), [], ["vegan", "gluten_free"]),
  item("refrescos", 280, t("Aquarius", "Aquarius", "Aquarius", "Aquarius", "Aquarius"),
    t("Bebida isotónica de limón, lata de 33 cl.", "Lemon isotonic drink, 33 cl can.", "Boisson isotonique au citron, canette de 33 cl.", "Isotonisches Getränk Zitrone, 33-cl-Dose.", "柠檬味运动饮料，33 cl 罐装。"), [], ["vegan", "gluten_free"]),
  item("refrescos", 250, t("Sprite", "Sprite", "Sprite", "Sprite", "雪碧"),
    t("Refresco de lima-limón, lata de 33 cl.", "Lemon-lime soft drink, 33 cl can.", "Soda citron-citron vert, canette de 33 cl.", "Zitronen-Limetten-Limonade, 33-cl-Dose.", "柠檬青柠味汽水，33 cl 罐装。"), [], ["vegan", "gluten_free"]),

  // --- Cervezas ---
  item("cervezas", 280, t("Caña Mahou", "Mahou draught beer", "Bière pression Mahou", "Mahou vom Fass", "Mahou 生啤"),
    t("Cerveza de barril tirada al momento, 25 cl.", "Freshly pulled draught lager, 25 cl.", "Bière blonde pression, 25 cl.", "Frisch gezapftes Lagerbier, 25 cl.", "现打桶装啤酒，25 cl。"), ["gluten"]),
  item("cervezas", 320, t("Mahou Cinco Estrellas botella", "Mahou Cinco Estrellas bottle", "Mahou Cinco Estrellas bouteille", "Mahou Cinco Estrellas Flasche", "Mahou Cinco Estrellas 瓶装"),
    t("Cerveza lager española, botella de 33 cl.", "Spanish lager, 33 cl bottle.", "Bière blonde espagnole, bouteille de 33 cl.", "Spanisches Lagerbier, 33-cl-Flasche.", "西班牙拉格啤酒，33 cl 瓶装。"), ["gluten"]),
  item("cervezas", 330, t("Estrella Galicia botella", "Estrella Galicia bottle", "Estrella Galicia bouteille", "Estrella Galicia Flasche", "Estrella Galicia 瓶装"),
    t("Cerveza especial gallega, botella de 33 cl.", "Galician special lager, 33 cl bottle.", "Bière blonde de Galice, bouteille de 33 cl.", "Galicisches Spezialbier, 33-cl-Flasche.", "加利西亚特酿啤酒，33 cl 瓶装。"), ["gluten"]),
  item("cervezas", 420, t("Asahi Super Dry", "Asahi Super Dry", "Asahi Super Dry", "Asahi Super Dry", "朝日超爽"),
    t("Cerveza japonesa seca y refrescante, botella de 33 cl.", "Crisp, dry Japanese lager, 33 cl bottle.", "Bière japonaise sèche et rafraîchissante, bouteille de 33 cl.", "Trockenes, erfrischendes japanisches Bier, 33-cl-Flasche.", "清爽干型日本啤酒，33 cl 瓶装。"), ["gluten"]),
  item("cervezas", 450, t("Sapporo Premium", "Sapporo Premium", "Sapporo Premium", "Sapporo Premium", "札幌 Premium"),
    t("Cerveza japonesa suave, lata de 33 cl.", "Smooth Japanese lager, 33 cl can.", "Bière japonaise douce, canette de 33 cl.", "Mildes japanisches Bier, 33-cl-Dose.", "口感柔和的日本啤酒，33 cl 罐装。"), ["gluten"]),
  item("cervezas", 420, t("Kirin Ichiban", "Kirin Ichiban", "Kirin Ichiban", "Kirin Ichiban", "麒麟一番榨"),
    t("Cerveza japonesa de primer prensado, botella de 33 cl.", "Japanese first-press lager, 33 cl bottle.", "Bière japonaise de première pression, bouteille de 33 cl.", "Japanisches Bier aus erster Pressung, 33-cl-Flasche.", "日本一番榨啤酒，33 cl 瓶装。"), ["gluten"]),
  item("cervezas", 300, t("Cerveza sin alcohol", "Alcohol-free beer", "Bière sans alcool", "Alkoholfreies Bier", "无醇啤酒"),
    t("Cerveza 0,0 %, botella de 33 cl.", "0.0% beer, 33 cl bottle.", "Bière 0,0 %, bouteille de 33 cl.", "0,0-%-Bier, 33-cl-Flasche.", "0.0% 啤酒，33 cl 瓶装。"), ["gluten"]),

  // --- Vinos ---
  item("vinos", 350, t("Copa de vino blanco Rueda", "Glass of Rueda white wine", "Verre de vin blanc Rueda", "Glas Rueda-Weißwein", "杯装鲁埃达白葡萄酒"),
    t("Verdejo D.O. Rueda, fresco y afrutado.", "Verdejo from D.O. Rueda, fresh and fruity.", "Verdejo D.O. Rueda, frais et fruité.", "Verdejo aus der D.O. Rueda, frisch und fruchtig.", "D.O. Rueda 产区弗德乔，清新果香。"), ["sulphites"]),
  item("vinos", 1600, t("Botella de vino blanco Rueda", "Bottle of Rueda white wine", "Bouteille de vin blanc Rueda", "Flasche Rueda-Weißwein", "瓶装鲁埃达白葡萄酒"),
    t("Verdejo D.O. Rueda, botella de 75 cl.", "Verdejo from D.O. Rueda, 75 cl bottle.", "Verdejo D.O. Rueda, bouteille de 75 cl.", "Verdejo aus der D.O. Rueda, 75-cl-Flasche.", "D.O. Rueda 产区弗德乔，75 cl 瓶装。"), ["sulphites"]),
  item("vinos", 380, t("Copa de vino tinto Rioja", "Glass of Rioja red wine", "Verre de vin rouge Rioja", "Glas Rioja-Rotwein", "杯装里奥哈红葡萄酒"),
    t("Tempranillo D.O.Ca. Rioja crianza.", "Tempranillo crianza from D.O.Ca. Rioja.", "Tempranillo crianza D.O.Ca. Rioja.", "Tempranillo Crianza aus der D.O.Ca. Rioja.", "D.O.Ca. Rioja 产区丹魄陈酿。"), ["sulphites"]),
  item("vinos", 1800, t("Botella de vino tinto Rioja", "Bottle of Rioja red wine", "Bouteille de vin rouge Rioja", "Flasche Rioja-Rotwein", "瓶装里奥哈红葡萄酒"),
    t("Tempranillo D.O.Ca. Rioja crianza, botella de 75 cl.", "Tempranillo crianza from D.O.Ca. Rioja, 75 cl bottle.", "Tempranillo crianza D.O.Ca. Rioja, bouteille de 75 cl.", "Tempranillo Crianza aus der D.O.Ca. Rioja, 75-cl-Flasche.", "D.O.Ca. Rioja 产区丹魄陈酿，75 cl 瓶装。"), ["sulphites"]),
  item("vinos", 600, t("Sake caliente", "Hot sake", "Saké chaud", "Heißer Sake", "热清酒"),
    t("Sake japonés servido templado en tokkuri, 18 cl.", "Japanese sake served warm in a tokkuri, 18 cl.", "Saké japonais servi tiède en tokkuri, 18 cl.", "Japanischer Sake, warm im Tokkuri serviert, 18 cl.", "日本清酒，以德利酒壶温热供应，18 cl。"), []),

  // --- Aguas ---
  item("aguas", 200, t("Agua mineral 50 cl", "Still mineral water 50 cl", "Eau minérale 50 cl", "Mineralwasser still 50 cl", "矿泉水 50 cl"),
    t("Agua mineral natural sin gas.", "Natural still mineral water.", "Eau minérale naturelle plate.", "Natürliches stilles Mineralwasser.", "天然无气矿泉水。"), [], ["vegan", "gluten_free"]),
  item("aguas", 350, t("Agua mineral 1,5 l", "Still mineral water 1.5 l", "Eau minérale 1,5 l", "Mineralwasser still 1,5 l", "矿泉水 1.5 l"),
    t("Agua mineral natural sin gas para compartir.", "Natural still mineral water to share.", "Eau minérale naturelle plate à partager.", "Natürliches stilles Mineralwasser zum Teilen.", "天然无气矿泉水，适合分享。"), [], ["vegan", "gluten_free"]),
  item("aguas", 250, t("Agua con gas", "Sparkling water", "Eau gazeuse", "Mineralwasser mit Kohlensäure", "气泡水"),
    t("Agua mineral con gas, botella de 50 cl.", "Sparkling mineral water, 50 cl bottle.", "Eau minérale gazeuse, bouteille de 50 cl.", "Sprudelndes Mineralwasser, 50-cl-Flasche.", "含气矿泉水，50 cl 瓶装。"), [], ["vegan", "gluten_free"]),

  // --- Cafés e infusiones ---
  item("cafes", 150, t("Café solo", "Espresso", "Expresso", "Espresso", "意式浓缩咖啡"),
    t("Espresso de tueste natural.", "Naturally roasted espresso.", "Expresso de torréfaction naturelle.", "Espresso aus natürlicher Röstung.", "自然烘焙的意式浓缩咖啡。"), [], ["vegan", "gluten_free"]),
  item("cafes", 180, t("Café con leche", "Coffee with milk", "Café au lait", "Milchkaffee", "牛奶咖啡"),
    t("Espresso con leche caliente cremosa.", "Espresso with creamy hot milk.", "Expresso et lait chaud crémeux.", "Espresso mit cremiger heißer Milch.", "意式浓缩加入香浓热牛奶。"), ["milk"], ["vegetarian", "gluten_free"]),
  item("cafes", 160, t("Cortado", "Cortado", "Cortado", "Cortado", "可塔多咖啡"),
    t("Espresso con un chorrito de leche.", "Espresso with a dash of milk.", "Expresso avec une touche de lait.", "Espresso mit einem Schuss Milch.", "意式浓缩加少许牛奶。"), ["milk"], ["vegetarian", "gluten_free"]),
  item("cafes", 200, t("Té verde", "Green tea", "Thé vert", "Grüner Tee", "绿茶"),
    t("Té verde japonés sencha.", "Japanese sencha green tea.", "Thé vert japonais sencha.", "Japanischer Sencha-Grüntee.", "日本煎茶。"), [], ["vegan", "gluten_free"]),
  item("cafes", 200, t("Infusión", "Herbal tea", "Infusion", "Kräutertee", "花草茶"),
    t("Manzanilla, poleo menta o tila.", "Chamomile, pennyroyal mint or linden.", "Camomille, menthe pouliot ou tilleul.", "Kamille, Poleiminze oder Linde.", "洋甘菊茶、胡薄荷茶或椴花茶。"), [], ["vegan", "gluten_free"]),
];

const DESSERT_PRODUCTS: ProductSeed[] = [
  item("postres", 450, t("Mochis variados", "Assorted mochi", "Mochis variés", "Gemischte Mochi", "什锦冰淇淋麻薯"),
    t("Mochis de helado de mango, fresa y té verde.", "Ice-cream mochi in mango, strawberry and green tea flavours.", "Mochis glacés à la mangue, fraise et thé vert.", "Eis-Mochi mit Mango, Erdbeere und Grüntee.", "芒果、草莓和抹茶口味冰淇淋麻薯。"),
    ["milk", "eggs"], ["vegetarian", "gluten_free"], { unitsLabel: "3 uds" }),
  item("postres", 500, t("Tarta de queso", "Cheesecake", "Gâteau au fromage", "Käsekuchen", "芝士蛋糕"),
    t("Tarta de queso cremosa al horno sobre base de galleta.", "Creamy baked cheesecake on a biscuit base.", "Gâteau au fromage crémeux cuit au four sur base biscuitée.", "Cremiger gebackener Käsekuchen auf Keksboden.", "饼干底的绵密烤芝士蛋糕。"),
    ["milk", "eggs", "gluten"], ["vegetarian"]),
  item("postres", 400, t("Helado de té verde", "Green tea ice cream", "Glace au thé vert", "Grüntee-Eis", "抹茶冰淇淋"),
    t("Helado cremoso de té matcha.", "Creamy matcha ice cream.", "Glace onctueuse au thé matcha.", "Cremiges Matcha-Eis.", "香滑抹茶冰淇淋。"),
    ["milk", "eggs"], ["vegetarian", "gluten_free"], { unitsLabel: "2 bolas" }),
  item("postres", 500, t("Tiramisú", "Tiramisu", "Tiramisu", "Tiramisu", "提拉米苏"),
    t("Bizcocho empapado en café con crema de mascarpone y cacao.", "Coffee-soaked sponge with mascarpone cream and cocoa.", "Biscuit imbibé de café, crème au mascarpone et cacao.", "In Kaffee getränkter Biskuit mit Mascarponecreme und Kakao.", "咖啡浸润的海绵蛋糕，配马斯卡彭奶油和可可粉。"),
    ["milk", "eggs", "gluten"], ["vegetarian"]),
  item("postres", 550, t("Coulant de chocolate", "Chocolate lava cake", "Coulant au chocolat", "Schokoladen-Coulant", "熔岩巧克力蛋糕"),
    t("Bizcocho caliente de chocolate con corazón fundido.", "Warm chocolate cake with a molten centre.", "Gâteau chaud au chocolat au cœur fondant.", "Warmer Schokoladenkuchen mit flüssigem Kern.", "温热巧克力蛋糕，内馅流心。"),
    ["gluten", "eggs", "milk", "soy"], ["vegetarian"]),
  item("postres", 350, t("Fruta natural", "Fresh fruit", "Fruits frais", "Frisches Obst", "新鲜水果"),
    t("Fruta fresca de temporada cortada.", "Freshly cut seasonal fruit.", "Fruits frais de saison découpés.", "Frisch geschnittenes Saisonobst.", "现切时令鲜果。"),
    [], ["vegan", "vegetarian", "gluten_free"]),
  item("postres", 400, t("Dorayaki", "Dorayaki", "Dorayaki", "Dorayaki", "铜锣烧"),
    t("Dos tortitas esponjosas rellenas de pasta dulce de judía roja.", "Two fluffy pancakes filled with sweet red bean paste.", "Deux pancakes moelleux fourrés de pâte de haricots rouges sucrée.", "Zwei fluffige Pfannkuchen mit süßer Rotbohnenpaste.", "两片松软饼皮夹甜红豆沙。"),
    ["gluten", "eggs", "milk"], ["vegetarian"]),
  item("postres", 550, t("Brownie con helado", "Brownie with ice cream", "Brownie et sa glace", "Brownie mit Eis", "布朗尼配冰淇淋"),
    t("Brownie de chocolate y nueces con bola de helado de vainilla.", "Chocolate and walnut brownie with a scoop of vanilla ice cream.", "Brownie chocolat-noix et boule de glace vanille.", "Schokoladen-Walnuss-Brownie mit einer Kugel Vanilleeis.", "巧克力核桃布朗尼配一球香草冰淇淋。"),
    ["gluten", "eggs", "milk", "nuts"], ["vegetarian"]),
  item("postres", 400, t("Bolas de sésamo", "Sesame balls", "Boules de sésame", "Sesambällchen", "芝麻球"),
    t("Bolitas fritas de harina de arroz rellenas de judía roja y cubiertas de sésamo.", "Fried rice-flour balls filled with red bean and coated in sesame.", "Boules frites de farine de riz fourrées aux haricots rouges et enrobées de sésame.", "Frittierte Reismehlbällchen mit Rotbohnenfüllung und Sesamkruste.", "糯米粉炸团，内包红豆馅，外裹芝麻。"),
    ["sesame", "gluten"], ["vegan", "vegetarian"], { unitsLabel: "3 uds" }),
  item("postres", 400, t("Plátano frito con miel", "Fried banana with honey", "Banane frite au miel", "Gebackene Banane mit Honig", "蜂蜜炸香蕉"),
    t("Plátano en tempura crujiente con miel y sésamo.", "Banana in crispy tempura with honey and sesame.", "Banane en tempura croustillante, miel et sésame.", "Banane in knusprigem Tempurateig mit Honig und Sesam.", "香蕉裹酥脆天妇罗面衣，配蜂蜜和芝麻。"),
    ["gluten", "eggs", "sesame"], ["vegetarian"]),
];

export const PRODUCTS: ProductSeed[] = [...FOOD_PRODUCTS, ...DRINK_PRODUCTS, ...DESSERT_PRODUCTS];

// ---------------------------------------------------------------------------
// Holidays — Spain (national), Principado de Asturias (regional), Oviedo (local)
// Easter: 2026-04-05, 2027-03-28.
// ---------------------------------------------------------------------------

export const HOLIDAYS: HolidaySeed[] = [
  // ---- 2026 ----
  { date: "2026-01-01", name: "Año Nuevo", scope: "NATIONAL" },
  { date: "2026-01-06", name: "Epifanía del Señor", scope: "NATIONAL" },
  { date: "2026-04-02", name: "Jueves Santo", scope: "REGIONAL" },
  { date: "2026-04-03", name: "Viernes Santo", scope: "NATIONAL" },
  { date: "2026-05-01", name: "Fiesta del Trabajo", scope: "NATIONAL" },
  // Oviedo: Martes de Campo = Tuesday after Pentecost (Pentecost 2026-05-24).
  { date: "2026-05-26", name: "Martes de Campo", scope: "LOCAL" },
  { date: "2026-08-15", name: "Asunción de la Virgen", scope: "NATIONAL" },
  { date: "2026-09-08", name: "Día de Asturias", scope: "REGIONAL" },
  { date: "2026-09-21", name: "San Mateo", scope: "LOCAL" },
  { date: "2026-10-12", name: "Fiesta Nacional de España", scope: "NATIONAL" },
  // 1 Nov 2026 is a Sunday; the Asturias 2026 calendar (BOPA) moves it to Monday 2 Nov.
  { date: "2026-11-02", name: "Lunes siguiente a Todos los Santos", scope: "REGIONAL" },
  // 6 Dec 2026 is a Sunday; Asturias moves it to Monday 7 Dec.
  { date: "2026-12-07", name: "Lunes siguiente al Día de la Constitución", scope: "REGIONAL" },
  { date: "2026-12-08", name: "Inmaculada Concepción", scope: "NATIONAL" },
  { date: "2026-12-25", name: "Natividad del Señor", scope: "NATIONAL" },

  // ---- 2027 ----
  { date: "2027-01-01", name: "Año Nuevo", scope: "NATIONAL" },
  { date: "2027-01-06", name: "Epifanía del Señor", scope: "NATIONAL" },
  { date: "2027-03-25", name: "Jueves Santo", scope: "REGIONAL" },
  { date: "2027-03-26", name: "Viernes Santo", scope: "NATIONAL" },
  { date: "2027-05-01", name: "Fiesta del Trabajo", scope: "NATIONAL" },
  // Oviedo: Martes de Campo (Pentecost 2027-05-16).
  { date: "2027-05-18", name: "Martes de Campo", scope: "LOCAL" },
  // 15 Aug 2027 is a Sunday. The regional substitution (possibly Monday 16 Aug) depends on the
  // BOPA 2027 calendar; kept on its date until confirmed.
  { date: "2027-08-15", name: "Asunción de la Virgen", scope: "NATIONAL" },
  { date: "2027-09-08", name: "Día de Asturias", scope: "REGIONAL" },
  { date: "2027-09-21", name: "San Mateo", scope: "LOCAL" },
  { date: "2027-10-12", name: "Fiesta Nacional de España", scope: "NATIONAL" },
  { date: "2027-11-01", name: "Todos los Santos", scope: "NATIONAL" },
  { date: "2027-12-06", name: "Día de la Constitución Española", scope: "NATIONAL" },
  { date: "2027-12-08", name: "Inmaculada Concepción", scope: "NATIONAL" },
  { date: "2027-12-25", name: "Natividad del Señor", scope: "NATIONAL" },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const categoryKind = new Map(CATEGORIES.map((c) => [c.key, c.kind]));

export function productCount(): { food: number; drinks: number; desserts: number } {
  const counts = { food: 0, drinks: 0, desserts: 0 };
  for (const p of PRODUCTS) {
    const kind = categoryKind.get(p.categoryKey);
    if (kind === "FOOD") counts.food++;
    else if (kind === "DRINK") counts.drinks++;
    else if (kind === "DESSERT") counts.desserts++;
  }
  return counts;
}
