export type BotRole = 'search' | 'ai-search' | 'ai-user' | 'ai-training';

export type BotAccessStatus = 'allowed' | 'blocked' | 'unspecified' | 'unknown';

export type CheckSeverity = 'pass' | 'warn' | 'fail' | 'info';

export type CheckPriority = 'critical' | 'recommended';

export type WorkspaceSection = 'inspector' | 'generator' | 'history' | 'guide';

export interface BotDefinition {
  userAgent: string;
  name: string;
  provider: string;
  role: BotRole;
  roleLabel: string;
  description: string;
  officialDocNote: string;
}

export interface BotConfusionComparison {
  targetUserAgent: string;
  targetSlug: string;
  targetName: string;
  difference: string;
}

export interface BotDetailedGuide {
  slug: string;
  userAgent: string;
  oneLineSummary: string;
  isControlToken?: boolean;
  defaultPolicyBadge: 'allow-recommended' | 'depends-on-policy' | 'block-if-no-training';
  defaultPolicyLabel: string;
  whatIsIt: string;
  howItWorksPlain: string;
  whatHappensIfAllowed: string;
  whatHappensIfBlocked: string;
  whatAiAndBotLooksFor: string[];
  vibeCodingPitfall: string;
  recommendedBySiteType: {
    siteType: string;
    recommendation: string;
    reason: string;
  }[];
  robotsAllowSnippet: string;
  robotsDisallowSnippet: string;
  relatedConfusions: BotConfusionComparison[];
  officialDocTitle: string;
  officialDocUrl: string;
}

export interface BotAccessResult {
  userAgent: string;
  name: string;
  provider: string;
  role: BotRole;
  roleLabel: string;
  status: BotAccessStatus;
  matchedAgent: string | null;
  matchedRule: string | null;
  note: string;
}

export interface RobotsAnalysis {
  url: string;
  found: boolean;
  httpStatus: number | null;
  error: string | null;
  rawSnippet: string;
  sourceText?: string;
  truncated?: boolean;
  sitemaps: string[];
  bots: BotAccessResult[];
  summary: {
    searchAllowed: number | null;
    searchTotal: number;
    aiSearchAllowed: number | null;
    aiSearchTotal: number;
    aiUserAllowed: number | null;
    aiUserTotal: number;
    aiTrainingBlocked: number | null;
    aiTrainingTotal: number;
    hasAccidentalAiSearchBlock: boolean;
  };
}

export interface SeoCheckItem {
  id: string;
  priority: CheckPriority;
  category: 'meta' | 'index' | 'structure' | 'social';
  label: string;
  status: CheckSeverity;
  observed: string;
  guidance: string;
  expiredForGoogle?: boolean;
}

export interface OfficialCitation {
  sourceType: 'google-docs' | 'quality-guidelines' | 'web-spec';
  sourceLabel: string;
  title: string;
  section?: string;
  quote: string;
  url: string;
}

export interface SeoCheckRationale {
  checkId: string;
  status: CheckSeverity;
  verdictSummary: string;
  criteriaRule: string;
  detailedExplanation: string;
  citations: OfficialCitation[];
}

export interface SeoSummary {
  pass: number;
  warn: number;
  fail: number;
  total: number;
  criticalPass: number;
  criticalIssues: number;
  criticalTotal: number;
  recommendedPass: number;
  recommendedHints: number;
  recommendedTotal: number;
}

export interface HeadingItem {
  level: number;
  text: string;
}

export interface JsonLdItem {
  index: number;
  valid: boolean;
  types: string[];
  schemaTyped?: boolean;
  hasAuthor: boolean;
  hasDatePublished: boolean;
  hasDateModified: boolean;
  hasHeadlineOrName: boolean;
  error?: string;
  rawPreview: string;
}

export interface LlmsTxtAnalysis {
  url: string;
  found: boolean;
  httpStatus: number | null;
  isLikelyHtmlFallback: boolean;
  state?: AssetState;
  fullTxtFound: boolean;
  fullTxtState?: AssetState;
  title: string | null;
  summaryLine: string | null;
  linkCount: number;
  byteLength: number;
  rawSnippet: string;
  note: string;
}

export type AssetState = 'found' | 'missing' | 'unknown' | 'unmeasured' | 'invalid';

export interface SitemapAnalysis {
  url: string;
  found: boolean;
  httpStatus: number | null;
  isXml: boolean;
  state?: AssetState;
  sitemapEntryCount?: number;
  checkedCount?: number;
  declaredCount?: number;
  incomplete?: boolean;
  urlEntryCount: number;
  source: 'robots.txt' | 'default-path';
}

export interface RawTextAnalysis {
  visibleCharCount: number;
  mainContentCharCount?: number;
  wordEstimate: number;
  htmlByteLength: number;
  textToHtmlRatio: number;
  suspectedClientOnlySpa: boolean;
  spaReason: string | null;
  excerpt: string;
}

export interface PageMetaSummary {
  title: string;
  titleLength: number;
  description: string;
  descriptionLength: number;
  canonical: string | null;
  resolvedCanonical?: string | null;
  metaRobots: string | null;
  xRobotsTag: string | null;
  htmlLang: string | null;
  viewport: string | null;
  ogType?: string | null;
  ogUrl?: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  twitterCard: string | null;
  h1Count: number;
  headings: HeadingItem[];
  imageTotal: number;
  imageWithAlt: number;
  imageMissingAlt: number;
}

export interface PlainSummary {
  tone: 'ok' | 'warn' | 'fail' | 'info';
  headline: string;
  detail: string;
}

export interface ReportBotDiff {
  userAgent: string;
  name: string;
  from: BotAccessStatus;
  to: BotAccessStatus;
}

export interface ReportSeoDiff {
  id: string;
  label: string;
  from: CheckSeverity;
  to: CheckSeverity;
}

export interface ReportDiff {
  previousInspectedAt: string;
  hasChanges: boolean;
  improvedSeo: ReportSeoDiff[];
  regressedSeo: ReportSeoDiff[];
  botChanges: ReportBotDiff[];
  llmsChange: 'added' | 'removed' | null;
  jsonLdDelta: number;
  rawTextCharDelta: number | null;
}

export interface RedirectHop {
  url: string;
  status: number;
  blockedSearchBots?: string[] | null;
}

export interface InspectionReport {
  id: string;
  analysisVersion?: number;
  isDemo?: boolean;
  sharedImageOmitted?: boolean;
  isManual?: boolean;
  demoLabel?: string;
  inspectedAt: string;
  inputUrl: string;
  finalUrl: string;
  origin: string;
  httpStatus: number | null;
  redirectCount: number;
  redirectChain?: RedirectHop[];
  responseTimeMs: number;
  contentType: string;
  wafBlocked: boolean;
  wafNotice: string | null;
  htmlUnavailable: boolean;
  htmlUnavailableReason: string | null;
  meta: PageMetaSummary;
  seoChecks: SeoCheckItem[];
  seoSummary: SeoSummary;
  robots: RobotsAnalysis;
  llmsTxt: LlmsTxtAnalysis;
  sitemap: SitemapAnalysis;
  rawText: RawTextAnalysis;
  jsonLd: {
    count: number;
    validCount: number;
    detectedTypes: string[];
    items: JsonLdItem[];
  };
}

export interface HistoryEntry {
  id: string;
  inspectedAt: string;
  finalUrl: string;
  title: string;
  httpStatus: number | null;
  wafBlocked: boolean;
  htmlUnavailable?: boolean;
  isManual?: boolean;
  seoPass: number;
  seoTotal: number;
  criticalIssues?: number;
  aiSearchAllowed: number | null;
  aiSearchTotal: number;
  llmsFound: boolean;
  jsonLdCount: number;
  report: InspectionReport;
}

export type GeneratorTabId = 'robots' | 'meta' | 'jsonld' | 'llms' | 'spa';

export type RobotsPresetId =
  | 'block-training-allow-search'
  | 'allow-all'
  | 'block-all-ai'
  | 'custom';

export interface RobotsGeneratorConfig {
  preset: RobotsPresetId;
  existingText?: string;
  botPolicies: Record<string, 'allow' | 'disallow'>;
  disallowPaths: string[];
  sitemapUrl: string;
  includeComments?: boolean;
}

export interface MetaTagGeneratorConfig {
  ogType?: string;
  ogUrl?: string;
  title: string;
  description: string;
  canonicalUrl: string;
  ogImageUrl: string;
  siteName: string;
  twitterCard: 'summary_large_image' | 'summary';
}

export interface LlmsPageEntry {
  title: string;
  url: string;
  description: string;
}

export interface LlmsGeneratorConfig {
  siteName: string;
  siteSummary: string;
  siteOrigin: string;
  pages: LlmsPageEntry[];
}

export type JsonLdTemplateType =
  | 'Article'
  | 'Product'
  | 'FAQPage'
  | 'Organization'
  | 'BreadcrumbList';

export interface FaqPair {
  question: string;
  answer: string;
}

export interface BreadcrumbEntry {
  name: string;
  url: string;
}

export interface JsonLdGeneratorConfig {
  template: JsonLdTemplateType;
  siteName: string;
  siteUrl: string;
  logoUrl: string;
  articleHeadline: string;
  articleDescription: string;
  articleImageUrl: string;
  authorName: string;
  datePublished: string;
  dateModified: string;
  productName: string;
  productDescription: string;
  productImageUrl: string;
  productPrice: string;
  productCurrency: string;
  productAvailability: '' | 'InStock' | 'OutOfStock' | 'PreOrder';
  breadcrumbs: BreadcrumbEntry[];
  faqs: FaqPair[];
}
