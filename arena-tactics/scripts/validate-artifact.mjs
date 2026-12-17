import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
assert.equal(typeof worker.fetch,'function');
const r=await worker.fetch(new Request('http://127.0.0.1:8787/'),{});
assert.equal(r.status,200);assert((await r.text()).includes('Arena TACTICS'));
console.log('PASS: worker module and HTML page');
