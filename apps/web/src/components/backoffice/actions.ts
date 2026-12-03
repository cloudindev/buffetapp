"use server";
import { cookies } from "next/headers";
import { prisma } from "@/server/db";
import { requireUser, ORG_COOKIE, cookieOpts } from "@/server/context";

export async function switchOrg(organizationId: string) {
  const user = await requireUser();
  const m = await prisma.membership.findUnique({ where: { userId_organizationId: { userId: user.id, organizationId } } });
  if (!m) return;
  (await cookies()).set(ORG_COOKIE, organizationId, cookieOpts(60 * 60 * 24 * 365));
}
