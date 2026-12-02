/**
 * Cloudflare Pages Function — Zero-secret CORS-safe proxy to Polar.sh Customer Portal Validate API.
 * Runs within Cloudflare Pages Functions free tier (100,000 requests/day).
 */
export async function onRequestPost(context) {
    try {
        const body = await context.request.json();
        const { key, organization_id, benefit_id } = body || {};
        if (!key || !organization_id) {
            return new Response(JSON.stringify({ error: 'key and organization_id are required' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' },
            });
        }

        const polarPayload = { key, organization_id };
        if (benefit_id) polarPayload.benefit_id = benefit_id;

        const polarRes = await fetch('https://api.polar.sh/v1/customer-portal/license-keys/validate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Polar-Version': '2026-10',
            },
            body: JSON.stringify(polarPayload),
        });

        const data = await polarRes.text();
        return new Response(data, {
            status: polarRes.status,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
            },
        });
    } catch (err) {
        return new Response(JSON.stringify({ error: 'Proxy validation failed', detail: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
}
