import { apiFetch } from "@/services/apiClient";

export interface NotifyOpenRestaurantsResult {
  dryRun: boolean;
  openRestaurantsCount: number;
  recipientsCount: number;
  alreadyNotifiedTodayCount: number;
  noRestaurantInSectorCount: number;
  sentCount: number;
  failedCount: number;
}

/**
 * POST /api/admin/riders/notify-open-restaurants -- `dryRun: true` compte
 * seulement (aperçu avant confirmation), `dryRun: false` envoie les mails.
 */
export function notifyRidersOpenRestaurants(dryRun: boolean): Promise<NotifyOpenRestaurantsResult> {
  return apiFetch<NotifyOpenRestaurantsResult>("/api/admin/riders/notify-open-restaurants", {
    method: "POST",
    body: { dryRun },
    // L'envoi est espacé (limite Resend) : peut dépasser les 15 s par défaut.
    timeoutMs: 90000,
  });
}
