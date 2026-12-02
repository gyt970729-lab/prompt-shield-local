/**
 * PromptShield Local — Pure Client-Side PII & Secret Redaction Engine
 * Zero external dependencies. Deterministic reversible placeholder mapping.
 */

export const FREE_ENTITY_LIMIT = 10;

export function luhnCheck(numStr) {
    const digits = String(numStr).replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) return false;
    let sum = 0;
    let dbl = false;
    for (let i = digits.length - 1; i >= 0; i--) {
        let d = Number(digits[i]);
        if (dbl) {
            d *= 2;
            if (d > 9) d -= 9;
        }
        sum += d;
        dbl = !dbl;
    }
    return sum % 10 === 0;
}

export const BUILTIN_RULES = [
    {
        id: 'private_key',
        label: 'PRIVATE_KEY',
        regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    },
    {
        id: 'jwt',
        label: 'JWT_TOKEN',
        regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    },
    {
        id: 'openai_key',
        label: 'API_KEY',
        regex: /\b(?:sk-proj-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{20,}|sk-ant-[A-Za-z0-9_-]{20,})\b/g,
    },
    {
        id: 'aws_key',
        label: 'AWS_KEY',
        regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    },
    {
        id: 'github_token',
        label: 'GITHUB_TOKEN',
        regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
    },
    {
        id: 'stripe_key',
        label: 'STRIPE_KEY',
        regex: /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
    },
    {
        id: 'bearer_token',
        label: 'BEARER_TOKEN',
        regex: /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/g,
    },
    {
        id: 'email',
        label: 'EMAIL',
        regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    },
    {
        id: 'ipv4',
        label: 'IP_ADDR',
        regex: /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g,
    },
    {
        id: 'ssn',
        label: 'SSN',
        regex: /\b\d{3}-\d{2}-\d{4}\b/g,
    },
    {
        id: 'credit_card',
        label: 'CARD_NUM',
        regex: /\b(?:\d[ -]*?){13,19}\b/g,
        validate: (m) => {
            const digits = m.replace(/\D/g, '');
            return digits.length >= 13 && digits.length <= 16 && luhnCheck(digits);
        },
    },
    {
        id: 'phone',
        label: 'PHONE',
        regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{3,4}[\s.-]\d{4}\b/g,
    },
];

function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function redactText(text, options = {}) {
    const {
        isPro = false,
        enabledRuleIds = BUILTIN_RULES.map((r) => r.id),
        customTerms = [],
        existingMap = null,
    } = options;

    const enabledSet = new Set(enabledRuleIds);
    const valueToToken = new Map();
    const tokenToValue = new Map();
    const labelCounters = new Map();

    if (existingMap && typeof existingMap === 'object') {
        for (const [token, val] of Object.entries(existingMap)) {
            tokenToValue.set(token, val);
            valueToToken.set(val, token);
            const m = token.match(/^\[([A-Z0-9_]+)_(\d+)\]$/);
            if (m) {
                const prev = labelCounters.get(m[1]) || 0;
                labelCounters.set(m[1], Math.max(prev, Number(m[2])));
            }
        }
    }

    const activeRules = BUILTIN_RULES.filter((r) => enabledSet.has(r.id));

    // Add Pro custom terms (exact case-insensitive phrase matching)
    if (isPro && Array.isArray(customTerms)) {
        const cleaned = customTerms.map((t) => String(t).trim()).filter(Boolean);
        if (cleaned.length > 0) {
            cleaned.sort((a, b) => b.length - a.length);
            activeRules.unshift({
                id: 'custom_term',
                label: 'CUSTOM',
                regex: new RegExp(cleaned.map(escapeRegex).join('|'), 'gi'),
            });
        }
    }

    // Collect non-overlapping matches in priority order
    const source = String(text || '');
    const spans = [];

    for (const rule of activeRules) {
        const re = new RegExp(rule.regex.source, rule.regex.flags);
        let match;
        while ((match = re.exec(source)) !== null) {
            const raw = match[0];
            if (!raw) {
                re.lastIndex += 1;
                continue;
            }
            if (rule.validate && !rule.validate(raw)) continue;

            const start = match.index;
            const end = start + raw.length;
            const overlaps = spans.some((s) => !(end <= s.start || start >= s.end));
            if (!overlaps) {
                spans.push({ start, end, raw, label: rule.label, ruleId: rule.id });
            }
        }
    }

    spans.sort((a, b) => a.start - b.start);

    let out = '';
    let cursor = 0;
    let uniqueCount = valueToToken.size;
    let limitHit = false;
    let skippedCount = 0;
    const categoryCounts = {};

    for (const span of spans) {
        out += source.slice(cursor, span.start);
        let token = valueToToken.get(span.raw);

        if (!token) {
            if (!isPro && uniqueCount >= FREE_ENTITY_LIMIT) {
                limitHit = true;
                skippedCount += 1;
                out += span.raw;
                cursor = span.end;
                continue;
            }
            const nextIdx = (labelCounters.get(span.label) || 0) + 1;
            labelCounters.set(span.label, nextIdx);
            token = `[${span.label}_${nextIdx}]`;
            valueToToken.set(span.raw, token);
            tokenToValue.set(token, span.raw);
            uniqueCount += 1;
        }

        categoryCounts[span.label] = (categoryCounts[span.label] || 0) + 1;
        out += token;
        cursor = span.end;
    }

    out += source.slice(cursor);

    return {
        redactedText: out,
        mapping: Object.fromEntries(tokenToValue.entries()),
        stats: {
            uniqueEntities: tokenToValue.size,
            totalReplacements: Object.values(categoryCounts).reduce((a, b) => a + b, 0),
            categoryCounts,
            limitHit,
            skippedCount,
        },
    };
}

export function restoreText(aiReplyText, mapping = {}) {
    let out = String(aiReplyText || '');
    const entries = Object.entries(mapping || {});
    if (entries.length === 0) return { restoredText: out, restoredCount: 0 };

    let restoredCount = 0;
    for (const [token, original] of entries) {
        if (!token) continue;
        const re = new RegExp(escapeRegex(token), 'g');
        out = out.replace(re, () => {
            restoredCount += 1;
            return original;
        });
    }
    return { restoredText: out, restoredCount };
}
