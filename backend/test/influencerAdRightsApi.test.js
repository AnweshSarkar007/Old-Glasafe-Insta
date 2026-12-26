const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.JWT_SECRET = 'test-secret';
const id = '00000000-0000-4000-8000-000000000001';
let row, uncertain, failUpload, access = true, role = 'NON_ADMIN';
const uploaded = [], removed = [], signed = [];
const db = {
  storage: { from(bucket) { return {
    async upload(path, buffer, options) {
      if (uploaded.length + 1 === failUpload) return { error: { statusCode: 503, message: 'private storage details' } };
      uploaded.push({ bucket, path, options });
      return {};
    },
    async remove(paths) { removed.push(...paths.map(path => ({ bucket, path }))); return {}; },
    async createSignedUrl(path, ttl, options) { signed.push({ bucket, path, ttl, options }); return { data: { signedUrl: 'https://example.invalid/signed' } }; }
  }; } },
  from() { let patch; return {
    select() { return this; }, eq() { return this; }, is() { return this; },
    update(value) { patch = value; return this; },
    async maybeSingle() {
      if (patch) { Object.assign(row, patch); if (uncertain) throw new Error('unknown commit outcome'); }
      return { data: structuredClone(row) };
    }
  }; }
};
require('@supabase/supabase-js').createClient = () => db;
require('../services/authCore').loadEmployeeById = async () => ({ id, employee_name: 'Staff', user_role: role, instagram_creator_access: access, is_active: true });
const app = require('../server');
const cookie = `glasafe_auth=${jwt.sign({ id }, process.env.JWT_SECRET)}`;

async function serveCreatorApi(t) {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    role = 'NON_ADMIN';
    uncertain = false;
    failUpload = undefined;
    return new Promise(resolve => server.close(resolve));
  });
  uploaded.length = removed.length = signed.length = 0;
  return `http://127.0.0.1:${server.address().port}`;
}

test('Approach saves a screenshot and calculated quote for Negotiation and returns them on reload', async t => {
  const base = await serveCreatorApi(t);
  const url = `${base}/api/influencers/${id}`;
  const headers = { Cookie: cookie, Origin: base };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  for (role of ['NON_ADMIN', 'ADMIN']) {
    row = { id, approach_remarks: 'Existing notes' };
    uploaded.length = removed.length = 0;
    const body = new FormData();
    body.set('approach_date', '2026-12-14');
    body.set('approached_via', 'Instagram');
    body.set('remarks', 'Updated notes');
    body.set('quote', JSON.stringify({
      videos: [{ video_cost: '232323', ad_rights_months: '2', ad_rights_amount: '23223' }],
      ad_rights: []
    }));
    const fileName = 'Screenshot 2026-12-09 165212.png';
    body.append('communication_files', new Blob([png], { type: 'image/png' }), fileName);
    const result = await fetch(`${url}/approach`, { method: 'PATCH', headers, body });
    assert.equal(result.status, 200, await result.text());
    assert.equal(uploaded.length, 1);
    assert.equal(removed.length, 0);
    assert.match(uploaded[0].path, /^creator-approach-communication\/[\w.-]+\.png$/);
    const detail = await fetch(url, { headers });
    assert.equal(detail.status, 200);
    const { data } = await detail.json();
    assert.equal(data.approach_completed, true);
    assert.equal(data.approach_remarks, 'Updated notes');
    assert.equal(data.quotation, '278769.00');
    assert.equal(data.approach_communication_files[0].file_name, fileName);
    assert.equal(data.approach_communication_files[0].path, uploaded[0].path);
    const negotiation = await fetch(`${url}/negotiation`, {
      method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        negotiated_rate: '30000', negotiation_decision: 'awaiting_founder_confirmation',
        negotiation_next_action: 'founder_confirmation', negotiation_rounds: [],
        accepted_quotation_number: 1, accepted_quotation_price: '30000',
        negotiation_completed: false, payment_available: false
      })
    });
    assert.equal(negotiation.status, 200, await negotiation.text());
    assert.equal(row.negotiated_rate, '30000');
    assert.equal(row.negotiation_completed, false);
    assert.equal(uploaded.length, 1);
  }
});

test('Approach cleans up partial uploads but keeps attachments if the database reply is lost', async t => {
  const base = await serveCreatorApi(t);
  row = { id, approach_remarks: 'Existing notes' };
  const body = new FormData();
  body.set('approach_date', '2026-12-14');
  body.set('approached_via', 'Email');
  body.set('quote', JSON.stringify({ videos: [{ video_cost: '500' }], ad_rights: [] }));
  for (const name of ['a.txt', 'b.txt']) body.append('communication_files', new Blob(['message']), name);
  const save = () => fetch(`${base}/api/influencers/${id}/approach`, {
    method: 'PATCH', headers: { Cookie: cookie, Origin: base }, body
  });
  failUpload = 2;
  const rejected = await save();
  assert.equal(rejected.status, 502);
  assert.equal((await rejected.json()).error, 'Could not upload the Approach communication file. Please try saving again.');
  assert.deepEqual(row, { id, approach_remarks: 'Existing notes' });
  assert.deepEqual(removed, [{ bucket: uploaded[0].bucket, path: uploaded[0].path }]);

  failUpload = undefined;
  uncertain = true;
  const unconfirmed = await save();
  assert.equal(unconfirmed.status, 500);
  assert.match((await unconfirmed.json()).error, /confirm the Approach save/);
  assert.equal(row.approach_communication_files.length, 2);
  assert.equal(removed.length, 1);
});

test('Execution saves a contract and reuses it when editing prefilled details', async t => {
  const base = await serveCreatorApi(t);
  const url = `${base}/api/influencers/${id}/execution`;
  row = { id, negotiation_completed: true, negotiation_decision: 'team_accepted', accepted_quotation_price: '4500' };
  const body = new FormData();
  body.set('products', JSON.stringify([{ component_name: 'Bottle', quantity: 1 }]));
  body.set('dispatch_date', '2026-12-14');
  body.set('execution_date', '2026-12-16');
  body.set('product_cost', '100');
  body.set('advance', '1000');
  body.set('contract', new Blob(['%PDF-test'], { type: 'application/pdf' }), 'Signed #1.pdf');
  const save = () => fetch(url, { method: 'PATCH', headers: { Cookie: cookie, Origin: base }, body });
  const first = await save();
  assert.equal(first.status, 200, await first.text());
  assert.match(uploaded[0].path, /^creator-execution-contracts\/[\w.-]+\.pdf$/);
  body.delete('contract');
  body.set('delivery_cost', '50');
  const edited = await save();
  assert.equal(edited.status, 200, await edited.text());
  assert.equal(row.execution_delivery_cost, '50');
  assert.equal(row.execution_contract_path, uploaded[0].path);
  assert.equal(row.execution_contract_file_name, 'Signed #1.pdf');
  assert.equal(uploaded.length, 1);
  assert.equal(removed.length, 0);

  body.set('contract', new Blob(['%PDF-new'], { type: 'application/pdf' }), 'Replacement.pdf');
  uncertain = true;
  assert.equal((await save()).status, 500);
  assert.equal(row.execution_contract_path, uploaded[1].path);
  assert.equal(removed.length, 0);
});

test('multipart AD Rights protocol, protected signed links, validation and conservative cleanup', async () => {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const url = `${base}/api/influencers/${id}/payment`;
  const reset = () => {
    row = {
      id, execution_saved_at: 'saved', execution_contract_path: 'contract', payment_invoice_path: 'general',
      payment_ad_rights: null, payment_ad_rights_invoices: [],
      payment_ad_rights_approval: [{ entry_id: id, rate: '1', months: '2', status: 'approved' }]
    };
    uncertain = false;
    uploaded.length = removed.length = signed.length = 0;
  };
  const form = (name = `ad_rights_invoice_${id}`, contents = '%PDF-test', filename = 'Original Invoice.pdf') => {
    const body = new FormData();
    body.set('ad_rights_invoice_version', '1');
    body.set('ad_rights_baseline', JSON.stringify({ amounts: row.payment_ad_rights, invoices: row.payment_ad_rights_invoices }));
    body.set('ad_rights_entries', JSON.stringify([{ entry_id: id, rate: '1', months: '2' }]));
    body.append(name, new Blob([contents], { type: 'application/pdf' }), filename);
    return body;
  };
  const save = body => fetch(url, { method: 'PATCH', headers: { Cookie: cookie, Origin: base }, body });
  try {
    reset();
    assert.equal((await save(form('unexpected'))).status, 400);
    assert.equal(uploaded.length, 0);
    const duplicate = form(); duplicate.append(`ad_rights_invoice_${id}`, new Blob(['x']), 'second');
    assert.equal((await save(duplicate)).status, 400);
    assert.equal(uploaded.length, 0);
    row.payment_ad_rights_approval = [];
    assert.equal((await save(form())).status, 409);
    assert.equal(removed.length, 1);
    reset();
    const saved = await save(form()); assert.equal(saved.status, 200);
    const data = (await saved.json()).data;
    assert.equal(data.payment_invoice_path, 'general');
    assert.equal(data.payment_ad_rights_invoices[0].file_name, 'Original Invoice.pdf');
    assert.match(uploaded[0].path, /^creator-ad-rights-invoices\//);
    assert.equal(uploaded[0].bucket, 'creator-ad-rights-invoices');
    assert.equal(uploaded[0].options.contentType, 'application/pdf');
    reset();
    const standalone = form();
    standalone.set('ad_rights_baseline', JSON.stringify({ amounts: null, invoices: [], approvals: row.payment_ad_rights_approval }));
    const rights = await fetch(`${base}/api/influencers/${id}/ad-rights`, {
      method: 'PATCH', headers: { Cookie: cookie, Origin: base }, body: standalone
    });
    assert.equal(rights.status, 200, await rights.text());
    assert.equal(row.payment_ad_rights_invoices[0].invoice_path, uploaded[0].path);
    const link = `${base}/api/influencers/${id}/ad-rights-invoices/${id}`;
    assert.equal((await fetch(link)).status, 401);
    access = false;
    assert.equal((await fetch(link, { headers: { Cookie: cookie } })).status, 403);
    access = true;
    assert.equal((await fetch(link, { headers: { Cookie: cookie } })).status, 200);
    assert.deepEqual(signed[0].options, {});
    assert.equal(signed[0].bucket, 'creator-ad-rights-invoices');
    reset();
    assert.equal((await save(form(undefined, '<svg onload="alert(1)"></svg>', 'unsafe.svg'))).status, 200);
    await fetch(link, { headers: { Cookie: cookie } });
    assert.equal(signed[0].options.download, 'unsafe.svg');
    assert.equal(uploaded[0].options.contentType, 'application/octet-stream');
    reset(); const stale = form();
    stale.append('invoice', new Blob(['general'], { type: 'application/pdf' }), 'general.pdf');
    row.payment_ad_rights = '9*1=9';
    assert.equal((await save(stale)).status, 409);
    assert.equal(removed.length, 2);
    assert.equal(removed[0].bucket, 'creator-ad-rights-invoices');
    assert.notEqual(removed[1].bucket, 'creator-ad-rights-invoices');
    assert.equal(uploaded[1].options.contentType, 'application/pdf');
    reset(); uncertain = true;
    assert.equal((await save(form())).status, 500);
    assert.equal(removed.length, 0);
    assert.equal(row.payment_ad_rights_invoices.length, 1);
    reset();
    assert.equal((await save(form(undefined, Buffer.alloc(20 * 1024 * 1024 + 1)))).status, 400);
    assert.equal(uploaded.length, 0);
  } finally { access = true; await new Promise(resolve => server.close(resolve)); }
});
