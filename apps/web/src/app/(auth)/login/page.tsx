import { getAdminT } from "@/i18n/admin";
import { LoginForm } from "./login-form";

export async function generateMetadata() {
  const t = await getAdminT("auth");
  return { title: t("login.meta.title") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/app";
  return <LoginForm next={safeNext} googleEnabled={!!process.env.GOOGLE_CLIENT_ID} />;
}
