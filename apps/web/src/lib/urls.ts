export const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL ?? "https://buffetapp.es").replace(/\/$/, "");
export const tableQrUrl = (qrToken: string) => `${appUrl()}/t/${qrToken}`;
export const nfcSunUrlTemplate = (restaurantSlug: string) => `${appUrl()}/n/${restaurantSlug}?picc_data=00000000000000000000000000000000&cmac=0000000000000000`;
