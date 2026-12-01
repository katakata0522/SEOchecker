import type {
  BotAccessResult,
  BotDefinition,
  RobotsAnalysis,
  RobotsGeneratorConfig,
} from './types.ts';

export const BOT_DEFINITIONS: BotDefinition[] = [
  {
    userAgent: 'Googlebot',
    name: 'Google 検索',
    provider: 'Google',
    role: 'search',
    roleLabel: '従来検索',
    description:
      'Googleの通常検索およびAI Overviews（AIによる概要）のインデックス収集に使われる基本クローラー。',
    officialDocNote:
      'Google検索とAI Overviewsに表示させたい場合は許可が必要です。',
  },
  {
    userAgent: 'Bingbot',
    name: 'Bing / Copilot 検索',
    provider: 'Microsoft',
    role: 'search',
    roleLabel: '従来検索',
    description:
      'Bing検索およびMicrosoft CopilotのWeb検索参照の土台となる検索クローラー。',
    officialDocNote: 'Copilotや外部検索エンジンの参照元としても利用されます。',
  },
  {
    userAgent: 'OAI-SearchBot',
    name: 'ChatGPT 検索',
    provider: 'OpenAI',
    role: 'ai-search',
    roleLabel: 'AI検索・引用',
    description:
      'ChatGPTの検索結果にWebページや出典リンクを表示するための検索専用クローラー。',
    officialDocNote:
      'OpenAIは学習用のGPTBotと分離しています。検索結果に出したい場合は許可します。',
  },
  {
    userAgent: 'PerplexityBot',
    name: 'Perplexity 検索',
    provider: 'Perplexity',
    role: 'ai-search',
    roleLabel: 'AI検索・引用',
    description:
      'Perplexityの検索結果・回答内に出典リンクとして掲載するための検索インデックス用ボット。',
    officialDocNote:
      '公式仕様上、基盤モデルの学習用クロールではなく検索インデックス用途と説明されています。',
  },
  {
    userAgent: 'Claude-SearchBot',
    name: 'Claude Web検索',
    provider: 'Anthropic',
    role: 'ai-search',
    roleLabel: 'AI検索・引用',
    description:
      'ClaudeのWeb検索機能で関連性の高いページを案内するために巡回する検索インデックス用ボット。',
    officialDocNote:
      'モデル学習用のClaudeBotとは別のUser-Agentとして管理されています。',
  },
  {
    userAgent: 'ChatGPT-User',
    name: 'ChatGPT ユーザー取得',
    provider: 'OpenAI',
    role: 'ai-user',
    roleLabel: 'ユーザー操作時取得',
    description:
      'ChatGPT上でユーザーが質問やURL指定を行った際、リアルタイムにページ内容を読みに行くボット。',
    officialDocNote:
      '自動巡回ではなくユーザー操作に応じて動作するため、robots.txtが通常ボットと同様に適用されない場合があります。',
  },
  {
    userAgent: 'Claude-User',
    name: 'Claude ユーザー取得',
    provider: 'Anthropic',
    role: 'ai-user',
    roleLabel: 'ユーザー操作時取得',
    description:
      'Claude上でユーザーがWeb参照を伴う質問をした際、その場でページを取得するためのボット。',
    officialDocNote:
      '自動巡回ではなく、ユーザー操作を起点にリアルタイム取得を行います。',
  },
  {
    userAgent: 'Perplexity-User',
    name: 'Perplexity ユーザー取得',
    provider: 'Perplexity',
    role: 'ai-user',
    roleLabel: 'ユーザー操作時取得',
    description:
      'Perplexityでユーザーの質問に即答するため、対象URLをリアルタイム取得するボット。',
    officialDocNote:
      'ユーザー操作の代行として動くため、公式仕様上 robots.txt は原則無視されます。非公開ページは認証で保護します。',
  },
  {
    userAgent: 'GPTBot',
    name: 'OpenAI モデル学習',
    provider: 'OpenAI',
    role: 'ai-training',
    roleLabel: 'AI学習・生成AI利用',
    description:
      '将来のAI基盤モデル学習データの収集を目的としたOpenAIのクローラー。',
    officialDocNote:
      '拒否してもOAI-SearchBotを許可していればChatGPT検索の引用対象に残ります。',
  },
  {
    userAgent: 'ClaudeBot',
    name: 'Anthropic モデル学習',
    provider: 'Anthropic',
    role: 'ai-training',
    roleLabel: 'AI学習・生成AI利用',
    description:
      'Claudeの基盤モデル学習や品質向上のためのデータ収集を行うクローラー。',
    officialDocNote:
      '学習データへの利用を控えたい場合に個別にDisallow指定されます。',
  },
  {
    userAgent: 'Google-Extended',
    name: 'Gemini / Vertex 利用管理',
    provider: 'Google',
    role: 'ai-training',
    roleLabel: 'AI学習・生成AI利用',
    description:
      'Gemini等の次世代モデル学習およびGeminiアプリ・Vertex AIでの根拠参照（グラウンディング）への利用を管理する専用トークン。',
    officialDocNote:
      '専用クローラーではなくGooglebot等が参照する制御トークンです。拒否してもGoogle通常検索やAI Overviewsには影響しません。',
  },
  {
    userAgent: 'CCBot',
    name: 'Common Crawl',
    provider: 'Common Crawl',
    role: 'ai-training',
    roleLabel: 'AI学習・生成AI利用',
    description:
      '世界中の公開Webデータセットを構築するクローラー。多くのAI学習コーパスに利用されます。',
    officialDocNote:
      'オープンな学習コーパスへの収録を避けたいメディアでよくブロックされます。',
  },
  {
    userAgent: 'Applebot-Extended',
    name: 'Apple AI 学習管理',
    provider: 'Apple',
    role: 'ai-training',
    roleLabel: 'AI学習・生成AI利用',
    description:
      'Apple Intelligence等の基盤モデル学習にコンテンツを利用するかを制御する専用トークン。',
    officialDocNote:
      '拒否してもApplebotによるSiri・Spotlight・Safari検索の掲載自体には影響しません。',
  },
];

interface RobotsRule {
  directive: 'allow' | 'disallow';
  pattern: string;
  rawLine: string;
}

interface RobotsGroup {
  agents: string[];
  rules: RobotsRule[];
}

export interface ParsedRobotsFile {
  groups: RobotsGroup[];
  sitemaps: string[];
}

export function parseRobotsTxt(content: string): ParsedRobotsFile {
  const lines = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n');
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];

  let currentGroup: RobotsGroup | null = null;
  let seenRuleInGroup = false;

  for (const originalLine of lines) {
    const noComment = originalLine.split('#')[0].trim();
    if (!noComment) continue;

    const colonIdx = noComment.indexOf(':');
    if (colonIdx === -1) continue;

    const key = noComment.slice(0, colonIdx).trim().toLowerCase();
    const value = noComment.slice(colonIdx + 1).trim();

    if (key === 'sitemap') {
      if (value && !sitemaps.includes(value)) {
        sitemaps.push(value);
      }
      continue;
    }

    if (key === 'user-agent') {
      if (!currentGroup || seenRuleInGroup) {
        currentGroup = { agents: [], rules: [] };
        groups.push(currentGroup);
        seenRuleInGroup = false;
      }
      if (value) {
        currentGroup.agents.push(value.toLowerCase());
      }
      continue;
    }

    if (key === 'allow' || key === 'disallow') {
      if (!currentGroup) {
        currentGroup = { agents: ['*'], rules: [] };
        groups.push(currentGroup);
      }
      seenRuleInGroup = true;
      currentGroup.rules.push({
        directive: key,
        pattern: value,
        rawLine: `${key === 'allow' ? 'Allow' : 'Disallow'}: ${value}`,
      });
    }
  }

  return { groups, sitemaps };
}

function escapeRegex(text: string): string {
  return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

function matchesRobotsPattern(path: string, pattern: string): boolean {
  if (pattern === '') return false;
  if (pattern.length > 512) return path.startsWith(pattern.slice(0, 512));
  const endsWithAnchor = pattern.endsWith('$');
  const core = (endsWithAnchor ? pattern.slice(0, -1) : pattern).replace(/\*+/g, '*');
  const regexStr =
    '^' + core.split('*').map(escapeRegex).join('.*') + (endsWithAnchor ? '$' : '');
  try {
    return new RegExp(regexStr).test(path);
  } catch {
    return path.startsWith(pattern);
  }
}

export function evaluateBotAgainstRobots(
  parsed: ParsedRobotsFile,
  bot: BotDefinition,
  targetPath: string
): BotAccessResult {
  const pathToCheck = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  const targetUa = bot.userAgent.toLowerCase();

  // RFC 9309: exact/specific User-Agent group takes precedence over '*' wildcard group
  const specificRules: RobotsRule[] = [];
  const wildcardRules: RobotsRule[] = [];
  let matchedSpecificAgent: string | null = null;

  for (const group of parsed.groups) {
    const exactMatch = group.agents.find((a) => a === targetUa);
    if (exactMatch) {
      matchedSpecificAgent = bot.userAgent;
      specificRules.push(...group.rules);
    } else if (group.agents.includes('*')) {
      wildcardRules.push(...group.rules);
    }
  }

  const activeRules = matchedSpecificAgent ? specificRules : wildcardRules;
  const matchedAgent = matchedSpecificAgent ?? (wildcardRules.length > 0 ? '*' : null);

  if (!matchedAgent || activeRules.length === 0) {
    return {
      userAgent: bot.userAgent,
      name: bot.name,
      provider: bot.provider,
      role: bot.role,
      roleLabel: bot.roleLabel,
      status: 'unspecified',
      matchedAgent: null,
      matchedRule: null,
      note: '個別ルール記載なし（既定で巡回許可）',
    };
  }

  // RFC 9309 longest-match precedence; on equal length, Allow wins over Disallow
  let winningRule: RobotsRule | null = null;
  let winningLength = -1;

  for (const rule of activeRules) {
    if (rule.directive === 'disallow' && rule.pattern === '') {
      if (0 > winningLength || (0 === winningLength && winningRule?.directive === 'disallow')) {
        winningRule = { directive: 'allow', pattern: '', rawLine: 'Disallow: (空＝許可)' };
        winningLength = 0;
      }
      continue;
    }

    if (matchesRobotsPattern(pathToCheck, rule.pattern)) {
      const len = rule.pattern.length;
      if (
        len > winningLength ||
        (len === winningLength &&
          rule.directive === 'allow' &&
          winningRule?.directive === 'disallow')
      ) {
        winningRule = rule;
        winningLength = len;
      }
    }
  }

  if (!winningRule) {
    return {
      userAgent: bot.userAgent,
      name: bot.name,
      provider: bot.provider,
      role: bot.role,
      roleLabel: bot.roleLabel,
      status: matchedSpecificAgent ? 'allowed' : 'unspecified',
      matchedAgent,
      matchedRule: null,
      note: matchedSpecificAgent
        ? `${matchedAgent} の指定内で対象パスは許可されています`
        : '対象パスに該当する制限なし（既定で許可）',
    };
  }

  const blocked = winningRule.directive === 'disallow';
  return {
    userAgent: bot.userAgent,
    name: bot.name,
    provider: bot.provider,
    role: bot.role,
    roleLabel: bot.roleLabel,
    status: blocked ? 'blocked' : 'allowed',
    matchedAgent,
    matchedRule: winningRule.rawLine,
    note: blocked
      ? `${matchedAgent} のルール（${winningRule.rawLine}）により巡回拒否`
      : `${matchedAgent} のルール（${winningRule.rawLine}）により許可`,
  };
}

export function analyzeRobotsTxt(params: {
  robotsUrl: string;
  found: boolean;
  httpStatus: number | null;
  error: string | null;
  rawText: string;
  targetPath: string;
}): RobotsAnalysis {
  const parsed = params.found ? parseRobotsTxt(params.rawText) : { groups: [], sitemaps: [] };
  const bots = BOT_DEFINITIONS.map((def) =>
    evaluateBotAgainstRobots(parsed, def, params.targetPath)
  );

  return summarizeRobotsAccess({
    url: params.robotsUrl,
    found: params.found,
    httpStatus: params.httpStatus,
    error: params.error,
    rawSnippet: params.rawText.slice(0, 3000),
    sitemaps: parsed.sitemaps,
    bots,
  });
}

// Use the same evidence when reading an older report. rawSnippet can be truncated,
// so keep its original per-bot decisions whenever the rules were available.
export function summarizeRobotsAccess(robots: Omit<RobotsAnalysis, 'summary'>): RobotsAnalysis {
  const known = robots.found || robots.httpStatus === 404 || robots.httpStatus === 410;
  const bots = known ? robots.bots : robots.bots.map((bot): BotAccessResult => ({
    ...bot,
    status: 'unknown',
    matchedAgent: null,
    matchedRule: null,
    note: 'robots.txt の内容を確認できず、適用されるルールは不明です。',
  }));
  const searchBots = bots.filter((b) => b.role === 'search');
  const aiSearchBots = bots.filter((b) => b.role === 'ai-search');
  const aiUserBots = bots.filter((b) => b.role === 'ai-user');
  const aiTrainingBots = bots.filter((b) => b.role === 'ai-training');

  const countAllowed = (group: BotAccessResult[]) =>
    known ? group.filter((b) => b.status === 'allowed' || b.status === 'unspecified').length : null;

  return {
    ...robots,
    bots,
    summary: {
      searchAllowed: countAllowed(searchBots),
      searchTotal: searchBots.length,
      aiSearchAllowed: countAllowed(aiSearchBots),
      aiSearchTotal: aiSearchBots.length,
      aiUserAllowed: countAllowed(aiUserBots),
      aiUserTotal: aiUserBots.length,
      aiTrainingBlocked: known ? aiTrainingBots.filter((b) => b.status === 'blocked').length : null,
      aiTrainingTotal: aiTrainingBots.length,
      hasAccidentalAiSearchBlock: aiSearchBots.some((b) => b.status === 'blocked'),
    },
  };
}

export function formatBotCount(count: number | null, total: number, suffix = ''): string {
  return count === null ? '判定不能' : `${count} / ${total}${suffix}`;
}

export function getBlockedSearchBots(robots: RobotsAnalysis): BotAccessResult[] {
  return robots.bots.filter(bot =>
    (bot.role === 'search' || bot.role === 'ai-search') && bot.status === 'blocked'
  );
}

export function robotsEvidenceNote(robots: RobotsAnalysis, isManual = false): string {
  if (robots.found) return '入力または取得した robots.txt のルールで判定しています。';
  if (robots.summary.searchAllowed !== null) {
    return `HTTP ${robots.httpStatus}。robots.txt は見つかりませんでした。このファイルによる巡回制限はありません。`;
  }
  if (isManual) return 'robots.txt が未入力です。設定を貼り付けると巡回可否を確認できます。';
  if (robots.httpStatus !== null && robots.httpStatus >= 400 && robots.httpStatus < 500 && robots.httpStatus !== 429) {
    return `HTTP ${robots.httpStatus} のため設定内容は判定不能です。Googleは429以外の4xx応答を巡回制限なしとして扱います。`;
  }
  if (robots.httpStatus !== null) {
    return `robots.txt の応答（HTTP ${robots.httpStatus}）から巡回ルールを確認できませんでした。応答内容を確認し、再診断してください。`;
  }
  return 'robots.txt を取得できませんでした。接続を確認してから、もう一度診断してください。';
}

export function getPresetBotPolicies(
  preset: Exclude<RobotsGeneratorConfig['preset'], 'custom'>
): Record<string, 'allow' | 'disallow'> {
  const policies: Record<string, 'allow' | 'disallow'> = {};
  for (const bot of BOT_DEFINITIONS) {
    if (preset === 'allow-all') {
      policies[bot.userAgent] = 'allow';
    } else if (preset === 'block-training-allow-search') {
      policies[bot.userAgent] = bot.role === 'ai-training' ? 'disallow' : 'allow';
    } else {
      policies[bot.userAgent] = bot.role === 'search' ? 'allow' : 'disallow';
    }
  }
  return policies;
}

export function extractWildcardDisallowPaths(rawRobotsTxt: string): string[] {
  if (!rawRobotsTxt.trim()) return [];
  const parsed = parseRobotsTxt(rawRobotsTxt);
  const paths: string[] = [];
  for (const group of parsed.groups) {
    if (!group.agents.includes('*')) continue;
    for (const rule of group.rules) {
      if (rule.directive === 'disallow' && rule.pattern.trim().length > 0) {
        const clean = rule.pattern.trim();
        if (!paths.includes(clean)) {
          paths.push(clean);
        }
      }
    }
  }
  return paths;
}

export function generateRobotsTxt(config: RobotsGeneratorConfig): string {
  const includeComments = Boolean(config.includeComments);
  const lines: string[] = [];

  if (includeComments) {
    lines.push(
      '# Search and AI crawler access policy',
      '# Note: Changes may take up to 24 hours to be reflected by crawlers',
      ''
    );
  }

  lines.push('User-agent: *', 'Allow: /');

  const cleanPaths = config.disallowPaths
    .map((p) => p.replace(/[\r\n#].*$/g, '').trim())
    .filter((p) => p.length > 0)
    .map((p) => (p.startsWith('/') ? p : `/${p}`));

  for (const path of cleanPaths) {
    lines.push(`Disallow: ${path}`);
  }

  const aiSearchBots = BOT_DEFINITIONS.filter((b) => b.role === 'ai-search');
  const aiUserBots = BOT_DEFINITIONS.filter((b) => b.role === 'ai-user');
  const aiTrainingBots = BOT_DEFINITIONS.filter((b) => b.role === 'ai-training');

  lines.push('');
  if (includeComments) {
    lines.push('# AI Search & Citation Bots');
  }
  for (const bot of aiSearchBots) {
    const policy = config.botPolicies[bot.userAgent] ?? 'allow';
    lines.push(`User-agent: ${bot.userAgent}`);
    lines.push(policy === 'disallow' ? 'Disallow: /' : 'Allow: /');
    lines.push('');
  }

  if (includeComments) {
    lines.push('# User-Triggered Fetchers');
  }
  for (const bot of aiUserBots) {
    const policy = config.botPolicies[bot.userAgent] ?? 'allow';
    lines.push(`User-agent: ${bot.userAgent}`);
    lines.push(policy === 'disallow' ? 'Disallow: /' : 'Allow: /');
    lines.push('');
  }

  if (includeComments) {
    lines.push('# AI Training & Model Data Controls');
  }
  for (const bot of aiTrainingBots) {
    const policy = config.botPolicies[bot.userAgent] ?? 'disallow';
    lines.push(`User-agent: ${bot.userAgent}`);
    lines.push(policy === 'disallow' ? 'Disallow: /' : 'Allow: /');
    lines.push('');
  }

  const sitemap = config.sitemapUrl.replace(/[\r\n#]+.*$/g, '').trim();
  if (sitemap) {
    lines.push(`Sitemap: ${sitemap}`);
  }

  return lines.join('\n').trim() + '\n';
}
