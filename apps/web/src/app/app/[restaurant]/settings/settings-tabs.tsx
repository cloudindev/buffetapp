"use client";
import { useState } from "react";
import { Clock, Languages, Palette, PlugZap, Receipt, ShieldCheck, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { BrandTab } from "./brand-tab";
import { HoursTab } from "./hours-tab";
import { FiscalTab, LocalesTab } from "./fiscal-locales-tabs";
import { OperationTab } from "./operation-tab";
import { SecurityTab } from "./security-tab";
import { IntegrationsTab } from "./integrations-tab";
import { DangerTab } from "./danger-tab";

import type { RestaurantData, TabId } from "./shared";


const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: "brand", label: "Marca", icon: <Palette /> },
  { id: "hours", label: "Horarios", icon: <Clock /> },
  { id: "fiscal", label: "Fiscal", icon: <Receipt /> },
  { id: "locales", label: "Idiomas", icon: <Languages /> },
  { id: "operation", label: "Operación", icon: <SlidersHorizontal /> },
  { id: "security", label: "Seguridad", icon: <ShieldCheck /> },
  { id: "integrations", label: "Integraciones", icon: <PlugZap /> },
  { id: "danger", label: "Peligro", icon: <TriangleAlert /> },
];

export function SettingsTabs({ restaurant, initialTab, canDelete }: { restaurant: RestaurantData; initialTab: TabId; canDelete: boolean }) {
  const [tab, setTab] = useState<TabId>(initialTab);
  const onChange = (v: string) => {
    setTab(v as TabId);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", v);
    window.history.replaceState(null, "", url);
  };
  return (
    <Tabs value={tab} onValueChange={onChange} orientation="vertical" className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
      <TabsList
        aria-label="Secciones de ajustes"
        className="scrollbar-none flex h-auto w-full max-w-full justify-start overflow-x-auto rounded-2xl lg:sticky lg:top-6 lg:flex-col lg:items-stretch lg:self-start lg:overflow-visible lg:p-1.5"
      >
        {TABS.map((t) => (
          <TabsTrigger
            key={t.id}
            value={t.id}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-left [&_svg]:size-4 lg:py-2.5",
              t.id === "danger" && "text-danger/80 hover:text-danger data-[state=active]:bg-danger/15 data-[state=active]:text-danger lg:mt-2",
            )}
          >
            {t.icon}
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="min-w-0">
        <TabsContent value="brand" className="mt-0"><BrandTab r={restaurant} /></TabsContent>
        <TabsContent value="hours" className="mt-0"><HoursTab r={restaurant} /></TabsContent>
        <TabsContent value="fiscal" className="mt-0"><FiscalTab r={restaurant} /></TabsContent>
        <TabsContent value="locales" className="mt-0"><LocalesTab r={restaurant} /></TabsContent>
        <TabsContent value="operation" className="mt-0"><OperationTab r={restaurant} /></TabsContent>
        <TabsContent value="security" className="mt-0"><SecurityTab r={restaurant} /></TabsContent>
        <TabsContent value="integrations" className="mt-0"><IntegrationsTab r={restaurant} /></TabsContent>
        <TabsContent value="danger" className="mt-0"><DangerTab r={restaurant} canDelete={canDelete} /></TabsContent>
      </div>
    </Tabs>
  );
}
