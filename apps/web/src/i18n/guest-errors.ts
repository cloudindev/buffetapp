import type { Locale } from "./config";

/**
 * Server errors a diner can see (joining a table, cart, rounds), in the diner's language.
 * Services throw `AppError(spanishMessage, code, status, params)`; the guest actions translate
 * by code + params. Unknown codes keep the original (Spanish) message.
 */
type Params = Record<string, string | number | undefined>;
type Msg = (p: Params) => string;

const MESSAGES: Record<string, Partial<Record<Locale, Msg>>> = {
  IP_NOT_ALLOWED: {
    en: () => "Connect to the restaurant's wifi to join the table.",
    fr: () => "Connectez-vous au wifi du restaurant pour rejoindre la table.",
    de: () => "Verbinde dich mit dem WLAN des Restaurants, um dem Tisch beizutreten.",
    zh: () => "请连接餐厅的 Wi-Fi 后再加入餐桌。",
  },
  GEOFENCE: {
    en: () => "It looks like you're not at the restaurant. Ask the waiter for help.",
    fr: () => "Vous ne semblez pas être au restaurant. Demandez de l'aide au serveur.",
    de: () => "Du scheinst nicht im Restaurant zu sein. Bitte frag das Servicepersonal.",
    zh: () => "您似乎不在餐厅内，请向服务员寻求帮助。",
  },
  NOT_FOUND: {
    en: (p) => (p.table ? `There's no table ${p.table}. Please check the code.` : "Table not found"),
    fr: (p) => (p.table ? `La table ${p.table} n'existe pas. Vérifiez le code.` : "Table introuvable"),
    de: (p) => (p.table ? `Tisch ${p.table} gibt es nicht. Bitte prüfe den Code.` : "Tisch nicht gefunden"),
    zh: (p) => (p.table ? `没有 ${p.table} 号桌，请检查编号。` : "未找到餐桌"),
  },
  LOCKED: {
    en: (p) => `Too many attempts. Wait ${p.minutes ?? 5} min or ask the waiter for help.`,
    fr: (p) => `Trop de tentatives. Attendez ${p.minutes ?? 5} min ou demandez de l'aide au serveur.`,
    de: (p) => `Zu viele Versuche. Warte ${p.minutes ?? 5} Min. oder frag das Servicepersonal.`,
    zh: (p) => `尝试次数过多。请等待 ${p.minutes ?? 5} 分钟或向服务员求助。`,
  },
  NOT_OPEN: {
    en: (p) => `Table ${p.table} · Not open yet. A waiter will open it shortly.`,
    fr: (p) => `Table ${p.table} · Pas encore ouverte. Un serveur va l'ouvrir sous peu.`,
    de: (p) => `Tisch ${p.table} · Noch nicht geöffnet. Das Servicepersonal öffnet ihn gleich.`,
    zh: (p) => `${p.table} 号桌 · 尚未开台，服务员稍后会为您开台。`,
  },
  BAD_PIN: {
    en: (p) => `Wrong PIN. ${p.remaining} ${p.remaining === 1 ? "attempt" : "attempts"} left.`,
    fr: (p) => `PIN incorrect. Il vous reste ${p.remaining} ${p.remaining === 1 ? "tentative" : "tentatives"}.`,
    de: (p) => `Falsche PIN. Noch ${p.remaining} ${p.remaining === 1 ? "Versuch" : "Versuche"}.`,
    zh: (p) => `PIN 码错误，还剩 ${p.remaining} 次机会。`,
  },
  NOT_JOINED: {
    en: () => "You haven't joined this table",
    fr: () => "Vous n'avez pas rejoint cette table",
    de: () => "Du bist diesem Tisch nicht beigetreten",
    zh: () => "您尚未加入此餐桌",
  },
  DEVICE_REVOKED: {
    en: () => "This device is no longer connected to the table",
    fr: () => "Cet appareil n'est plus connecté à la table",
    de: () => "Dieses Gerät ist nicht mehr mit dem Tisch verbunden",
    zh: () => "此设备已不再连接本桌",
  },
  SESSION_NOT_OPEN: {
    en: () => "The table isn't taking orders",
    fr: () => "La table n'accepte pas de commandes",
    de: () => "Der Tisch nimmt keine Bestellungen an",
    zh: () => "本桌目前无法点餐",
  },
  BAD_QTY: { en: () => "Invalid quantity", fr: () => "Quantité non valide", de: () => "Ungültige Menge", zh: () => "数量无效" },
  SOLD_OUT: {
    en: (p) => `${p.name} is sold out`,
    fr: (p) => `${p.name} est épuisé`,
    de: (p) => `${p.name} ist ausverkauft`,
    zh: (p) => `${p.name} 已售罄`,
  },
  NOT_AVAILABLE: {
    en: (p) => `${p.name} isn't available on this menu`,
    fr: (p) => `${p.name} n'est pas disponible dans ce menu`,
    de: (p) => `${p.name} ist in diesem Menü nicht verfügbar`,
    zh: (p) => `${p.name} 不在此套餐内`,
  },
  ROUND_IN_PROGRESS: {
    en: () => "A round is already being sent from another device",
    fr: () => "Une tournée est déjà en cours d'envoi depuis un autre appareil",
    de: () => "Von einem anderen Gerät wird bereits eine Runde gesendet",
    zh: () => "另一台设备正在提交本轮订单",
  },
  FORBIDDEN: {
    en: () => "This action isn't allowed",
    fr: () => "Cette action n'est pas autorisée",
    de: () => "Diese Aktion ist nicht erlaubt",
    zh: () => "不允许此操作",
  },
  VALIDATION: { en: () => "Invalid data", fr: () => "Données non valides", de: () => "Ungültige Daten", zh: () => "数据无效" },
  INTERNAL: {
    en: () => "Something went wrong. Please try again.",
    fr: () => "Une erreur s'est produite. Réessayez.",
    de: () => "Etwas ist schiefgelaufen. Bitte versuche es erneut.",
    zh: () => "出现错误，请重试。",
  },
};

export function guestErrorMessage(code: string | undefined, params: Params | undefined, locale: Locale, fallback: string): string {
  if (locale === "es" || !code) return fallback;
  return MESSAGES[code]?.[locale]?.(params ?? {}) ?? fallback;
}
