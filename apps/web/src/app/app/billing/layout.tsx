import { StandaloneLayout } from "@/components/backoffice/standalone-layout";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <StandaloneLayout>{children}</StandaloneLayout>;
}
