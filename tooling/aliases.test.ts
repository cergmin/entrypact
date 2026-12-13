/// <reference types="node" />

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as backend from '@backend';
import * as backendIndex from '@backend/index';
import { isOneOf } from '@common';
import { isOneOf as directImport } from '@common/is-one-of';
import * as frontend from '@frontend';
import * as frontendIndex from '@frontend/index';

test('root and subpath aliases resolve to the same exports', () => {
  assert.equal(backend, backendIndex);
  assert.equal(frontend, frontendIndex);
  assert.equal(isOneOf, directImport);
});
