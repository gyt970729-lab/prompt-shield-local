// Gumroad license verification via the same-origin Cloudflare Pages Function.
export const GUMROAD_CONFIG = {
    productId: 'oR_0RwhAkuDpTKPt9OqKWw==',
    checkoutUrl: 'https://gytastic0.gumroad.com/l/dutlxt',
    storageKey: 'promptshield_gumroad_pro_license_v1',
};

export function loadSavedLicense() {
    try {
        const parsed = JSON.parse(localStorage.getItem(GUMROAD_CONFIG.storageKey));
        if (parsed?.status === 'granted') return parsed;
    } catch {
        // Storage may be unavailable in some browsers.
    }
    return null;
}

export function clearSavedLicense() {
    try {
        localStorage.removeItem(GUMROAD_CONFIG.storageKey);
    } catch {
        // Ignore storage errors.
    }
}

export async function validateLicenseKey(key) {
    const cleanKey = String(key || '').trim();
    if (!cleanKey) {
        return { valid: false, error: 'Please enter your Gumroad license key.' };
    }

    try {
        const res = await fetch('/api/validate-license', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ license_key: cleanKey, product_id: GUMROAD_CONFIG.productId }),
        });
        const data = await res.json();
        if (res.ok && data?.success === true && !data.purchase?.refunded && !data.purchase?.chargebacked) {
            const saved = { status: 'granted', validatedAt: new Date().toISOString() };
            try {
                localStorage.setItem(GUMROAD_CONFIG.storageKey, JSON.stringify(saved));
            } catch {
                // The current tab can still unlock Pro.
            }
            return { valid: true, license: saved };
        }
        if (data?.purchase?.refunded || data?.purchase?.chargebacked) {
            return { valid: false, error: 'This license is no longer valid because the purchase was refunded or charged back.' };
        }
        return {
            valid: false,
            error: typeof data?.message === 'string' && data.message
                ? data.message
                : 'Invalid or expired Gumroad license key.',
        };
    } catch {
        return { valid: false, error: 'Could not verify the license. Please try again.' };
    }
}
