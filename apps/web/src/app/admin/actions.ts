"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { run } from "@/server/action";
import { requirePlatformAdmin } from "@/server/context";
import { extendTrial, reactivateOrganization, suspendOrganization } from "@/server/services/platform";

export async function extendTrialAction(organizationId: string, days: number) {
  return run(async () => {
    const admin = await requirePlatformAdmin();
    const r = await extendTrial(admin, z.string().min(1).parse(organizationId), z.number().int().parse(days));
    revalidatePath(`/admin/orgs/${organizationId}`);
    return { trialEndsAt: r.trialEndsAt.toISOString() };
  });
}

export async function suspendAction(organizationId: string, reason: string) {
  return run(async () => {
    const admin = await requirePlatformAdmin();
    await suspendOrganization(admin, z.string().min(1).parse(organizationId), z.string().parse(reason));
    revalidatePath(`/admin/orgs/${organizationId}`);
  });
}

export async function reactivateAction(organizationId: string) {
  return run(async () => {
    const admin = await requirePlatformAdmin();
    await reactivateOrganization(admin, z.string().min(1).parse(organizationId));
    revalidatePath(`/admin/orgs/${organizationId}`);
  });
}
