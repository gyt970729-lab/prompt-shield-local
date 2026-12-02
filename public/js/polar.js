/**
 * Polar.sh Client-Side License Key Validation (2026-10 Customer Portal API)
 * Uses same-origin Cloudflare Pages Function (/api/validate-license) with direct Polar fallback.
 */

export const POLAR_CONFIG = {
    organizationId: 'a1274cba-78c3-4103-a9a6-48a6aa4a9f97',
    benefitId: 'fcaba4ab-968c-45ad-b432-b6bc83d6ba41',
    checkoutUrl: 'https://buy.polar.sh/polar_cl_GISG0H2EHCue6oAjLtg37j7CgR1Pn8XcJae2g1iPB8G',
    storageKey: 'promptshield_pro_license_v1',
};

export function loadSavedLicense() {
    try {
        const raw = localStorage.getItem(POLAR_CONFIG.storageKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.status === 'granted' && parsed.key) return parsed;
    } catch {
        // ignore storage errors
    }
    return null;
}

export function clearSavedLicense() {
    try {
        localStorage.removeItem(POLAR_CONFIG.storageKey);
    } catch {
        // ignore
    }
}

export async function validateLicenseKey(key) {
    const cleanKey = String(key || '').trim();
    if (!cleanKey) {
        return { valid: false, error: 'Please enter your Polar license key.' };
    }

    if (POLAR_CONFIG.organizationId === 'YOUR_POLAR_ORGANIZATION_ID') {
        return {
            valid: false,
            error: 'Polar organization_id is not configured yet. Set POLAR_CONFIG in public/js/polar.js after creating your Polar product.',
        };
    }

    const payload = {
        key: cleanKey,
        organization_id: POLAR_CONFIG.organizationId,
    };
    if (POLAR_CONFIG.benefitId && POLAR_CONFIG.benefitId !== 'YOUR_POLAR_BENEFIT_ID') {
        payload.benefit_id = POLAR_CONFIG.benefitId;
    }

    try {
        const res = await fetch('/api/validate-license', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (res.ok && data?.status === 'granted') {
            const saved = {
                key: cleanKey,
                displayKey: data.display_key || cleanKey.slice(0, 8) + '...',
                status: 'granted',
                validatedAt: new Date().toISOString(),
            };
            localStorage.setItem(POLAR_CONFIG.storageKey, JSON.stringify(saved));
            return { valid: true, license: saved };
        }
        return { valid: false, error: data?.detail || data?.error || 'Invalid or expired license key.' };
    } catch (err) {
        return { valid: false, error: `Validation request failed: ${err.message}` };
    }
}
