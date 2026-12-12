process.env.MONGODB_URI = 'mongodb://127.0.0.1/dsa-tracker-test';
process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';
process.env.FRONTEND_ORIGIN = 'https://example.github.io';

const assert = require('node:assert/strict');
const test = require('node:test');
const { validTrackerData } = require('../server');

test('accepts a tracker data payload', () => {
  assert.equal(validTrackerData({
    progress: { problem1: { status: 'Solved', revision: false } },
    solveDates: { problem1: '2026-12-12' },
    history: [{ date: '2026-12-12', solved: 1 }],
  }), true);
});

test('rejects malformed or oversized tracker data', () => {
  assert.equal(validTrackerData({ progress: [], solveDates: {}, history: [] }), false);
  assert.equal(validTrackerData({
    progress: {},
    solveDates: {},
    history: [{ date: 'not-a-date', solved: 1 }],
  }), false);
  assert.equal(validTrackerData({
    progress: {},
    solveDates: {},
    history: Array(5001).fill({ date: '2026-12-12', solved: 1 }),
  }), false);
});
