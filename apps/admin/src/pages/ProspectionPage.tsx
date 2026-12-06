import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  ExternalLink,
  Mail,
  Pencil,
  Trash2,
  Download,
  Plus,
  CheckCircle2,
  Eye,
  MousePointerClick,
  RefreshCw,
  X,
  ShoppingBag,
  HelpCircle,
  Upload,
  MessageCircle,
  Image as ImageIcon,
  Reply,
  Send,
} from "lucide-react";
import { ProCategory } from "@golfeexpress/types";
import type { Prospect } from "@golfeexpress/types";
import {
  fetchProspects,
  createProspect,
  updateProspect,
  deleteProspect,
  seedProspects,
  annotateProspects,
  fetchLogosForProspects,
  setProspectConverted,
  setProspectResponded,
  setProspectFacebookContacted,
  importProspectsRows,
  type CreateProspectInput,
} from "@/services/prospectsApi";
import { downloadCsv } from "@/services/csvExport";
import { parseCsv, mapCsvRowsToProspects } from "@/services/csvImport";
import { ProspectEmailModal } from "@/components/ProspectEmailModal";
import { BulkProspectEmailModal } from "@/components/BulkProspectEmailModal";
import { ProspectFacebookQueueModal } from "@/components/ProspectFacebookQueueModal";
import { planBulkEmail, planFacebookQueue } from "@/services/prospectCampaign";

const CATEGORY_LABELS: Record<ProCategory, string> = {
  [ProCategory.RESTAURANT]: "Restaurant",
  [ProCategory.BOULANGERIE]: "Boulangerie",
  [ProCategory.BOUCHERIE]: "Boucherie",
  [ProCategory.EPICERIE]: "Épicerie",
  [ProCategory.PHARMACIE]: "Pharmacie",
  [ProCategory.FLEURISTE]: "Fleuriste",
  [ProCategory.LIBRAIRIE]: "Librairie",
  [ProCategory.PARFUMERIE]: "Parfumerie",
  [ProCategory.AUTRE]: "Autre",
};

type StatusFilter = "all" | "not_sent" | "facebook" | "sent" | "opened" | "clicked" | "responded" | "converted";
type SortBy = "city" | "name";

function formatDateShort(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Page Admin > Prospection (ajout du 26/09/2026, demande de Krys) --
 * démarchage des restaurants/commerces du Golfe de Saint-Tropez pas encore
 * Pro sur la plateforme. Liste de départ constituée par recherche web (voir
 * lib/prospectSeedData.ts côté API), complétable/corrigeable à la main
 * ensuite. Export CSV, filtres ville/catégorie/statut, tri, lien fiche
 * Google, et envoi de mail de prospection configurable/testable par ligne
 * (voir ProspectEmailModal).
 */
export function ProspectionPage() {
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [annotating, setAnnotating] = useState(false);
  const [fetchingLogos, setFetchingLogos] = useState(false);
  const [importing, setImporting] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [takeawayFilter, setTakeawayFilter] = useState<"all" | "yes" | "unknown">("all");
  const [sortBy, setSortBy] = useState<SortBy>("city");

  const [emailModalProspect, setEmailModalProspect] = useState<Prospect | null>(null);
  const [formModalProspect, setFormModalProspect] = useState<Prospect | "new" | null>(null);
  const [bulkEmailOpen, setBulkEmailOpen] = useState(false);
  const [facebookQueueOpen, setFacebookQueueOpen] = useState(false);

  function load() {
    setLoading(true);
    setError(null);
    fetchProspects()
      .then(setProspects)
      .catch((err) => setError(err instanceof Error ? err.message : "Impossible de charger la liste."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const cities = useMemo(
    () => Array.from(new Set(prospects.map((p) => p.city))).sort((a, b) => a.localeCompare(b, "fr")),
    [prospects]
  );

  function statusOf(p: Prospect): StatusFilter {
    if (p.convertedAt) return "converted";
    if (p.respondedAt) return "responded";
    if (p.prospectingEmailClickedAt) return "clicked";
    if (p.prospectingEmailOpenedAt) return "opened";
    if (p.prospectingEmailSentAt) return "sent";
    if (p.facebookContactedAt) return "facebook";
    return "not_sent";
  }

  const filtered = useMemo(() => {
    let list = prospects;
    if (cityFilter !== "all") list = list.filter((p) => p.city === cityFilter);
    if (categoryFilter !== "all") list = list.filter((p) => p.category === categoryFilter);
    if (statusFilter !== "all") list = list.filter((p) => statusOf(p) === statusFilter);
    if (takeawayFilter === "yes") list = list.filter((p) => p.offersTakeaway === true);
    if (takeawayFilter === "unknown") list = list.filter((p) => p.offersTakeaway === null);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.businessName.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q) ||
          (p.email ?? "").toLowerCase().includes(q)
      );
    }
    const sorted = [...list];
    if (sortBy === "name") {
      sorted.sort((a, b) => a.businessName.localeCompare(b.businessName, "fr"));
    } else {
      sorted.sort((a, b) => a.city.localeCompare(b.city, "fr") || a.businessName.localeCompare(b.businessName, "fr"));
    }
    return sorted;
  }, [prospects, cityFilter, categoryFilter, statusFilter, takeawayFilter, search, sortBy]);

  const stats = useMemo(() => {
    const total = prospects.length;
    const sent = prospects.filter((p) => p.prospectingEmailSentAt).length;
    const opened = prospects.filter((p) => p.prospectingEmailOpenedAt).length;
    const clicked = prospects.filter((p) => p.prospectingEmailClickedAt).length;
    const converted = prospects.filter((p) => p.convertedAt).length;
    const responded = prospects.filter((p) => p.respondedAt).length;
    const facebook = prospects.filter((p) => p.facebookContactedAt).length;
    return { total, sent, opened, clicked, responded, facebook, converted };
  }, [prospects]);

  // Compteurs de la campagne : mêmes règles que les fenêtres d'envoi groupé.
  const bulkPlan = useMemo(() => planBulkEmail(filtered, prospects), [filtered, prospects]);
  const facebookQueueCount = useMemo(() => planFacebookQueue(filtered, false).length, [filtered]);

  function handleExportCsv() {
    downloadCsv(
      "prospection-golfe-saint-tropez.csv",
      ["Nom", "Ville", "Catégorie", "Email", "Téléphone", "Site web", "Fiche Google", "Page Facebook", "Envoyé le", "Ouvert le", "Cliqué le", "Facebook contacté le", "A répondu le", "Inscrit le"],
      filtered.map((p) => [
        p.businessName,
        p.city,
        CATEGORY_LABELS[p.category] ?? p.category,
        p.email ?? "",
        p.phone ?? "",
        p.websiteUrl ?? "",
        p.googleMapsUrl ?? "",
        p.facebookUrl ?? "",
        formatDateShort(p.prospectingEmailSentAt),
        formatDateShort(p.prospectingEmailOpenedAt),
        formatDateShort(p.prospectingEmailClickedAt),
        formatDateShort(p.facebookContactedAt),
        formatDateShort(p.respondedAt),
        formatDateShort(p.convertedAt),
      ])
    );
  }

  async function handleSeed() {
    setSeeding(true);
    setError(null);
    setSeedMessage(null);
    try {
      const result = await seedProspects();
      load();
      setSeedMessage(
        result.imported > 0
          ? `${result.imported} nouveau${result.imported > 1 ? "x" : ""} prospect${result.imported > 1 ? "s" : ""} importé${result.imported > 1 ? "s" : ""} (${result.skipped} déjà présent${result.skipped > 1 ? "s" : ""}).`
          : "Aucun nouveau prospect à importer -- la liste de départ est déjà entièrement chargée."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'import.");
    } finally {
      setSeeding(false);
    }
  }

  async function handleAnnotate() {
    setAnnotating(true);
    setError(null);
    setSeedMessage(null);
    try {
      const result = await annotateProspects();
      load();
      const parts: string[] = [];
      if (result.updated > 0) parts.push(`${result.updated} mis à jour`);
      if (result.deleted > 0) parts.push(`${result.deleted} retiré${result.deleted > 1 ? "s" : ""} (pas de vente à emporter)`);
      setSeedMessage(
        parts.length > 0 ? parts.join(", ") + "." : "Rien à mettre à jour -- déjà vérifié."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de la vérification.");
    } finally {
      setAnnotating(false);
    }
  }

  async function handleFetchLogos() {
    setFetchingLogos(true);
    setError(null);
    setSeedMessage(null);
    try {
      const result = await fetchLogosForProspects();
      load();
      setSeedMessage(
        result.checked === 0
          ? "Aucun prospect à traiter -- soit ils ont déjà un logo, soit aucun n'a de site web renseigné."
          : `${result.found} logo${result.found > 1 ? "s" : ""} trouvé${result.found > 1 ? "s" : ""} et enregistré${result.found > 1 ? "s" : ""} sur ${result.checked} site${result.checked > 1 ? "s" : ""} vérifié${result.checked > 1 ? "s" : ""} (${result.notFound} sans résultat, badge générique conservé).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de la recherche de logos.");
    } finally {
      setFetchingLogos(false);
    }
  }

  async function handleCsvFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // permet de resélectionner le même fichier après correction
    if (!file) return;
    setImporting(true);
    setError(null);
    setSeedMessage(null);
    try {
      const text = await file.text();
      const rows = mapCsvRowsToProspects(parseCsv(text));
      if (rows.length === 0) {
        setError(
          "Aucune ligne exploitable dans ce fichier -- vérifie que la première ligne contient bien les en-têtes (Nom, Ville, Catégorie, Email, Téléphone, Site web, Fiche Google, Notes)."
        );
        return;
      }
      const result = await importProspectsRows(rows);
      load();
      const parts: string[] = [`${result.imported} importé${result.imported > 1 ? "s" : ""}`];
      if (result.skipped > 0) parts.push(`${result.skipped} déjà présent${result.skipped > 1 ? "s" : ""} (ignoré${result.skipped > 1 ? "s" : ""})`);
      if (result.errors.length > 0) parts.push(`${result.errors.length} ligne${result.errors.length > 1 ? "s" : ""} ignorée${result.errors.length > 1 ? "s" : ""} (erreur : ${result.errors[0].message})`);
      setSeedMessage(parts.join(", ") + ".");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de la lecture du fichier CSV.");
    } finally {
      setImporting(false);
    }
  }

  /**
   * Rattrapage manuel : commerce déjà partenaire dont convertedAt ne s'est
   * jamais rempli tout seul (email différent de celui du compte Pro, ou
   * inscrit avant l'ajout de la Prospection -- cas de Times food, qui a
   * fait remonter le problème le 30/09/2026). Marquer converti retire
   * aussitôt le prospect de l'annuaire public /decouvrir/[ville] -- il y a
   * déjà sa vraie fiche via /livraison/[ville] et /commercants.
   */
  async function handleToggleConverted(p: Prospect) {
    const next = !p.convertedAt;
    try {
      const updated = await setProspectConverted(p.id, next);
      setProspects((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de la mise à jour.");
    }
  }

  /** Le commerce a répondu : exclu de tout envoi groupé (mail et Facebook). */
  async function handleToggleResponded(p: Prospect) {
    try {
      const updated = await setProspectResponded(p.id, !p.respondedAt);
      setProspects((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de la mise à jour.");
    }
  }

  /** Message Facebook envoyé à la main : coché pour ne jamais le refaire. */
  async function handleToggleFacebook(p: Prospect) {
    try {
      const updated = await setProspectFacebookContacted(p.id, !p.facebookContactedAt);
      setProspects((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de la mise à jour.");
    }
  }

  async function handleDelete(p: Prospect) {
    if (!window.confirm(`Supprimer ${p.businessName} de la liste de prospection ?`)) return;
    try {
      await deleteProspect(p.id);
      setProspects((prev) => prev.filter((x) => x.id !== p.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de la suppression.");
    }
  }

  return (
    <div className="flex-1 p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-heading text-2xl font-extrabold text-nuit">Prospection</h1>
          <p className="text-sm text-gris">
            Restaurants et commerces du Golfe de Saint-Tropez pas encore inscrits sur Do You Geckoo
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleSeed}
            disabled={seeding}
            title="Réimporte la liste de départ (recherche web) -- sans jamais créer de doublon, n'ajoute que les nouveaux établissements"
            className="flex items-center gap-1.5 rounded-sm border border-gris-light bg-white px-3 py-2 text-sm font-semibold text-nuit hover:bg-gris-light disabled:opacity-50"
          >
            <RefreshCw size={16} className={seeding ? "animate-spin" : ""} />
            {seeding ? "Import..." : "Importer la liste de départ"}
          </button>
          <button
            onClick={handleAnnotate}
            disabled={annotating}
            title="Vérifie vente à emporter et présence Uber Eats (recherche web classique -- jamais via Uber Eats/Deliveroo/Just Eat directement), et retire les commerces qui ne font pas de vente à emporter"
            className="flex items-center gap-1.5 rounded-sm border border-gris-light bg-white px-3 py-2 text-sm font-semibold text-nuit hover:bg-gris-light disabled:opacity-50"
          >
            <ShoppingBag size={16} className={annotating ? "animate-pulse" : ""} />
            {annotating ? "Vérification..." : "Vérifier vente à emporter / Uber Eats"}
          </button>
          <button
            onClick={handleFetchLogos}
            disabled={fetchingLogos}
            title="Cherche une icône sur le site web de chaque prospect sans logo (qui apparaîtrait sur /decouvrir) et l'enregistre -- jamais Facebook ni Google Maps (peu fiable en scraping), et le badge générique reste affiché si rien n'est trouvé"
            className="flex items-center gap-1.5 rounded-sm border border-gris-light bg-white px-3 py-2 text-sm font-semibold text-nuit hover:bg-gris-light disabled:opacity-50"
          >
            <ImageIcon size={16} className={fetchingLogos ? "animate-pulse" : ""} />
            {fetchingLogos ? "Recherche..." : "Rechercher les logos"}
          </button>
          <button
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 rounded-sm border border-gris-light bg-white px-3 py-2 text-sm font-semibold text-nuit hover:bg-gris-light disabled:opacity-50"
          >
            <Download size={16} />
            Exporter CSV
          </button>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvFileSelected}
            className="hidden"
          />
          <button
            onClick={() => csvInputRef.current?.click()}
            disabled={importing}
            title="Colonnes reconnues : Nom, Ville, Catégorie, Email, Téléphone, Site web, Fiche Google, Notes"
            className="flex items-center gap-1.5 rounded-sm border border-gris-light bg-white px-3 py-2 text-sm font-semibold text-nuit hover:bg-gris-light disabled:opacity-50"
          >
            <Upload size={16} className={importing ? "animate-pulse" : ""} />
            {importing ? "Import..." : "Importer un CSV"}
          </button>
          <button
            onClick={() => setFormModalProspect("new")}
            className="flex items-center gap-1.5 rounded-sm bg-golfe-green px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            <Plus size={16} />
            Ajouter un prospect
          </button>
        </div>
      </div>

      {error && <div className="mb-4 rounded-sm bg-red-50 p-4 text-sm text-red-500">{error}</div>}
      {seedMessage && (
        <div className="mb-4 flex items-center justify-between rounded-sm bg-blue-50 p-4 text-sm text-blue-700">
          <span>{seedMessage}</span>
          <button onClick={() => setSeedMessage(null)} className="text-blue-700 hover:opacity-70">
            <X size={14} />
          </button>
        </div>
      )}

      {/* STATS */}
      <div className="mb-4 grid grid-cols-4 gap-4 lg:grid-cols-7">
        <StatBox label="Total" value={stats.total} />
        <StatBox label="Mails envoyés" value={stats.sent} icon={<Mail size={14} />} />
        <StatBox label="Ouverts" value={stats.opened} icon={<Eye size={14} />} />
        <StatBox label="Cliqués" value={stats.clicked} icon={<MousePointerClick size={14} />} />
        <StatBox label="Facebook" value={stats.facebook} icon={<MessageCircle size={14} />} />
        <StatBox label="Ont répondu" value={stats.responded} icon={<Reply size={14} />} />
        <StatBox label="Inscrits" value={stats.converted} icon={<CheckCircle2 size={14} />} accent="#2ECC71" />
      </div>

      {/* CAMPAGNE : envoi groupé (04/12/2026) */}
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-sm bg-white p-4 shadow-sm">
        <div className="mr-auto min-w-[260px]">
          <p className="font-semibold text-nuit">Contacter tous les prospects d'un coup</p>
          <p className="text-xs text-gris">
            Ne touche que les commerces jamais contactés, pas inscrits et qui n'ont pas répondu. Les filtres ci-dessous
            s'appliquent (ex. une seule ville).
          </p>
        </div>
        <button
          onClick={() => setBulkEmailOpen(true)}
          disabled={loading || bulkPlan.eligible.length === 0}
          title={bulkPlan.eligible.length === 0 ? "Personne à contacter par mail dans la liste actuelle" : undefined}
          className="flex items-center gap-1.5 rounded-sm bg-nuit px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          <Send size={16} />
          Envoyer le mail à tous ({bulkPlan.eligible.length})
        </button>
        <button
          onClick={() => setFacebookQueueOpen(true)}
          disabled={loading}
          title="Facebook interdit l'envoi automatique : file de messages à envoyer à la main, en 3 clics par commerce"
          className="flex items-center gap-1.5 rounded-sm bg-[#1877F2] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          <MessageCircle size={16} />
          Messages Facebook ({facebookQueueCount})
        </button>
      </div>

      {/* FILTRES */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-sm bg-white p-3 shadow-sm">
        <div className="flex items-center gap-2 rounded-sm border border-gris-light px-3 py-1.5">
          <Search size={14} className="text-gris" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un nom, une ville, un email..."
            className="w-64 text-sm outline-none"
          />
        </div>
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="rounded-sm border border-gris-light px-2 py-1.5 text-sm"
        >
          <option value="all">Toutes les villes</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-sm border border-gris-light px-2 py-1.5 text-sm"
        >
          <option value="all">Toutes les catégories</option>
          {Object.values(ProCategory).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-sm border border-gris-light px-2 py-1.5 text-sm"
        >
          <option value="all">Tous les statuts</option>
          <option value="not_sent">Pas encore contacté</option>
          <option value="facebook">Contacté sur Facebook</option>
          <option value="sent">Mail envoyé</option>
          <option value="opened">Mail ouvert</option>
          <option value="clicked">A cliqué</option>
          <option value="responded">A répondu</option>
          <option value="converted">Inscrit ✅</option>
        </select>
        <select
          value={takeawayFilter}
          onChange={(e) => setTakeawayFilter(e.target.value as "all" | "yes" | "unknown")}
          className="rounded-sm border border-gris-light px-2 py-1.5 text-sm"
        >
          <option value="all">Vente à emporter : tous</option>
          <option value="yes">🥡 Vente à emporter confirmée</option>
          <option value="unknown">À vérifier</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortBy)}
          className="rounded-sm border border-gris-light px-2 py-1.5 text-sm"
        >
          <option value="city">Trier par ville</option>
          <option value="name">Trier par ordre alphabétique</option>
        </select>
        <span className="ml-auto text-xs text-gris">{filtered.length} résultat(s)</span>
      </div>

      {/* TABLE / ÉTAT VIDE */}
      {loading ? (
        <div className="rounded-sm bg-white p-10 text-center text-sm text-gris shadow-sm">Chargement...</div>
      ) : prospects.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-sm bg-white p-12 text-center shadow-sm">
          <span className="text-4xl">🔍</span>
          <div>
            <p className="font-semibold text-nuit">Aucun prospect pour l'instant</p>
            <p className="mt-1 text-sm text-gris">
              Chargez la liste de départ (recherche web sur les 10 communes du Golfe de Saint-Tropez) pour commencer
              à démarcher des restaurants et commerces.
            </p>
          </div>
          <button
            onClick={handleSeed}
            disabled={seeding}
            className="flex items-center gap-1.5 rounded-sm bg-nuit px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            <RefreshCw size={14} className={seeding ? "animate-spin" : ""} />
            {seeding ? "Import..." : "Charger la liste de départ"}
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-sm bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gris-light text-left text-[11px] font-semibold uppercase tracking-wide text-gris">
                <th className="px-4 py-3">Commerce</th>
                <th className="px-4 py-3">Ville</th>
                <th className="px-4 py-3">Catégorie</th>
                <th className="px-4 py-3" title="Vente à emporter / présence Uber Eats -- voir bouton 'Vérifier vente à emporter / Uber Eats'">
                  Livraison
                </th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const status = statusOf(p);
                return (
                  <tr key={p.id} className="border-b border-gris-light/60 hover:bg-gris-light/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-nuit">{p.businessName}</p>
                        {p.googleMapsUrl && (
                          <a
                            href={p.googleMapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Voir la fiche Google"
                            className="text-gris hover:text-nuit"
                          >
                            <ExternalLink size={13} />
                          </a>
                        )}
                        {p.facebookUrl && (
                          <a
                            href={p.facebookUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Voir la page Facebook"
                            className="text-[#1877F2] hover:opacity-70"
                          >
                            <ExternalLink size={13} />
                          </a>
                        )}
                      </div>
                      {p.websiteUrl && (
                        <a
                          href={p.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-gris hover:underline"
                        >
                          {p.websiteUrl.replace(/^https?:\/\//, "")}
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gris">{p.city}</td>
                    <td className="px-4 py-3 text-gris">{CATEGORY_LABELS[p.category] ?? p.category}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {p.offersTakeaway === true && (
                          <span
                            title="Vente à emporter confirmée"
                            className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700"
                          >
                            <ShoppingBag size={11} /> Emporter
                          </span>
                        )}
                        {p.offersTakeaway === null && (
                          <span
                            title="Vente à emporter pas encore vérifiée"
                            className="inline-flex items-center gap-1 rounded-full bg-gris-light/60 px-2 py-0.5 text-[11px] font-semibold text-gris"
                          >
                            <HelpCircle size={11} /> À vérifier
                          </span>
                        )}
                        {p.advertisesUberEats === true && (
                          <span
                            title="Affiche Uber Eats sur ses propres canaux"
                            className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                            style={{ backgroundColor: "#06C167" }}
                          >
                            Uber Eats
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {p.email ? (
                        <span className="text-nuit">{p.email}</span>
                      ) : p.facebookUrl ? (
                        <a
                          href={p.facebookUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Pas d'email connu -- contacter via Messenger, en étant connecté sur la page Facebook Do You Geckoo"
                          className="inline-flex items-center gap-1 text-[#1877F2] hover:underline"
                        >
                          <MessageCircle size={13} /> {p.facebookContactedAt ? "Page Facebook" : "Contacter sur Facebook"}
                        </a>
                      ) : (
                        <span className="text-orange-600">Email manquant</span>
                      )}
                      {p.phone && <p className="text-xs text-gris">{p.phone}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={status}
                        sentAt={p.prospectingEmailSentAt}
                        facebookAt={p.facebookContactedAt}
                        respondedAt={p.respondedAt}
                      />
                      {p.facebookContactedAt && status !== "facebook" && status !== "converted" && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#1877F2]">
                          <MessageCircle size={11} /> Facebook le {formatDateShort(p.facebookContactedAt)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => handleToggleConverted(p)}
                          title={
                            p.convertedAt
                              ? "Déjà partenaire -- cliquer pour annuler ce marquage"
                              : "Commerce déjà partenaire (converti manuellement, ex: inscrit avant la Prospection ou avec un autre email) -- le retire aussitôt de l'annuaire public"
                          }
                          className={
                            p.convertedAt
                              ? "flex h-8 w-8 items-center justify-center rounded-sm border border-green-200 bg-green-50 text-green-700 hover:bg-green-100"
                              : "flex h-8 w-8 items-center justify-center rounded-sm border border-gris-light text-nuit hover:bg-gris-light"
                          }
                        >
                          <CheckCircle2 size={14} />
                        </button>
                        <button
                          onClick={() => handleToggleResponded(p)}
                          title={
                            p.respondedAt
                              ? "A répondu -- cliquer pour annuler ce marquage"
                              : "Marquer comme « a répondu » : il ne sera plus jamais contacté (mail ou Facebook)"
                          }
                          className={
                            p.respondedAt
                              ? "flex h-8 w-8 items-center justify-center rounded-sm border border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100"
                              : "flex h-8 w-8 items-center justify-center rounded-sm border border-gris-light text-nuit hover:bg-gris-light"
                          }
                        >
                          <Reply size={14} />
                        </button>
                        {p.facebookUrl && (
                          <button
                            onClick={() => handleToggleFacebook(p)}
                            title={
                              p.facebookContactedAt
                                ? "Message Facebook déjà envoyé -- cliquer pour annuler ce marquage"
                                : "Marquer comme « contacté sur Facebook »"
                            }
                            className={
                              p.facebookContactedAt
                                ? "flex h-8 w-8 items-center justify-center rounded-sm border border-blue-200 bg-blue-50 text-[#1877F2] hover:bg-blue-100"
                                : "flex h-8 w-8 items-center justify-center rounded-sm border border-gris-light text-[#1877F2] hover:bg-gris-light"
                            }
                          >
                            <MessageCircle size={14} />
                          </button>
                        )}
                        <button
                          onClick={() => setEmailModalProspect(p)}
                          title="Envoyer un mail de prospection"
                          className="flex h-8 w-8 items-center justify-center rounded-sm border border-gris-light text-nuit hover:bg-gris-light"
                        >
                          <Mail size={14} />
                        </button>
                        <button
                          onClick={() => setFormModalProspect(p)}
                          title="Modifier"
                          className="flex h-8 w-8 items-center justify-center rounded-sm border border-gris-light text-nuit hover:bg-gris-light"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(p)}
                          title="Supprimer"
                          className="flex h-8 w-8 items-center justify-center rounded-sm border border-gris-light text-red-500 hover:bg-red-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {emailModalProspect && (
        <ProspectEmailModal
          prospect={emailModalProspect}
          onClose={() => setEmailModalProspect(null)}
          onSent={(sentAt) => {
            setProspects((prev) =>
              prev.map((p) =>
                p.id === emailModalProspect.id
                  ? { ...p, prospectingEmailSentAt: sentAt, prospectingEmailOpenedAt: null, prospectingEmailClickedAt: null }
                  : p
              )
            );
          }}
        />
      )}

      {bulkEmailOpen && (
        <BulkProspectEmailModal
          visible={filtered}
          all={prospects}
          onClose={() => setBulkEmailOpen(false)}
          onSent={(id, sentAt) =>
            setProspects((prev) =>
              prev.map((p) =>
                p.id === id
                  ? { ...p, prospectingEmailSentAt: sentAt, prospectingEmailOpenedAt: null, prospectingEmailClickedAt: null }
                  : p
              )
            )
          }
        />
      )}

      {facebookQueueOpen && (
        <ProspectFacebookQueueModal
          visible={filtered}
          onClose={() => setFacebookQueueOpen(false)}
          onUpdated={(updated) => setProspects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))}
        />
      )}

      {formModalProspect && (
        <ProspectFormModal
          prospect={formModalProspect === "new" ? null : formModalProspect}
          onClose={() => setFormModalProspect(null)}
          onSaved={(saved) => {
            setProspects((prev) =>
              formModalProspect === "new" ? [...prev, saved] : prev.map((p) => (p.id === saved.id ? saved : p))
            );
            setFormModalProspect(null);
          }}
        />
      )}
    </div>
  );
}

function StatBox({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: number;
  icon?: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="rounded-sm bg-white p-4 shadow-sm">
      <div className="flex items-center gap-1.5 text-xs text-gris">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-2xl font-extrabold" style={{ color: accent ?? "#1A1A2E" }}>
        {value}
      </p>
    </div>
  );
}

function StatusBadge({
  status,
  sentAt,
  facebookAt,
  respondedAt,
}: {
  status: StatusFilter;
  sentAt: string | null;
  facebookAt: string | null;
  respondedAt: string | null;
}) {
  if (status === "responded") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700">
        <Reply size={12} /> A répondu{respondedAt ? ` le ${formatDateShort(respondedAt)}` : ""}
      </span>
    );
  }
  if (status === "facebook") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1877F2]">
        <MessageCircle size={12} /> Facebook le {formatDateShort(facebookAt)}
      </span>
    );
  }
  if (status === "converted") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">
        <CheckCircle2 size={12} /> Inscrit
      </span>
    );
  }
  if (status === "clicked") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
        <MousePointerClick size={12} /> A cliqué
      </span>
    );
  }
  if (status === "opened") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-1 text-[11px] font-semibold text-purple-700">
        <Eye size={12} /> Ouvert
      </span>
    );
  }
  if (status === "sent") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-gris-light px-2.5 py-1 text-[11px] font-semibold text-nuit">
        <Mail size={12} /> Envoyé le {formatDateShort(sentAt)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-gris-light/60 px-2.5 py-1 text-[11px] font-semibold text-gris">
      Pas contacté
    </span>
  );
}

/** Modale d'ajout/édition manuelle -- Krys s'en sert pour compléter un email manquant ou ajouter un contact qu'elle connaît déjà. */
function ProspectFormModal({
  prospect,
  onClose,
  onSaved,
}: {
  prospect: Prospect | null;
  onClose: () => void;
  onSaved: (p: Prospect) => void;
}) {
  const [form, setForm] = useState<CreateProspectInput>({
    businessName: prospect?.businessName ?? "",
    city: prospect?.city ?? "",
    category: prospect?.category ?? ProCategory.RESTAURANT,
    email: prospect?.email ?? "",
    phone: prospect?.phone ?? "",
    websiteUrl: prospect?.websiteUrl ?? "",
    googleMapsUrl: prospect?.googleMapsUrl ?? "",
    facebookUrl: prospect?.facebookUrl ?? "",
    logoUrl: prospect?.logoUrl ?? "",
    notes: prospect?.notes ?? "",
    showOnDirectory: prospect?.showOnDirectory ?? true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof CreateProspectInput>(key: K, value: CreateProspectInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    if (!form.businessName.trim() || !form.city.trim()) {
      setError("Le nom et la ville sont requis.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = prospect ? await updateProspect(prospect.id, form) : await createProspect(form);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-start justify-between">
          <h2 className="font-heading text-lg font-bold text-nuit">
            {prospect ? `Modifier ${prospect.businessName}` : "Ajouter un prospect"}
          </h2>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-gris-light">
            <X size={18} />
          </button>
        </div>

        {error && <div className="mb-4 rounded-sm bg-red-50 p-3 text-sm text-red-500">{error}</div>}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Nom du commerce" value={form.businessName} onChange={(v) => set("businessName", v)} full />
          <Field label="Ville" value={form.city} onChange={(v) => set("city", v)} />
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-gris">
              Catégorie
            </label>
            <select
              value={form.category}
              onChange={(e) => set("category", e.target.value)}
              className="w-full rounded-sm border border-gris-light px-3 py-2 text-sm outline-none focus:border-nuit"
            >
              {Object.values(ProCategory).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
          <Field label="Email" value={form.email ?? ""} onChange={(v) => set("email", v)} full />
          <Field label="Téléphone" value={form.phone ?? ""} onChange={(v) => set("phone", v)} />
          <Field label="Site web" value={form.websiteUrl ?? ""} onChange={(v) => set("websiteUrl", v)} />
          <Field label="Lien fiche Google" value={form.googleMapsUrl ?? ""} onChange={(v) => set("googleMapsUrl", v)} full />
          <Field
            label="Page Facebook (pour Messenger si pas d'email)"
            value={form.facebookUrl ?? ""}
            onChange={(v) => set("facebookUrl", v)}
            full
          />
          <Field
            label="Logo (URL image, pour l'annuaire /decouvrir)"
            value={form.logoUrl ?? ""}
            onChange={(v) => set("logoUrl", v)}
            full
          />
          <Field label="Notes" value={form.notes ?? ""} onChange={(v) => set("notes", v)} full />
          <label className="col-span-2 flex items-center gap-2 text-sm text-nuit">
            <input
              type="checkbox"
              checked={form.showOnDirectory ?? true}
              onChange={(e) => set("showOnDirectory", e.target.checked)}
              className="h-4 w-4 rounded-sm border-gris-light"
            />
            Afficher sur l'annuaire public (/decouvrir) si à emporter ou déjà en livraison
          </label>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-gris-light pt-4">
          <button type="button" onClick={onClose} className="rounded-sm px-4 py-2 text-sm text-gris hover:bg-gris-light">
            Annuler
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-sm bg-nuit px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Enregistrement..." : "Enregistrer"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  full,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  full?: boolean;
}) {
  return (
    <div className={full ? "col-span-2" : ""}>
      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-gris">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-sm border border-gris-light px-3 py-2 text-sm outline-none focus:border-nuit"
      />
    </div>
  );
}
