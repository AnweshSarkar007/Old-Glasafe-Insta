const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { prepareAdRightsInvoices, updateCreatorPayment, getCreatorAdRightsInvoice } = require('../services/influencerCore');
const id = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const missing = '00000000-0000-4000-8000-000000000003';
const handlerId = '00000000-0000-4000-8000-000000000004';
const upload = { path: 'creator-ad-rights-invoices/random.pdf', file_name: 'invoice.pdf', content_type: 'application/pdf' };
const initial = () => ({ id, assigned_team_member_id: handlerId, execution_saved_at: 'saved', execution_contract_path: 'contract', payment_invoice_path: 'general', payment_ad_rights: null, payment_ad_rights_invoices: [] });
function input(row, entries) { return { ad_rights_invoice_version: '1', ad_rights_entries: JSON.stringify(entries), ad_rights_baseline: JSON.stringify({ amounts: row.payment_ad_rights, invoices: row.payment_ad_rights_invoices }) }; }
const entry = (entry_id = id) => ({ entry_id, rate: '12.50', months: '2' });
function database(row, mode, afterRead) {
  const filters = [];
  return { filters, from(table) {
    let patch;
    const conditions = [];
    return {
      select() { return this; }, update(value) { patch = value; return this; },
      eq(key, value) { conditions.push([key, value]); if (patch) filters.push(['eq', key, value]); return this; },
      is(key, value) { conditions.push([key, value]); if (patch) filters.push(['is', key, value]); return this; },
      async maybeSingle() {
        if (!patch && table === 'creator_legacy_latest_source_snapshot') {
          return { data: { source_id: id, event_kind: 'updated', source_row: structuredClone(row) } };
        }
        if (!patch && table === 'creator_legacy_document_copies') {
          const bucket = conditions.find(([key]) => key === 'source_bucket')?.[1];
          const path = conditions.find(([key]) => key === 'source_path')?.[1];
          const savedInvoice = row.payment_ad_rights_invoices?.find(item => item.invoice_path === path);
          return { data: bucket === 'creator-ad-rights-invoices' && savedInvoice
            ? { target_bucket: 'creator-private-documents', target_path: `verified/${savedInvoice.entry_id}.pdf`, verified_at: '2026-12-17T00:00:00Z' }
            : null };
        }
        if (!patch) { const data = structuredClone(row); afterRead?.(row); return { data }; }
        if (mode === 'timeout') throw new Error('timeout after possible commit');
        if (mode === 'conflict' || conditions.some(([key, value]) => Array.isArray(row[key]) ? JSON.stringify(row[key]) !== value : (row[key] ?? null) !== value)) return { data: null };
        Object.assign(row, patch);
        return { data: structuredClone(row) };
      }
    };
  } };
}
test('new rows may be submitted without invoices and uploads are allowed before approval', () => {
  const row = initial();
  const submitted = prepareAdRightsInvoices(input(row, [{ ...entry(), invoice_path: 'foreign' }]), row);
  assert.equal(submitted.invoices[0].invoice_path, null);
  const result = prepareAdRightsInvoices(input(row, [entry()]), row, { [id]: upload });
  assert.deepEqual(result.invoices[0], { entry_id: id, rate: '12.5', months: '2', invoice_path: upload.path, file_name: upload.file_name, content_type: upload.content_type, invoice_deletion_history: [] });
  assert.throws(() => prepareAdRightsInvoices(input(row, [entry(), entry()]), row, { [id]: upload }), /Duplicate/);
  assert.throws(() => prepareAdRightsInvoices(input(row, [entry()]), row, { [id]: upload, [other]: upload }), /no matching/);
});
test('approved invoice attachment is immutable and service uploads require the assigned handler', async () => {
  const row = { ...initial(),
    payment_ad_rights_approval: [{ entry_id: id, rate: '12.50', months: '2', status: 'approved' }],
    payment_ad_rights_invoices: [{ entry_id: id, rate: '12.5', months: '2', invoice_path: upload.path, file_name: upload.file_name, content_type: upload.content_type }]
  };
  assert.equal(prepareAdRightsInvoices(input(row, [entry()]), row).invoices[0].invoice_path, upload.path);
  assert.throws(() => prepareAdRightsInvoices(input(row, [entry()]), row, { [id]: { ...upload, path: 'replacement.pdf' } }), /invoice sets are immutable/);
  await assert.rejects(updateCreatorPayment(database(row), id, input(row, [entry()]), { [id]: { ...upload, path: 'replacement.pdf' } }, {}, handlerId), /invoice sets are immutable/);
  const approvedWithoutInvoice = { ...row, payment_ad_rights_invoices: [] };
  assert.throws(() => prepareAdRightsInvoices(input(approvedWithoutInvoice, [entry()]), approvedWithoutInvoice, { [id]: upload }), /invoice sets are immutable/);
  await assert.rejects(updateCreatorPayment(database(approvedWithoutInvoice), id, input(approvedWithoutInvoice, [entry()]), { [id]: upload }, {}, missing), /assigned handler/);
});
test('invoice upload control stays disabled after render recalculates row state', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../frontend/influencer-followup.html'), 'utf8');
  const helper = html.match(/function updatePaymentAdRightsInvoiceState\(row\) \{[\s\S]*?\n    \}/);
  assert.ok(helper, 'invoice state helper should be present');
  const dom = new JSDOM('<input type="file"><input><input><small></small>');
  const [invoice, rate, months, invoiceName] = [...dom.window.document.body.children];
  const row = { paymentEntry: { approval_status: 'approved', invoice_path: 'saved.pdf', saved: true }, fields: { invoice, rate, months, invoiceName } };
  const context = { canPayCreators: true, paymentAdRightsRowFields: value => value.fields };
  vm.runInNewContext(`${helper[0]}; updatePaymentAdRightsInvoiceState(row);`, { ...context, row });
  assert.equal(invoice.disabled, true);
  assert.equal(invoiceName.textContent, 'Invoice attached; approved invoice set is locked.');
});
test('legacy invoice upload control is available only to the assigned handler before approval', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../frontend/influencer-followup.html'), 'utf8');
  const canAttach = html.match(/function canAttachLegacyAdRightsInvoice\(creator\) \{[\s\S]*?\n    \}/);
  const invoiceState = html.match(/function updatePaymentAdRightsInvoiceState\(row\) \{[\s\S]*?\n    \}/);
  assert.ok(canAttach && invoiceState, 'legacy invoice permission and state helpers should exist');
  const dom = new JSDOM('<input type="file"><input value="12"><input value="1"><input><small></small>');
  const [invoice, rate, months, total, invoiceName] = [...dom.window.document.body.children];
  const row = { paymentEntry: { approval_status: 'pending', saved: true }, fields: { invoice, rate, months, total, invoiceName } };
  const context = { canPayCreators: true, currentUser: { id: handlerId }, paymentAdRightsRowFields: value => value.fields };
  const helpers = `${canAttach[0]}; ${invoiceState[0]};`;
  const canAttachAsHandler = vm.runInNewContext(`${helpers} canAttachLegacyAdRightsInvoice({ assigned_team_member_id: currentUser.id });`, context);
  assert.equal(canAttachAsHandler, true);
  row.paymentEntry.canAttachInvoice = canAttachAsHandler;
  vm.runInNewContext(`${helpers} updatePaymentAdRightsInvoiceState(row);`, { ...context, row });
  assert.equal(invoice.disabled, false, 'pending approval still permits the assigned handler to attach an invoice');
  row.paymentEntry.canAttachInvoice = vm.runInNewContext(`${helpers} canAttachLegacyAdRightsInvoice({ assigned_team_member_id: 'other-handler' });`, context);
  vm.runInNewContext(`${helpers} updatePaymentAdRightsInvoiceState(row);`, { ...context, row });
  assert.equal(invoice.disabled, true, 'another handler cannot attach the legacy invoice');
});
test('legacy invoice deletion control is Founder-only and hidden after approval', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../frontend/influencer-followup.html'), 'utf8');
  const helper = html.match(/function canDeleteLegacyAdRightsInvoice\(entry\) \{[\s\S]*?\n    \}/);
  assert.ok(helper, 'Founder delete eligibility helper should be present');
  const approvedFile = { invoice_path: 'saved.pdf', approval_status: 'approved' };
  const preApprovalFile = { invoice_path: 'saved.pdf', approval_status: 'pending' };
  assert.equal(vm.runInNewContext(`${helper[0]}; canDeleteLegacyAdRightsInvoice(entry);`, { currentUser: { userRole: 'ADMIN' }, entry: preApprovalFile }), true);
  assert.equal(vm.runInNewContext(`${helper[0]}; canDeleteLegacyAdRightsInvoice(entry);`, { currentUser: { userRole: 'ADMIN' }, entry: approvedFile }), false);
  assert.equal(vm.runInNewContext(`${helper[0]}; canDeleteLegacyAdRightsInvoice(entry);`, { currentUser: { userRole: 'HANDLER' }, entry: preApprovalFile }), false);
});
test('legacy index supports amount edits, null invoices, and rejects duplicate/out-of-range references', () => {
  const row = { ...initial(), payment_ad_rights: '100*2=200' };
  const legacy = { ...entry(), legacy_index: 0 };
  const result = prepareAdRightsInvoices(input(row, [legacy]), row);
  assert.equal(result.invoices[0].invoice_path, null);
  assert.equal(result.invoices[0].rate, '12.5');
  assert.throws(() => prepareAdRightsInvoices(input(row, [{ ...legacy, legacy_index: 1 }]), row), /legacy_index/);
  assert.throws(() => prepareAdRightsInvoices(input(row, [legacy, { ...legacy, entry_id: other }]), row), /legacy_index/);
});
test('atomic save returns ordered flat metadata, preserves general invoice and uses JSONB equality plus NULL amounts', async () => {
  const row = { ...initial(), payment_ad_rights_approval: [
    { entry_id: id, rate: '12.50', months: '2', status: 'pending' },
    { entry_id: other, rate: '12.50', months: '2', status: 'pending' }
  ] }; const db = database(row);
  const saved = await updateCreatorPayment(db, id, input(row, [entry(other), entry()]), { [id]: upload, [other]: { ...upload, path: 'second' } }, {}, handlerId);
  assert.equal(saved.payment_invoice_path, 'general');
  assert.equal(saved.payment_ad_rights, '12.50*2=25;12.50*2=25');
  assert.deepEqual(saved.payment_ad_rights_invoices.map(x => x.entry_id), [other, id]);
  assert.ok(db.filters.some(x => x[0] === 'eq' && x[1] === 'payment_ad_rights_invoices' && x[2] === '[]'));
  assert.ok(db.filters.some(x => x[0] === 'is' && x[1] === 'payment_ad_rights'));
  const retained = await updateCreatorPayment(db, id, input(row, [entry(other), entry()]));
  assert.equal(retained.payment_ad_rights_invoices.find(x => x.entry_id === id).invoice_path, upload.path);
  await assert.rejects(updateCreatorPayment(db, id, input(row, [])), /awaiting Founder approval/);
  await assert.rejects(updateCreatorPayment(db, id, { ad_rights_entries: '[]' }), /Reload Payment/);
  const invoice = await getCreatorAdRightsInvoice(db, id, id);
  assert.equal(invoice.path, `verified/${id}.pdf`);
  assert.equal(invoice.storage_bucket, 'creator-private-documents');
  await assert.rejects(getCreatorAdRightsInvoice(db, id, missing), /not found/);
});
test('baseline conflicts and racing updates reject; uncertain outcomes never authorize cleanup', async () => {
  const row = { ...initial(), payment_ad_rights_approval: [{ entry_id: id, rate: '12.50', months: '2', status: 'pending' }] };
  const stale = input(row, [entry()]); row.payment_ad_rights = '1*1=1';
  await assert.rejects(updateCreatorPayment(database(row), id, stale, { [id]: upload }, {}, handlerId), /changed/);
  for (const mode of ['conflict', 'timeout']) {
    const outcome = {};
    const current = { ...row, payment_ad_rights: null };
    await assert.rejects(updateCreatorPayment(database(current, mode), id, input(current, [entry()]), { [id]: upload }, outcome, handlerId));
    assert.equal(outcome.cleanupSafe, mode === 'conflict');
  }
});
test('payment save CAS includes exact approval state and rejects an approval race', async () => {
  const row = { ...initial(), payment_ad_rights_approval: [] };
  const value = input(row, [entry()]);
  const approval = [{ entry_id: id, rate: '12.50', months: '2', status: 'approved' }];
  const db = database(row, undefined, current => { current.payment_ad_rights_approval = approval; });
  await assert.rejects(updateCreatorPayment(db, id, value), /AD Rights changed; reload Payment/);
  assert.equal(row.payment_ad_rights_approval[0].status, 'approved');
  assert.ok(db.filters.some(([kind, column, baseline]) => kind === 'eq' && column === 'payment_ad_rights_approval' && baseline === '[]'));
});
test('metadata bound protects future CAS URLs; NULL metadata accepts empty baseline', () => {
  const row = { ...initial(), payment_ad_rights_invoices: null, payment_ad_rights_approval: [{ entry_id: id, rate: '12.50', months: '2', status: 'pending' }] };
  const value = input({ ...row, payment_ad_rights_invoices: [] }, [entry()]);
  assert.equal(prepareAdRightsInvoices(value, row, { [id]: upload }).invoices.length, 1);
  assert.throws(() => prepareAdRightsInvoices(value, row, { [id]: { ...upload, file_name: 'x'.repeat(6500) } }), /save limit/);
});
