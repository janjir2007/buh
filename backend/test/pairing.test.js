const { test } = require('node:test');
const assert = require('node:assert/strict');
const { draw, swap, roundsFor } = require('../src/services/pairing');

const ids = (n) => Array.from({ length: n }, (_, i) => i + 1);

test('ижил seed ижил сугалаа, өөр seed өөр', () => {
  assert.deepEqual(draw(ids(64), 7), draw(ids(64), 7));
  assert.notDeepEqual(draw(ids(64), 7), draw(ids(64), 8));
});

test('2-оос 70 бөх: бүгд яг нэг удаа, дараагийн даваа 2-ын зэрэг', () => {
  for (let n = 2; n <= 70; n++) {
    const m = draw(ids(n), n);
    assert.deepEqual(m.flatMap((x) => [x.redId, x.blueId]).filter(Boolean).sort((a, b) => a - b), ids(n));
    assert.equal(m.length, 2 ** (roundsFor(n) - 1));
    assert.equal(m.filter((x) => x.bye).length, 2 ** roundsFor(n) - n);
    assert.ok(m.every((x) => x.bye === (x.blueId === null)));
    assert.deepEqual(m.map((x) => x.position), ids(m.length));
  }
});

test('2-оос цөөн, давхардсан бөхөөр оноолт хийхгүй', () => {
  assert.throws(() => draw([1], 1), { status: 409 });
  assert.throws(() => draw([1, 1], 1), { status: 400 });
});

test('гараар солих: хоёр бөх байраа солино, бусад нь хэвээр', () => {
  const m = [{ id: 1, redId: 1, blueId: 2 }, { id: 2, redId: 3, blueId: 4 }, { id: 3, redId: 5, blueId: null }];
  assert.deepEqual(swap(m, 2, 3), [{ id: 1, redId: 1, blueId: 3 }, { id: 2, redId: 2, blueId: 4 }]);
  assert.deepEqual(swap(m, 1, 5), [{ id: 1, redId: 5, blueId: 2 }, { id: 3, redId: 1, blueId: null }]);
  assert.throws(() => swap(m, 1, 99), { status: 400 });
  assert.throws(() => swap(m, 1, 1), { status: 400 });
});
