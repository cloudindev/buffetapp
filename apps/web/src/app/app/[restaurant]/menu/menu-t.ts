import "server-only";
import { getAdminT } from "@/i18n/admin";
import type { MenuT } from "./types";

/**
 * `getAdminT("menu")` narrowed to a plain string-key translator. The infrastructure types the panel
 * messages as `Record<string, unknown>`, which makes next-intl resolve every key to `never`.
 */
export async function getMenuT(): Promise<MenuT> {
  return (await getAdminT("menu")) as unknown as MenuT;
}
