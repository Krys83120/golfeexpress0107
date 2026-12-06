import {
  UserRole,
  UserStatus,
  ProCategory,
  ProStatus,
  SubscriptionType,
  VehicleType,
  RiderStatus,
  RiderVerificationStatus,
  Allergen,
  OrderStatus,
  PaymentStatus,
  EarningType,
  EarningStatus,
  WithdrawalStatus,
  NotificationType,
  ManualClosureReason,
  OrderReportCategory,
  OrderReportStatus,
  AppSource,
  ParcelOrderStatus,
  ParcelSize,
  OrderIntegrationMode,
} from "./enums";

/**
 * Convention : ces types représentent la forme des données telles que
 * reçues par le front (API JSON) — Decimal -> number, DateTime -> string (ISO).
 * Le schéma source de vérité reste prisma/schema.prisma.
 */

export interface User {
  id: string;
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  avatar?: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
  /** Admin > Utilisateurs uniquement : IP vue à l'inscription (null avant le 17/10/2026). */
  signupIp?: string | null;
  /** Admin > Utilisateurs uniquement : adresse postale principale connue (livreur, adresse enregistrée ou commerce). */
  postalAddress?: string | null;
  /** Non-null uniquement si role === PRO_EMPLOYEE — voir ProEmployee. */
  employeeOfPro?: ProEmployee | null;
}

export interface Client {
  id: string;
  userId: string;
  fidelityPoints: number;
  referralCode: string;
  user?: User;
}

export interface Pro {
  id: string;
  userId: string;
  businessName: string;
  siret: string;
  siretVerified: boolean;
  siretVerifiedAt?: string | null;
  legalName?: string | null;
  legalForm?: string | null;
  vatNumber?: string | null;
  managerFirstName?: string | null;
  managerLastName?: string | null;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  rejectionReason?: string | null;
  kbisUrl?: string | null;
  kbisUploadedAt?: string | null;
  description?: string | null;
  category: ProCategory;
  logo?: string | null;
  coverImage?: string | null;
  phone: string;
  emailContact: string;
  status: ProStatus;
  commissionRate: number;
  subscriptionType: SubscriptionType;
  subscriptionExpiry?: string | null;
  /** Date du dernier email d'incitation Premium envoyé par un Admin (25/09/2026). Voir prisma/schema.prisma. */
  lastPremiumUpsellEmailAt?: string | null;
  /** Date de la dernière relance "dossier incomplet" envoyée par un Admin (26/09/2026). Voir prisma/schema.prisma. */
  lastDossierReminderAt?: string | null;
  rating?: number | null;
  ratingCount: number;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  tiktokUrl?: string | null;
  websiteUrl?: string | null;
  googlePlaceId?: string | null;
  googleRating?: number | null;
  googleRatingCount?: number | null;
  googleRatingSyncedAt?: string | null;
  /** Temps de préparation habituel (min), affiché sur la fiche commerçant. Voir prisma/schema.prisma. */
  defaultPrepTimeMinutes?: number | null;
  /** MANUAL = comportement actuel (partout). TABLET/API/POS réservés, non implémentés -- voir prisma/schema.prisma. */
  orderIntegrationMode: OrderIntegrationMode;
  posProvider?: string | null;
  posIntegrationNotes?: string | null;
  pickupAddressId?: string | null;
  stripeAccountId?: string | null;
  stripeChargesEnabled: boolean;
  stripePayoutsEnabled: boolean;
  stripeOnboardingComplete: boolean;
  /** Voir prisma/schema.prisma Pro.stripeCustomerId — abonnement au pack partenaire (distinct de stripeAccountId, qui reçoit les paiements des commandes). */
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  subscriptionStatus?: string | null;
  subscriptionCurrentPeriodStart?: string | null;
  subscriptionCancelAtPeriodEnd?: boolean;
  createdAt: string;
  /** Voir prisma/schema.prisma Pro.isManuallyClosed pour le détail. */
  isManuallyClosed: boolean;
  manualClosureReason?: ManualClosureReason | null;
  manualClosureUntil?: string | null;
  manualClosureNote?: string | null;
  /** Pause "test" déclenchée uniquement par un admin — voir prisma/schema.prisma Pro.isPausedByAdmin. */
  isPausedByAdmin?: boolean;
  adminPauseNote?: string | null;
  /** Ajouté par GET /api/pros et GET/PATCH /api/pros/me — pas un champ Prisma. */
  openStatus?: OpenStatus;
  addresses?: Address[];
  products?: Product[];
  openingHours?: OpeningHours[];
  deliveryZones?: DeliveryZone[];
  /** Comptes employés créés par ce Pro (voir ProEmployee ci-dessous). */
  employees?: ProEmployee[];
}

/**
 * Compte employé rattaché à une boutique (Pro) — voir prisma/schema.prisma
 * model ProEmployee. Créé uniquement par le Pro "patron" lui-même (POST
 * /api/pros/me/employees), avec son propre login mais un accès volontairement
 * restreint côté app Pro : commandes en cours, notifications, impression des
 * tickets — jamais Finances/Paramètres/Abonnement/Avis (voir
 * apps/pro/src/App.tsx et Sidebar.tsx côté client, ET
 * requireProOrEmployee() côté serveur dans apps/api/src/middleware/auth.ts —
 * la restriction visuelle seule ne suffit jamais).
 */
export interface ProEmployee {
  id: string;
  proId: string;
  userId: string;
  createdAt: string;
  pro?: Pro;
  user?: User;
}

/**
 * Statut ouvert/fermé calculé côté serveur (jamais côté client, pour éviter
 * les décalages de fuseau horaire) — voir apps/api/src/lib/openingHours.ts.
 */
export interface OpenStatus {
  isOpen: boolean;
  reason: "OPEN" | "OUTSIDE_HOURS" | "NO_HOURS_SET" | "VACATION" | "CLOSED" | "ADMIN_PAUSE";
  manualClosureUntil?: string | null;
  manualClosureNote?: string | null;
}

export type RiderProfessionalStatus = "AUTO_ENTREPRENEUR" | "SALARIE" | "INDEPENDANT" | "AUTRE";

export interface Rider {
  id: string;
  userId: string;
  birthDate?: string | null;
  street?: string | null;
  zipCode?: string | null;
  city?: string | null;
  profilePhotoUrl?: string | null;
  verificationSelfieUrl?: string | null;
  professionalStatus?: RiderProfessionalStatus | null;
  siret?: string | null;
  insuranceProvider?: string | null;
  insurancePolicyNumber?: string | null;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  rejectionReason?: string | null;
  vehicleType: VehicleType;
  vehiclePlate?: string | null;
  licenseNumber?: string | null;
  idCardFront: string;
  idCardBack: string;
  iban: string;
  status: RiderStatus;
  /** Vérification KYC/immatriculation -- distinct de `status`, voir prisma/schema.prisma. */
  verificationStatus: RiderVerificationStatus;
  /** Date de la dernière relance "dossier incomplet" envoyée par un Admin (26/09/2026). Voir prisma/schema.prisma. */
  lastDossierReminderAt?: string | null;
  isOnline: boolean;
  currentLat?: number | null;
  currentLng?: number | null;
  currentLocationUpdatedAt?: string | null;
  /** Délai (minutes) sans position avant déconnexion auto -- réglable par le livreur, 60 par défaut. */
  autoOfflineTimeoutMinutes: number;
  /** Notifications "nouvelle commande à proximité" -- réglable par le livreur, true par défaut. */
  notificationsEnabled: boolean;
  rating?: number | null;
  ratingCount: number;
  totalDeliveries: number;
  totalEarnings: number;
  balance: number;
  stripeAccountId?: string | null;
  stripeChargesEnabled: boolean;
  stripePayoutsEnabled: boolean;
  stripeOnboardingComplete: boolean;
  createdAt: string;
  user?: User;
}

export interface Address {
  id: string;
  userId?: string | null;
  proId?: string | null;
  label: string;
  street: string;
  complement?: string | null;
  zipCode: string;
  city: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

/** GeoJSON Polygon minimal (évite une dépendance externe pour ce seul type) */
export interface GeoJsonPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

export interface DeliveryZone {
  id: string;
  proId: string;
  name: string;
  geoJson: GeoJsonPolygon | Record<string, unknown>;
  minOrder?: number | null;
  deliveryFee: number;
  estimatedTime: number;
  isActive: boolean;
}

export interface ProductOptionChoice {
  id: string;
  optionId: string;
  name: string;
  priceModifier: number;
  /** Rupture sur ce choix précis (ex: "plus de mâche"). Voir prisma/schema.prisma. */
  isAvailable?: boolean;
  unavailableUntil?: string | null;
  /** Le client peut ajouter ce choix plusieurs fois (ex: "Bacon" x4) au lieu d'une seule. Voir prisma/schema.prisma. */
  allowMultipleQty?: boolean;
}

export interface ProductOption {
  id: string;
  productId: string;
  name: string;
  isRequired: boolean;
  isMultiple: boolean;
  /** Nombre max de choix sélectionnables (isMultiple seulement) ; null = pas de limite. Voir prisma/schema.prisma. */
  maxChoices?: number | null;
  /** Groupe conditionnel : n'apparaît (et n'est obligatoire) que si ce choix (id d'un AUTRE groupe défini avant) est sélectionné. null = groupe toujours affiché. Voir prisma/schema.prisma. */
  dependsOnChoiceId?: string | null;
  choices: ProductOptionChoice[];
}

export interface Product {
  id: string;
  proId: string;
  name: string;
  description?: string | null;
  price: number;
  image?: string | null;
  additionalImages?: string[];
  category: string;
  /** Position au sein de la catégorie ("sous-catégorie" côté admin) — voir prisma/schema.prisma. */
  sortOrder?: number;
  isAvailable: boolean;
  isFeatured: boolean;
  /** Non-disponibilité temporaire ("Non disponible pour le moment") : date/heure jusqu'à laquelle le produit reste indisponible, ou null (indisponibilité manuelle sans date, ou produit disponible). Voir prisma/schema.prisma. */
  unavailableUntil?: string | null;
  /** Client voit un champ "Instructions spécifiques" par ligne de panier pour ce produit. Voir prisma/schema.prisma. */
  allowSpecialInstructions?: boolean;
  /** Affiche au client un avertissement "des frais supplémentaires peuvent être appliqués" lors du choix des options. Voir prisma/schema.prisma. */
  hasExtraFeeNotice?: boolean;
  /** Moyenne des avis clients sur ce produit précis (voir ProductReview) -- affichée sur sa fiche produit. Calculés côté serveur, jamais fournis à la création (voir ProductFormModal côté Pro). */
  rating?: number | null;
  ratingCount?: number;
  /** Allergènes à déclaration obligatoire présents dans ce produit -- voir prisma/schema.prisma, enum Allergen. Tableau vide = aucun déclaré. */
  allergens?: Allergen[];
  options?: ProductOption[];
}

/** Ordre d'affichage + photo optionnelle d'une catégorie de menu — voir model MenuCategory dans prisma/schema.prisma. */
export interface MenuCategory {
  id: string;
  proId: string;
  name: string;
  image?: string | null;
  sortOrder: number;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  options?: Record<string, unknown> | null;
  /** Instruction libre du client pour cette ligne (ex: "bien cuit"). Voir prisma/schema.prisma. */
  specialInstructions?: string | null;
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  status: OrderStatus;
  changedAt: string;
  changedBy?: string | null;
  note?: string | null;
}

export interface TrackingEvent {
  id: string;
  orderId: string;
  riderId: string;
  lat: number;
  lng: number;
  timestamp: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  clientId: string;
  proId: string;
  riderId?: string | null;
  fromAddressId: string;
  toAddressId: string;

  status: OrderStatus;
  paymentStatus: PaymentStatus;
  /** Commande de test (Admin) -- voir prisma/schema.prisma, model Order. */
  isTest: boolean;

  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  discount: number;
  total: number;

  proEarnings: number;
  riderEarnings: number;
  platformEarnings: number;

  placedAt: string;
  acceptedAt?: string | null;
  /** Moment où le livreur a accepté/pris en charge la commande (-> RIDER_ASSIGNED). */
  riderAssignedAt?: string | null;
  estimatedPrepMinutes?: number | null;
  preparingStartedAt?: string | null;
  readyAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  estimatedDelivery?: string | null;
  latePenaltyApplied: boolean;

  clientNote?: string | null;
  deliveryPhoto?: string | null;
  /** Code de remise client -> livreur. Renvoyé UNIQUEMENT au client (et à l'admin), jamais au livreur ni au Pro. */
  deliveryCode?: string | null;
  /** Code de remise Pro -> livreur (QR du ticket). Renvoyé UNIQUEMENT au Pro/employé et à l'admin -- voir Order.pickupCode côté schema.prisma. */
  pickupCode?: string | null;
  /** Moment où le scan du QR de remise a été validé (null = pas encore remise au livreur). */
  pickupVerifiedAt?: string | null;
  /** true si la récupération doit passer par le scan du QR (commandes créées après le déploiement) -- renvoyé à tous les rôles, sans exposer le code lui-même. */
  pickupScanRequired?: boolean;
  rating?: number | null;
  review?: string | null;

  cardBrand?: string | null;
  cardLast4?: string | null;

  client?: Client;
  pro?: Pro;
  rider?: Rider | null;
  fromAddress?: Address;
  toAddress?: Address;
  items?: OrderItem[];
  statusHistory?: OrderStatusHistoryEntry[];
  trackingEvents?: TrackingEvent[];
}

/** Colis Express -- voir model ParcelOrder dans prisma/schema.prisma pour le raisonnement complet (table séparée de Order). */
export interface ParcelOrder {
  id: string;
  parcelNumber: string;
  proId: string;
  riderId?: string | null;
  fromAddressId: string;
  toAddressId: string;

  recipientName: string;
  recipientPhone: string;
  size: ParcelSize;
  instructions?: string | null;
  /** Photo du colis ajoutée par le Pro (19/09/2026) -- voir ParcelOrder.photoUrl côté schema.prisma. */
  photoUrl?: string | null;

  status: ParcelOrderStatus;
  paymentStatus: PaymentStatus;

  deliveryFee: number;
  expressFee: number;
  total: number;

  riderEarnings: number;
  platformEarnings: number;

  cardBrand?: string | null;
  cardLast4?: string | null;

  placedAt: string;
  riderAssignedAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;

  pro?: Pro;
  rider?: Rider | null;
  fromAddress?: Address;
  toAddress?: Address;
}

export interface OrderReport {
  id: string;
  orderId: string;
  userId: string;
  reporterRole: UserRole;
  category: OrderReportCategory;
  message: string;
  photoUrl?: string | null;
  status: OrderReportStatus;
  adminReply?: string | null;
  repliedAt?: string | null;
  createdAt: string;
  updatedAt: string;

  order?: Order;
  user?: User;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  type: string;
  /** "www" (site vitrine) | "client" | "pro" | "livreur" -- voir ContactMessage côté prisma/schema.prisma. */
  source: string;
  subject: string;
  message: string;
  status: OrderReportStatus;
  adminReply?: string | null;
  repliedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Voir ServiceCity côté Prisma — interrupteur global d'ouverture par
 * commune. isActive (prise de commande) et seoIndexable (page de contenu
 * /livraison/[ville] indexable) sont volontairement indépendants — voir le
 * commentaire sur PATCH /api/admin/service-cities/[cityId].
 */
export interface ServiceCity {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  seoIndexable: boolean;
  seoSlug: string | null;
  seoIntro: string | null;
  lat: number | null;
  lng: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Earning {
  id: string;
  riderId: string;
  orderId: string;
  amount: number;
  type: EarningType;
  status: EarningStatus;
  createdAt: string;
  paidAt?: string | null;
}

export interface Withdrawal {
  id: string;
  riderId: string;
  amount: number;
  status: WithdrawalStatus;
  iban: string;
  processedAt?: string | null;
  createdAt: string;
}

export interface GlobalSetting {
  id: string;
  key: string;
  value: unknown;
  description?: string | null;
  updatedAt: string;
  updatedBy: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
}

export interface Admin {
  id: string;
  userId: string;
  permissions: Record<string, unknown>;
  department?: string | null;
  user?: User;
}

export interface OpeningHours {
  id: string;
  proId: string;
  dayOfWeek: number; // 0 = dimanche ... 6 = samedi
  openTime: string; // "HH:mm"
  closeTime: string; // "HH:mm"
  isClosed: boolean;
}

/**
 * Avis client sur commercant / livreur / plateforme -- chaque cible a sa
 * PROPRE note et son PROPRE commentaire, totalement indépendants (le client
 * choisit librement ce qu'il note). Voir prisma/schema.prisma model Review
 * pour le détail, et ProductReview ci-dessous pour les avis sur les
 * produits achetés (gérés séparément).
 */
export interface Review {
  id: string;
  clientId: string;
  proId?: string | null;
  riderId?: string | null;
  orderId: string;
  proRating?: number | null;
  proComment?: string | null;
  proReply?: string | null;
  proRepliedAt?: string | null;
  riderRating?: number | null;
  riderComment?: string | null;
  platformRating?: number | null;
  platformComment?: string | null;
  isVisible: boolean;
  createdAt: string;
  client?: Client;
}

/** Avis sur un produit précis acheté -- voir prisma/schema.prisma model ProductReview. */
export interface ProductReview {
  id: string;
  clientId: string;
  orderId: string;
  productId: string;
  rating: number;
  comment?: string | null;
  isVisible: boolean;
  createdAt: string;
  client?: Client;
  product?: Product;
}

/**
 * Pack partenaire (abonnement Pro) — configuration stockée en base sous
 * GlobalSetting["partner_packs"] (voir apps/api/src/lib/partnerPacks.ts),
 * pas un modèle Prisma dédié : ça évite une migration à chaque ajustement
 * de prix/avantages, l'admin la modifie directement depuis apps/admin.
 */
export interface PartnerPack {
  tier: SubscriptionType;
  /** Nom affiché (ex: "Premium") — modifiable par l'admin, distinct de `tier` qui reste la clé technique stable. */
  name: string;
  /** Prix mensuel en euros TTC, 0 pour le pack FREE. */
  priceMonthly: number;
  /** Commission plateforme appliquée aux Pro sur ce pack (0.15 = 15%) — reprise sur Pro.commissionRate à la souscription. */
  commissionRate: number;
  /** Liste de puces avantages, affichées telles quelles côté Pro et sur le site vitrine. */
  features: string[];
  /** Si false, le pack n'est plus proposé à la souscription (les Pro déjà dessus le conservent). */
  isActive: boolean;
}

/** Version admin de PartnerPack — inclut les identifiants Stripe internes, jamais exposés publiquement. */
export interface AdminPartnerPack extends PartnerPack {
  stripeProductId: string | null;
  stripePriceId: string | null;
}

/**
 * Événement de visite anonyme -- voir prisma/schema.prisma model AppVisit
 * pour le détail complet. Utilisé côté admin uniquement pour typer les
 * réponses agrégées de GET /api/admin/analytics/visits ; la table brute
 * n'est jamais exposée telle quelle (voir cette route pour le pourquoi).
 */
export interface AppVisit {
  id: string;
  app: AppSource;
  sessionId: string;
  path?: string | null;
  deviceType?: string | null;
  referrer?: string | null;
  createdAt: string;
}

/**
 * Facture Stripe d'un abonnement pack partenaire — lue à la volée depuis
 * l'API Stripe (voir GET /api/pros/me/subscription/invoices), jamais
 * stockée en base : Stripe reste la seule source de vérité pour la
 * facturation.
 */
export interface SubscriptionInvoice {
  id: string;
  /** ISO — date d'émission de la facture. */
  createdAt: string;
  /** Montant TTC en euros. */
  amount: number;
  /** Statut Stripe de la facture (paid, open, void, uncollectible...). */
  status: string;
  /** Page Stripe hébergée pour consulter/imprimer la facture. */
  hostedInvoiceUrl: string | null;
  /** Lien direct vers le PDF de la facture. */
  invoicePdfUrl: string | null;
}

/**
 * Prospect de la page "Prospection" côté Admin (ajout du 26/09/2026, demande
 * de Krys) -- restaurant/commerce du Golfe de Saint-Tropez pas encore Pro
 * sur la plateforme, démarché depuis Admin. Voir Prospect côté Prisma pour
 * le détail du raisonnement de chaque champ.
 */
export interface Prospect {
  id: string;
  businessName: string;
  city: string;
  category: ProCategory;
  email: string | null;
  phone: string | null;
  websiteUrl: string | null;
  googleMapsUrl: string | null;
  /** Lien vers la page Facebook du commerce -- permet un contact Messenger (manuel, en se connectant sur la page Do You Geckoo) quand aucun email n'est connu. */
  facebookUrl: string | null;
  /** Logo affiché sur les pages annuaire publiques /decouvrir/[ville] (30/09/2026) -- collé à la main depuis Facebook/Google Maps/le site du commerce, null = badge générique. */
  logoUrl: string | null;
  notes: string | null;
  /** null = pas encore vérifié, true/false = vérifié par recherche web (jamais via Uber Eats/Deliveroo/Just Eat). */
  offersTakeaway: boolean | null;
  /** true seulement si le commerce affiche lui-même Uber Eats sur ses propres canaux. */
  advertisesUberEats: boolean | null;
  /** Contrôle l'apparition sur /decouvrir/[ville] (30/09/2026) -- true par défaut, à désactiver si un commerce demande à ne pas apparaître. */
  showOnDirectory: boolean;
  /** "recherche_web" (import initial) ou "manuel" (ajouté/corrigé depuis Admin). */
  source: string;
  /** ISO, null si jamais envoyé. */
  prospectingEmailSentAt: string | null;
  prospectingEmailId: string | null;
  /** ISO, null si jamais ouvert (nécessite le tracking Resend activé côté domaine). */
  prospectingEmailOpenedAt: string | null;
  /** ISO, null si jamais cliqué. */
  prospectingEmailClickedAt: string | null;
  /** ISO, rempli automatiquement dès l'inscription d'un Pro avec le même email. */
  convertedAt: string | null;
  convertedProId: string | null;
  /** ISO, null si le commerce n'a pas répondu -- coché à la main, exclut le prospect des envois groupés. */
  respondedAt: string | null;
  /** ISO, null si aucun message Facebook n'a été envoyé (envoi toujours manuel via Messenger). */
  facebookContactedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
