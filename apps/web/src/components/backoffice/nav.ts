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

export type NavItem = { href: string; label: string; icon: LucideIcon; keywords?: string };

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Servicio",
    items: [
      { href: "dashboard", label: "Dashboard", icon: LayoutDashboard, keywords: "inicio kpi en vivo" },
      { href: "floor", label: "Plano de sala", icon: Map, keywords: "sala mesas plano" },
      { href: "reports", label: "Informes", icon: BarChart3, keywords: "ventas estadísticas camarero" },
    ],
  },
  {
    section: "Carta y precios",
    items: [
      { href: "menu", label: "Carta", icon: BookOpen, keywords: "productos platos categorías bebidas" },
      { href: "buffet-menus", label: "Menús de buffet", icon: Layers, keywords: "precios franjas infinity" },
      { href: "rules", label: "Reglas", icon: Scale, keywords: "límites rondas minutos" },
      { href: "allergens", label: "Alérgenos", icon: WheatOff, keywords: "ficha alérgenos pdf" },
      { href: "holidays", label: "Festivos", icon: CalendarDays, keywords: "festivos vísperas calendario" },
    ],
  },
  {
    section: "Local",
    items: [
      { href: "tables", label: "Mesas y QR", icon: Grid3x3, keywords: "mesas qr nfc zonas pegatinas" },
      { href: "devices", label: "Dispositivos", icon: TabletSmartphone, keywords: "tablets emparejar kiosko" },
      { href: "staff", label: "Personal", icon: Users, keywords: "camareros pin cocina caja" },
      { href: "printing", label: "Impresión", icon: Printer, keywords: "impresoras comandas agente" },
      { href: "settings", label: "Ajustes", icon: Settings, keywords: "marca horarios iva seguridad" },
    ],
  },
];
