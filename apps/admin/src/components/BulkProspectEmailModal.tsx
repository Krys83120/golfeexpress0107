import React, { useMemo, useRef, useState } from "react";
import { X, Mail, Send, RefreshCw, Square } from "lucide-react";
import type { Prospect } from "@golfeexpress/types";
import { sendProspectingEmailAction } from "@/services/prospectsApi";
import { ApiRequestError } from "@/services/apiClient";
import {
  planBulkEmail,
  fillTemplate,
  BULK_SKIP_LABELS,
  DEFAULT_BULK_SUBJECT,
  DEFAULT_BULK_INTRO,
  type BulkSkipReason,
} from "@/services/prospectCampaign";

interface Props {
  /** Lignes actuellement visibles dans la page (filtres appliqués). */
  visible: Prospect[];
  /** Toute la liste -- sert à repérer une adresse déjà contactée via une autre ligne. */
  all: Prospect[];
  onClose: () => void;
  /** Appelé après chaque envoi réussi pour que la page affiche tout de suite « envoyé le ... ». */
  onSent: (prospectId: string, sentAt: string) => void;
}

type LogEntry = { name: string; status: "ok" | "skipped" | "error"; message?: string };

const SEND_DELAY_MS = 700; // Resend limite le débit (quelques envois par seconde)
const MAX_CONSECUTIVE_ERRORS = 3;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Envoi groupé du mail de prospection (04/12/2026, demande de Krys : « au
 * lieu de le faire 1 par 1 »). Même mail que la modale individuelle, avec
 * {nom} et {ville} remplacés pour chaque commerce. Ne contacte QUE les
 * prospects jamais contactés, pas inscrits, qui n'ont pas répondu : tous les
 * autres sont ignorés et comptés ci-dessous. L'envoi se fait un par un depuis
 * cette page (il faut la laisser ouverte), avec un bouton Arrêter.
 */
export function BulkProspectEmailModal({ visible, all, onClose, onSent }: Props) {
  const plan = useMemo(() => planBulkEmail(visible, all), [visible, all]);
  const [subject, setSubject] = useState(DEFAULT_BULK_SUBJECT);
  const [introText, setIntroText] = useState(DEFAULT_BULK_INTRO);
  const [limit, setLimit] = useState("30");
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [busy, setBusy] = useState<"preview" | "test" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testSentTo, setTestSentTo] = useState<string | null>(null);

  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, ok: 0, skipped: 0, failed: 0 });
  const [log, setLog] = useState<LogEntry[]>([]);
  const stopRef = useRef(false);

  const first = plan.eligible[0];
  const limitNum = Math.floor(Number(limit));
  const batchSize = limitNum > 0 ? Math.min(limitNum, plan.eligible.length) : plan.eligible.length;
  const canAct = subject.trim().length > 0 && introText.trim().length > 0 && !busy && !running;
  const skippedTotal = Object.values(plan.skipped).reduce((a, b) => a + b, 0);

  async function handlePreview() {
    if (!first || !canAct) return;
    setBusy("preview");
    setError(null);
    try {
      const r = await sendProspectingEmailAction(first.id, {
        subject: fillTemplate(subject, first),
        introText: fillTemplate(introText, first),
        mode: "preview",
      });
      setPreviewHtml(r.html ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de générer l'aperçu.");
    } finally {
      setBusy(null);
    }
  }

  async function handleTest() {
    if (!first || !canAct) return;
    setBusy("test");
    setError(null);
    setTestSentTo(null);
    try {
      const r = await sendProspectingEmailAction(first.id, {
        subject: fillTemplate(subject, first),
        introText: fillTemplate(introText, first),
        mode: "test",
      });
      setTestSentTo(r.to ?? "votre adresse");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'envoi du test.");
    } finally {
      setBusy(null);
    }
  }

  async function handleSendAll() {
    if (!canAct || batchSize === 0) return;
    const batch = plan.eligible.slice(0, batchSize);
    if (
      !window.confirm(
        `Envoyer ce mail de prospection à ${batch.length} commerce${batch.length > 1 ? "s" : ""} ?\n\nChaque commerce ne le reçoit qu'une fois. Cette action est irréversible.`
      )
    )
      return;

    setRunning(true);
    setFinished(false);
    setError(null);
    setLog([]);
    stopRef.current = false;
    let ok = 0;
    let skipped = 0;
    let failed = 0;
    let consecutiveErrors = 0;
    setProgress({ done: 0, total: batch.length, ok, skipped, failed });

    for (let i = 0; i < batch.length; i++) {
      if (stopRef.current) break;
      const p = batch[i];
      try {
        const r = await sendProspectingEmailAction(p.id, {
          subject: fillTemplate(subject, p),
          introText: fillTemplate(introText, p),
          mode: "send",
        });
        if (r.sentAt) onSent(p.id, r.sentAt);
        ok++;
        consecutiveErrors = 0;
        setLog((l) => [...l, { name: p.businessName, status: "ok" }]);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erreur inconnue.";
        if (err instanceof ApiRequestError && err.status === 409) {
          // Déjà contacté / répondu / inscrit côté serveur : pas une erreur.
          skipped++;
          setLog((l) => [...l, { name: p.businessName, status: "skipped", message }]);
        } else {
          failed++;
          consecutiveErrors++;
          setLog((l) => [...l, { name: p.businessName, status: "error", message }]);
        }
      }
      setProgress({ done: i + 1, total: batch.length, ok, skipped, failed });
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        setError(
          `Envoi arrêté après ${MAX_CONSECUTIVE_ERRORS} erreurs de suite (limite d'envoi du service mail atteinte ?). Les mails déjà partis sont bien enregistrés.`
        );
        break;
      }
      await sleep(SEND_DELAY_MS);
    }
    setRunning(false);
    setFinished(true);
  }

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="font-heading text-lg font-bold text-nuit">✉️ Mail de prospection à tous</h2>
            <p className="text-xs text-gris">
              Envoyé un par un aux commerces visibles dans la liste (filtres appliqués). Chaque commerce ne reçoit le mail
              qu'une seule fois.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={running}
            title={running ? "Arrêtez l'envoi avant de fermer" : "Fermer"}
            className="rounded-full p-1.5 hover:bg-gris-light disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Qui est concerné */}
        <div className="mb-4 rounded-sm border border-gris-light bg-gris-light/40 p-3 text-sm">
          <p className="font-semibold text-nuit">
            {plan.eligible.length} commerce{plan.eligible.length > 1 ? "s" : ""} à contacter
            {skippedTotal > 0 && <span className="font-normal text-gris"> · {skippedTotal} ignoré{skippedTotal > 1 ? "s" : ""}</span>}
          </p>
          {skippedTotal > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs text-gris">
              {(Object.keys(plan.skipped) as BulkSkipReason[])
                .filter((k) => plan.skipped[k] > 0)
                .map((k) => (
                  <li key={k}>
                    {plan.skipped[k]} {BULK_SKIP_LABELS[k]}
                  </li>
                ))}
            </ul>
          )}
        </div>

        {error && <div className="mb-4 rounded-sm bg-red-50 p-3 text-sm text-red-500">{error}</div>}
        {testSentTo && (
          <div className="mb-4 rounded-sm bg-green-50 p-3 text-sm text-green-700">
            ✅ Mail de test envoyé à {testSentTo} (avec les données de « {first?.businessName} »).
          </div>
        )}

        {plan.eligible.length === 0 ? (
          <p className="rounded-sm bg-blue-50 p-3 text-sm text-blue-700">
            Personne à contacter dans la liste actuelle : tout le monde a déjà été contacté, a répondu, est inscrit ou n'a pas
            d'adresse email. Changez les filtres de la page pour élargir la liste.
          </p>
        ) : (
          <>
            <div className="mb-4">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-gris">Objet du mail</label>
              <input
                value={subject}
                disabled={running}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setPreviewHtml(null);
                }}
                className="w-full rounded-sm border border-gris-light px-3 py-2 text-sm outline-none focus:border-nuit disabled:bg-gris-light/50"
              />
            </div>
            <div className="mb-1">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-gris">
                Texte d'accroche — le reste du mail est généré automatiquement
              </label>
              <textarea
                value={introText}
                disabled={running}
                onChange={(e) => {
                  setIntroText(e.target.value);
                  setPreviewHtml(null);
                }}
                rows={6}
                className="w-full rounded-sm border border-gris-light px-3 py-2 text-sm outline-none focus:border-nuit disabled:bg-gris-light/50"
              />
            </div>
            <p className="mb-4 text-xs text-gris">
              <code>{"{nom}"}</code> et <code>{"{ville}"}</code> sont remplacés pour chaque commerce.
            </p>

            <div className="mb-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handlePreview}
                disabled={!canAct}
                className="flex items-center gap-1.5 rounded-sm border border-gris-light px-3 py-2 text-xs font-semibold text-nuit hover:bg-gris-light disabled:opacity-50"
              >
                <RefreshCw size={14} className={busy === "preview" ? "animate-spin" : ""} />
                {previewHtml ? "Actualiser l'aperçu" : `Voir l'aperçu (${first?.businessName})`}
              </button>
              <button
                type="button"
                onClick={handleTest}
                disabled={!canAct}
                className="flex items-center gap-1.5 rounded-sm border border-gris-light px-3 py-2 text-xs font-semibold text-nuit hover:bg-gris-light disabled:opacity-50"
              >
                <Mail size={14} />
                {busy === "test" ? "Envoi..." : "M'envoyer un test"}
              </button>
            </div>

            {previewHtml && (
              <div className="mb-5 overflow-hidden rounded-sm border border-gris-light">
                <iframe title="Aperçu du mail" srcDoc={previewHtml} sandbox="" className="h-[900px] w-full bg-gris-light" />
              </div>
            )}

            <div className="mb-4 rounded-sm border border-gris-light p-3">
              <label className="flex flex-wrap items-center gap-2 text-sm text-nuit">
                Envoyer au maximum
                <input
                  type="number"
                  min={1}
                  value={limit}
                  disabled={running}
                  onChange={(e) => setLimit(e.target.value)}
                  className="w-20 rounded-sm border border-gris-light px-2 py-1 text-sm outline-none focus:border-nuit"
                />
                commerces à la fois
                <span className="text-xs text-gris">(laissez vide pour tous)</span>
              </label>
              <p className="mt-1 text-xs text-gris">
                Conseil : par lots de 20 à 50 par jour. Un nouveau domaine qui envoie beaucoup de mails d'un coup risque de
                finir en spam, et l'offre gratuite du service d'envoi est limitée par jour.
              </p>
            </div>
          </>
        )}

        {/* Progression */}
        {(running || finished) && (
          <div className="mb-4 rounded-sm border border-gris-light p-3">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-semibold text-nuit">
                {running ? "Envoi en cours... laissez cette page ouverte" : "Terminé"}
              </span>
              <span className="text-gris">
                {progress.done}/{progress.total}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-gris-light">
              <div className="h-full bg-golfe-green transition-all" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-xs text-gris">
              ✅ {progress.ok} envoyé{progress.ok > 1 ? "s" : ""}
              {progress.skipped > 0 && <> · ⏭️ {progress.skipped} ignoré{progress.skipped > 1 ? "s" : ""} (déjà contacté)</>}
              {progress.failed > 0 && <> · ⚠️ {progress.failed} en erreur</>}
            </p>
            {log.some((l) => l.status !== "ok") && (
              <ul className="mt-2 max-h-32 space-y-0.5 overflow-y-auto text-xs">
                {log
                  .filter((l) => l.status !== "ok")
                  .map((l, i) => (
                    <li key={i} className={l.status === "error" ? "text-red-500" : "text-gris"}>
                      {l.name} — {l.message}
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-gris-light pt-4">
          {running ? (
            <button
              type="button"
              onClick={() => {
                stopRef.current = true;
              }}
              className="flex items-center gap-1.5 rounded-sm bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
            >
              <Square size={14} />
              Arrêter l'envoi
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose} className="rounded-sm px-4 py-2 text-sm text-gris hover:bg-gris-light">
                {finished ? "Fermer" : "Annuler"}
              </button>
              {plan.eligible.length > 0 && (
                <button
                  type="button"
                  onClick={handleSendAll}
                  disabled={!canAct || batchSize === 0}
                  className="flex items-center gap-1.5 rounded-sm bg-nuit px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <Send size={14} />
                  Envoyer à {batchSize} commerce{batchSize > 1 ? "s" : ""}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
