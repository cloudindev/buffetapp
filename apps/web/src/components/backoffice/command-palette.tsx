"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { useTranslations } from "next-intl";
import { Store } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { NAV } from "./nav";

export function CommandPalette({ slug, restaurants }: { slug: string; restaurants: { id: string; name: string; slug: string }[] }) {
  const t = useTranslations("admin.shell");
  const tc = useTranslations("admin.common");
  const [open, setOpen] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("ba:command", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("ba:command", onOpen);
    };
  }, []);
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl p-0" hideClose>
        <DialogTitle className="sr-only">{tc("search")}</DialogTitle>
        <Command className="flex flex-col" label={tc("search")}>
          <Command.Input autoFocus placeholder={t("palette.placeholder")} className="h-14 border-b border-border bg-transparent px-5 text-base outline-none placeholder:text-subtle" />
          <Command.List className="max-h-[50vh] overflow-y-auto p-2">
            <Command.Empty className="p-6 text-center text-sm text-muted">{tc("noResults")}</Command.Empty>
            {NAV.map((g) => (
              <Command.Group key={g.section} heading={t(`nav.sections.${g.section}`)} className="px-1 py-1 text-xs text-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
                {g.items.map(({ id, href, icon: Icon }) => {
                  const label = t(`nav.items.${id}.label`);
                  return (
                  <Command.Item key={href} value={`${label} ${t(`nav.items.${id}.keywords`)}`} onSelect={() => go(`/app/${slug}/${href}`)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text data-[selected=true]:bg-surface-3">
                    <Icon className="size-4 text-muted" /> {label}
                  </Command.Item>
                  );
                })}
              </Command.Group>
            ))}
            {restaurants.length > 1 && (
              <Command.Group heading={t("sidebar.restaurants")} className="px-1 py-1 text-xs text-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
                {restaurants.map((r) => (
                  <Command.Item key={r.id} value={`${t("palette.restaurantKeyword")} ${r.name}`} onSelect={() => go(`/app/${r.slug}/dashboard`)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text data-[selected=true]:bg-surface-3">
                    <Store className="size-4 text-muted" /> {r.name}
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
