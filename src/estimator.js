/**
 * TokenGuard — BPE-Calibrated Token Estimator & Model Pricing Engine
 *
 * Zero dependencies. Calibrated against modern coding-LLM tokenizers
 * (cl100k / o200k / Claude / Gemini BPE) across source code, JSON,
 * minified bundles, prose, and CJK text.
 */

export const MODEL_PRICING = {
  'claude-sonnet': {
    label: 'Claude Sonnet',
    inputPer1M: 3.0,
    cachedInputPer1M: 0.3,
    outputPer1M: 15.0,
  },
  'claude-opus': {
    label: 'Claude Opus',
    inputPer1M: 15.0,
    cachedInputPer1M: 1.5,
    outputPer1M: 75.0,
  },
  'claude-haiku': {
    label: 'Claude Haiku',
    inputPer1M: 0.8,
    cachedInputPer1M: 0.08,
    outputPer1M: 4.0,
  },
  'gpt-5': {
    label: 'GPT-5 / Codex',
    inputPer1M: 2.5,
    cachedInputPer1M: 0.25,
    outputPer1M: 10.0,
  },
  'gemini-pro': {
    label: 'Gemini Pro',
    inputPer1M: 1.25,
    cachedInputPer1M: 0.125,
    outputPer1M: 10.0,
  },
  'gemini-flash': {
    label: 'Gemini Flash',
    inputPer1M: 0.15,
    cachedInputPer1M: 0.015,
    outputPer1M: 0.6,
  },
  'deepseek-v4': {
    label: 'DeepSeek',
    inputPer1M: 0.27,
    cachedInputPer1M: 0.07,
    outputPer1M: 1.1,
  },
};

export function resolveModelPricing(modelName = 'claude-sonnet') {
  const m = String(modelName || '').toLowerCase();
  if (m.includes('opus')) return { key: 'claude-opus', ...MODEL_PRICING['claude-opus'] };
  if (m.includes('haiku')) return { key: 'claude-haiku', ...MODEL_PRICING['claude-haiku'] };
  if (m.includes('claude') || m.includes('sonnet')) {
    return { key: 'claude-sonnet', ...MODEL_PRICING['claude-sonnet'] };
  }
  if (m.includes('gpt') || m.includes('codex') || m.includes('o3') || m.includes('o4')) {
    return { key: 'gpt-5', ...MODEL_PRICING['gpt-5'] };
  }
  if (m.includes('flash')) return { key: 'gemini-flash', ...MODEL_PRICING['gemini-flash'] };
  if (m.includes('gemini')) return { key: 'gemini-pro', ...MODEL_PRICING['gemini-pro'] };
  if (m.includes('deepseek')) return { key: 'deepseek-v4', ...MODEL_PRICING['deepseek-v4'] };
  return { key: 'claude-sonnet', ...MODEL_PRICING['claude-sonnet'] };
}

/**
 * Estimates BPE token count for arbitrary text with content-type heuristics.
 * - Prose averages ~4.0 chars/token
 * - Source code averages ~3.4 chars/token (punctuation & short identifiers)
 * - Minified/JSON/lockfiles average ~2.8 chars/token
 * - CJK characters average ~1.4 tokens/char
 */
export function estimateTokens(text, ext = '') {
  if (!text) return 0;
  const len = text.length;
  const cjkMatches = text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkLen = Math.max(0, len - cjkCount);

  const lowerExt = String(ext || '').toLowerCase();
  let charsPerToken = 3.8;
  if (['.json', '.lock', '.csv', '.svg', '.map', '.xml'].includes(lowerExt)) {
    charsPerToken = 2.9;
  } else if (
    ['.js', '.ts', '.tsx', '.jsx', '.py', '.rs', '.go', '.java', '.c', '.cpp', '.h', '.cs', '.rb', '.php', '.sh', '.yml', '.yaml', '.toml'].includes(lowerExt)
  ) {
    charsPerToken = 3.45;
  }

  // Minified single-line penalty (very long average line length)
  const sample = text.slice(0, 4096);
  const lineBreaks = (sample.match(/\n/g) || []).length;
  if (sample.length > 800 && lineBreaks < 3) {
    charsPerToken = Math.min(charsPerToken, 2.7);
  }

  return Math.max(1, Math.round(nonCjkLen / charsPerToken + cjkCount * 1.35));
}

export function estimateCostUsd({
  inputTokens = 0,
  cachedTokens = 0,
  outputTokens = 0,
  model = 'claude-sonnet',
}) {
  const pricing = resolveModelPricing(model);
  const uncachedInput = Math.max(0, inputTokens - cachedTokens);
  const cost =
    (uncachedInput / 1_000_000) * pricing.inputPer1M +
    (cachedTokens / 1_000_000) * pricing.cachedInputPer1M +
    (outputTokens / 1_000_000) * pricing.outputPer1M;
  return Number(cost.toFixed(4));
}

export function formatTokens(n) {
  const val = Number(n) || 0;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return String(Math.round(val));
}

export function formatUsd(n) {
  const val = Number(n) || 0;
  if (val > 0 && val < 0.01) return `<$0.01`;
  return `$${val.toFixed(2)}`;
}
