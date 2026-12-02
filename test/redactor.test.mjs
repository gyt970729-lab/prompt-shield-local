import test from 'node:test';
import assert from 'node:assert/strict';
import { redactText, restoreText, luhnCheck, FREE_ENTITY_LIMIT } from '../public/js/redactor.js';

test('luhnCheck validates real card pattern and rejects random digits', () => {
    assert.equal(luhnCheck('4111-1111-1111-1111'), true);
    assert.equal(luhnCheck('4111-1111-1111-1112'), false);
});

test('redactText masks API keys, JWTs, emails, IPs, SSNs and restores 100% reversibly', () => {
    const input = 'Contact alice@acme.io from 10.0.0.5 with sk-proj-1234567890abcdefghij and AKIAIOSFODNN7EXAMPLE (SSN 123-45-6789).';
    const { redactedText, mapping, stats } = redactText(input, { isPro: true });

    assert.doesNotMatch(redactedText, /alice@acme\.io/);
    assert.doesNotMatch(redactedText, /sk-proj-/);
    assert.doesNotMatch(redactedText, /AKIAIOSFODNN7EXAMPLE/);
    assert.equal(stats.uniqueEntities, 5);

    const { restoredText, restoredCount } = restoreText(redactedText, mapping);
    assert.equal(restoredText, input);
    assert.equal(restoredCount, 5);
});

test('Free plan enforces 10-entity limit while Pro unlocks unlimited + custom terms', () => {
    const manyEmails = Array.from({ length: 13 }, (_, i) => `user${i}@example.com`).join(' ');
    const freeRes = redactText(manyEmails, { isPro: false });
    assert.equal(freeRes.stats.uniqueEntities, FREE_ENTITY_LIMIT);
    assert.equal(freeRes.stats.limitHit, true);
    assert.equal(freeRes.stats.skippedCount, 3);

    const proRes = redactText(manyEmails + ' SecretProjectX', { isPro: true, customTerms: ['SecretProjectX'] });
    assert.equal(proRes.stats.uniqueEntities, 14);
    assert.equal(proRes.stats.limitHit, false);
    assert.doesNotMatch(proRes.redactedText, /SecretProjectX/);
});
