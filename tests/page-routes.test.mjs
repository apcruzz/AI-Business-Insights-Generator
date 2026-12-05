import test from 'node:test';
import assert from 'node:assert/strict';
import {isLandingRoute} from '../src/page-routes.js';

test('product and account-entry anchors stay on the landing page', () => {
  for (const hash of ['', '#home', '#product', '#how-it-works', '#ai-privacy', '#faq', '#sign-in', '#create-account']) {
    assert.equal(isLandingRoute(hash), true, hash);
  }
});

test('workspace bookmarks retain the separate authentication gate', () => {
  for (const hash of ['#business-overview', '#overview-preview',
    '#detailed-dashboard', '#change-dataset', '#account', '#datasetTablePanel', '#unknown']) {
    assert.equal(isLandingRoute(hash), false, hash);
  }
});
