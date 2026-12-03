/**
 * Seed catalog for BuffetApp: allergens, dietary tags, KDS stations, categories,
 * products (food, drinks, desserts) and holidays (Spain + Principado de Asturias + Oviedo).
 *
 * Pure data module: no Prisma imports so it can be unit-tested and reused by the seed script.
 * Code identifiers are in English; customer-facing text is Spanish-first with en/fr/de translations.
 */

export type I18n = { es: string; en: string; fr: string; de: string };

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

const t = (es: string, en: string, fr: string, de: string): I18n => ({ es, en, fr, de });

// ---------------------------------------------------------------------------
// Allergens — Regulation (EU) No 1169/2011, Annex II (official wording per language version)
// ---------------------------------------------------------------------------

export const ALLERGENS: AllergenSeed[] = (
  [
  { code: "gluten", icon: "Wheat", name: t("Cereales con gluten", "Cereals containing gluten", "Céréales contenant du gluten", "Glutenhaltiges Getreide") },
  { code: "crustaceans", icon: "Shrimp", name: t("Crustáceos", "Crustaceans", "Crustacés", "Krebstiere") },
  { code: "eggs", icon: "Egg", name: t("Huevos", "Eggs", "Œufs", "Eier") },
  { code: "fish", icon: "Fish", name: t("Pescado", "Fish", "Poissons", "Fische") },
  { code: "peanuts", icon: "Bean", name: t("Cacahuetes", "Peanuts", "Arachides", "Erdnüsse") },
  { code: "soy", icon: "Sprout", name: t("Soja", "Soybeans", "Soja", "Soja") },
  { code: "milk", icon: "Milk", name: t("Leche", "Milk", "Lait", "Milch") },
  { code: "nuts", icon: "Nut", name: t("Frutos de cáscara", "Nuts", "Fruits à coque", "Schalenfrüchte") },
  { code: "celery", icon: "LeafyGreen", name: t("Apio", "Celery", "Céleri", "Sellerie") },
  { code: "mustard", icon: "Droplet", name: t("Mostaza", "Mustard", "Moutarde", "Senf") },
  { code: "sesame", icon: "CircleDot", name: t("Granos de sésamo", "Sesame seeds", "Graines de sésame", "Sesamsamen") },
  { code: "sulphites", icon: "Wine", name: t("Dióxido de azufre y sulfitos", "Sulphur dioxide and sulphites", "Anhydride sulfureux et sulfites", "Schwefeldioxid und Sulphite") },
  { code: "lupin", icon: "Flower2", name: t("Altramuces", "Lupin", "Lupin", "Lupinen") },
  { code: "molluscs", icon: "Shell", name: t("Moluscos", "Molluscs", "Mollusques", "Weichtiere") },
  ] satisfies Omit<AllergenSeed, "sortOrder">[]
).map((a, i) => ({ ...a, sortOrder: i + 1 }));

// ---------------------------------------------------------------------------
// Dietary tags
// ---------------------------------------------------------------------------

export const DIETARY_TAGS: TagSeed[] = (
  [
  { code: "vegetarian", icon: "Leaf", name: t("Vegetariano", "Vegetarian", "Végétarien", "Vegetarisch") },
  { code: "vegan", icon: "Vegan", name: t("Vegano", "Vegan", "Végan", "Vegan") },
  { code: "gluten_free", icon: "WheatOff", name: t("Sin gluten", "Gluten-free", "Sans gluten", "Glutenfrei") },
  { code: "spicy_1", icon: "Flame", name: t("Picante", "Spicy", "Épicé", "Scharf") },
  { code: "spicy_2", icon: "Flame", name: t("Muy picante", "Very spicy", "Très épicé", "Sehr scharf") },
  { code: "spicy_3", icon: "Flame", name: t("Extra picante", "Extra spicy", "Extra épicé", "Extra scharf") },
  { code: "new", icon: "Sparkles", name: t("Nuevo", "New", "Nouveau", "Neu") },
  { code: "recommended", icon: "ThumbsUp", name: t("Recomendado", "Recommended", "Recommandé", "Empfohlen") },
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
  { key: "entrantes", kind: "FOOD", station: "hot", range: [1, 9], icon: "Salad", name: t("Entrantes", "Starters", "Entrées", "Vorspeisen") },
  { key: "sopas", kind: "FOOD", station: "hot", range: [21, 23], icon: "Soup", name: t("Sopas", "Soups", "Soupes", "Suppen") },
  { key: "poke", kind: "FOOD", station: "sushi", range: [31, 33], icon: "Salad", name: t("Poke", "Poke", "Poke", "Poke") },
  { key: "chirashi", kind: "FOOD", station: "sushi", range: [34, 36], icon: "Fish", name: t("Chirashi", "Chirashi", "Chirashi", "Chirashi") },
  { key: "tartar", kind: "FOOD", station: "sushi", range: [39, 44], icon: "Fish", name: t("Tartar", "Tartare", "Tartare", "Tatar") },
  { key: "temaki", kind: "FOOD", station: "sushi", range: [50, 59], icon: "IceCreamCone", name: t("Temaki", "Temaki", "Temaki", "Temaki") },
  // 61–82 in the printed menu, but 71–73 belong to Onigiri: carpaccio/tataki use 61–70 and 74–82.
  { key: "carpaccio_tataki", kind: "FOOD", station: "sushi", range: [61, 82], icon: "Fish", name: t("Carpaccio y Tataki", "Carpaccio & Tataki", "Carpaccio et Tataki", "Carpaccio & Tataki") },
  { key: "onigiri", kind: "FOOD", station: "sushi", range: [71, 73], icon: "Triangle", name: t("Onigiri", "Onigiri", "Onigiri", "Onigiri") },
  { key: "uramaki", kind: "FOOD", station: "sushi", range: [91, 118], icon: "Torus", name: t("Uramaki", "Uramaki", "Uramaki", "Uramaki") },
  { key: "maki", kind: "FOOD", station: "sushi", range: [130, 144], icon: "Torus", name: t("Maki", "Maki", "Maki", "Maki") },
  { key: "gunkan", kind: "FOOD", station: "sushi", range: [150, 163], icon: "Cylinder", name: t("Gunkan", "Gunkan", "Gunkan", "Gunkan") },
  { key: "especiales", kind: "FOOD", station: "sushi", range: [171, 192], icon: "Sparkles", name: t("Especiales", "Specials", "Spécialités", "Spezialitäten") },
  { key: "nigiri", kind: "FOOD", station: "sushi", range: [193, 215], icon: "Fish", name: t("Nigiri", "Nigiri", "Nigiri", "Nigiri") },
  { key: "dim_sum", kind: "FOOD", station: "hot", range: [301, 308], icon: "CookingPot", name: t("Dim sum", "Dim sum", "Dim sum", "Dim Sum") },
  { key: "arroz", kind: "FOOD", station: "hot", range: [321, 326], icon: "Wheat", name: t("Arroz", "Rice", "Riz", "Reis") },
  { key: "tallarines", kind: "FOOD", station: "hot", range: [331, 336], icon: "Soup", name: t("Tallarines", "Noodles", "Nouilles", "Nudeln") },
  { key: "fritos", kind: "FOOD", station: "hot", range: [340, 369], icon: "Drumstick", name: t("Fritos", "Fried dishes", "Fritures", "Frittiertes") },
  { key: "teppanyaki", kind: "FOOD", station: "hot", range: [370, 378], icon: "Flame", name: t("Teppanyaki", "Teppanyaki", "Teppanyaki", "Teppanyaki") },
  { key: "salteados", kind: "FOOD", station: "hot", range: [380, 390], icon: "CookingPot", name: t("Salteados", "Stir-fries", "Sautés au wok", "Wokgerichte") },
  { key: "refrescos", kind: "DRINK", station: "bar", icon: "CupSoda", name: t("Refrescos", "Soft drinks", "Boissons fraîches", "Erfrischungsgetränke") },
  { key: "cervezas", kind: "DRINK", station: "bar", icon: "Beer", name: t("Cervezas", "Beers", "Bières", "Biere") },
  { key: "vinos", kind: "DRINK", station: "bar", icon: "Wine", name: t("Vinos", "Wines", "Vins", "Weine") },
  { key: "aguas", kind: "DRINK", station: "bar", icon: "GlassWater", name: t("Aguas", "Water", "Eaux", "Wasser") },
  { key: "cafes", kind: "DRINK", station: "bar", icon: "Coffee", name: t("Cafés e infusiones", "Coffee & tea", "Cafés et infusions", "Kaffee & Tee") },
  // Desserts are plated at the bar in most buffets.
  { key: "postres", kind: "DESSERT", station: "bar", icon: "CakeSlice", name: t("Postres", "Desserts", "Desserts", "Desserts") },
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
  food("entrantes", 1, t("Edamame", "Edamame", "Edamame", "Edamame"),
    t("Vainas de soja verde al vapor con escamas de sal marina.", "Steamed green soybean pods with sea salt flakes.", "Fèves de soja vertes à la vapeur et fleur de sel.", "Gedämpfte grüne Sojabohnen mit Meersalzflocken."),
    ["soy"], ["vegan", "vegetarian", "gluten_free"]),
  food("entrantes", 2, t("Ensalada de algas wakame", "Wakame seaweed salad", "Salade d'algues wakamé", "Wakame-Algensalat"),
    t("Algas wakame marinadas con aceite de sésamo y semillas tostadas.", "Wakame seaweed marinated in sesame oil with toasted seeds.", "Algues wakamé marinées à l'huile de sésame et graines grillées.", "Marinierte Wakame-Algen mit Sesamöl und gerösteten Samen."),
    ["sesame", "soy", "gluten"], ["vegan", "vegetarian"]),
  food("entrantes", 3, t("Ensalada de cangrejo", "Crab stick salad", "Salade de surimi", "Surimi-Salat"),
    t("Surimi desmigado con mayonesa japonesa, pepino y huevas de pez volador.", "Shredded crab sticks with Japanese mayonnaise, cucumber and flying-fish roe.", "Surimi effiloché, mayonnaise japonaise, concombre et œufs de poisson volant.", "Gezupfter Surimi mit japanischer Mayonnaise, Gurke und Fliegenfischrogen."),
    ["fish", "gluten", "eggs"]),
  food("entrantes", 4, t("Pan bao de cerdo", "Pork bao bun", "Pain bao au porc", "Bao-Bun mit Schwein"),
    t("Pan al vapor relleno de panceta glaseada con salsa hoisin y pepino.", "Steamed bun filled with glazed pork belly, hoisin sauce and cucumber.", "Pain vapeur garni de poitrine de porc laquée, sauce hoisin et concombre.", "Gedämpftes Brötchen mit glasiertem Schweinebauch, Hoisinsauce und Gurke."),
    ["gluten", "soy", "sesame"], [], { unitsLabel: "1 ud" }),
  food("entrantes", 5, t("Pan bao de pollo crujiente", "Crispy chicken bao bun", "Pain bao au poulet croustillant", "Bao-Bun mit knusprigem Hähnchen"),
    t("Pan al vapor con pollo crujiente, mayonesa picante y lombarda.", "Steamed bun with crispy chicken, spicy mayo and red cabbage.", "Pain vapeur au poulet croustillant, mayonnaise épicée et chou rouge.", "Gedämpftes Brötchen mit knusprigem Hähnchen, scharfer Mayo und Rotkohl."),
    ["gluten", "eggs", "soy"], ["spicy_1"], { unitsLabel: "1 ud" }),
  food("entrantes", 6, t("Rollitos de primavera", "Spring rolls", "Rouleaux de printemps", "Frühlingsrollen"),
    t("Rollitos crujientes de verduras con salsa agridulce.", "Crispy vegetable rolls served with sweet and sour sauce.", "Rouleaux croustillants aux légumes, sauce aigre-douce.", "Knusprige Gemüserollen mit süßsaurer Sauce."),
    ["gluten", "soy", "celery"], ["vegan", "vegetarian"], { unitsLabel: "2 uds" }),
  food("entrantes", 7, t("Tostadas de langostino", "Prawn toast", "Toasts aux crevettes", "Garnelentoast"),
    t("Pan crujiente cubierto de pasta de langostino y sésamo.", "Crispy toast topped with prawn paste and sesame.", "Pain croustillant nappé de farce de crevettes et de sésame.", "Knuspriges Brot mit Garnelenfarce und Sesam."),
    ["gluten", "crustaceans", "eggs", "sesame"], [], { unitsLabel: "4 uds" }),
  food("entrantes", 8, t("Alitas de pollo glaseadas", "Glazed chicken wings", "Ailes de poulet laquées", "Glasierte Hähnchenflügel"),
    t("Alitas de pollo caramelizadas con soja, miel y sésamo.", "Chicken wings caramelised with soy, honey and sesame.", "Ailes de poulet caramélisées au soja, miel et sésame.", "Mit Soja, Honig und Sesam karamellisierte Hähnchenflügel."),
    ["soy", "gluten", "sesame"], [], { unitsLabel: "4 uds" }),
  food("entrantes", 9, t("Ensalada de pepino sunomono", "Sunomono cucumber salad", "Salade de concombre sunomono", "Sunomono-Gurkensalat"),
    t("Pepino fresco en vinagreta de arroz con sésamo tostado.", "Fresh cucumber in rice vinegar dressing with toasted sesame.", "Concombre frais en vinaigrette de riz et sésame grillé.", "Frische Gurke in Reisessig-Dressing mit geröstetem Sesam."),
    ["sesame", "soy", "gluten"], ["vegan", "vegetarian"]),

  // --- Sopas (21–23) ---
  food("sopas", 21, t("Sopa miso", "Miso soup", "Soupe miso", "Misosuppe"),
    t("Caldo dashi con pasta de miso, tofu, alga wakame y cebolleta.", "Dashi broth with miso paste, tofu, wakame and spring onion.", "Bouillon dashi au miso, tofu, wakamé et ciboule.", "Dashi-Brühe mit Misopaste, Tofu, Wakame und Frühlingszwiebel."),
    ["soy", "fish", "gluten"]),
  food("sopas", 22, t("Sopa wonton", "Wonton soup", "Soupe wonton", "Wan-Tan-Suppe"),
    t("Caldo ligero con raviolis wonton de cerdo y langostino.", "Light broth with pork and prawn wonton dumplings.", "Bouillon léger aux raviolis wonton porc et crevettes.", "Leichte Brühe mit Wan-Tans aus Schwein und Garnelen."),
    ["gluten", "eggs", "soy", "crustaceans"]),
  food("sopas", 23, t("Sopa agripicante", "Hot and sour soup", "Soupe aigre-piquante", "Sauer-scharf-Suppe"),
    t("Sopa espesa con setas, tofu, bambú y huevo, entre ácida y picante.", "Thick soup with mushrooms, tofu, bamboo and egg, both tangy and spicy.", "Soupe épaisse aux champignons, tofu, bambou et œuf, acidulée et relevée.", "Gebundene Suppe mit Pilzen, Tofu, Bambus und Ei, säuerlich und scharf."),
    ["soy", "gluten", "eggs"], ["spicy_1"]),

  // --- Poke (31–33) ---
  food("poke", 31, t("Poke de salmón", "Salmon poke", "Poke au saumon", "Lachs-Poke"),
    t("Bol de arroz con salmón marinado, aguacate, edamame, mango y sésamo.", "Rice bowl with marinated salmon, avocado, edamame, mango and sesame.", "Bol de riz au saumon mariné, avocat, edamame, mangue et sésame.", "Reisbowl mit mariniertem Lachs, Avocado, Edamame, Mango und Sesam."),
    ["fish", "soy", "gluten", "sesame"], ["recommended"]),
  food("poke", 32, t("Poke de atún picante", "Spicy tuna poke", "Poke au thon épicé", "Scharfe Thunfisch-Poke"),
    t("Bol de arroz con atún, mayonesa picante, pepino, alga y cebolla crujiente.", "Rice bowl with tuna, spicy mayo, cucumber, seaweed and crispy onion.", "Bol de riz au thon, mayonnaise épicée, concombre, algues et oignon frit.", "Reisbowl mit Thunfisch, scharfer Mayo, Gurke, Algen und Röstzwiebeln."),
    ["fish", "soy", "gluten", "sesame", "eggs"], ["spicy_1"]),
  food("poke", 33, t("Poke de tofu", "Tofu poke", "Poke au tofu", "Tofu-Poke"),
    t("Bol de arroz con tofu marinado, aguacate, wakame, zanahoria y sésamo.", "Rice bowl with marinated tofu, avocado, wakame, carrot and sesame.", "Bol de riz au tofu mariné, avocat, wakamé, carotte et sésame.", "Reisbowl mit mariniertem Tofu, Avocado, Wakame, Karotte und Sesam."),
    ["soy", "gluten", "sesame"], ["vegan", "vegetarian"]),

  // --- Chirashi (34–36) ---
  food("chirashi", 34, t("Chirashi de salmón", "Salmon chirashi", "Chirashi au saumon", "Lachs-Chirashi"),
    t("Arroz de sushi cubierto de láminas de salmón fresco y huevas.", "Sushi rice topped with slices of fresh salmon and roe.", "Riz à sushi garni de tranches de saumon frais et d'œufs de saumon.", "Sushireis mit frischen Lachsscheiben und Lachskaviar."),
    ["fish"], ["gluten_free"]),
  food("chirashi", 35, t("Chirashi de atún", "Tuna chirashi", "Chirashi au thon", "Thunfisch-Chirashi"),
    t("Arroz de sushi con láminas de atún rojo, aguacate y cebollino.", "Sushi rice with slices of bluefin tuna, avocado and chives.", "Riz à sushi au thon rouge, avocat et ciboulette.", "Sushireis mit rotem Thunfisch, Avocado und Schnittlauch."),
    ["fish"], ["gluten_free"]),
  food("chirashi", 36, t("Chirashi de anguila", "Eel chirashi", "Chirashi à l'anguille", "Aal-Chirashi"),
    t("Arroz de sushi con anguila asada, salsa kabayaki y sésamo.", "Sushi rice with grilled eel, kabayaki sauce and sesame.", "Riz à sushi à l'anguille grillée, sauce kabayaki et sésame.", "Sushireis mit gegrilltem Aal, Kabayaki-Sauce und Sesam."),
    ["fish", "soy", "gluten", "sesame"]),

  // --- Tartar (39–44) ---
  food("tartar", 39, t("Tartar de salmón", "Salmon tartare", "Tartare de saumon", "Lachstatar"),
    t("Salmón picado a cuchillo con aguacate, cebolleta y aliño de soja.", "Hand-cut salmon with avocado, spring onion and soy dressing.", "Saumon coupé au couteau, avocat, ciboule et sauce soja.", "Handgeschnittener Lachs mit Avocado, Frühlingszwiebel und Soja-Dressing."),
    ["fish", "soy", "gluten", "sesame"]),
  food("tartar", 40, t("Tartar de atún", "Tuna tartare", "Tartare de thon", "Thunfischtatar"),
    t("Atún rojo picado con aguacate, sésamo y un toque de jengibre.", "Diced bluefin tuna with avocado, sesame and a hint of ginger.", "Thon rouge en dés, avocat, sésame et une touche de gingembre.", "Gewürfelter roter Thunfisch mit Avocado, Sesam und etwas Ingwer."),
    ["fish", "soy", "gluten", "sesame"]),
  food("tartar", 41, t("Tartar de salmón picante", "Spicy salmon tartare", "Tartare de saumon épicé", "Scharfes Lachstatar"),
    t("Salmón picado con mayonesa picante, cebollino y tempura crujiente.", "Diced salmon with spicy mayo, chives and crunchy tempura flakes.", "Saumon en dés, mayonnaise épicée, ciboulette et éclats de tempura.", "Gewürfelter Lachs mit scharfer Mayo, Schnittlauch und Tempura-Crunch."),
    ["fish", "eggs", "gluten"], ["spicy_1"]),
  food("tartar", 42, t("Tartar de atún picante", "Spicy tuna tartare", "Tartare de thon épicé", "Scharfes Thunfischtatar"),
    t("Atún con salsa sriracha, aguacate y sésamo negro.", "Tuna with sriracha sauce, avocado and black sesame.", "Thon à la sauce sriracha, avocat et sésame noir.", "Thunfisch mit Sriracha-Sauce, Avocado und schwarzem Sesam."),
    ["fish", "eggs", "sesame"], ["spicy_2"]),
  food("tartar", 43, t("Tartar de salmón y mango", "Salmon and mango tartare", "Tartare de saumon à la mangue", "Lachs-Mango-Tatar"),
    t("Salmón y mango en dados con salsa ponzu y cebolleta.", "Diced salmon and mango with ponzu sauce and spring onion.", "Dés de saumon et de mangue, sauce ponzu et ciboule.", "Lachs- und Mangowürfel mit Ponzu-Sauce und Frühlingszwiebel."),
    ["fish", "soy", "gluten"]),

  // --- Temaki (50–59) ---
  food("temaki", 50, t("Temaki de salmón", "Salmon temaki", "Temaki au saumon", "Lachs-Temaki"),
    t("Cono de alga nori relleno de arroz, salmón y aguacate.", "Nori cone filled with rice, salmon and avocado.", "Cornet d'algue nori garni de riz, saumon et avocat.", "Nori-Tüte gefüllt mit Reis, Lachs und Avocado."),
    ["fish", "sesame"], [], { unitsLabel: "1 ud" }),
  food("temaki", 51, t("Temaki de atún", "Tuna temaki", "Temaki au thon", "Thunfisch-Temaki"),
    t("Cono de alga nori con arroz, atún rojo y pepino.", "Nori cone with rice, bluefin tuna and cucumber.", "Cornet de nori au riz, thon rouge et concombre.", "Nori-Tüte mit Reis, rotem Thunfisch und Gurke."),
    ["fish", "sesame"], [], { unitsLabel: "1 ud" }),
  food("temaki", 52, t("Temaki california", "California temaki", "Temaki california", "California-Temaki"),
    t("Cono de nori con surimi, aguacate, pepino y mayonesa japonesa.", "Nori cone with crab stick, avocado, cucumber and Japanese mayo.", "Cornet de nori au surimi, avocat, concombre et mayonnaise japonaise.", "Nori-Tüte mit Surimi, Avocado, Gurke und japanischer Mayo."),
    ["fish", "gluten", "eggs", "sesame"], [], { unitsLabel: "1 ud" }),
  food("temaki", 53, t("Temaki de langostino tempura", "Prawn tempura temaki", "Temaki crevette tempura", "Garnelen-Tempura-Temaki"),
    t("Cono de nori con langostino en tempura, aguacate y salsa teriyaki.", "Nori cone with tempura prawn, avocado and teriyaki sauce.", "Cornet de nori à la crevette tempura, avocat et sauce teriyaki.", "Nori-Tüte mit Tempura-Garnele, Avocado und Teriyaki-Sauce."),
    ["crustaceans", "gluten", "eggs", "soy"], [], { unitsLabel: "1 ud" }),
  food("temaki", 54, t("Temaki de salmón picante", "Spicy salmon temaki", "Temaki saumon épicé", "Scharfes Lachs-Temaki"),
    t("Cono de nori con salmón en salsa picante y cebollino.", "Nori cone with salmon in spicy sauce and chives.", "Cornet de nori au saumon en sauce épicée et ciboulette.", "Nori-Tüte mit Lachs in scharfer Sauce und Schnittlauch."),
    ["fish", "eggs"], ["spicy_1"], { unitsLabel: "1 ud" }),

  // --- Carpaccio y Tataki (61–70, 74–82) ---
  food("carpaccio_tataki", 61, t("Carpaccio de salmón", "Salmon carpaccio", "Carpaccio de saumon", "Lachs-Carpaccio"),
    t("Finas láminas de salmón con salsa ponzu, aceite de oliva y cebollino.", "Thin salmon slices with ponzu sauce, olive oil and chives.", "Fines tranches de saumon, sauce ponzu, huile d'olive et ciboulette.", "Hauchdünner Lachs mit Ponzu-Sauce, Olivenöl und Schnittlauch."),
    ["fish", "soy", "gluten"]),
  food("carpaccio_tataki", 62, t("Carpaccio de atún", "Tuna carpaccio", "Carpaccio de thon", "Thunfisch-Carpaccio"),
    t("Atún rojo laminado con vinagreta de soja y jengibre.", "Sliced bluefin tuna with soy and ginger vinaigrette.", "Thon rouge en lamelles, vinaigrette soja-gingembre.", "Aufgeschnittener roter Thunfisch mit Soja-Ingwer-Vinaigrette."),
    ["fish", "soy", "gluten"]),
  food("carpaccio_tataki", 63, t("Carpaccio de pez mantequilla", "Butterfish carpaccio", "Carpaccio de poisson beurre", "Butterfisch-Carpaccio"),
    t("Pez mantequilla en láminas con trufa, lima y escamas de sal.", "Sliced butterfish with truffle, lime and salt flakes.", "Poisson beurre en lamelles, truffe, citron vert et fleur de sel.", "Butterfisch in Scheiben mit Trüffel, Limette und Salzflocken."),
    ["fish"], ["gluten_free"]),
  food("carpaccio_tataki", 64, t("Tataki de salmón", "Salmon tataki", "Tataki de saumon", "Lachs-Tataki"),
    t("Salmón marcado a la llama con costra de sésamo y salsa ponzu.", "Seared salmon with a sesame crust and ponzu sauce.", "Saumon snacké en croûte de sésame, sauce ponzu.", "Kurz angebratener Lachs in Sesamkruste mit Ponzu-Sauce."),
    ["fish", "sesame", "soy", "gluten"]),
  food("carpaccio_tataki", 65, t("Tataki de atún", "Tuna tataki", "Tataki de thon", "Thunfisch-Tataki"),
    t("Atún rojo sellado con sésamo, reducción de soja y cebolla frita.", "Seared bluefin tuna with sesame, soy reduction and fried onion.", "Thon rouge saisi au sésame, réduction de soja et oignon frit.", "Angebratener roter Thunfisch mit Sesam, Soja-Reduktion und Röstzwiebeln."),
    ["fish", "sesame", "soy", "gluten"], ["recommended"]),
  food("carpaccio_tataki", 74, t("Carpaccio de pulpo", "Octopus carpaccio", "Carpaccio de poulpe", "Oktopus-Carpaccio"),
    t("Pulpo cocido en láminas finas con pimentón, aceite y lima.", "Thinly sliced cooked octopus with paprika, olive oil and lime.", "Poulpe cuit en fines tranches, paprika, huile d'olive et citron vert.", "Hauchdünner gekochter Oktopus mit Paprika, Olivenöl und Limette."),
    ["molluscs"], ["gluten_free"]),
  food("carpaccio_tataki", 75, t("Tataki de ternera", "Beef tataki", "Tataki de bœuf", "Rindfleisch-Tataki"),
    t("Lomo de ternera sellado con salsa de soja, ajo y cebollino.", "Seared beef sirloin with soy sauce, garlic and chives.", "Faux-filet de bœuf saisi, sauce soja, ail et ciboulette.", "Angebratenes Rinderfilet mit Sojasauce, Knoblauch und Schnittlauch."),
    ["soy", "gluten", "sesame"]),

  // --- Onigiri (71–73) ---
  food("onigiri", 71, t("Onigiri de salmón", "Salmon onigiri", "Onigiri au saumon", "Lachs-Onigiri"),
    t("Triángulo de arroz relleno de salmón y envuelto en alga nori.", "Rice triangle filled with salmon and wrapped in nori.", "Triangle de riz farci au saumon et enveloppé de nori.", "Reisdreieck mit Lachsfüllung in Nori-Alge."),
    ["fish", "sesame"], [], { unitsLabel: "1 ud" }),
  food("onigiri", 72, t("Onigiri de atún con mayonesa", "Tuna mayo onigiri", "Onigiri thon-mayonnaise", "Thunfisch-Mayo-Onigiri"),
    t("Triángulo de arroz relleno de atún con mayonesa japonesa.", "Rice triangle filled with tuna and Japanese mayonnaise.", "Triangle de riz farci au thon et à la mayonnaise japonaise.", "Reisdreieck mit Thunfisch und japanischer Mayonnaise."),
    ["fish", "eggs"], [], { unitsLabel: "1 ud" }),
  food("onigiri", 73, t("Onigiri de alga kombu", "Kombu onigiri", "Onigiri au kombu", "Kombu-Onigiri"),
    t("Triángulo de arroz con alga kombu guisada en soja y mirin.", "Rice triangle with kombu seaweed simmered in soy and mirin.", "Triangle de riz au kombu mijoté au soja et mirin.", "Reisdreieck mit in Soja und Mirin geschmorter Kombu-Alge."),
    ["soy", "gluten"], ["vegan", "vegetarian"], { unitsLabel: "1 ud" }),

  // --- Uramaki (91–118) ---
  food("uramaki", 91, t("Ura sake", "Ura sake", "Ura sake", "Ura Sake"),
    t("Uramaki de salmón y aguacate rebozado en sésamo.", "Inside-out roll with salmon and avocado coated in sesame.", "Maki inversé au saumon et avocat enrobé de sésame.", "Inside-Out-Rolle mit Lachs und Avocado in Sesam."),
    ["fish", "sesame"], ["recommended", "gluten_free"], { unitsLabel: "8 uds" }),
  food("uramaki", 92, t("Ura maguro", "Ura maguro", "Ura maguro", "Ura Maguro"),
    t("Uramaki de atún rojo y aguacate con sésamo tostado.", "Inside-out roll with bluefin tuna, avocado and toasted sesame.", "Maki inversé au thon rouge, avocat et sésame grillé.", "Inside-Out-Rolle mit rotem Thunfisch, Avocado und Röstsesam."),
    ["fish", "sesame"], ["gluten_free"], { unitsLabel: "8 uds" }),
  food("uramaki", 93, t("California roll", "California roll", "California roll", "California Roll"),
    t("Uramaki de surimi, pepino, aguacate y mayonesa cubierto de huevas de pez volador.", "Inside-out roll with crab stick, cucumber, avocado and mayo topped with flying-fish roe.", "Maki inversé surimi, concombre, avocat et mayonnaise, nappé d'œufs de poisson volant.", "Inside-Out-Rolle mit Surimi, Gurke, Avocado und Mayo, belegt mit Fliegenfischrogen."),
    ["fish", "gluten", "eggs", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 94, t("Ura ebi tempura", "Ebi tempura roll", "Ura ebi tempura", "Ura Ebi Tempura"),
    t("Uramaki de langostino en tempura y aguacate con salsa teriyaki.", "Inside-out roll with tempura prawn and avocado, drizzled with teriyaki.", "Maki inversé à la crevette tempura et avocat, sauce teriyaki.", "Inside-Out-Rolle mit Tempura-Garnele und Avocado, mit Teriyaki-Sauce."),
    ["crustaceans", "gluten", "eggs", "soy", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 95, t("Ura sake cheese", "Salmon cream cheese roll", "Ura saumon fromage frais", "Ura Lachs-Frischkäse"),
    t("Uramaki de salmón y queso crema con sésamo.", "Inside-out roll with salmon and cream cheese, coated in sesame.", "Maki inversé au saumon et fromage frais, enrobé de sésame.", "Inside-Out-Rolle mit Lachs und Frischkäse in Sesam."),
    ["fish", "milk", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 96, t("Ura spicy tuna", "Spicy tuna roll", "Ura thon épicé", "Ura Spicy Tuna"),
    t("Uramaki de atún con mayonesa picante y cebollino.", "Inside-out roll with tuna, spicy mayo and chives.", "Maki inversé au thon, mayonnaise épicée et ciboulette.", "Inside-Out-Rolle mit Thunfisch, scharfer Mayo und Schnittlauch."),
    ["fish", "eggs", "sesame"], ["spicy_2"], { unitsLabel: "8 uds" }),
  food("uramaki", 97, t("Ura sake flambeado", "Flamed salmon roll", "Ura saumon flambé", "Ura mit flambiertem Lachs"),
    t("Uramaki cubierto de salmón flambeado con salsa teriyaki y mayonesa.", "Inside-out roll topped with torched salmon, teriyaki sauce and mayo.", "Maki inversé nappé de saumon flambé, sauce teriyaki et mayonnaise.", "Inside-Out-Rolle mit flambiertem Lachs, Teriyaki-Sauce und Mayo."),
    ["fish", "soy", "gluten", "eggs", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 98, t("Ura vegetal", "Veggie roll", "Ura végétarien", "Ura Gemüse"),
    t("Uramaki de pepino, aguacate y zanahoria con sésamo.", "Inside-out roll with cucumber, avocado and carrot in sesame.", "Maki inversé concombre, avocat et carotte au sésame.", "Inside-Out-Rolle mit Gurke, Avocado und Karotte in Sesam."),
    ["sesame"], ["vegan", "vegetarian", "gluten_free"], { unitsLabel: "8 uds" }),
  food("uramaki", 99, t("Ura dragón", "Dragon roll", "Dragon roll", "Dragon Roll"),
    t("Langostino en tempura cubierto de anguila y aguacate con salsa unagi.", "Tempura prawn roll topped with eel and avocado, finished with unagi sauce.", "Crevette tempura recouverte d'anguille et d'avocat, sauce unagi.", "Tempura-Garnele belegt mit Aal und Avocado, mit Unagi-Sauce."),
    ["crustaceans", "gluten", "eggs", "fish", "soy", "sesame"], ["recommended"], { unitsLabel: "8 uds" }),
  food("uramaki", 100, t("Ura sake mango", "Salmon mango roll", "Ura saumon mangue", "Ura Lachs-Mango"),
    t("Uramaki de salmón y aguacate cubierto de mango y salsa de maracuyá.", "Salmon and avocado roll topped with mango and passion-fruit sauce.", "Maki inversé saumon-avocat nappé de mangue et sauce passion.", "Lachs-Avocado-Rolle mit Mango und Maracujasauce."),
    ["fish", "sesame"], ["new", "gluten_free"], { unitsLabel: "8 uds" }),
  food("uramaki", 101, t("Ura pollo crujiente", "Crispy chicken roll", "Ura poulet croustillant", "Ura Knusperhähnchen"),
    t("Uramaki de pollo empanado, lechuga y mayonesa japonesa.", "Inside-out roll with breaded chicken, lettuce and Japanese mayo.", "Maki inversé au poulet pané, laitue et mayonnaise japonaise.", "Inside-Out-Rolle mit paniertem Hähnchen, Salat und japanischer Mayo."),
    ["gluten", "eggs", "sesame", "soy"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 102, t("Ura unagi", "Eel roll", "Ura anguille", "Ura Aal"),
    t("Uramaki de anguila asada y pepino con salsa kabayaki.", "Inside-out roll with grilled eel and cucumber, kabayaki sauce.", "Maki inversé à l'anguille grillée et concombre, sauce kabayaki.", "Inside-Out-Rolle mit gegrilltem Aal und Gurke, Kabayaki-Sauce."),
    ["fish", "soy", "gluten", "sesame"], [], { unitsLabel: "8 uds" }),
  food("uramaki", 103, t("Ura crunchy", "Crunchy roll", "Ura croustillant", "Ura Crunchy"),
    t("Uramaki de salmón y aguacate cubierto de cebolla crujiente.", "Salmon and avocado roll topped with crispy fried onion.", "Maki inversé saumon-avocat recouvert d'oignon croustillant.", "Lachs-Avocado-Rolle mit knusprigen Röstzwiebeln."),
    ["fish", "gluten", "sesame"], [], { unitsLabel: "8 uds" }),

  // --- Maki (130–144) ---
  food("maki", 130, t("Maki de salmón", "Salmon maki", "Maki au saumon", "Lachs-Maki"),
    t("Rollito fino de alga nori con salmón fresco.", "Thin nori roll filled with fresh salmon.", "Petit rouleau de nori au saumon frais.", "Dünne Nori-Rolle mit frischem Lachs."),
    ["fish"], ["gluten_free"], { unitsLabel: "6 uds" }),
  food("maki", 131, t("Maki de atún", "Tuna maki", "Maki au thon", "Thunfisch-Maki"),
    t("Rollito fino de alga nori con atún rojo.", "Thin nori roll filled with bluefin tuna.", "Petit rouleau de nori au thon rouge.", "Dünne Nori-Rolle mit rotem Thunfisch."),
    ["fish"], ["gluten_free"], { unitsLabel: "6 uds" }),
  food("maki", 132, t("Maki de pepino", "Cucumber maki", "Maki au concombre", "Gurken-Maki"),
    t("Rollito fino de nori con pepino crujiente.", "Thin nori roll with crunchy cucumber.", "Petit rouleau de nori au concombre croquant.", "Dünne Nori-Rolle mit knackiger Gurke."),
    [], ["vegan", "vegetarian", "gluten_free"], { unitsLabel: "6 uds" }),
  food("maki", 133, t("Maki de aguacate", "Avocado maki", "Maki à l'avocat", "Avocado-Maki"),
    t("Rollito fino de nori con aguacate maduro.", "Thin nori roll with ripe avocado.", "Petit rouleau de nori à l'avocat mûr.", "Dünne Nori-Rolle mit reifer Avocado."),
    [], ["vegan", "vegetarian", "gluten_free"], { unitsLabel: "6 uds" }),
  food("maki", 134, t("Maki de surimi", "Crab stick maki", "Maki au surimi", "Surimi-Maki"),
    t("Rollito fino de nori con barrita de surimi.", "Thin nori roll with a crab stick.", "Petit rouleau de nori au surimi.", "Dünne Nori-Rolle mit Surimi."),
    ["fish", "gluten", "eggs"], [], { unitsLabel: "6 uds" }),
  food("maki", 135, t("Maki de salmón y queso", "Salmon and cheese maki", "Maki saumon-fromage", "Lachs-Käse-Maki"),
    t("Rollito de nori con salmón y queso crema.", "Nori roll with salmon and cream cheese.", "Rouleau de nori au saumon et fromage frais.", "Nori-Rolle mit Lachs und Frischkäse."),
    ["fish", "milk"], ["gluten_free"], { unitsLabel: "6 uds" }),

  // --- Gunkan (150–163) ---
  food("gunkan", 150, t("Gunkan de salmón", "Salmon gunkan", "Gunkan au saumon", "Lachs-Gunkan"),
    t("Bocado de arroz rodeado de nori y coronado con salmón picado.", "Rice morsel wrapped in nori and topped with chopped salmon.", "Bouchée de riz entourée de nori et garnie de saumon haché.", "Reishappen im Nori-Mantel mit gehacktem Lachs."),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("gunkan", 151, t("Gunkan de salmón picante", "Spicy salmon gunkan", "Gunkan saumon épicé", "Scharfes Lachs-Gunkan"),
    t("Gunkan de salmón con mayonesa picante y cebollino.", "Salmon gunkan with spicy mayo and chives.", "Gunkan au saumon, mayonnaise épicée et ciboulette.", "Lachs-Gunkan mit scharfer Mayo und Schnittlauch."),
    ["fish", "eggs"], ["spicy_1"], { unitsLabel: "2 uds" }),
  food("gunkan", 152, t("Gunkan de atún picante", "Spicy tuna gunkan", "Gunkan thon épicé", "Scharfes Thunfisch-Gunkan"),
    t("Gunkan de atún picado con salsa picante y sésamo.", "Chopped tuna gunkan with spicy sauce and sesame.", "Gunkan de thon haché, sauce épicée et sésame.", "Gunkan mit gehacktem Thunfisch, scharfer Sauce und Sesam."),
    ["fish", "eggs", "sesame"], ["spicy_1"], { unitsLabel: "2 uds" }),
  food("gunkan", 153, t("Gunkan de huevas de salmón", "Salmon roe gunkan", "Gunkan aux œufs de saumon", "Lachskaviar-Gunkan"),
    t("Gunkan coronado con ikura marinada en soja.", "Gunkan topped with soy-marinated salmon roe (ikura).", "Gunkan garni d'ikura marinée au soja.", "Gunkan mit in Soja marinierten Lachseiern (Ikura)."),
    ["fish", "soy", "gluten"], [], { unitsLabel: "2 uds" }),
  food("gunkan", 154, t("Gunkan de pez mantequilla flambeado", "Flamed butterfish gunkan", "Gunkan poisson beurre flambé", "Gunkan mit flambiertem Butterfisch"),
    t("Pez mantequilla flambeado con salsa teriyaki y mayonesa.", "Torched butterfish with teriyaki sauce and mayo.", "Poisson beurre flambé, sauce teriyaki et mayonnaise.", "Flambierter Butterfisch mit Teriyaki-Sauce und Mayo."),
    ["fish", "soy", "gluten", "eggs"], [], { unitsLabel: "2 uds" }),
  food("gunkan", 155, t("Gunkan de vieira", "Scallop gunkan", "Gunkan à la Saint-Jacques", "Jakobsmuschel-Gunkan"),
    t("Gunkan de vieira picada con mayonesa de yuzu y tobiko.", "Gunkan of chopped scallop with yuzu mayo and tobiko.", "Gunkan de Saint-Jacques hachée, mayonnaise au yuzu et tobiko.", "Gunkan mit gehackter Jakobsmuschel, Yuzu-Mayo und Tobiko."),
    ["molluscs", "eggs", "fish"], ["new"], { unitsLabel: "2 uds" }),

  // --- Especiales (171–192) ---
  food("especiales", 171, t("Barco mixto 12 piezas", "Mixed sushi boat (12 pcs)", "Bateau mixte 12 pièces", "Gemischtes Sushi-Boot (12 Stück)"),
    t("Selección del chef de nigiris, uramakis y makis variados.", "Chef's selection of assorted nigiri, uramaki and maki.", "Sélection du chef de nigiris, uramakis et makis variés.", "Auswahl des Küchenchefs aus Nigiri, Uramaki und Maki."),
    ["fish", "crustaceans", "gluten", "eggs", "sesame", "milk"], [], { unitsLabel: "12 uds", ...MIXED }),
  food("especiales", 172, t("Combinado de nigiris", "Assorted nigiri", "Assortiment de nigiris", "Nigiri-Auswahl"),
    t("Ocho nigiris variados de salmón, atún, pez mantequilla y langostino.", "Eight assorted nigiri of salmon, tuna, butterfish and prawn.", "Huit nigiris variés : saumon, thon, poisson beurre et crevette.", "Acht gemischte Nigiri mit Lachs, Thunfisch, Butterfisch und Garnele."),
    ["fish", "crustaceans"], ["gluten_free"], { unitsLabel: "8 uds", ...MIXED }),
  food("especiales", 173, t("Combinado de makis", "Assorted maki", "Assortiment de makis", "Maki-Auswahl"),
    t("Doce makis variados de salmón, atún, surimi y pepino.", "Twelve assorted maki of salmon, tuna, crab stick and cucumber.", "Douze makis variés : saumon, thon, surimi et concombre.", "Zwölf gemischte Maki mit Lachs, Thunfisch, Surimi und Gurke."),
    ["fish", "gluten", "eggs"], [], { unitsLabel: "12 uds", ...MIXED }),
  food("especiales", 174, t("Sashimi variado", "Assorted sashimi", "Assortiment de sashimis", "Sashimi-Auswahl"),
    t("Láminas de salmón, atún y pez mantequilla cortadas al momento.", "Freshly cut slices of salmon, tuna and butterfish.", "Tranches de saumon, thon et poisson beurre coupées minute.", "Frisch geschnittene Scheiben von Lachs, Thunfisch und Butterfisch."),
    ["fish"], ["gluten_free"], { unitsLabel: "12 uds", ...MIXED }),
  food("especiales", 175, t("Ostra con ponzu", "Oyster with ponzu", "Huître au ponzu", "Auster mit Ponzu"),
    t("Ostra fresca con salsa ponzu, cebolleta y un toque de lima.", "Fresh oyster with ponzu sauce, spring onion and a touch of lime.", "Huître fraîche, sauce ponzu, ciboule et une touche de citron vert.", "Frische Auster mit Ponzu-Sauce, Frühlingszwiebel und etwas Limette."),
    ["molluscs", "soy", "gluten", "fish"], [], { unitsLabel: "1 ud" }),
  food("especiales", 176, t("Sashimi de salmón", "Salmon sashimi", "Sashimi de saumon", "Lachs-Sashimi"),
    t("Cinco láminas de salmón noruego cortadas al momento.", "Five slices of Norwegian salmon, freshly cut.", "Cinq tranches de saumon norvégien coupées minute.", "Fünf frisch geschnittene Scheiben norwegischer Lachs."),
    ["fish"], ["gluten_free"], { unitsLabel: "5 uds" }),
  food("especiales", 177, t("Sashimi de atún", "Tuna sashimi", "Sashimi de thon", "Thunfisch-Sashimi"),
    t("Cinco láminas de atún rojo cortadas al momento.", "Five slices of bluefin tuna, freshly cut.", "Cinq tranches de thon rouge coupées minute.", "Fünf frisch geschnittene Scheiben roter Thunfisch."),
    ["fish"], ["gluten_free"], { unitsLabel: "5 uds" }),
  food("especiales", 178, t("Roll de salmón trufado", "Truffled salmon roll", "Roll au saumon truffé", "Trüffel-Lachs-Rolle"),
    t("Uramaki de langostino y queso crema cubierto de salmón flambeado con mayonesa de trufa.", "Prawn and cream cheese roll topped with torched salmon and truffle mayo.", "Roll crevette-fromage frais recouvert de saumon flambé et mayonnaise à la truffe.", "Rolle mit Garnele und Frischkäse, belegt mit flambiertem Lachs und Trüffel-Mayo."),
    ["fish", "crustaceans", "milk", "eggs", "sesame"], ["new"], { unitsLabel: "8 uds" }),
  food("especiales", 179, t("Vieira flambeada", "Flamed scallop", "Saint-Jacques flambée", "Flambierte Jakobsmuschel"),
    t("Vieira en su concha flambeada con mantequilla y salsa de soja.", "Scallop in its shell, torched with butter and soy sauce.", "Saint-Jacques dans sa coquille flambée au beurre et à la sauce soja.", "Jakobsmuschel in der Schale, flambiert mit Butter und Sojasauce."),
    ["molluscs", "milk", "soy", "gluten"], [], { unitsLabel: "1 ud" }),
  food("especiales", 180, t("Usuzukuri de lubina", "Sea bass usuzukuri", "Usuzukuri de bar", "Wolfsbarsch-Usuzukuri"),
    t("Lubina en láminas finísimas con ponzu y aceite de sésamo.", "Paper-thin sea bass slices with ponzu and sesame oil.", "Bar en tranches très fines, ponzu et huile de sésame.", "Hauchdünner Wolfsbarsch mit Ponzu und Sesamöl."),
    ["fish", "soy", "gluten", "sesame"]),
  food("especiales", 181, t("Bombón de salmón", "Salmon bonbon", "Bonbon de saumon", "Lachs-Praline"),
    t("Salmón relleno de queso crema y surimi, gratinado con salsa teriyaki.", "Salmon wrapped around cream cheese and crab stick, glazed with teriyaki.", "Saumon farci de fromage frais et surimi, gratiné à la sauce teriyaki.", "Lachs gefüllt mit Frischkäse und Surimi, mit Teriyaki gratiniert."),
    ["fish", "milk", "gluten", "eggs", "soy"], [], { unitsLabel: "2 uds" }),

  // --- Nigiri (193–215) ---
  food("nigiri", 193, t("Nigiri de salmón", "Salmon nigiri", "Nigiri au saumon", "Lachs-Nigiri"),
    t("Bola de arroz de sushi con lámina de salmón fresco.", "Hand-pressed sushi rice topped with fresh salmon.", "Riz à sushi façonné à la main surmonté de saumon frais.", "Handgeformter Sushireis mit frischem Lachs."),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 194, t("Nigiri de atún", "Tuna nigiri", "Nigiri au thon", "Thunfisch-Nigiri"),
    t("Arroz de sushi con lámina de atún rojo.", "Sushi rice topped with bluefin tuna.", "Riz à sushi surmonté de thon rouge.", "Sushireis mit rotem Thunfisch."),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 195, t("Nigiri de pez mantequilla", "Butterfish nigiri", "Nigiri au poisson beurre", "Butterfisch-Nigiri"),
    t("Arroz de sushi con pez mantequilla y escamas de sal.", "Sushi rice topped with butterfish and salt flakes.", "Riz à sushi au poisson beurre et fleur de sel.", "Sushireis mit Butterfisch und Salzflocken."),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 196, t("Nigiri de langostino", "Prawn nigiri", "Nigiri à la crevette", "Garnelen-Nigiri"),
    t("Arroz de sushi con langostino cocido abierto en mariposa.", "Sushi rice topped with a butterflied cooked prawn.", "Riz à sushi surmonté d'une crevette cuite ouverte en papillon.", "Sushireis mit aufgeschnittener gekochter Garnele."),
    ["crustaceans"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 197, t("Nigiri de anguila", "Eel nigiri", "Nigiri à l'anguille", "Aal-Nigiri"),
    t("Anguila asada sobre arroz con salsa kabayaki y sésamo.", "Grilled eel on rice with kabayaki sauce and sesame.", "Anguille grillée sur riz, sauce kabayaki et sésame.", "Gegrillter Aal auf Reis mit Kabayaki-Sauce und Sesam."),
    ["fish", "soy", "gluten", "sesame"], [], { unitsLabel: "2 uds" }),
  food("nigiri", 198, t("Nigiri de tamago", "Tamago nigiri", "Nigiri tamago", "Tamago-Nigiri"),
    t("Tortilla japonesa dulce sobre arroz atada con alga nori.", "Sweet Japanese omelette on rice, tied with a nori strip.", "Omelette japonaise sucrée sur riz, nouée d'une bande de nori.", "Süßes japanisches Omelett auf Reis mit Nori-Streifen."),
    ["eggs", "soy", "gluten"], ["vegetarian"], { unitsLabel: "2 uds" }),
  food("nigiri", 199, t("Nigiri de salmón flambeado", "Flamed salmon nigiri", "Nigiri saumon flambé", "Nigiri mit flambiertem Lachs"),
    t("Salmón flambeado con salsa teriyaki y mayonesa sobre arroz.", "Torched salmon with teriyaki sauce and mayo on rice.", "Saumon flambé, sauce teriyaki et mayonnaise sur riz.", "Flambierter Lachs mit Teriyaki-Sauce und Mayo auf Reis."),
    ["fish", "soy", "gluten", "eggs"], [], { unitsLabel: "2 uds" }),
  food("nigiri", 200, t("Nigiri de pulpo", "Octopus nigiri", "Nigiri au poulpe", "Oktopus-Nigiri"),
    t("Pulpo cocido en lámina sobre arroz de sushi.", "Slice of cooked octopus on sushi rice.", "Tranche de poulpe cuit sur riz à sushi.", "Gekochte Oktopusscheibe auf Sushireis."),
    ["molluscs"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 201, t("Nigiri de toro", "Toro nigiri", "Nigiri de toro", "Toro-Nigiri"),
    t("Ventresca de atún rojo, la parte más jugosa, sobre arroz de sushi.", "Bluefin tuna belly, the richest cut, on sushi rice.", "Ventrèche de thon rouge, la partie la plus fondante, sur riz à sushi.", "Bauchfleisch vom roten Thunfisch, das zarteste Stück, auf Sushireis."),
    ["fish"], ["recommended", "gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 202, t("Nigiri de pez mantequilla con trufa", "Truffled butterfish nigiri", "Nigiri poisson beurre à la truffe", "Butterfisch-Nigiri mit Trüffel"),
    t("Pez mantequilla flambeado con aceite de trufa y sal en escamas.", "Torched butterfish with truffle oil and flaky salt.", "Poisson beurre flambé, huile de truffe et fleur de sel.", "Flambierter Butterfisch mit Trüffelöl und Flockensalz."),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 203, t("Nigiri de aguacate", "Avocado nigiri", "Nigiri à l'avocat", "Avocado-Nigiri"),
    t("Láminas de aguacate sobre arroz de sushi con sésamo.", "Avocado slices on sushi rice with sesame.", "Tranches d'avocat sur riz à sushi et sésame.", "Avocadoscheiben auf Sushireis mit Sesam."),
    ["sesame"], ["vegan", "vegetarian", "gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 204, t("Nigiri de lubina", "Sea bass nigiri", "Nigiri au bar", "Wolfsbarsch-Nigiri"),
    t("Lubina fresca con ralladura de lima sobre arroz.", "Fresh sea bass with lime zest on rice.", "Bar frais au zeste de citron vert sur riz.", "Frischer Wolfsbarsch mit Limettenabrieb auf Reis."),
    ["fish"], ["gluten_free"], { unitsLabel: "2 uds" }),
  food("nigiri", 205, t("Nigiri de vieira", "Scallop nigiri", "Nigiri à la Saint-Jacques", "Jakobsmuschel-Nigiri"),
    t("Vieira cruda en lámina con un toque de yuzu.", "Raw scallop slice with a touch of yuzu.", "Lamelle de Saint-Jacques crue et une touche de yuzu.", "Rohe Jakobsmuschelscheibe mit etwas Yuzu."),
    ["molluscs"], ["gluten_free"], { unitsLabel: "2 uds" }),

  // --- Dim sum (301–308) ---
  food("dim_sum", 301, t("Gyozas de pollo", "Chicken gyozas", "Gyozas au poulet", "Hähnchen-Gyoza"),
    t("Empanadillas japonesas de pollo a la plancha con salsa de soja y vinagre.", "Pan-fried Japanese chicken dumplings with soy and vinegar dip.", "Raviolis japonais au poulet poêlés, sauce soja-vinaigre.", "Gebratene japanische Teigtaschen mit Hähnchen und Soja-Essig-Dip."),
    ["gluten", "soy", "sesame"], ["recommended"], { unitsLabel: "4 uds" }),
  food("dim_sum", 302, t("Gyozas de cerdo", "Pork gyozas", "Gyozas au porc", "Schweinefleisch-Gyoza"),
    t("Empanadillas de cerdo y col a la plancha, crujientes por la base.", "Pork and cabbage dumplings, pan-fried until crisp underneath.", "Raviolis porc et chou poêlés, croustillants dessous.", "Teigtaschen mit Schwein und Kohl, unten knusprig gebraten."),
    ["gluten", "soy", "sesame"], [], { unitsLabel: "4 uds" }),
  food("dim_sum", 303, t("Gyozas de verduras", "Vegetable gyozas", "Gyozas aux légumes", "Gemüse-Gyoza"),
    t("Empanadillas de verduras de temporada y setas shiitake.", "Dumplings with seasonal vegetables and shiitake mushrooms.", "Raviolis aux légumes de saison et champignons shiitaké.", "Teigtaschen mit Saisongemüse und Shiitake-Pilzen."),
    ["gluten", "soy", "sesame", "celery"], ["vegan", "vegetarian"], { unitsLabel: "4 uds" }),
  food("dim_sum", 304, t("Har gow de langostino", "Prawn har gow", "Har gow aux crevettes", "Har Gow mit Garnelen"),
    t("Dumplings translúcidos al vapor rellenos de langostino.", "Translucent steamed dumplings filled with prawns.", "Raviolis translucides vapeur farcis aux crevettes.", "Durchscheinende gedämpfte Teigtaschen mit Garnelen."),
    ["crustaceans", "gluten", "soy", "sesame"], [], { unitsLabel: "4 uds" }),
  food("dim_sum", 305, t("Siu mai de cerdo y gamba", "Pork and shrimp siu mai", "Siu mai porc et crevettes", "Siu Mai mit Schwein und Garnelen"),
    t("Cestitas abiertas al vapor de cerdo y gamba.", "Open steamed baskets of pork and shrimp.", "Bouchées ouvertes vapeur au porc et aux crevettes.", "Offene gedämpfte Körbchen mit Schwein und Garnelen."),
    ["gluten", "crustaceans", "soy", "eggs"], [], { unitsLabel: "4 uds" }),
  food("dim_sum", 306, t("Bollitos de cerdo al vapor", "Steamed char siu buns", "Brioches vapeur au porc", "Gedämpfte Char-Siu-Brötchen"),
    t("Bollos esponjosos al vapor rellenos de cerdo char siu.", "Fluffy steamed buns filled with char siu pork.", "Brioches vapeur moelleuses farcies au porc char siu.", "Fluffige Dampfbrötchen mit Char-Siu-Schweinefleisch."),
    ["gluten", "soy", "sesame"], [], { unitsLabel: "2 uds" }),

  // --- Arroz (321–326) ---
  food("arroz", 321, t("Arroz tres delicias", "Special fried rice", "Riz cantonais", "Gebratener Reis „Drei Köstlichkeiten“"),
    t("Arroz salteado al wok con jamón, huevo, guisantes y zanahoria.", "Wok-fried rice with ham, egg, peas and carrot.", "Riz sauté au wok avec jambon, œuf, petits pois et carotte.", "Im Wok gebratener Reis mit Schinken, Ei, Erbsen und Karotte."),
    ["eggs", "soy", "gluten"]),
  food("arroz", 322, t("Arroz frito con langostinos", "Prawn fried rice", "Riz sauté aux crevettes", "Gebratener Reis mit Garnelen"),
    t("Arroz salteado con langostinos, huevo y cebolleta.", "Fried rice with prawns, egg and spring onion.", "Riz sauté aux crevettes, œuf et ciboule.", "Gebratener Reis mit Garnelen, Ei und Frühlingszwiebel."),
    ["crustaceans", "eggs", "soy", "gluten"]),
  food("arroz", 323, t("Arroz blanco", "Steamed rice", "Riz blanc", "Gedämpfter Reis"),
    t("Arroz japonés cocido al vapor.", "Steamed Japanese rice.", "Riz japonais cuit à la vapeur.", "Gedämpfter japanischer Reis."),
    [], ["vegan", "vegetarian", "gluten_free"]),
  food("arroz", 324, t("Arroz salteado con verduras", "Vegetable fried rice", "Riz sauté aux légumes", "Gebratener Gemüsereis"),
    t("Arroz al wok con verduras crujientes y salsa de soja.", "Wok-fried rice with crunchy vegetables and soy sauce.", "Riz sauté au wok, légumes croquants et sauce soja.", "Im Wok gebratener Reis mit knackigem Gemüse und Sojasauce."),
    ["soy", "gluten"], ["vegan", "vegetarian"]),
  food("arroz", 325, t("Arroz frito picante con pollo", "Spicy chicken fried rice", "Riz sauté épicé au poulet", "Scharfer gebratener Reis mit Hähnchen"),
    t("Arroz salteado con pollo, huevo y pasta de chile.", "Fried rice with chicken, egg and chilli paste.", "Riz sauté au poulet, œuf et pâte de piment.", "Gebratener Reis mit Hähnchen, Ei und Chilipaste."),
    ["eggs", "soy", "gluten"], ["spicy_1"]),

  // --- Tallarines (331–336) ---
  food("tallarines", 331, t("Yakisoba de pollo", "Chicken yakisoba", "Yakisoba au poulet", "Yakisoba mit Hähnchen"),
    t("Fideos de trigo salteados con pollo, verduras y salsa yakisoba.", "Wheat noodles stir-fried with chicken, vegetables and yakisoba sauce.", "Nouilles de blé sautées au poulet, légumes et sauce yakisoba.", "Gebratene Weizennudeln mit Hähnchen, Gemüse und Yakisoba-Sauce."),
    ["gluten", "soy", "eggs"]),
  food("tallarines", 332, t("Yakisoba de langostinos", "Prawn yakisoba", "Yakisoba aux crevettes", "Yakisoba mit Garnelen"),
    t("Fideos salteados con langostinos, col y zanahoria.", "Stir-fried noodles with prawns, cabbage and carrot.", "Nouilles sautées aux crevettes, chou et carotte.", "Gebratene Nudeln mit Garnelen, Kohl und Karotte."),
    ["gluten", "soy", "eggs", "crustaceans"]),
  food("tallarines", 333, t("Udon salteado con ternera", "Beef stir-fried udon", "Udon sautés au bœuf", "Gebratene Udon mit Rind"),
    t("Fideos udon gruesos salteados con ternera y cebolleta.", "Thick udon noodles stir-fried with beef and spring onion.", "Grosses nouilles udon sautées au bœuf et ciboule.", "Dicke Udon-Nudeln, gebraten mit Rindfleisch und Frühlingszwiebel."),
    ["gluten", "soy", "sesame"]),
  food("tallarines", 334, t("Pad thai de pollo", "Chicken pad thai", "Pad thaï au poulet", "Pad Thai mit Hähnchen"),
    t("Tallarines de arroz con pollo, huevo, brotes de soja y cacahuete.", "Rice noodles with chicken, egg, bean sprouts and peanuts.", "Nouilles de riz au poulet, œuf, pousses de soja et cacahuètes.", "Reisnudeln mit Hähnchen, Ei, Sojasprossen und Erdnüssen."),
    ["peanuts", "eggs", "fish", "soy"]),
  food("tallarines", 335, t("Tallarines con verduras", "Vegetable noodles", "Nouilles aux légumes", "Nudeln mit Gemüse"),
    t("Tallarines salteados al wok con verduras variadas.", "Wok-tossed noodles with mixed vegetables.", "Nouilles sautées au wok aux légumes variés.", "Im Wok geschwenkte Nudeln mit gemischtem Gemüse."),
    ["gluten", "soy"], ["vegan", "vegetarian"]),

  // --- Fritos (340–369) ---
  food("fritos", 340, t("Tempura de langostinos", "Prawn tempura", "Tempura de crevettes", "Garnelen-Tempura"),
    t("Langostinos en tempura ligera y crujiente con salsa tentsuyu.", "Prawns in light, crispy tempura batter with tentsuyu dip.", "Crevettes en tempura légère et croustillante, sauce tentsuyu.", "Garnelen in leichtem, knusprigem Tempurateig mit Tentsuyu-Dip."),
    ["crustaceans", "gluten", "eggs"], ["recommended"], { unitsLabel: "4 uds" }),
  food("fritos", 341, t("Tempura de verduras", "Vegetable tempura", "Tempura de légumes", "Gemüse-Tempura"),
    t("Verduras de temporada en tempura crujiente.", "Seasonal vegetables in crispy tempura.", "Légumes de saison en tempura croustillante.", "Saisongemüse in knusprigem Tempurateig."),
    ["gluten", "eggs"], ["vegetarian"]),
  food("fritos", 342, t("Pollo karaage", "Chicken karaage", "Poulet karaage", "Hähnchen-Karaage"),
    t("Bocados de pollo marinado en soja y jengibre, fritos y jugosos.", "Juicy chicken bites marinated in soy and ginger, then fried.", "Bouchées de poulet marinées soja-gingembre, frites et juteuses.", "Saftige Hähnchenstücke, in Soja und Ingwer mariniert und frittiert."),
    ["gluten", "soy"], [], { unitsLabel: "6 uds" }),
  food("fritos", 343, t("Calamares a la japonesa", "Japanese-style fried squid", "Calamars frits à la japonaise", "Frittierte Calamari japanische Art"),
    t("Anillas de calamar rebozadas con mayonesa de lima.", "Battered squid rings with lime mayo.", "Anneaux de calmar frits, mayonnaise au citron vert.", "Frittierte Tintenfischringe mit Limetten-Mayo."),
    ["molluscs", "gluten", "eggs"]),
  food("fritos", 344, t("Langostinos con coco", "Coconut prawns", "Crevettes à la noix de coco", "Kokos-Garnelen"),
    t("Langostinos rebozados en coco rallado con salsa de chile dulce.", "Prawns coated in shredded coconut with sweet chilli sauce.", "Crevettes panées à la noix de coco, sauce chili douce.", "Garnelen in Kokosraspelpanade mit süßer Chilisauce."),
    ["crustaceans", "gluten", "eggs"], [], { unitsLabel: "4 uds" }),
  food("fritos", 345, t("Takoyaki", "Takoyaki", "Takoyaki", "Takoyaki"),
    t("Bolitas de pulpo con salsa takoyaki, mayonesa y bonito seco.", "Octopus balls with takoyaki sauce, mayo and bonito flakes.", "Boulettes de poulpe, sauce takoyaki, mayonnaise et bonite séchée.", "Oktopusbällchen mit Takoyaki-Sauce, Mayo und Bonitoflocken."),
    ["molluscs", "gluten", "eggs", "fish", "soy"], [], { unitsLabel: "6 uds" }),
  food("fritos", 346, t("Pollo agridulce", "Sweet and sour chicken", "Poulet aigre-doux", "Süßsaures Hähnchen"),
    t("Pollo rebozado con piña, pimiento y salsa agridulce.", "Battered chicken with pineapple, peppers and sweet and sour sauce.", "Poulet frit, ananas, poivron et sauce aigre-douce.", "Paniertes Hähnchen mit Ananas, Paprika und süßsaurer Sauce."),
    ["gluten", "eggs", "soy"]),
  food("fritos", 347, t("Wonton frito de langostino", "Fried prawn wontons", "Wontons frits aux crevettes", "Frittierte Garnelen-Wan-Tans"),
    t("Saquitos crujientes rellenos de langostino con salsa agridulce.", "Crispy parcels filled with prawn, served with sweet and sour sauce.", "Aumônières croustillantes aux crevettes, sauce aigre-douce.", "Knusprige Teigtaschen mit Garnelenfüllung und süßsaurer Sauce."),
    ["crustaceans", "gluten", "eggs", "soy"], [], { unitsLabel: "4 uds" }),
  food("fritos", 348, t("Tonkatsu de cerdo", "Pork tonkatsu", "Tonkatsu de porc", "Schweine-Tonkatsu"),
    t("Lomo de cerdo empanado en panko con salsa tonkatsu.", "Panko-breaded pork loin with tonkatsu sauce.", "Longe de porc panée au panko, sauce tonkatsu.", "In Panko panierter Schweinerücken mit Tonkatsu-Sauce."),
    ["gluten", "eggs", "soy", "celery", "mustard"]),
  food("fritos", 349, t("Pollo frito coreano", "Korean fried chicken", "Poulet frit coréen", "Koreanisches Brathähnchen"),
    t("Pollo doblemente frito glaseado con salsa gochujang y sésamo.", "Double-fried chicken glazed with gochujang sauce and sesame.", "Poulet frit deux fois, laqué à la sauce gochujang et sésame.", "Doppelt frittiertes Hähnchen, glasiert mit Gochujang-Sauce und Sesam."),
    ["gluten", "soy", "sesame"], ["spicy_2", "new"]),
  food("fritos", 350, t("Tofu agedashi", "Agedashi tofu", "Tofu agedashi", "Agedashi-Tofu"),
    t("Tofu frito en caldo dashi con rábano rallado y cebolleta.", "Fried tofu in dashi broth with grated radish and spring onion.", "Tofu frit dans un bouillon dashi, radis râpé et ciboule.", "Frittierter Tofu in Dashi-Brühe mit geriebenem Rettich und Frühlingszwiebel."),
    ["soy", "gluten", "fish"]),

  // --- Teppanyaki (370–378) ---
  food("teppanyaki", 370, t("Pollo teriyaki a la plancha", "Grilled teriyaki chicken", "Poulet teriyaki à la plancha", "Teriyaki-Hähnchen vom Grill"),
    t("Muslo de pollo a la plancha glaseado con salsa teriyaki y sésamo.", "Griddled chicken thigh glazed with teriyaki sauce and sesame.", "Haut de cuisse de poulet à la plancha laqué teriyaki et sésame.", "Hähnchenschenkel von der Platte mit Teriyaki-Glasur und Sesam."),
    ["soy", "gluten", "sesame"], ["recommended"]),
  food("teppanyaki", 371, t("Salmón teriyaki a la plancha", "Grilled teriyaki salmon", "Saumon teriyaki à la plancha", "Teriyaki-Lachs vom Grill"),
    t("Lomo de salmón a la plancha con salsa teriyaki.", "Griddled salmon fillet with teriyaki sauce.", "Pavé de saumon à la plancha, sauce teriyaki.", "Lachsfilet von der Platte mit Teriyaki-Sauce."),
    ["fish", "soy", "gluten", "sesame"]),
  food("teppanyaki", 372, t("Ternera a la pimienta negra", "Black pepper beef", "Bœuf au poivre noir", "Rind mit schwarzem Pfeffer"),
    t("Tiras de ternera a la plancha con salsa de pimienta negra y vino.", "Griddled beef strips with black pepper and wine sauce.", "Émincé de bœuf à la plancha, sauce au poivre noir et au vin.", "Rindfleischstreifen von der Platte mit Schwarzpfeffer-Weinsauce."),
    ["soy", "gluten", "sulphites"]),
  food("teppanyaki", 373, t("Langostinos a la plancha", "Grilled king prawns", "Gambas à la plancha", "Gegrillte Garnelen"),
    t("Langostinos a la plancha con ajo y perejil.", "Griddled king prawns with garlic and parsley.", "Gambas à la plancha, ail et persil.", "Garnelen von der Platte mit Knoblauch und Petersilie."),
    ["crustaceans"], ["gluten_free"], { unitsLabel: "6 uds" }),
  food("teppanyaki", 374, t("Calamar a la plancha", "Grilled squid", "Calmar à la plancha", "Gegrillter Tintenfisch"),
    t("Calamar tierno a la plancha con aceite de ajo y limón.", "Tender griddled squid with garlic oil and lemon.", "Calmar tendre à la plancha, huile à l'ail et citron.", "Zarter Tintenfisch von der Platte mit Knoblauchöl und Zitrone."),
    ["molluscs"], ["gluten_free"]),
  food("teppanyaki", 375, t("Verduras a la plancha", "Grilled vegetables", "Légumes à la plancha", "Gegrilltes Gemüse"),
    t("Calabacín, pimiento, setas y cebolla a la plancha.", "Griddled courgette, peppers, mushrooms and onion.", "Courgette, poivron, champignons et oignon à la plancha.", "Zucchini, Paprika, Pilze und Zwiebeln von der Platte."),
    [], ["vegan", "vegetarian", "gluten_free"]),
  food("teppanyaki", 376, t("Pato a la plancha con salsa hoisin", "Grilled duck with hoisin", "Canard à la plancha sauce hoisin", "Gegrillte Ente mit Hoisinsauce"),
    t("Magret de pato a la plancha con salsa hoisin y cebolleta.", "Griddled duck breast with hoisin sauce and spring onion.", "Magret de canard à la plancha, sauce hoisin et ciboule.", "Entenbrust von der Platte mit Hoisinsauce und Frühlingszwiebel."),
    ["soy", "gluten", "sesame"]),
  food("teppanyaki", 377, t("Vieiras a la plancha", "Grilled scallops", "Saint-Jacques à la plancha", "Gegrillte Jakobsmuscheln"),
    t("Vieiras doradas a la plancha con mantequilla y soja.", "Seared scallops with butter and soy.", "Saint-Jacques dorées à la plancha, beurre et soja.", "Angebratene Jakobsmuscheln mit Butter und Soja."),
    ["molluscs", "milk", "soy", "gluten"]),
  food("teppanyaki", 378, t("Solomillo de cerdo con salsa de mostaza", "Pork tenderloin with mustard sauce", "Filet mignon de porc sauce moutarde", "Schweinefilet mit Senfsauce"),
    t("Solomillo de cerdo a la plancha con salsa de mostaza y miel.", "Griddled pork tenderloin with honey-mustard sauce.", "Filet mignon de porc à la plancha, sauce moutarde et miel.", "Schweinefilet von der Platte mit Honig-Senf-Sauce."),
    ["mustard"], ["gluten_free"]),

  // --- Salteados (380–390) ---
  food("salteados", 380, t("Pollo con almendras", "Chicken with almonds", "Poulet aux amandes", "Hähnchen mit Mandeln"),
    t("Pollo salteado al wok con almendras tostadas y verduras.", "Wok-fried chicken with toasted almonds and vegetables.", "Poulet sauté au wok, amandes grillées et légumes.", "Im Wok gebratenes Hähnchen mit gerösteten Mandeln und Gemüse."),
    ["nuts", "soy", "gluten"]),
  food("salteados", 381, t("Ternera con salsa de ostras", "Beef in oyster sauce", "Bœuf à la sauce d'huître", "Rind in Austernsauce"),
    t("Ternera salteada con brócoli, setas y salsa de ostras.", "Stir-fried beef with broccoli, mushrooms and oyster sauce.", "Bœuf sauté au brocoli, champignons et sauce d'huître.", "Gebratenes Rindfleisch mit Brokkoli, Pilzen und Austernsauce."),
    ["soy", "gluten", "molluscs"]),
  food("salteados", 382, t("Pollo kung pao", "Kung pao chicken", "Poulet kung pao", "Kung-Pao-Hähnchen"),
    t("Pollo salteado con cacahuetes, guindillas secas y pimienta de Sichuan.", "Chicken stir-fried with peanuts, dried chillies and Sichuan pepper.", "Poulet sauté aux cacahuètes, piments séchés et poivre du Sichuan.", "Hähnchen mit Erdnüssen, getrockneten Chilis und Szechuanpfeffer."),
    ["peanuts", "soy", "gluten"], ["spicy_2"]),
  food("salteados", 383, t("Gambas salteadas con verduras", "Stir-fried shrimp with vegetables", "Crevettes sautées aux légumes", "Gebratene Garnelen mit Gemüse"),
    t("Gambas al wok con tirabeques, zanahoria y salsa de soja.", "Wok-tossed shrimp with mangetout, carrot and soy sauce.", "Crevettes sautées au wok, pois gourmands, carotte et sauce soja.", "Im Wok geschwenkte Garnelen mit Zuckerschoten, Karotte und Sojasauce."),
    ["crustaceans", "soy", "gluten"]),
  food("salteados", 384, t("Ternera picante con pimientos", "Spicy beef with peppers", "Bœuf épicé aux poivrons", "Scharfes Rind mit Paprika"),
    t("Ternera salteada con pimientos, cebolla y chile.", "Beef stir-fried with peppers, onion and chilli.", "Bœuf sauté aux poivrons, oignon et piment.", "Rindfleisch, gebraten mit Paprika, Zwiebeln und Chili."),
    ["soy", "gluten"], ["spicy_2"]),
  food("salteados", 385, t("Mapo tofu vegetal", "Vegan mapo tofu", "Mapo tofu végétal", "Veganes Mapo-Tofu"),
    t("Tofu sedoso en salsa picante de judías fermentadas y pimienta de Sichuan.", "Silken tofu in a fiery fermented bean sauce with Sichuan pepper.", "Tofu soyeux dans une sauce piquante aux fèves fermentées et poivre du Sichuan.", "Seidentofu in feuriger Sauce aus fermentierten Bohnen mit Szechuanpfeffer."),
    ["soy", "gluten"], ["vegan", "vegetarian", "spicy_3"]),
  food("salteados", 386, t("Pollo al curry japonés", "Japanese chicken curry", "Poulet au curry japonais", "Japanisches Hähnchen-Curry"),
    t("Pollo con patata y zanahoria en curry japonés suave y aromático.", "Chicken with potato and carrot in a mild, aromatic Japanese curry.", "Poulet, pomme de terre et carotte dans un curry japonais doux et parfumé.", "Hähnchen mit Kartoffel und Karotte in mildem, aromatischem japanischem Curry."),
    ["gluten", "milk", "celery", "mustard", "soy"]),
  food("salteados", 387, t("Mejillones con salsa de judías negras", "Mussels in black bean sauce", "Moules à la sauce aux haricots noirs", "Miesmuscheln in Schwarzbohnensauce"),
    t("Mejillones salteados al wok con salsa de judías negras y vino de arroz.", "Wok-fried mussels with black bean sauce and rice wine.", "Moules sautées au wok, sauce aux haricots noirs et vin de riz.", "Im Wok gebratene Miesmuscheln mit Schwarzbohnensauce und Reiswein."),
    ["molluscs", "soy", "gluten", "sulphites"]),
];

const DRINK_PRODUCTS: ProductSeed[] = [
  // --- Refrescos ---
  item("refrescos", 260, t("Coca-Cola", "Coca-Cola", "Coca-Cola", "Coca-Cola"),
    t("Refresco de cola, lata de 33 cl.", "Cola soft drink, 33 cl can.", "Soda au cola, canette de 33 cl.", "Cola-Erfrischungsgetränk, 33-cl-Dose."), [], ["vegan", "gluten_free"]),
  item("refrescos", 260, t("Coca-Cola Zero", "Coca-Cola Zero", "Coca-Cola Zero", "Coca-Cola Zero"),
    t("Refresco de cola sin azúcar, lata de 33 cl.", "Sugar-free cola, 33 cl can.", "Cola sans sucres, canette de 33 cl.", "Zuckerfreie Cola, 33-cl-Dose."), [], ["vegan", "gluten_free"]),
  item("refrescos", 260, t("Fanta Naranja", "Fanta Orange", "Fanta Orange", "Fanta Orange"),
    t("Refresco de naranja con gas, lata de 33 cl.", "Sparkling orange soft drink, 33 cl can.", "Soda à l'orange, canette de 33 cl.", "Orangenlimonade, 33-cl-Dose."), [], ["vegan", "gluten_free"]),
  item("refrescos", 260, t("Fanta Limón", "Fanta Lemon", "Fanta Citron", "Fanta Zitrone"),
    t("Refresco de limón con gas, lata de 33 cl.", "Sparkling lemon soft drink, 33 cl can.", "Soda au citron, canette de 33 cl.", "Zitronenlimonade, 33-cl-Dose."), [], ["vegan", "gluten_free"]),
  item("refrescos", 270, t("Nestea", "Nestea", "Nestea", "Nestea"),
    t("Té frío al limón, lata de 33 cl.", "Lemon iced tea, 33 cl can.", "Thé glacé au citron, canette de 33 cl.", "Eistee Zitrone, 33-cl-Dose."), [], ["vegan", "gluten_free"]),
  item("refrescos", 280, t("Aquarius", "Aquarius", "Aquarius", "Aquarius"),
    t("Bebida isotónica de limón, lata de 33 cl.", "Lemon isotonic drink, 33 cl can.", "Boisson isotonique au citron, canette de 33 cl.", "Isotonisches Getränk Zitrone, 33-cl-Dose."), [], ["vegan", "gluten_free"]),
  item("refrescos", 250, t("Sprite", "Sprite", "Sprite", "Sprite"),
    t("Refresco de lima-limón, lata de 33 cl.", "Lemon-lime soft drink, 33 cl can.", "Soda citron-citron vert, canette de 33 cl.", "Zitronen-Limetten-Limonade, 33-cl-Dose."), [], ["vegan", "gluten_free"]),

  // --- Cervezas ---
  item("cervezas", 280, t("Caña Mahou", "Mahou draught beer", "Bière pression Mahou", "Mahou vom Fass"),
    t("Cerveza de barril tirada al momento, 25 cl.", "Freshly pulled draught lager, 25 cl.", "Bière blonde pression, 25 cl.", "Frisch gezapftes Lagerbier, 25 cl."), ["gluten"]),
  item("cervezas", 320, t("Mahou Cinco Estrellas botella", "Mahou Cinco Estrellas bottle", "Mahou Cinco Estrellas bouteille", "Mahou Cinco Estrellas Flasche"),
    t("Cerveza lager española, botella de 33 cl.", "Spanish lager, 33 cl bottle.", "Bière blonde espagnole, bouteille de 33 cl.", "Spanisches Lagerbier, 33-cl-Flasche."), ["gluten"]),
  item("cervezas", 330, t("Estrella Galicia botella", "Estrella Galicia bottle", "Estrella Galicia bouteille", "Estrella Galicia Flasche"),
    t("Cerveza especial gallega, botella de 33 cl.", "Galician special lager, 33 cl bottle.", "Bière blonde de Galice, bouteille de 33 cl.", "Galicisches Spezialbier, 33-cl-Flasche."), ["gluten"]),
  item("cervezas", 420, t("Asahi Super Dry", "Asahi Super Dry", "Asahi Super Dry", "Asahi Super Dry"),
    t("Cerveza japonesa seca y refrescante, botella de 33 cl.", "Crisp, dry Japanese lager, 33 cl bottle.", "Bière japonaise sèche et rafraîchissante, bouteille de 33 cl.", "Trockenes, erfrischendes japanisches Bier, 33-cl-Flasche."), ["gluten"]),
  item("cervezas", 450, t("Sapporo Premium", "Sapporo Premium", "Sapporo Premium", "Sapporo Premium"),
    t("Cerveza japonesa suave, lata de 33 cl.", "Smooth Japanese lager, 33 cl can.", "Bière japonaise douce, canette de 33 cl.", "Mildes japanisches Bier, 33-cl-Dose."), ["gluten"]),
  item("cervezas", 420, t("Kirin Ichiban", "Kirin Ichiban", "Kirin Ichiban", "Kirin Ichiban"),
    t("Cerveza japonesa de primer prensado, botella de 33 cl.", "Japanese first-press lager, 33 cl bottle.", "Bière japonaise de première pression, bouteille de 33 cl.", "Japanisches Bier aus erster Pressung, 33-cl-Flasche."), ["gluten"]),
  item("cervezas", 300, t("Cerveza sin alcohol", "Alcohol-free beer", "Bière sans alcool", "Alkoholfreies Bier"),
    t("Cerveza 0,0 %, botella de 33 cl.", "0.0% beer, 33 cl bottle.", "Bière 0,0 %, bouteille de 33 cl.", "0,0-%-Bier, 33-cl-Flasche."), ["gluten"]),

  // --- Vinos ---
  item("vinos", 350, t("Copa de vino blanco Rueda", "Glass of Rueda white wine", "Verre de vin blanc Rueda", "Glas Rueda-Weißwein"),
    t("Verdejo D.O. Rueda, fresco y afrutado.", "Verdejo from D.O. Rueda, fresh and fruity.", "Verdejo D.O. Rueda, frais et fruité.", "Verdejo aus der D.O. Rueda, frisch und fruchtig."), ["sulphites"]),
  item("vinos", 1600, t("Botella de vino blanco Rueda", "Bottle of Rueda white wine", "Bouteille de vin blanc Rueda", "Flasche Rueda-Weißwein"),
    t("Verdejo D.O. Rueda, botella de 75 cl.", "Verdejo from D.O. Rueda, 75 cl bottle.", "Verdejo D.O. Rueda, bouteille de 75 cl.", "Verdejo aus der D.O. Rueda, 75-cl-Flasche."), ["sulphites"]),
  item("vinos", 380, t("Copa de vino tinto Rioja", "Glass of Rioja red wine", "Verre de vin rouge Rioja", "Glas Rioja-Rotwein"),
    t("Tempranillo D.O.Ca. Rioja crianza.", "Tempranillo crianza from D.O.Ca. Rioja.", "Tempranillo crianza D.O.Ca. Rioja.", "Tempranillo Crianza aus der D.O.Ca. Rioja."), ["sulphites"]),
  item("vinos", 1800, t("Botella de vino tinto Rioja", "Bottle of Rioja red wine", "Bouteille de vin rouge Rioja", "Flasche Rioja-Rotwein"),
    t("Tempranillo D.O.Ca. Rioja crianza, botella de 75 cl.", "Tempranillo crianza from D.O.Ca. Rioja, 75 cl bottle.", "Tempranillo crianza D.O.Ca. Rioja, bouteille de 75 cl.", "Tempranillo Crianza aus der D.O.Ca. Rioja, 75-cl-Flasche."), ["sulphites"]),
  item("vinos", 600, t("Sake caliente", "Hot sake", "Saké chaud", "Heißer Sake"),
    t("Sake japonés servido templado en tokkuri, 18 cl.", "Japanese sake served warm in a tokkuri, 18 cl.", "Saké japonais servi tiède en tokkuri, 18 cl.", "Japanischer Sake, warm im Tokkuri serviert, 18 cl."), []),

  // --- Aguas ---
  item("aguas", 200, t("Agua mineral 50 cl", "Still mineral water 50 cl", "Eau minérale 50 cl", "Mineralwasser still 50 cl"),
    t("Agua mineral natural sin gas.", "Natural still mineral water.", "Eau minérale naturelle plate.", "Natürliches stilles Mineralwasser."), [], ["vegan", "gluten_free"]),
  item("aguas", 350, t("Agua mineral 1,5 l", "Still mineral water 1.5 l", "Eau minérale 1,5 l", "Mineralwasser still 1,5 l"),
    t("Agua mineral natural sin gas para compartir.", "Natural still mineral water to share.", "Eau minérale naturelle plate à partager.", "Natürliches stilles Mineralwasser zum Teilen."), [], ["vegan", "gluten_free"]),
  item("aguas", 250, t("Agua con gas", "Sparkling water", "Eau gazeuse", "Mineralwasser mit Kohlensäure"),
    t("Agua mineral con gas, botella de 50 cl.", "Sparkling mineral water, 50 cl bottle.", "Eau minérale gazeuse, bouteille de 50 cl.", "Sprudelndes Mineralwasser, 50-cl-Flasche."), [], ["vegan", "gluten_free"]),

  // --- Cafés e infusiones ---
  item("cafes", 150, t("Café solo", "Espresso", "Expresso", "Espresso"),
    t("Espresso de tueste natural.", "Naturally roasted espresso.", "Expresso de torréfaction naturelle.", "Espresso aus natürlicher Röstung."), [], ["vegan", "gluten_free"]),
  item("cafes", 180, t("Café con leche", "Coffee with milk", "Café au lait", "Milchkaffee"),
    t("Espresso con leche caliente cremosa.", "Espresso with creamy hot milk.", "Expresso et lait chaud crémeux.", "Espresso mit cremiger heißer Milch."), ["milk"], ["vegetarian", "gluten_free"]),
  item("cafes", 160, t("Cortado", "Cortado", "Cortado", "Cortado"),
    t("Espresso con un chorrito de leche.", "Espresso with a dash of milk.", "Expresso avec une touche de lait.", "Espresso mit einem Schuss Milch."), ["milk"], ["vegetarian", "gluten_free"]),
  item("cafes", 200, t("Té verde", "Green tea", "Thé vert", "Grüner Tee"),
    t("Té verde japonés sencha.", "Japanese sencha green tea.", "Thé vert japonais sencha.", "Japanischer Sencha-Grüntee."), [], ["vegan", "gluten_free"]),
  item("cafes", 200, t("Infusión", "Herbal tea", "Infusion", "Kräutertee"),
    t("Manzanilla, poleo menta o tila.", "Chamomile, pennyroyal mint or linden.", "Camomille, menthe pouliot ou tilleul.", "Kamille, Poleiminze oder Linde."), [], ["vegan", "gluten_free"]),
];

const DESSERT_PRODUCTS: ProductSeed[] = [
  item("postres", 450, t("Mochis variados", "Assorted mochi", "Mochis variés", "Gemischte Mochi"),
    t("Mochis de helado de mango, fresa y té verde.", "Ice-cream mochi in mango, strawberry and green tea flavours.", "Mochis glacés à la mangue, fraise et thé vert.", "Eis-Mochi mit Mango, Erdbeere und Grüntee."),
    ["milk", "eggs"], ["vegetarian", "gluten_free"], { unitsLabel: "3 uds" }),
  item("postres", 500, t("Tarta de queso", "Cheesecake", "Gâteau au fromage", "Käsekuchen"),
    t("Tarta de queso cremosa al horno sobre base de galleta.", "Creamy baked cheesecake on a biscuit base.", "Gâteau au fromage crémeux cuit au four sur base biscuitée.", "Cremiger gebackener Käsekuchen auf Keksboden."),
    ["milk", "eggs", "gluten"], ["vegetarian"]),
  item("postres", 400, t("Helado de té verde", "Green tea ice cream", "Glace au thé vert", "Grüntee-Eis"),
    t("Helado cremoso de té matcha.", "Creamy matcha ice cream.", "Glace onctueuse au thé matcha.", "Cremiges Matcha-Eis."),
    ["milk", "eggs"], ["vegetarian", "gluten_free"], { unitsLabel: "2 bolas" }),
  item("postres", 500, t("Tiramisú", "Tiramisu", "Tiramisu", "Tiramisu"),
    t("Bizcocho empapado en café con crema de mascarpone y cacao.", "Coffee-soaked sponge with mascarpone cream and cocoa.", "Biscuit imbibé de café, crème au mascarpone et cacao.", "In Kaffee getränkter Biskuit mit Mascarponecreme und Kakao."),
    ["milk", "eggs", "gluten"], ["vegetarian"]),
  item("postres", 550, t("Coulant de chocolate", "Chocolate lava cake", "Coulant au chocolat", "Schokoladen-Coulant"),
    t("Bizcocho caliente de chocolate con corazón fundido.", "Warm chocolate cake with a molten centre.", "Gâteau chaud au chocolat au cœur fondant.", "Warmer Schokoladenkuchen mit flüssigem Kern."),
    ["gluten", "eggs", "milk", "soy"], ["vegetarian"]),
  item("postres", 350, t("Fruta natural", "Fresh fruit", "Fruits frais", "Frisches Obst"),
    t("Fruta fresca de temporada cortada.", "Freshly cut seasonal fruit.", "Fruits frais de saison découpés.", "Frisch geschnittenes Saisonobst."),
    [], ["vegan", "vegetarian", "gluten_free"]),
  item("postres", 400, t("Dorayaki", "Dorayaki", "Dorayaki", "Dorayaki"),
    t("Dos tortitas esponjosas rellenas de pasta dulce de judía roja.", "Two fluffy pancakes filled with sweet red bean paste.", "Deux pancakes moelleux fourrés de pâte de haricots rouges sucrée.", "Zwei fluffige Pfannkuchen mit süßer Rotbohnenpaste."),
    ["gluten", "eggs", "milk"], ["vegetarian"]),
  item("postres", 550, t("Brownie con helado", "Brownie with ice cream", "Brownie et sa glace", "Brownie mit Eis"),
    t("Brownie de chocolate y nueces con bola de helado de vainilla.", "Chocolate and walnut brownie with a scoop of vanilla ice cream.", "Brownie chocolat-noix et boule de glace vanille.", "Schokoladen-Walnuss-Brownie mit einer Kugel Vanilleeis."),
    ["gluten", "eggs", "milk", "nuts"], ["vegetarian"]),
  item("postres", 400, t("Bolas de sésamo", "Sesame balls", "Boules de sésame", "Sesambällchen"),
    t("Bolitas fritas de harina de arroz rellenas de judía roja y cubiertas de sésamo.", "Fried rice-flour balls filled with red bean and coated in sesame.", "Boules frites de farine de riz fourrées aux haricots rouges et enrobées de sésame.", "Frittierte Reismehlbällchen mit Rotbohnenfüllung und Sesamkruste."),
    ["sesame", "gluten"], ["vegan", "vegetarian"], { unitsLabel: "3 uds" }),
  item("postres", 400, t("Plátano frito con miel", "Fried banana with honey", "Banane frite au miel", "Gebackene Banane mit Honig"),
    t("Plátano en tempura crujiente con miel y sésamo.", "Banana in crispy tempura with honey and sesame.", "Banane en tempura croustillante, miel et sésame.", "Banane in knusprigem Tempurateig mit Honig und Sesam."),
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
