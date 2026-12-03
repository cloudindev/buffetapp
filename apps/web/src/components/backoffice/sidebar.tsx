"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronsUpDown, CreditCard, LogOut, PanelLeftClose, PanelLeftOpen, Plus, Search, Store, ExternalLink, ShieldCheck } from "lucide-react";
import { BrandLogo, BrandMark } from "@/components/brand";
import { AdminLocaleMenuItems } from "./admin-locale-switcher";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { cn, initials } from "@/lib/utils";
import { NAV } from "./nav";
import { switchOrg } from "./actions";

type Props = {
  current: { slug: string; name: string };
  restaurants: { id: string; name: string; slug: string }[];
  org: { name: string; plan: string };
  orgs: { organizationId: string; name: string; role: string }[];
  user: { name: string; email: string };
  role: string;
};

export function Sidebar({ current, restaurants, org, orgs, user, role }: Props) {
  const t = useTranslations("admin.shell");
  const tc = useTranslations("admin.common");
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(localStorage.getItem("ba:sidebar") === "1");
  }, []);
  const toggle = () => {
    localStorage.setItem("ba:sidebar", collapsed ? "0" : "1");
    setCollapsed(!collapsed);
  };
  const base = `/app/${current.slug}`;

  const content = (
    <div className="flex h-full flex-col gap-2 p-3">
      <div className="flex items-center justify-between gap-2 px-1 py-1">
        <Link href={`${base}/dashboard`} className="flex items-center gap-2 overflow-hidden" aria-label="BuffetApp">
          {collapsed ? <BrandLogo className="size-7 shrink-0" /> : <BrandMark className="h-7 shrink-0" />}
        </Link>
        <button onClick={toggle} className="hidden size-8 place-items-center rounded-lg text-subtle hover:bg-surface-2 hover:text-text md:grid" aria-label={collapsed ? t("sidebar.expand") : t("sidebar.collapse")}>
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </button>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger className={cn("flex items-center gap-2 rounded-xl border border-border bg-surface-2 p-2 text-left hover:bg-surface-3", collapsed && "justify-center")}>
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
            <Store className="size-4" />
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{current.name}</span>
                <span className="block truncate text-xs text-subtle">{org.name}</span>
              </span>
              <ChevronsUpDown className="size-4 text-subtle" />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>{t("sidebar.restaurants")}</DropdownMenuLabel>
          {restaurants.map((r) => (
            <DropdownMenuItem key={r.id} onSelect={() => router.push(`/app/${r.slug}/dashboard`)}>
              <Store /> {r.name}
            </DropdownMenuItem>
          ))}
          {(role === "OWNER" || role === "ADMIN") && (
            <DropdownMenuItem onSelect={() => router.push("/app/new-restaurant")}>
              <Plus /> {t("sidebar.newRestaurant")}
            </DropdownMenuItem>
          )}
          {orgs.length > 1 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t("sidebar.organizations")}</DropdownMenuLabel>
              {orgs.map((o) => (
                <DropdownMenuItem key={o.organizationId} onSelect={async () => { await switchOrg(o.organizationId); router.push("/app"); router.refresh(); }}>
                  {o.name}
                </DropdownMenuItem>
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        onClick={() => window.dispatchEvent(new CustomEvent("ba:command"))}
        className={cn("flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-subtle hover:bg-surface-2 hover:text-text", collapsed && "justify-center")}
      >
        <Search className="size-4" />
        {!collapsed && (
          <>
            <span className="flex-1 text-left">{tc("searchPlaceholder")}</span>
            <kbd className="rounded border border-border px-1.5 text-[10px]">⌘K</kbd>
          </>
        )}
      </button>

      <nav className="flex flex-1 flex-col gap-4 overflow-y-auto py-2" aria-label="Backoffice">
        {NAV.map((g) => (
          <div key={g.section} className="flex flex-col gap-0.5">
            {!collapsed && <span className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-subtle">{t(`nav.sections.${g.section}`)}</span>}
            {g.items.map(({ id, href, icon: Icon }) => {
              const label = t(`nav.items.${id}.label`);
              const active = pathname.startsWith(`${base}/${href}`);
              return (
                <Link
                  key={href}
                  href={`${base}/${href}`}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? label : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm transition-colors",
                    active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-text",
                    collapsed && "justify-center",
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="size-[18px] shrink-0" />
                  {!collapsed && label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="flex flex-col gap-1 border-t border-border pt-2">
        {!collapsed && (
          <div className="flex gap-1 px-1 pb-1">
            {[["/staff", t("sidebar.apps.waiter")], ["/kds", t("sidebar.apps.kitchen")], ["/cashier", t("sidebar.apps.cashier")]].map(([h, l]) => (
              <a key={h} href={h} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-border py-1.5 text-[11px] text-muted hover:bg-surface-2 hover:text-text">
                {l} <ExternalLink className="size-3" />
              </a>
            ))}
          </div>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger className={cn("flex items-center gap-2 rounded-xl p-2 text-left hover:bg-surface-2", collapsed && "justify-center")}>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-3 text-xs font-semibold">{initials(user.name)}</span>
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{user.name}</span>
                <span className="block truncate text-xs text-subtle">{t(`roles.${role}`)}</span>
              </span>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-60">
            <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
            {role === "OWNER" && (
              <DropdownMenuItem onSelect={() => router.push("/app/billing")}>
                <CreditCard /> {t("sidebar.billing")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => router.push("/app/account")}>
              <ShieldCheck /> {t("sidebar.account")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <AdminLocaleMenuItems />
            <DropdownMenuSeparator />
            <DropdownMenuItem danger onSelect={async () => { await authClient.signOut(); router.push("/login"); }}>
              <LogOut /> {t("sidebar.signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  return (
    <>
      <button className="fixed left-3 top-3 z-40 grid size-10 place-items-center rounded-full border border-border bg-surface md:hidden" onClick={() => setMobileOpen(true)} aria-label={t("sidebar.open")}>
        <PanelLeftOpen className="size-5" />
      </button>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={() => setMobileOpen(false)} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 border-r border-border bg-surface transition-transform md:sticky md:top-0 md:h-dvh md:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
          collapsed ? "md:w-[68px]" : "md:w-64",
        )}
      >
        {content}
      </aside>
    </>
  );
}
