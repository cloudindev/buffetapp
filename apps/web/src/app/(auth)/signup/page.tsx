import { SignupForm } from "./signup-form";
export const metadata = { title: "Crear cuenta" };
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  return <SignupForm plan={plan} googleEnabled={!!process.env.GOOGLE_CLIENT_ID} />;
}
