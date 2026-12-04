import test from 'node:test';
import assert from 'node:assert/strict';
import {isLandingRoute} from '../src/page-routes.js';

test('root and product anchors stay on the public page', () => {
  for (const hash of ['', '#home', '#product', '#how-it-works', '#ai-privacy', '#faq']) {
    assert.equal(isLandingRoute(hash), true, hash);
  }
});

test('account entry points and existing workspace bookmarks retain the auth gate', () => {
  for (const hash of ['#sign-in', '#create-account', '#business-overview', '#overview-preview',
    '#detailed-dashboard', '#change-dataset', '#account', '#datasetTablePanel', '#unknown']) {
    assert.equal(isLandingRoute(hash), false, hash);
  }
});
