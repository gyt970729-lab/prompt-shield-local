import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestPost } from '../functions/api/validate-license.js';
import { GUMROAD_CONFIG, loadSavedLicense, validateLicenseKey } from '../public/js/polar.js';

const productId = 'oR_0RwhAkuDpTKPt9OqKWw==';
const invalidResponse = { success: false, message: 'That license does not exist.' };
const request = (body) => new Request('https://example.test/api/validate-license', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
});

test('proxy uses form encoding, disables counting and returns the rejection JSON without an HTTP load error', async (t) => {
    const upstream = t.mock.method(globalThis, 'fetch', async (url, init) => {
        assert.equal(url, 'https://api.gumroad.com/v2/licenses/verify');
        assert.equal(init.method, 'POST');
        assert.equal(init.headers['Content-Type'], 'application/x-www-form-urlencoded');
        assert.equal(init.redirect, 'error');
        assert.deepEqual(Object.fromEntries(init.body), {
            product_id: productId, license_key: 'TEST +&=', increment_uses_count: 'false',
        });
        return Response.json(invalidResponse, { status: 404 });
    });
    const result = await onRequestPost({ request: request({ product_id: productId, license_key: ' TEST +&= ' }) });
    assert.equal(upstream.mock.callCount(), 1);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await result.json(), invalidResponse);
});

test('proxy does not forward malformed requests or other product IDs', async (t) => {
    const upstream = t.mock.method(globalThis, 'fetch', () => { throw new Error('unexpected upstream call'); });
    assert.equal((await onRequestPost({ request: request({ product_id: 'another-product', license_key: 'TEST' }) })).status, 400);
    assert.equal((await onRequestPost({ request: request({ product_id: productId, license_key: '   ' }) })).status, 400);
    assert.equal(upstream.mock.callCount(), 0);
});

test('client accepts successful Gumroad purchases but not invalid, refunded or charged-back licenses', async (t) => {
    const map = new Map();
    const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) },
    });
    t.after(() => {
        if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
        else delete globalThis.localStorage;
    });
    let payload = invalidResponse;
    const upstream = t.mock.method(globalThis, 'fetch', async (url, init) => {
        assert.equal(url, '/api/validate-license');
        assert.equal(init.method, 'POST');
        assert.deepEqual(JSON.parse(init.body), { product_id: productId, license_key: 'TEST' });
        return Response.json(payload);
    });
    assert.equal(GUMROAD_CONFIG.checkoutUrl, 'https://gytastic0.gumroad.com/l/dutlxt');
    assert.equal((await validateLicenseKey(' ')).valid, false);
    assert.equal(upstream.mock.callCount(), 0);
    assert.deepEqual(await validateLicenseKey(' TEST '), { valid: false, error: invalidResponse.message });
    for (const flag of ['refunded', 'chargebacked']) {
        payload = { success: true, purchase: { [flag]: true } };
        assert.equal((await validateLicenseKey('TEST')).valid, false);
        assert.equal(loadSavedLicense(), null);
    }
    payload = { success: true, purchase: { refunded: false, chargebacked: false } };
    assert.equal((await validateLicenseKey('TEST')).valid, true);
    assert.equal(loadSavedLicense().status, 'granted');
    assert.equal(Object.hasOwn(loadSavedLicense(), 'key'), false);
});
