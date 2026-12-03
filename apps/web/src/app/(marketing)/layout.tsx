import Link from "next/link";
import { BrandMark } from "@/components/brand";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-bg/70 backdrop-blur-xl">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5" aria-label="Principal">
          <Link href="/" className="flex items-center gap-2">
            <BrandMark />
          </Link>
          <div className="hidden items-center gap-7 text-sm text-muted md:flex">
            <Link href="/#funciones" className="hover:text-text">Funciones</Link>
            <Link href="/#como-funciona" className="hover:text-text">Cómo funciona</Link>
            <Link href="/#precios" className="hover:text-text">Precios</Link>
            <Link href="/#faq" className="hover:text-text">Preguntas</Link>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/login" className="rounded-full px-4 py-2 text-sm text-muted hover:text-text">Entrar</Link>
            <Link href="/signup" className="press rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-fg">Prueba gratis</Link>
          </div>
        </nav>
      </header>
      <main>{children}</main>
      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 text-sm text-muted md:grid-cols-4">
          <div className="md:col-span-2">
            <BrandMark />
            <p className="mt-3 max-w-sm">Pedidos por rondas para restaurantes buffet libre y de menú. Hecho en España.</p>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-text">Producto</span>
            <Link href="/#funciones" className="hover:text-text">Funciones</Link>
            <Link href="/#precios" className="hover:text-text">Precios</Link>
            <Link href="/signup" className="hover:text-text">Crear cuenta</Link>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-text">Legal</span>
            <Link href="/legal/aviso-legal" className="hover:text-text">Aviso legal</Link>
            <Link href="/legal/privacidad" className="hover:text-text">Privacidad</Link>
            <Link href="/legal/cookies" className="hover:text-text">Cookies</Link>
          </div>
        </div>
        <div className="border-t border-border py-5 text-center text-xs text-subtle">© {new Date().getFullYear()} BuffetApp · buffetapp.es</div>
      </footer>
    </div>
  );
}
