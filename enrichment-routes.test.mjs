// Run: node --test enrichment-routes.test.mjs
// Loads the pure helpers straight out of index.js (between the §HELPERS::enrichmentRoutes
// markers) so index.js needs no extra exports — the Worker's entrypoint stays untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./index.js', import.meta.url), 'utf8');
const m = src.match(/\/\/ ─── §HELPERS::enrichmentRoutes ───([\s\S]*?)\/\/ ─── END §HELPERS::enrichmentRoutes ───/);
assert.ok(m, 'enrichmentRoutes block markers not found in index.js');
const { restTopicToGraphQLTopic, resolveEnrichmentRoute, inventoryItemGidFromPayload, ENRICHMENT_ROUTES } =
  new Function(`${m[1]}; return { restTopicToGraphQLTopic, resolveEnrichmentRoute, inventoryItemGidFromPayload, ENRICHMENT_ROUTES };`)();

test('restTopicToGraphQLTopic: REST header → GraphQL enum', () => {
  assert.equal(restTopicToGraphQLTopic('products/update'), 'PRODUCTS_UPDATE');
  assert.equal(restTopicToGraphQLTopic('inventory_levels/update'), 'INVENTORY_LEVELS_UPDATE');
  assert.equal(restTopicToGraphQLTopic('draft_orders/create'), 'DRAFT_ORDERS_CREATE');
  assert.equal(restTopicToGraphQLTopic('PRODUCTS_UPDATE'), 'PRODUCTS_UPDATE'); // idempotent
  assert.equal(restTopicToGraphQLTopic(null), '');
});

test('resolveEnrichmentRoute: known topics', () => {
  assert.equal(resolveEnrichmentRoute('products/update'), 'product_nodes');
  assert.equal(resolveEnrichmentRoute('inventory_levels/update'), 'inventory_item_variant');
  assert.equal(resolveEnrichmentRoute('inventory_items/update'), 'inventory_item_variant');
});

test('resolveEnrichmentRoute: unknown topic → null (UI shows "no enrichment")', () => {
  assert.equal(resolveEnrichmentRoute('orders/create'), null);
  assert.equal(resolveEnrichmentRoute('unknown'), null);
  assert.equal(resolveEnrichmentRoute(undefined), null);
});

test('every route value is one fetchMetafieldEnrichment handles', () => {
  for (const r of Object.values(ENRICHMENT_ROUTES)) assert.ok(['product_nodes', 'inventory_item_variant'].includes(r));
});

test('inventoryItemGidFromPayload', () => {
  // inventory_levels/update payload — its admin_graphql_api_id is the InventoryLevel, must be ignored
  assert.equal(
    inventoryItemGidFromPayload({ inventory_item_id: 123, location_id: 9, available: 4, admin_graphql_api_id: 'gid://shopify/InventoryLevel/1?inventory_item_id=123' }),
    'gid://shopify/InventoryItem/123');
  assert.equal(inventoryItemGidFromPayload({ id: 55, admin_graphql_api_id: 'gid://shopify/InventoryItem/55' }), 'gid://shopify/InventoryItem/55');
  assert.equal(inventoryItemGidFromPayload({ id: 77 }), 'gid://shopify/InventoryItem/77');
  assert.equal(inventoryItemGidFromPayload({}), null);
});
