import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateTokens,
  estimateCostUsd,
  resolveModelPricing,
  formatTokens,
  formatUsd,
} from '../src/estimator.js';

test('estimateTokens distinguishes code, JSON, minified bundles, and CJK', () => {
  const prose = 'Hello world this is a normal English sentence for estimation.';
  const json = '{"a":1,"b":2,"c":3,"d":4,"e":5,"f":6,"g":7,"h":8,"i":9,"j":10}';
  const cjk = '这是一段用于测试中文字符估算准确度的文本内容';
  assert.ok(estimateTokens(prose, '.md') > 10);
  assert.ok(estimateTokens(json, '.json') > estimateTokens(prose, '.md'));
  assert.ok(estimateTokens(cjk, '.md') >= 20);
});

test('estimateCostUsd applies cached input discounts accurately', () => {
  const uncached = estimateCostUsd({ inputTokens: 1_000_000, cachedTokens: 0, outputTokens: 0, model: 'claude-sonnet' });
  const cached = estimateCostUsd({ inputTokens: 1_000_000, cachedTokens: 900_000, outputTokens: 0, model: 'claude-sonnet' });
  assert.equal(uncached, 3);
  assert.ok(cached < 0.6);
});

test('resolveModelPricing maps common model aliases', () => {
  assert.equal(resolveModelPricing('claude-opus-4.5').key, 'claude-opus');
  assert.equal(resolveModelPricing('gpt-5-codex').key, 'gpt-5');
  assert.equal(resolveModelPricing('gemini-3-flash').key, 'gemini-flash');
  assert.equal(resolveModelPricing('deepseek-v4').key, 'deepseek-v4');
});

test('formatTokens and formatUsd render readable compact strings', () => {
  assert.equal(formatTokens(842_400), '842.4K');
  assert.equal(formatTokens(1_500_000), '1.50M');
  assert.equal(formatUsd(2.172), '$2.17');
  assert.equal(formatUsd(0.002), '<$0.01');
});
