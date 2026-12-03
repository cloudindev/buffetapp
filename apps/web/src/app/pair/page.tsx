import { getDevice } from "@/server/context";
import { PairForm } from "./pair-form";

export const metadata = { title: "Emparejar dispositivo" };

export default async function PairPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const device = await getDevice();
  return <PairForm initialCode={code ?? ""} current={device ? { name: device.name, type: device.type, restaurant: device.restaurant.name } : null} />;
}
