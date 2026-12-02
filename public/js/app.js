import { redactText, restoreText, FREE_ENTITY_LIMIT } from './redactor.js';
import { GUMROAD_CONFIG, loadSavedLicense, clearSavedLicense, validateLicenseKey } from './polar.js';

let currentMapping = {};
let isPro = Boolean(loadSavedLicense());

const $ = (sel) => document.querySelector(sel);

const SAMPLE_PROMPT = `Hi Claude, please debug why our webhook failed for customer Alice Chen (alice.chen@acmecorp.io, +1 415-555-0192).
Server IP: 10.24.8.19 -> 54.183.12.99
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFsaWNlIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
OPENAI_API_KEY=sk-proj-9a8b7c6d5e4f3g2h1i0j9k8l7m6n5o4p
STRIPE_SECRET=sk_live_51N9x8y7z6w5v4u3t2s1r0q
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
Billing contact SSN: 123-45-6789`;

function updateProUI() {
    const badge = $('#planBadge');
    const proBtn = $('#openProBtn');
    if (isPro) {
        badge.textContent = 'Pro Unlocked (Unlimited)';
        badge.classList.add('pro');
        proBtn.textContent = 'Manage License';
    } else {
        badge.textContent = `Free Plan (Up to ${FREE_ENTITY_LIMIT} entities)`;
        badge.classList.remove('pro');
        proBtn.textContent = 'Unlock Pro ($19 One-Time)';
    }
}

function renderMapping() {
    const container = $('#mappingList');
    const entries = Object.entries(currentMapping);
    if (entries.length === 0) {
        container.innerHTML = '<div style="color:#64748b;padding:8px;">No sensitive entities detected yet.</div>';
        return;
    }
    container.innerHTML = entries
        .map(([token, val]) => {
            const safeVal = val.replace(/</g, '&lt;').replace(/>/g, '&gt;');
            return `<div class="mapping-row"><span class="mapping-token">${token}</span><span>${safeVal}</span></div>`;
        })
        .join('');
}

function runRedaction() {
    const raw = $('#sourceInput').value;
    const customTerms = ($('#customTermsInput')?.value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    const { redactedText, mapping, stats } = redactText(raw, {
        isPro,
        customTerms,
    });

    currentMapping = mapping;
    $('#redactedOutput').value = redactedText;
    $('#statUnique').textContent = String(stats.uniqueEntities);
    $('#statTotal').textContent = String(stats.totalReplacements);
    $('#statMode').textContent = isPro ? 'Unlimited' : `${stats.uniqueEntities}/${FREE_ENTITY_LIMIT}`;

    const limitNotice = $('#limitNotice');
    if (stats.limitHit) {
        limitNotice.textContent = `Free plan limit (${FREE_ENTITY_LIMIT} unique entities) reached — ${stats.skippedCount} additional item(s) were left unmasked. Unlock Pro for unlimited redaction & batch file scrubbing.`;
        limitNotice.classList.add('show');
    } else {
        limitNotice.classList.remove('show');
    }

    renderMapping();
}

function runRestore() {
    const aiText = $('#aiReplyInput').value;
    const { restoredText, restoredCount } = restoreText(aiText, currentMapping);
    $('#restoredOutput').value = restoredText;
    $('#restoreStatus').textContent = `Restored ${restoredCount} placeholder(s) locally in your browser.`;
}

function initTabs() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
            document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
            btn.classList.add('active');
            const target = document.getElementById(btn.dataset.tab);
            if (target) target.classList.add('active');
        });
    });
}

function initBatchUpload() {
    const fileInput = $('#batchFileInput');
    const dropzone = $('#batchDropzone');
    const listEl = $('#batchResults');

    async function handleFiles(fileList) {
        const files = Array.from(fileList || []);
        if (files.length === 0) return;

        if (!isPro && files.length > 1) {
            const notice = document.createElement('div');
            notice.className = 'notice show';
            notice.textContent = 'Free plan supports 1 file at a time. Unlock Pro ($19 one-time) to scrub unlimited .log / .env / .json / .csv files in one batch.';
            listEl.replaceChildren(notice);
            return;
        }

        listEl.replaceChildren();
        for (const file of files) {
            const text = await file.text();
            const { redactedText, mapping, stats } = redactText(text, { isPro, existingMap: currentMapping });
            currentMapping = mapping;
            renderMapping();

            const blob = new Blob([redactedText], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const row = document.createElement('div');
            row.className = 'mapping-row';
            const summary = document.createElement('span');
            const name = document.createElement('strong');
            name.textContent = file.name;
            const count = document.createElement('span');
            count.textContent = ` — ${stats.totalReplacements} items masked`;
            summary.append(name, count);

            const download = document.createElement('a');
            download.href = url;
            const safeName = file.name.replace(/[/\\\x00-\x1f\x7f]/g, '_');
            download.download = `redacted-${safeName || 'file'}`;
            download.className = 'btn';
            download.style.padding = '4px 10px';
            download.style.textDecoration = 'none';
            download.textContent = 'Download Clean File';
            row.append(summary, download);
            listEl.appendChild(row);
        }
    }

    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => handleFiles(e.target.files));
    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); });
    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        handleFiles(e.dataTransfer.files);
    });
}

function initModal() {
    const backdrop = $('#proModal');
    $('#openProBtn').addEventListener('click', () => {
        $('#checkoutLink').href = GUMROAD_CONFIG.checkoutUrl;
        backdrop.classList.add('open');
    });
    $('#closeModalBtn').addEventListener('click', () => backdrop.classList.remove('open'));
    $('#validateKeyBtn').addEventListener('click', async () => {
        const status = $('#licenseStatus');
        status.textContent = 'Validating license key with Gumroad...';
        const res = await validateLicenseKey($('#licenseKeyInput').value);
        if (res.valid) {
            isPro = true;
            updateProUI();
            status.style.color = '#6ee7b7';
            status.textContent = 'Pro license activated! Unlimited redaction & batch files unlocked.';
        } else {
            status.style.color = '#fca5a5';
            status.textContent = res.error;
        }
    });
    $('#clearKeyBtn').addEventListener('click', () => {
        clearSavedLicense();
        isPro = false;
        updateProUI();
        $('#licenseStatus').textContent = 'License cleared on this browser.';
    });
}

document.addEventListener('DOMContentLoaded', () => {
    updateProUI();
    initTabs();
    initBatchUpload();
    initModal();

    $('#loadSampleBtn').addEventListener('click', () => {
        $('#sourceInput').value = SAMPLE_PROMPT;
        runRedaction();
    });
    $('#redactBtn').addEventListener('click', runRedaction);
    $('#copyRedactedBtn').addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText($('#redactedOutput').value);
            $('#copyRedactedBtn').textContent = 'Copied!';
            setTimeout(() => { $('#copyRedactedBtn').textContent = 'Copy Safe Prompt'; }, 1200);
        } catch {
            // fallback for restricted contexts
        }
    });
    $('#restoreBtn').addEventListener('click', runRestore);
    $('#sendToRestoreBtn').addEventListener('click', () => {
        $('#aiReplyInput').value = $('#redactedOutput').value;
        document.querySelector('[data-tab="tab-restore"]').click();
        runRestore();
    });
    renderMapping();
});
