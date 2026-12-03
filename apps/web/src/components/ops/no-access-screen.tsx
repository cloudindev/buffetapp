"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { staffLogout } from "@/server/actions/staff-auth";

/** Shown when the logged-in staff member's role cannot use this screen: offers to switch user. */
export function NoAccessScreen({ name, what }: { name: string; what: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <BrandMark />
        <ShieldAlert className="size-12 text-warning" />
        <h1 className="font-display text-3xl">Sin acceso</h1>
        <p className="text-muted">
          <b className="text-text">{name}</b>, tu rol no tiene acceso a {what}. Cambia de usuario para continuar.
        </p>
        <Button
          size="xl"
          loading={pending}
          onClick={() =>
            start(async () => {
              await staffLogout();
              router.refresh();
            })
          }
        >
          Cambiar de usuario
        </Button>
      </div>
    </main>
  );
}
