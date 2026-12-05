import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("index.html declares the SVG and ICO favicons", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /<link rel="icon" href="\/assets\/logo-mark\.svg" type="image\/svg\+xml"/);
  assert.match(html, /<link rel="icon" href="\/favicon\.ico" sizes="48x48"/);
});

test("public/favicon.ico is a valid ICO with 16, 32 and 48 px PNG images", () => {
  const ico = readFileSync(new URL("../public/favicon.ico", import.meta.url));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  const count = ico.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i++) {
    const entry = 6 + i * 16;
    sizes.push(ico[entry] || 256);
    const offset = ico.readUInt32LE(entry + 12);
    assert.equal(ico.subarray(offset, offset + 8).toString("hex"), "89504e470d0a1a0a");
  }
  assert.deepEqual(sizes.sort((a, b) => a - b), [16, 32, 48]);
});
