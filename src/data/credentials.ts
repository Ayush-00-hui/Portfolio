export type CredentialCategory =
  | 'competition'
  | 'hackathon'
  | 'certification'
  | 'training'
  | 'course';

export type CredentialAccent = 'gold' | 'featured' | 'standard';

export interface Credential {
  id: string;
  index: string;
  title: string;
  organization: string;
  category: CredentialCategory;
  categoryLabel: string;
  /** Optional award/rank highlight, e.g. "2nd Position" or "Internal Finalist". */
  achievement?: string;
  /** Optional training span when separate from issue date. */
  trainingPeriod?: string;
  /** Label prefix shown before issuedAt, e.g. "Issued" or "Date". */
  dateLabel?: string;
  issuedAt: string;
  expiresAt?: string;
  /** Public-safe asset URL under `public/certificates/`. Loaded strictly on click. */
  assetUrl: string;
  assetType: 'pdf' | 'image';
  /** Lightweight RTX OptiX museum sculpture render for mobile/fallback view. Never the document asset. */
  portraitUrl: string;
  /** Museum sculpture title inside The Achievement Vault. */
  sculptureTitle: string;
  /** Concise archival note describing the decorative museum sculpture. */
  sculptureCaption: string;
  /** Visual hierarchy tier inside The Achievement Vault. */
  accent: CredentialAccent;
  /** Optional disclosure displayed inside the CertificateViewer document header. */
  redactedNotice?: string;
}

/**
 * Single centralized source of truth for Credentials & Achievements.
 * Strict click-to-load policy: files in `public/certificates/` are fetched ONLY
 * after the visitor clicks `View Certificate` — never preloaded at startup.
 */
export const CREDENTIALS: readonly Credential[] = [
  {
    id: 'cert-pixel-forge-2026',
    index: '01',
    title: 'Pixel Forge — Ignite AI 2K26',
    organization: 'Panipat Institute of Engineering & Technology',
    category: 'competition',
    categoryLabel: 'Competition Achievement',
    achievement: '2nd Position',
    dateLabel: 'Date',
    issuedAt: '27 October 2026',
    assetUrl: './certificates/02_PIET_Pixel_Forge_Second_Position.webp',
    assetType: 'image',
    portraitUrl: './assets/vault/ach_pixel_forge.webp',
    sculptureTitle: 'Brushed Silver Fluted Chalice',
    sculptureCaption:
      'Sculpted brushed-silver trophy on stepped basalt plinth commemorating 2nd Position.',
    accent: 'gold',
  },
  {
    id: 'cert-sih-internal-2025',
    index: '02',
    title: 'Internal Smart India Hackathon 2025',
    organization: 'Panipat Institute of Engineering & Technology',
    category: 'hackathon',
    categoryLabel: 'Hackathon Achievement',
    achievement: 'Internal Finalist',
    dateLabel: 'Date',
    issuedAt: '17 September 2025',
    assetUrl: './certificates/06_PIET_Internal_SIH_Finalist_redacted.webp',
    assetType: 'image',
    portraitUrl: './assets/vault/ach_sih_medallion.webp',
    sculptureTitle: 'Mechanical Commemorative Medallion',
    sculptureCaption:
      'Machined dark gunmetal gear bezel and antique bronze gimbal cradle for the internal finalist round.',
    accent: 'featured',
    redactedNotice: 'Public display copy — team name redacted for privacy',
  },
  {
    id: 'cert-oci-ai-2025',
    index: '03',
    title: 'Oracle Cloud Infrastructure 2025 Certified AI Foundations Associate',
    organization: 'Oracle University',
    category: 'certification',
    categoryLabel: 'Professional Certification',
    dateLabel: 'Issued',
    issuedAt: '25 October 2025',
    expiresAt: '25 October 2027',
    assetUrl: './certificates/03_Oracle_OCI_AI_Foundations.webp',
    assetType: 'image',
    portraitUrl: './assets/vault/ach_oracle_plaque.webp',
    sculptureTitle: 'Layered Certification Plaque',
    sculptureCaption:
      'Brushed silver and antique bronze architectural plaque set on a smoked walnut display stand.',
    accent: 'featured',
  },
  {
    id: 'cert-certed-ml-devops-2026',
    index: '04',
    title: 'ML & DevOps Training',
    organization: 'CertEd Technologies',
    category: 'training',
    categoryLabel: 'Professional Training',
    trainingPeriod: '29 June 2026 – 12 August 2026',
    dateLabel: 'Issued',
    issuedAt: '7 September 2026',
    assetUrl: './certificates/01_CertEd_ML_DevOps_Training.webp',
    assetType: 'image',
    portraitUrl: './assets/vault/ach_ml_workstation.webp',
    sculptureTitle: 'ML & DevOps Engineering Desk',
    sculptureCaption:
      'Miniature telemetry display, server blades, copper conduit and spur gears on smoked walnut.',
    accent: 'standard',
  },
  {
    id: 'cert-google-genai-security-2026',
    index: '05',
    title: 'Gen AI Academy 2.0 — Security Track',
    organization: 'Google Cloud & H2S',
    category: 'course',
    categoryLabel: 'Course Completion',
    dateLabel: 'Issued',
    issuedAt: '15 January 2026',
    assetUrl: './certificates/04_Google_GenAI_Security.webp',
    assetType: 'image',
    portraitUrl: './assets/vault/ach_genai_security.webp',
    sculptureTitle: 'Titanium Security Shield',
    sculptureCaption:
      'Faceted brushed-titanium armor crest with inlaid hexagonal geometric lattice and bronze rib.',
    accent: 'standard',
  },
  {
    id: 'cert-google-genai-data-2026',
    index: '06',
    title: 'Gen AI Academy 2.0 — Data Track',
    organization: 'Google Cloud & H2S',
    category: 'course',
    categoryLabel: 'Course Completion',
    dateLabel: 'Issued',
    issuedAt: '15 January 2026',
    assetUrl: './certificates/05_Google_GenAI_Data.webp',
    assetType: 'image',
    portraitUrl: './assets/vault/ach_genai_data.webp',
    sculptureTitle: 'Data Architecture Monolith',
    sculptureCaption:
      'Stepped anodized slate and brushed aluminum volumetric storage strata aligned on bronze rods.',
    accent: 'standard',
  },
];
