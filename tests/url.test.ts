import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanHandle, guessSchool, normalizeUrl } from "../lib/url.ts";

test("normalizeUrl strips tracking params, hash and trailing slash", () => {
  assert.equal(normalizeUrl("https://StanfordSimulator.com/?utm_source=x&fbclid=1#top"), "https://stanfordsimulator.com");
  assert.equal(normalizeUrl("stanfordsimulator.com/"), "https://stanfordsimulator.com");
  assert.equal(normalizeUrl("https://a.github.io/uw-sim/?b=2&a=1&ref=tw"), "https://a.github.io/uw-sim?a=1&b=2");
  assert.equal(normalizeUrl("https://x.dev/play/"), "https://x.dev/play");
});

test("normalizeUrl rejects junk", () => {
  assert.throws(() => normalizeUrl(""));
  assert.throws(() => normalizeUrl("ftp://x.com"));
  assert.throws(() => normalizeUrl("localhost:3000"));
});

test("guessSchool", () => {
  assert.equal(guessSchool("Stanford Simulator", "https://stanfordsimulator.com"), "Stanford");
  assert.equal(guessSchool("UT Dallas Simulator", "https://utdsimulator.vercel.app"), "UT Dallas");
  assert.equal(guessSchool("Longhorn Simulator | Explore UT Austin in 3D", "https://longhornsimulator.com"), "Longhorn");
  assert.equal(guessSchool(null, "https://vanderbiltsimulator.com"), "Vanderbilt");
  assert.equal(guessSchool(null, "https://purdue-simulator.vercel.app"), "Purdue");
});

test("cleanHandle", () => {
  assert.equal(cleanHandle("@rikh1l"), "rikh1l");
  assert.equal(cleanHandle("https://x.com/abd4laTX"), "abd4laTX");
  assert.equal(cleanHandle("not a handle!"), null);
});
