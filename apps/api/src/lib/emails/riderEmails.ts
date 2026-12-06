import { sendTrackedEmail, emailShell, infoBox, button, PORTAL_URLS } from "./shared";

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Mail "des restaurants sont ouverts près de chez vous, restez ou passez en
 * ligne" (06/12/2026, demande de Krys) -- voir lib/riderOpenRestaurants.ts
 * pour les règles d'envoi. Renvoie true si Resend a accepté le message.
 */
export async function sendRiderOpenRestaurantsEmail(
  to: string,
  firstName: string,
  data: { restaurants: Array<{ name: string; city: string }>; totalCount: number }
): Promise<boolean> {
  const items = data.restaurants
    .map(
      (r) =>
        `<li style="margin:0 0 6px;font-size:14px;color:#1A1A2E;"><strong>${escapeHtml(r.name)}</strong> <span style="color:#6B7280;">· ${escapeHtml(r.city)}</span></li>`
    )
    .join("");
  const more =
    data.totalCount > data.restaurants.length
      ? `<p style="font-size:13px;color:#6B7280;margin:4px 0 0;">… et ${data.totalCount - data.restaurants.length} autre(s).</p>`
      : "";

  const html = await emailShell(`
    <h1 style="font-size:20px;color:#1A1A2E;margin:0 0 12px;">🛵 Des restaurants sont ouverts près de chez vous</h1>
    <p style="font-size:14px;color:#374151;line-height:1.6;margin:0 0 12px;">
      Bonjour ${escapeHtml(firstName)}, des restaurants de votre secteur sont ouverts en ce moment et
      peuvent recevoir des commandes à livrer :
    </p>
    <ul style="margin:0 0 12px;padding-left:20px;">${items}</ul>
    ${more}
    ${infoBox("Pour recevoir ces commandes, <strong>restez en ligne</strong> ou <strong>passez en ligne</strong> dans l'app Livreur.", "green")}
    ${button("Passer en ligne", PORTAL_URLS.rider)}
    <p style="font-size:12px;color:#9CA3AF;margin:20px 0 0;">
      Vous recevez ce message car vous êtes livreur Do You Geckoo (1 mail par jour maximum).
      Vous pouvez désactiver les notifications depuis votre profil dans l'app.
    </p>
  `);

  const { id } = await sendTrackedEmail(to, "🛵 Des restaurants sont ouverts près de chez vous", html);
  return id !== null;
}
