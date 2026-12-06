import type { Prospect } from "@golfeexpress/types";

/**
 * Règles de l'envoi groupé de la page Admin > Prospection (04/12/2026,
 * demande de Krys : « si déjà répondu et inscrit pas la peine de relancer »,
 * et savoir qui a déjà été fait pour ne jamais le refaire). Un seul endroit
 * qui décide « qui est éligible », utilisé par la page (compteurs) et par
 * les deux fenêtres (mail groupé, file Facebook). L'API refait la même
 * vérification côté serveur pour les mails (voir send-email/route.ts).
 */

export type BulkSkipReason = "converted" | "responded" | "already_sent" | "no_email" | "duplicate_email";

export const BULK_SKIP_LABELS: Record<BulkSkipReason, string> = {
  converted: "déjà inscrits",
  responded: "ont déjà répondu",
  already_sent: "ont déjà reçu un mail",
  no_email: "sans adresse email",
  duplicate_email: "même adresse qu'un commerce déjà contacté",
};

const norm = (e: string | null) => (e ?? "").trim().toLowerCase();

/**
 * `list` = lignes visibles (filtres de la page) ; `all` = toute la liste,
 * pour repérer une même adresse déjà contactée via une autre ligne.
 */
export function planBulkEmail(list: Prospect[], all: Prospect[]) {
  const contacted = new Set<string>();
  for (const p of all) {
    if (p.email && (p.prospectingEmailSentAt || p.respondedAt || p.convertedAt)) contacted.add(norm(p.email));
  }
  const seen = new Set<string>();
  const eligible: Prospect[] = [];
  const skipped: Record<BulkSkipReason, number> = {
    converted: 0,
    responded: 0,
    already_sent: 0,
    no_email: 0,
    duplicate_email: 0,
  };
  for (const p of list) {
    let reason: BulkSkipReason | null = null;
    if (p.convertedAt) reason = "converted";
    else if (p.respondedAt) reason = "responded";
    else if (p.prospectingEmailSentAt) reason = "already_sent";
    else if (!p.email) reason = "no_email";
    else if (contacted.has(norm(p.email)) || seen.has(norm(p.email))) reason = "duplicate_email";
    if (reason) {
      skipped[reason] += 1;
      continue;
    }
    seen.add(norm(p.email));
    eligible.push(p);
  }
  return { eligible, skipped };
}

/**
 * File Facebook : commerces avec une page Facebook, jamais contactés par
 * Messenger, pas inscrits, pas répondu. Par défaut seulement ceux sans
 * adresse email (les autres reçoivent le mail groupé).
 */
export function planFacebookQueue(list: Prospect[], includeWithEmail: boolean): Prospect[] {
  return list.filter(
    (p) =>
      !!p.facebookUrl &&
      !p.facebookContactedAt &&
      !p.respondedAt &&
      !p.convertedAt &&
      (includeWithEmail || !p.email)
  );
}

/** Remplace {nom} et {ville} par les valeurs du commerce. */
export function fillTemplate(template: string, p: Prospect): string {
  return template.replace(/\{nom\}/g, p.businessName).replace(/\{ville\}/g, p.city);
}

export const DEFAULT_BULK_SUBJECT = "🦎 {nom}, proposez la livraison avec Do You Geckoo";

export const DEFAULT_BULK_INTRO =
  "Bonjour,\n\nNous avons remarqué que {nom} propose déjà (ou pourrait proposer) la livraison à {ville}. Do You Geckoo est une nouvelle plateforme de livraison 100% locale, créée dans le Golfe de Saint-Tropez -- et nous serions ravis de vous compter parmi nos commerçants partenaires.";

export const DEFAULT_FACEBOOK_MESSAGE =
  "Bonjour 👋\n\nJe suis Krys, je lance Do You Geckoo, une plateforme de livraison 100 % locale créée dans le Golfe de Saint-Tropez. Nous cherchons des commerçants partenaires à {ville}, et {nom} nous a tout de suite fait penser à vous.\n\nL'inscription est gratuite et sans abonnement obligatoire : 21 % de commission (dégressive avec les formules payantes), contre jusqu'à 30 % sur les grandes plateformes. Les livreurs sont mieux payés et le service est 100 % local.\n\nVous pouvez créer votre compte en quelques minutes ici : https://pro.doyougeckoo.fr/?mode=signup\n\nJe reste disponible si vous avez la moindre question. Belle journée !";
