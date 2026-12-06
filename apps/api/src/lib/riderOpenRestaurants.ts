import { RiderStatus, RiderVerificationStatus } from "@golfeexpress/types";
import { prisma } from "@/lib/prisma";
import { haversineDistanceKm } from "@/lib/distance";
import { normalizeCity } from "@/lib/normalizeCity";
import { computeOpenStatus } from "@/lib/openingHours";
import { getRiderNotificationRadiusKm } from "@/lib/riderNotifications";
import { isRiderEffectivelyOnline } from "@/lib/riderPresence";
import { sendRiderOpenRestaurantsEmail } from "@/lib/emails/riderEmails";

/**
 * Mail "des restaurants sont ouverts près de vous, restez ou passez en
 * ligne" aux livreurs (demande de Krys, 06/12/2026) -- déclenché à la main
 * depuis Admin > Livreurs.
 *
 * Règles :
 *  - destinataires : livreurs ACTIVE + VERIFIED, réellement HORS LIGNE
 *    (voir riderPresence.ts : un livreur "fantôme" compte comme hors ligne),
 *    et qui n'ont pas coupé leurs notifications (notificationsEnabled) ;
 *  - secteur : au moins un restaurant ouvert à moins de
 *    `riders.notification_radius_km` (5 km par défaut) de la dernière
 *    position connue du livreur, OU dans la même ville que son adresse ;
 *  - anti-doublon : 1 mail par jour maximum et par livreur (jour calendaire
 *    Europe/Paris, voir Rider.lastOpenRestaurantsMailAt).
 */

const PARIS_TZ = "Europe/Paris";
const MAX_RESTAURANTS_IN_MAIL = 6;
/** Resend limite à ~2 requêtes/s par défaut : on espace les envois. */
const DELAY_BETWEEN_SENDS_MS = 600;

function parisDay(date: Date): string {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: PARIS_TZ }).format(date);
}

interface OpenRestaurant {
  name: string;
  city: string;
  cityKey: string;
  points: Array<{ lat: number; lng: number }>;
}

async function loadOpenRestaurants(): Promise<OpenRestaurant[]> {
  const pros = await prisma.pro.findMany({
    where: { status: "ACTIVE", category: "RESTAURANT" },
    include: { addresses: true, openingHours: true },
    take: 500,
  });

  return pros
    .filter((p) => {
      const status = computeOpenStatus(
        p.openingHours,
        {
          isManuallyClosed: p.isManuallyClosed,
          manualClosureReason: p.manualClosureReason,
          manualClosureUntil: p.manualClosureUntil,
          manualClosureNote: p.manualClosureNote,
        },
        { isPausedByAdmin: p.isPausedByAdmin, adminPauseNote: p.adminPauseNote }
      );
      return status.isOpen && p.addresses.length > 0;
    })
    .map((p) => ({
      name: p.businessName,
      city: p.addresses[0].city,
      cityKey: normalizeCity(p.addresses[0].city),
      points: p.addresses
        .map((a) => ({ lat: Number(a.lat), lng: Number(a.lng) }))
        .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng)),
    }));
}

export interface NotifyOpenRestaurantsResult {
  dryRun: boolean;
  openRestaurantsCount: number;
  /** Livreurs qui recevront (ou ont reçu) le mail. */
  recipientsCount: number;
  /** Déjà prévenus aujourd'hui -- ignorés (anti-doublon). */
  alreadyNotifiedTodayCount: number;
  /** Hors ligne mais aucun restaurant ouvert dans leur secteur. */
  noRestaurantInSectorCount: number;
  sentCount: number;
  failedCount: number;
}

export async function notifyRidersOfOpenRestaurants(dryRun: boolean): Promise<NotifyOpenRestaurantsResult> {
  const result: NotifyOpenRestaurantsResult = {
    dryRun,
    openRestaurantsCount: 0,
    recipientsCount: 0,
    alreadyNotifiedTodayCount: 0,
    noRestaurantInSectorCount: 0,
    sentCount: 0,
    failedCount: 0,
  };

  const restaurants = await loadOpenRestaurants();
  result.openRestaurantsCount = restaurants.length;
  if (restaurants.length === 0) return result;

  const [radiusKm, riders] = await Promise.all([
    getRiderNotificationRadiusKm(),
    prisma.rider.findMany({
      where: {
        status: RiderStatus.ACTIVE,
        verificationStatus: RiderVerificationStatus.VERIFIED,
        notificationsEnabled: true,
      },
      include: { user: { select: { email: true, firstName: true } } },
      take: 500,
    }),
  ]);

  const now = new Date();
  const today = parisDay(now);
  const recipients: Array<{ email: string; firstName: string; riderId: string; list: OpenRestaurant[] }> = [];

  for (const rider of riders) {
    // Déjà en ligne : rien à lui demander.
    if (isRiderEffectivelyOnline(rider, now)) continue;
    if (!rider.user.email) continue;

    if (rider.lastOpenRestaurantsMailAt && parisDay(rider.lastOpenRestaurantsMailAt) === today) {
      result.alreadyNotifiedTodayCount += 1;
      continue;
    }

    const lat = rider.currentLat !== null ? Number(rider.currentLat) : null;
    const lng = rider.currentLng !== null ? Number(rider.currentLng) : null;
    const riderCityKey = rider.city ? normalizeCity(rider.city) : null;

    const nearby = restaurants.filter((r) => {
      if (riderCityKey && r.cityKey === riderCityKey) return true;
      if (lat === null || lng === null) return false;
      return r.points.some((pt) => haversineDistanceKm(lat, lng, pt.lat, pt.lng) <= radiusKm);
    });

    if (nearby.length === 0) {
      result.noRestaurantInSectorCount += 1;
      continue;
    }
    recipients.push({ email: rider.user.email, firstName: rider.user.firstName, riderId: rider.id, list: nearby });
  }

  result.recipientsCount = recipients.length;
  if (dryRun) return result;

  for (const r of recipients) {
    const ok = await sendRiderOpenRestaurantsEmail(r.email, r.firstName, {
      restaurants: r.list.slice(0, MAX_RESTAURANTS_IN_MAIL).map((x) => ({ name: x.name, city: x.city })),
      totalCount: r.list.length,
    });
    if (ok) {
      result.sentCount += 1;
      await prisma.rider.update({ where: { id: r.riderId }, data: { lastOpenRestaurantsMailAt: new Date() } });
    } else {
      result.failedCount += 1;
    }
    await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_SENDS_MS));
  }

  return result;
}
