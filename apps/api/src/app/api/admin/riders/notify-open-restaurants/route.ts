import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@golfeexpress/types";
import { requireAuth, withErrorHandling } from "@/middleware/auth";
import { notifyRidersOfOpenRestaurants } from "@/lib/riderOpenRestaurants";

// Les envois sont espacés (limite Resend) : laisse le temps de finir.
export const maxDuration = 60;

const bodySchema = z.object({ dryRun: z.boolean().optional() });

/**
 * POST /api/admin/riders/notify-open-restaurants
 *
 * Envoie aux livreurs hors ligne dont le secteur a des restaurants ouverts
 * un mail "restez ou passez en ligne" (voir lib/riderOpenRestaurants.ts pour
 * les règles : destinataires, secteur, 1 mail/jour max). Avec
 * `{ dryRun: true }`, ne fait que compter -- c'est ce que l'admin appelle
 * d'abord pour afficher "X livreurs vont être prévenus" avant confirmation.
 */
async function postHandler(req: NextRequest) {
  await requireAuth(req, [UserRole.ADMIN, UserRole.SUPER_ADMIN]);

  const body = await req.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(body);
  // Sécurité : on n'envoie réellement que si `dryRun: false` est explicite --
  // un corps vide ou invalide ne fait jamais partir de mails.
  const dryRun = !(parsed.success && parsed.data.dryRun === false);

  const result = await notifyRidersOfOpenRestaurants(dryRun);
  return NextResponse.json(result);
}

export const POST = withErrorHandling(postHandler);
