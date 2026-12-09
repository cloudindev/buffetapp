"use client";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({ label = "Salir" }: { label?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await authClient.signOut();
        router.push("/login");
      }}
      className="press flex h-10 items-center gap-2 rounded-full border border-border bg-surface-2 px-3.5 text-sm hover:bg-surface-3"
    >
      <LogOut className="size-4" /> <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
