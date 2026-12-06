/**
 * Présence "réelle" d'un livreur, côté affichage admin.
 *
 * `Rider.isOnline` est un simple booléen en base : si le livreur ferme
 * l'app ou perd sa connexion sans appuyer sur "Hors ligne", il reste à
 * `true` indéfiniment (le balayage automatique `capacity-sweep` est
 * optionnel et désactivé par défaut). Pour l'affichage admin, on considère
 * donc un livreur comme réellement en ligne seulement s'il est marqué en
 * ligne ET qu'on a reçu un signal de position récent (l'app livreur envoie
 * un "heartbeat" de position toutes les ~60 s tant qu'elle est ouverte).
 *
 * Affichage uniquement : ne modifie rien en base.
 */

/** Au-delà de ce délai sans signal, le livreur est affiché hors ligne. */
export const RIDER_PRESENCE_STALE_MINUTES = 10;

export function isRiderEffectivelyOnline(rider: {
  isOnline: boolean;
  currentLocationUpdatedAt: Date | null;
}, now: Date = new Date()): boolean {
  if (!rider.isOnline) return false;
  if (!rider.currentLocationUpdatedAt) return false;
  const ageMs = now.getTime() - rider.currentLocationUpdatedAt.getTime();
  return ageMs <= RIDER_PRESENCE_STALE_MINUTES * 60_000;
}

/** Date seuil : tout signal plus ancien est considéré périmé (filtres Prisma). */
export function riderPresenceCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - RIDER_PRESENCE_STALE_MINUTES * 60_000);
}
