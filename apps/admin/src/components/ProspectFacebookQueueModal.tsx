import React, { useMemo, useState } from "react";
import { X, Copy, ExternalLink, Check, SkipForward, Reply } from "lucide-react";
import type { Prospect } from "@golfeexpress/types";
import { setProspectFacebookContacted, setProspectResponded } from "@/services/prospectsApi";
import { planFacebookQueue, fillTemplate, DEFAULT_FACEBOOK_MESSAGE } from "@/services/prospectCampaign";

interface Props {
  /** Lignes actuellement visibles dans la page (filtres appliqués). */
  visible: Prospect[];
  /** Appelé avec la ligne mise à jour, pour que la page affiche tout de suite le nouveau statut. */
  onUpdated: (prospect: Prospect) => void;
  onClose: () => void;
}

/**
 * File de messages Facebook (04/12/2026, demande de Krys : « un message
 * Facebook quand c'est possible »). Facebook n'autorise pas l'envoi
 * automatique de messages à des pages (risque de blocage de la page Do You
 * Geckoo) : l'envoi reste donc manuel, mais en 3 clics par commerce -- copier
 * le message, ouvrir sa page Facebook, puis « J'ai envoyé » qui l'enregistre
 * et passe au suivant. Un commerce déjà marqué n'y revient jamais.
 */
export function ProspectFacebookQueueModal({ visible, onUpdated, onClose }: Props) {
  const [includeWithEmail, setIncludeWithEmail] = useState(false);
  // Liste figée à l'ouverture (ou au changement de la case) : sans ça, chaque
  // commerce marqué disparaîtrait de la liste et décalerait la position.
  const [queueIds, setQueueIds] = useState<string[]>(() => planFacebookQueue(visible, false).map((p) => p.id));
  const [index, setIndex] = useState(0);
  const [template, setTemplate] = useState(DEFAULT_FACEBOOK_MESSAGE);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneCount, setDoneCount] = useState(0);

  const byId = useMemo(() => new Map(visible.map((p) => [p.id, p])), [visible]);
  const current = index < queueIds.length ? byId.get(queueIds[index]) ?? null : null;
  const finished = index >= queueIds.length;

  function toggleInclude(value: boolean) {
    setIncludeWithEmail(value);
    setQueueIds(planFacebookQueue(visible, value).map((p) => p.id));
    setIndex(0);
    setDoneCount(0);
  }

  function next() {
    setCopied(false);
    setError(null);
    setIndex((i) => i + 1);
  }

  async function handleCopy() {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(fillTemplate(template, current));
      setCopied(true);
    } catch {
      setError("Copie impossible : sélectionnez le texte du message et copiez-le à la main.");
    }
  }

  async function handleSent() {
    if (!current) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await setProspectFacebookContacted(current.id, true);
      onUpdated(updated);
      setDoneCount((n) => n + 1);
      next();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReplied() {
    if (!current) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await setProspectResponded(current.id, true);
      onUpdated(updated);
      next();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="font-heading text-lg font-bold text-nuit">💬 Messages Facebook</h2>
            <p className="text-xs text-gris">
              Facebook interdit l'envoi automatique : on le fait ici en 3 clics par commerce, connecté sur la page Facebook Do
              You Geckoo. Un commerce déjà marqué « contacté » n'apparaît plus jamais.
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-gris-light">
            <X size={18} />
          </button>
        </div>

        <label className="mb-4 flex items-center gap-2 text-sm text-nuit">
          <input type="checkbox" checked={includeWithEmail} onChange={(e) => toggleInclude(e.target.checked)} />
          Inclure aussi les commerces qui ont une adresse email
        </label>

        {error && <div className="mb-4 rounded-sm bg-red-50 p-3 text-sm text-red-500">{error}</div>}

        {queueIds.length === 0 ? (
          <p className="rounded-sm bg-blue-50 p-3 text-sm text-blue-700">
            Aucun commerce à contacter sur Facebook dans la liste actuelle : soit ils n'ont pas de page Facebook renseignée,
            soit ils ont déjà été contactés, ont répondu ou sont inscrits.
          </p>
        ) : finished ? (
          <div className="rounded-sm bg-green-50 p-4 text-sm text-green-700">
            ✅ File terminée : {doneCount} message{doneCount > 1 ? "s" : ""} marqué{doneCount > 1 ? "s" : ""} comme envoyé
            {doneCount > 1 ? "s" : ""}.
          </div>
        ) : current ? (
          <>
            <div className="mb-3 flex items-center justify-between text-sm">
              <span className="font-semibold text-nuit">
                {current.businessName} <span className="font-normal text-gris">— {current.city}</span>
              </span>
              <span className="text-xs text-gris">
                {index + 1} / {queueIds.length}
              </span>
            </div>

            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-gris">
              Message (modifiable — {"{nom}"} et {"{ville}"} sont remplacés)
            </label>
            <textarea
              value={template}
              onChange={(e) => {
                setTemplate(e.target.value);
                setCopied(false);
              }}
              rows={8}
              className="mb-2 w-full rounded-sm border border-gris-light px-3 py-2 text-sm outline-none focus:border-nuit"
            />
            <div className="mb-4 whitespace-pre-wrap rounded-sm bg-gris-light/50 p-3 text-xs text-nuit">
              <p className="mb-1 font-semibold uppercase tracking-wide text-gris">Aperçu pour ce commerce</p>
              {fillTemplate(template, current)}
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded-sm border border-gris-light px-3 py-2 text-sm font-semibold text-nuit hover:bg-gris-light"
              >
                {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                {copied ? "Message copié" : "1. Copier le message"}
              </button>
              <a
                href={current.facebookUrl ?? "#"}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-sm bg-[#1877F2] px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                <ExternalLink size={14} />
                2. Ouvrir sa page Facebook
              </a>
            </div>
            <p className="mb-4 text-xs text-gris">
              Sur sa page, cliquez sur « Message », collez le texte et envoyez. Puis revenez ici.
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gris-light pt-4">
              <button
                type="button"
                onClick={handleReplied}
                disabled={saving}
                title="Il a déjà répondu : il ne sera plus jamais contacté (mail ou Facebook)"
                className="flex items-center gap-1.5 rounded-sm px-3 py-2 text-sm text-gris hover:bg-gris-light disabled:opacity-50"
              >
                <Reply size={14} />
                A déjà répondu
              </button>
              <button
                type="button"
                onClick={next}
                disabled={saving}
                title="Passer sans l'enregistrer : il reviendra la prochaine fois"
                className="flex items-center gap-1.5 rounded-sm px-3 py-2 text-sm text-gris hover:bg-gris-light disabled:opacity-50"
              >
                <SkipForward size={14} />
                Passer
              </button>
              <button
                type="button"
                onClick={handleSent}
                disabled={saving}
                className="flex items-center gap-1.5 rounded-sm bg-nuit px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Check size={14} />
                3. J'ai envoyé — suivant
              </button>
            </div>
          </>
        ) : null}

        <div className="mt-4 flex justify-end">
          <button type="button" onClick={onClose} className="rounded-sm px-4 py-2 text-sm text-gris hover:bg-gris-light">
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
