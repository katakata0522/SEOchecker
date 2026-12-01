import type {
  BotAccessResult,
  BotDefinition,
  RobotsAnalysis,
  RobotsGeneratorConfig,
  RedirectHop,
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
      '許可するとGoogleが本文を巡回できます。検索登録やAIによる概要への掲載は別途決まります。',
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
      'AnthropicはClaude-Userに対するrobots.txtの拒否を尊重すると説明しています。',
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
      '学習用データ収集の設定です。ChatGPT検索の巡回はOAI-SearchBotで個別に指定します。',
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
      'Anthropicは共通の学習シグナル __usage_ai-training を段階導入しています。ClaudeBotの個別指定を優先します。',
  },
  {
    userAgent: 'Google-Extended',
    name: 'Google 生成AI製品の利用管理',
    provider: 'Google',
    role: 'ai-training',
    roleLabel: 'AI学習・生成AI利用',
    description:
      'Gemini等の次世代モデル学習およびGeminiアプリ・Vertex AIでの根拠参照（グラウンディング）への利用を管理する専用トークン。',
    officialDocNote:
      'Googleが収集したデータのGemini学習・対象製品での根拠参照を制御します。検索内のAI機能には別の設定があります。',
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
      '設定の対象はCommon Crawlによる公開データセットの収集です。収録後の学習利用は計測していません。',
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
      'Applebotが集めたデータの基盤モデル学習への利用を制御します。Applebotの検索巡回とは別の指定です。',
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
  const lines = content.replace(/^\uFEFF/, '').split(/\r\n|[\r\n]/);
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
      if (!currentGroup) continue;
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

function normalizeRobotsPath(path: string): string {
  return path.replace(/%[\da-f]{2}|[^\x00-\x7f]/giu, (part) => {
    if (!part.startsWith('%')) return encodeURIComponent(part.length === 1 && /[\uD800-\uDFFF]/.test(part) ? '\uFFFD' : part);
    const character = String.fromCharCode(parseInt(part.slice(1), 16));
    return /^[A-Za-z0-9._~-]$/.test(character) ? character : part.toUpperCase();
  });
}

function matchesRobotsPattern(path: string, rule: string): boolean {
  if (!rule) return false;
  const anchored = rule.endsWith('$');
  const pattern = anchored ? rule.slice(0, -1) : rule;
  const parts = pattern.split('*');
  if (parts.length === 1) return anchored ? path === pattern : path.startsWith(pattern);
  const first = parts.shift()!;
  const last = parts.pop()!;
  if (!path.startsWith(first)) return false;
  let offset = first.length;
  for (const part of parts) {
    if (!part) continue;
    const match = path.indexOf(part, offset);
    if (match < 0) return false;
    offset = match + part.length;
  }
  return anchored ? path.endsWith(last) && path.length - last.length >= offset : path.indexOf(last, offset) >= 0;
}

function selectRobotsRule(rules: RobotsRule[], pathToCheck: string): RobotsRule | null {
  // RFC 9309 longest-match precedence; on equal length, Allow wins over Disallow
  let winningRule: RobotsRule | null = null;
  let winningLength = -1;

  for (const rule of rules) {
    if (rule.directive === 'disallow' && rule.pattern === '') {
      if (0 > winningLength || (0 === winningLength && winningRule?.directive === 'disallow')) {
        winningRule = { directive: 'allow', pattern: '', rawLine: 'Disallow: (空＝許可)' };
        winningLength = 0;
      }
      continue;
    }

    const pattern = normalizeRobotsPath(rule.pattern);
    if (pathToCheck !== '/robots.txt' && matchesRobotsPattern(pathToCheck, pattern)) {
      const len = pattern.replace(/%[\dA-F]{2}/g, 'x').length;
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

  return winningRule;
}

// Google treats a version suffix and a trailing wildcard as equivalent product tokens.
function policyAgentKey(agent: string): string {
  const key = agent.toLowerCase();
  const base = key.replace(/(?:\/[^\s]*|\*)$/, '');
  return BOT_DEFINITIONS.some(bot => bot.provider === 'Google' && bot.userAgent.toLowerCase() === base) ? base : key;
}

export function evaluateBotAgainstRobots(
  parsed: ParsedRobotsFile,
  bot: BotDefinition,
  targetPath: string
): BotAccessResult {
  const pathToCheck = normalizeRobotsPath(targetPath.startsWith('/') ? targetPath : `/${targetPath}`);
  const targetUa = bot.userAgent.toLowerCase();

  // RFC 9309: exact/specific User-Agent group takes precedence over '*' wildcard group
  const specificRules: RobotsRule[] = [];
  const wildcardRules: RobotsRule[] = [];
  let matchedSpecificAgent: string | null = null;
  const trainingGroups = parsed.groups.filter(g => g.agents.includes('__usage_ai-training'));

  for (const group of parsed.groups) {
    const exactMatch = group.agents.find((a) => policyAgentKey(a) === targetUa);
    if (exactMatch) {
      matchedSpecificAgent = bot.userAgent;
      specificRules.push(...group.rules);
    } else if (group.agents.includes('*')) {
      wildcardRules.push(...group.rules);
    }
  }

  const activeRules = matchedSpecificAgent ? specificRules : wildcardRules;
  let matchedAgent = matchedSpecificAgent ?? (wildcardRules.length ? '*' : null);
  let winningRule = selectRobotsRule(activeRules, pathToCheck);
  // A training preference cannot grant access to a path closed to the crawler.
  if (!matchedSpecificAgent && targetUa === 'claudebot' && winningRule?.directive !== 'disallow') {
    const trainingRule = selectRobotsRule(trainingGroups.flatMap(group => group.rules), pathToCheck);
    if (trainingRule) {
      matchedAgent = '__usage_ai-training';
      winningRule = trainingRule;
    }
  }

  if (!matchedAgent) {
    return {
      userAgent: bot.userAgent,
      name: bot.name,
      provider: bot.provider,
      role: bot.role,
      roleLabel: bot.roleLabel,
      status: 'unspecified',
      matchedAgent: null,
      matchedRule: null,
      note: '該当するルールなし（設定上は許可）',
    };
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
    note: matchedAgent === '__usage_ai-training'
      ? '共通の学習シグナル（' + winningRule.rawLine + '）による学習利用の' + (blocked ? '拒否' : '許可') + '指定です。'
      : blocked
      ? `${matchedAgent} のルール（${winningRule.rawLine}）により拒否指定`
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
  truncated?: boolean;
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
    sourceText: params.found && !params.truncated ? params.rawText : undefined,
    truncated: params.truncated,
    sitemaps: parsed.sitemaps,
    bots,
  });
}

// Use the same evidence when reading an older report. rawSnippet can be truncated,
// so keep its original per-bot decisions whenever the rules were available.
export function summarizeRobotsAccess(robots: Omit<RobotsAnalysis, 'summary'>): RobotsAnalysis {
  const known = !robots.truncated && (robots.found || robots.httpStatus === 404 || robots.httpStatus === 410);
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

export function botPolicyNote(userAgent: string): string {
  return BOT_DEFINITIONS.find(bot => bot.userAgent === userAgent)?.officialDocNote ?? '';
}

export function formatBotCount(count: number | null, total: number, suffix = ''): string {
  return count === null ? '判定不能' : `${count} / ${total}${suffix}`;
}

export function redirectCrawlIssue(chain?: RedirectHop[]) {
  const earlier = chain?.slice(0, -1) ?? [];
  const blocked = earlier.filter(hop => hop.blockedSearchBots?.length);
  const unknown = earlier.filter(hop => hop.blockedSearchBots === null);
  if (!blocked.length && !unknown.length) return null;
  const detail = [...blocked.map(hop => hop.url + ' で ' + hop.blockedSearchBots!.join('・') + ' を拒否'),
    ...unknown.map(hop => hop.url + ' の巡回設定は判定不能')].join('。');
  return { blocked: blocked.length > 0, headline: blocked.length ? '転送元で検索ボットの巡回が拒否されています' : '転送元の巡回可否は判定不能です', detail };
}

export function getBlockedSearchBots(robots: RobotsAnalysis): BotAccessResult[] {
  return robots.bots.filter(bot =>
    (bot.role === 'search' || bot.role === 'ai-search') && bot.status === 'blocked'
  );
}

export function robotsEvidenceNote(robots: RobotsAnalysis, isManual = false): string {
  if (robots.truncated) return 'robots.txt が取得上限（500 KiB）を超えています。全文を確認できず、巡回ルールは判定不能です。';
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

interface SourceGroup {
  agents: string[];
  lines: string[];
}

// Preserve comments, extension directives and unlisted agents when editing an existing file.
function readSourceGroups(text: string) {
  const preamble: string[] = [];
  const groups: SourceGroup[] = [];
  const sitemaps: string[] = [];
  let group: SourceGroup | undefined;
  let hasRule = false;
  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n|[\r\n]/)) {
    const directive = line.split('#', 1)[0].trim();
    const agent = /^user-agent\s*:\s*(\S+)/i.exec(directive);
    if (agent) {
      if (!group || hasRule) {
        group = { agents: [], lines: [] };
        groups.push(group);
        hasRule = false;
      }
      group.agents.push(agent[1]);
      const comment = line.indexOf('#');
      if (comment >= 0) group.lines.push(line.slice(comment));
    } else if (/^sitemap\s*:/i.test(directive)) {
      sitemaps.push(line);
    } else {
      (group?.lines ?? preamble).push(line);
      if (/^(allow|disallow)\s*:/i.test(directive)) hasRule = true;
    }
  }
  return { groups, preamble, sitemaps };
}

export function generateRobotsTxt(config: RobotsGeneratorConfig): string {
  const source = config.existingText ?? '';
  const paths = [...new Set(config.disallowPaths
    .map(p => p.split(/[\r\n#]/, 1)[0].trim()).filter(Boolean)
    .map(p => p.startsWith('/') ? p : '/' + p))];
  const inherited = extractWildcardDisallowPaths(source);
  const addedPaths = paths.filter(p => !inherited.includes(p));
  const removedPaths = inherited.filter(p => !paths.includes(p));
  const original = readSourceGroups(source);
  const sitemap = config.sitemapUrl.split(/[\r\n#]/, 1)[0].trim();
  const firstSitemap = parseRobotsTxt(source).sitemaps[0] ?? '';
  if (source && !Object.keys(config.botPolicies).length && !addedPaths.length &&
      !removedPaths.length && sitemap === firstSitemap && !config.includeComments) return source;

  const output: string[] = config.includeComments ? ['# Search and AI crawler access policy'] : [];
  output.push(...original.preamble);
  const wildcardRules = original.groups.filter(g => g.agents.includes('*')).flatMap(g => g.lines)
    .filter(line => /^(allow|disallow)\s*:/i.test(line.trim()));
  const knownAgents = new Set(original.groups.flatMap(g => g.agents.map(policyAgentKey)));
  const policies = new Map(Object.entries(config.botPolicies).map(([ua, policy]) => [policyAgentKey(ua), policy]));
  if (!knownAgents.has('*')) original.groups.unshift({ agents: ['*'], lines: [] });
  for (const bot of BOT_DEFINITIONS) {
    const ua = bot.userAgent.toLowerCase();
    if (!policies.has(ua) || knownAgents.has(ua)) continue;
    if (bot.role === 'search' && policies.get(ua) === 'allow' && !wildcardRules.some(line => /^disallow\s*:\s*\/\s*(?:#.*)?$/i.test(line.trim()))) continue;
    original.groups.push({ agents: [bot.userAgent], lines: [...wildcardRules] });
  }

  for (const group of original.groups) {
    // Split shared groups only when their resulting directives differ.
    const variants = new Map<string, string[]>();
    for (const agent of group.agents) {
      const policy = policies.get(policyAgentKey(agent));
      const common = agent === '*';
      const rules: string[] = [];
      for (const line of group.lines) {
        if (!line.trim()) continue;
        const rule = /^(allow|disallow)\s*:\s*([^#]*)/i.exec(line.trim());
        if (rule) {
          const value = rule[2].trim();
          if (policy === 'disallow') continue;
          if (policy === 'allow' && rule[1].toLowerCase() === 'disallow' && value === '/' && !paths.includes('/')) continue;
          if ((common || policy === 'allow') && rule[1].toLowerCase() === 'disallow' && removedPaths.includes(value)) continue;
          if ((common || policy === 'allow' || addedPaths.includes('/')) && rule[1].toLowerCase() === 'allow' && value === '/' && paths.includes('/')) continue;
        }
        rules.push(line);
      }
      if (policy === 'disallow') {
        rules.push('Disallow: /');
      } else {
        const commonPaths = common || policy === 'allow' ? paths : addedPaths;
        if (policy === 'allow' && !paths.includes('/') && !rules.some(line => /^(allow|disallow)\s*:\s*\/\s*(?:#.*)?$/i.test(line.trim()))) rules.unshift('Allow: /');
        for (const p of commonPaths) {
          if (!rules.some(line => line.split('#', 1)[0].trim().replace(/^disallow\s*:\s*/i, 'Disallow: ') === 'Disallow: ' + p)) {
            rules.push('Disallow: ' + p);
          }
        }
        if (!rules.some(line => /^(allow|disallow)\s*:/i.test(line.trim()))) rules.push('Allow: /');
      }
      const body = rules.join('\n');
      variants.set(body, [...(variants.get(body) ?? []), agent]);
    }
    for (const [body, agents] of variants) output.push(...agents.map(a => 'User-agent: ' + a), body, '');
  }
  const sitemapLines = original.sitemaps.slice();
  if (sitemap !== firstSitemap || !sitemapLines.length) {
    sitemapLines.splice(0, 1, ...(sitemap ? ['Sitemap: ' + sitemap] : []));
  }
  return [...output, ...sitemapLines].join('\n').trim() + '\n';
}
