const PRODUCT_ID = 'oR_0RwhAkuDpTKPt9OqKWw==';
const VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';
const HEADERS = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
};

function json(body, status) {
    return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

export async function onRequestPost({ request }) {
    let body;
    try {
        body = await request.json();
    } catch {
        return json({ success: false, message: 'Expected a JSON request.' }, 400);
    }

    const licenseKey = typeof body?.license_key === 'string' ? body.license_key.trim() : '';
    if (!licenseKey || body?.product_id !== PRODUCT_ID) {
        return json({ success: false, message: 'A license key and the matching product ID are required.' }, 400);
    }

    let response;
    try {
        response = await fetch(VERIFY_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                Accept: 'application/json',
            },
            body: new URLSearchParams({
                product_id: body.product_id,
                license_key: licenseKey,
                increment_uses_count: 'false',
            }),
            redirect: 'manual',
        });
    } catch {
        return json({ success: false, message: 'Could not reach Gumroad. Please try again.', error: 'upstream_unreachable' }, 502);
    }

    try {
        const data = await response.json();
        // A rejected key is a completed check, not a browser resource error.
        const status = response.status === 404 && data?.success === false ? 200 : response.status;
        return json(data, status);
    } catch {
        return json({
            success: false,
            message: 'Could not verify the license with Gumroad. Please try again.',
            error: 'upstream_non_json',
            upstream_status: response.status,
        }, 502);
    }
}
