import { getAdminT } from "@/i18n/admin";
import { SignupForm } from "./signup-form";
export async function generateMetadata() {
  const t = await getAdminT("auth");
  return { title: t("signup.meta.title") };
}
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  return <SignupForm plan={plan} googleEnabled={!!process.env.GOOGLE_CLIENT_ID} />;
}
