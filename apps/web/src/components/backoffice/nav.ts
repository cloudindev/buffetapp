import {
  LayoutDashboard,
  Map,
  Grid3x3,
  BookOpen,
  Layers,
  Scale,
  WheatOff,
  CalendarDays,
  TabletSmartphone,
  Users,
  Printer,
  BarChart3,
  Settings,
  type LucideIcon,
} from "lucide-react";

/**
 * Backoffice navigation. Labels and search keywords live in messages/admin/shell
 * (`nav.sections.<section>`, `nav.items.<id>.label`, `nav.items.<id>.keywords`).
 */
export type NavItem = { id: string; href: string; icon: LucideIcon };

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "service",
    items: [
      { id: "dashboard", href: "dashboard", icon: LayoutDashboard },
      { id: "floor", href: "floor", icon: Map },
      { id: "reports", href: "reports", icon: BarChart3 },
    ],
  },
  {
    section: "menuPricing",
    items: [
      { id: "menu", href: "menu", icon: BookOpen },
      { id: "buffetMenus", href: "buffet-menus", icon: Layers },
      { id: "rules", href: "rules", icon: Scale },
      { id: "allergens", href: "allergens", icon: WheatOff },
      { id: "holidays", href: "holidays", icon: CalendarDays },
    ],
  },
  {
    section: "venue",
    items: [
      { id: "tables", href: "tables", icon: Grid3x3 },
      { id: "devices", href: "devices", icon: TabletSmartphone },
      { id: "staff", href: "staff", icon: Users },
      { id: "printing", href: "printing", icon: Printer },
      { id: "settings", href: "settings", icon: Settings },
    ],
  },
];
