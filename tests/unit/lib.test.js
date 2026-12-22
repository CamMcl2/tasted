import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidBarcode } from '../../src/lib/barcode.js';
import { average, initialsOf, parsePrice, productScore, timeAgo } from '../../src/lib/format.js';
import { coreProductName, widerTerms } from '../../src/lib/compare.js';
import { detectStore, parseReceipt, searchTermsFor } from '../../src/lib/receipt.js';
import { fromUrl, toUrl } from '../../src/lib/nav.js';

test('barcodes: real ones pass, misreads and QR text fail', () => {
  for (const ok of ['5000168001142', '96385074', '036000291452']) assert.equal(isValidBarcode(ok), true, ok);
  for (const bad of ['5000168001143', '1234', 'https://x.co', '', null, '50001680011425555']) assert.equal(isValidBarcode(bad), false, String(bad));
});

test('prices', () => {
  assert.equal(parsePrice('2.50'), 2.5);
  assert.equal(parsePrice('3'), 3);
  assert.equal(parsePrice(' '), null);
  assert.ok(Number.isNaN(parsePrice('1.2.3')));
});

test('scores ignore missing ratings, and need a review', () => {
  assert.equal(average(4, null, 2), 3);
  assert.equal(productScore({ review_count: 0, score: 4 }), 0);
  assert.equal(productScore({ review_count: 2, score: '4.50' }), 4.5);
});

test('names and dates', () => {
  assert.equal(initialsOf('Sarah  jane Marsh'), 'SJ');
  assert.equal(initialsOf(''), '?');
  const now = new Date('2026-06-10T12:00:00Z').getTime();
  assert.equal(timeAgo('2026-06-10T11:30:00Z', now), '30m ago');
  assert.equal(timeAgo('2025-06-01T12:00:00Z', now), '1 Jun 2025');
});

test('compare strips brand, shop and size', () => {
  assert.equal(coreProductName({ name: 'Tesco Finest Extra Mature Cheddar 350g', brand: 'Tesco' }), 'extra mature cheddar');
  assert.deepEqual(widerTerms('extra mature cheddar'), ['extra mature cheddar', 'mature cheddar', 'cheddar']);
});

test('receipts', () => {
  const text = ['TESCO', 'Express', 'SS MLK 4PT 1.45', '2 x BNNAS £0.90', 'MAT CHED 400G 3,50 A', 'SUBTOTAL 5.85', 'VISA 5.85'].join('\n');
  assert.equal(detectStore(text), 'Tesco');
  const items = parseReceipt(text);
  assert.deepEqual(items.map(i => i.price), [1.45, 0.9, 3.5]);
  assert.equal(searchTermsFor(items[0].line, 'Tesco'), 'semi skimmed milk');
});

test('links open the right screen, and junk ids are ignored', () => {
  const id = '3f8a1c2e-1111-4222-8333-444455556666';
  assert.deepEqual(fromUrl(`?p=${id}`).layers, [{ type: 'product', id }]);
  assert.deepEqual(fromUrl('?p=drop table'), { tab: 'home', params: {}, layers: [] });
  assert.equal(fromUrl('?tab=list').tab, 'list');
  assert.deepEqual(fromUrl('', '/privacy').layers, [{ type: 'privacy' }]);
  assert.equal(toUrl({ tab: 'home', layers: [{ type: 'profile', userId: id }, { type: 'privacy' }] }), '/privacy');
  assert.equal(toUrl({ tab: 'search', layers: [{ type: 'product', id }, { type: 'review' }] }), `/?p=${id}`);
  assert.equal(toUrl({ tab: 'list', layers: [{ type: 'scan' }] }), '/?tab=list');
});
