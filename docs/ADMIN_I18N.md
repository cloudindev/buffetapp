# Backoffice (admin panel) translations: es · en · zh

The admin panel speaks **Spanish (source and default), English and Simplified Chinese**. The panel
language is a per-browser preference (cookie `BA_ADMIN_LOCALE`), independent from the diner
languages of the menu (`src/i18n/config.ts`, namespace `guest`).

## Infrastructure (already in place — do not modify)

| File | What |
|---|---|
| `apps/web/src/i18n/admin-config.ts` | `ADMIN_LOCALES`, `AdminLocale`, `ADMIN_INTL_LOCALE` (es-ES, en-GB, zh-CN), `ADMIN_AREAS` |
| `apps/web/src/i18n/admin.ts` | `getAdminT(area)` and `getAdminLocale()` for **server** code; `AdminT` type |
| `apps/web/src/components/backoffice/admin-intl.tsx` | Nested `NextIntlClientProvider` with the panel language (already wraps every panel, account and auth page) |
| `apps/web/src/components/backoffice/admin-locale-switcher.tsx` | Language switcher (sidebar user menu, auth pages); `<AdminLocaleSwitcher />` |
| `apps/web/src/i18n/messages/admin/<area>/{es,en,zh}.json` | Messages of one area, exposed as namespace `admin.<area>` |
| `apps/web/src/i18n/messages/admin/common/*.json` | Shared words (save, cancel, delete, yes/no, autosaved…). **Read-only**: use them, don't edit them |

Missing keys in en/zh fall back to Spanish at runtime, but every key must exist in all three files.

## How to translate a file

- **Client components** (`"use client"`):
  `const t = useTranslations("admin.<area>")`, shared words `const tc = useTranslations("admin.common")`.
  Panel locale for formatting: `useLocale()` → `"es" | "en" | "zh"`; Intl tag: `ADMIN_INTL_LOCALE[locale]`.
- **Server components, `page.tsx`, `layout.tsx`, route handlers, server actions**:
  `const t = await getAdminT("<area>")` (from `@/i18n/admin`).
  Never use `getTranslations`/`useTranslations` in server code of the panel: they resolve the *diner* language.
- **Metadata**: replace `export const metadata = { title: "X" }` with
  `export async function generateMetadata() { const t = await getAdminT("<area>"); return { title: t("meta.title") }; }`.
- **Server actions**: translate the user-facing `AppError` messages and zod messages in *your* action files.
  Keep error codes unchanged. A module-level zod schema with messages becomes a factory:
  `const makeInput = (t: AdminT) => z.object({...})`, `type Input = z.input<ReturnType<typeof makeInput>>`, and in the
  action `const t = await getAdminT("<area>"); const d = makeInput(t).parse(input)`.
  Errors thrown by shared services (`src/server/services/**`, `src/server/context.ts`) stay as they are.
- **Keys**: camelCase, grouped by component or feature (`editor.title`, `toast.saved`, `meta.title`).
  Use ICU placeholders `{name}` and plurals `{n, plural, one {# plato} other {# platos}}` (Chinese: `other` only).
  Never concatenate translated fragments when word order can differ: one message with placeholders.
  Links/bold inside a sentence: `t.rich("key", { link: (c) => <Link …>{c}</Link> })`.
- **Spanish stays byte-identical** to the current UI text (users and the e2e suite rely on it).
  `es.json` holds exactly today's Spanish strings.
- **Not translated**: user data (dish, menu, restaurant, staff names, notes), brand names, codes.
  Shared label maps (`ROLE_LABEL` in `src/lib/permissions.ts`, plan features in `src/lib/plans.ts`, etc.):
  translate where you show them, with keys in your area (e.g. `t(\`roles.${role}\`)`); don't edit the shared constant.
- `describeRules(rules, locale)` (`src/domain/menu.ts`) already supports `"es" | "en" | "zh"`: pass `useLocale()`.
- Money/date helpers (`formatMoney`, `formatLocal`) stay as they are. Relative times ("hace 5 min") go through ICU.

## Glossary (es → en → zh)

| Español | English | 中文 |
|---|---|---|
| Carta | Menu | 菜单 |
| Menú de buffet | Buffet menu | 自助餐套餐 |
| Menú del día | Daily set menu | 每日套餐 |
| Ronda | Round | 轮 |
| Mesa | Table | 餐桌 |
| Comensal | Diner | 顾客 |
| Camarero | Waiter | 服务员 |
| Encargado | Manager | 店长 |
| Propietario | Owner | 所有者 |
| Administrador | Admin | 管理员 |
| Cocina (KDS) | Kitchen (KDS) | 厨房（KDS） |
| Caja | Cash desk | 收银台 |
| Comanda | Kitchen ticket | 厨房单 |
| Impresora / Impresión | Printer / Printing | 打印机 / 打印 |
| Plano de sala | Floor plan | 餐厅平面图 |
| Dispositivos · Emparejar | Devices · Pair | 设备 · 配对 |
| Tablet de mesa (kiosko) | Table tablet (kiosk) | 桌面平板（自助点餐） |
| Personal | Staff | 员工 |
| Informes | Reports | 报表 |
| Ajustes | Settings | 设置 |
| Reglas | Rules | 规则 |
| Alérgenos | Allergens | 过敏原 |
| Festivos · Vísperas | Public holidays · Holiday eves | 节假日 · 节假日前夕 |
| Suplemento | Supplement | 附加费 |
| Cupo | Quota | 配额 |
| Agotado | Sold out | 已售罄 |
| Precio por franjas | Time-based pricing | 分时定价 |
| Para llevar / Takeaway | Takeaway | 外带 |
| IVA | VAT | 增值税 |
| Periodo de prueba | Free trial | 试用期 |
| Aviso de desperdicio | Food waste notice | 防浪费提示 |
| PIN de mesa | Table PIN | 餐桌 PIN 码 |

## Checks

From `apps/web`:

- `pnpm -s typecheck`
- `pnpm -s eslint <paths>`
- `pnpm -s vitest run`
- Key parity: every key in `es.json` exists in `en.json` and `zh.json`, and nothing extra.
