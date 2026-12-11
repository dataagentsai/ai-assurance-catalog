const test = require("node:test");
const assert = require("node:assert");
const { statusOf, trace } = require("./trace");

const pass = (c) => ({ case: c, status: "covered", outcome: "pass", evidence: [{ ref: `t::${c}` }] });
const fail = (c) => ({ case: c, status: "covered", outcome: "fail", evidence: [{ ref: `t::${c}` }] });
const skip = (c) => ({ case: c, status: "covered", outcome: "unknown", evidence: [] });
const none = (c) => ({ case: c, status: "not-covered" });
const risk = (c) => ({ case: c, status: "accepted-risk", owner: "ops", expires: "2027-03-01" });
const na = (c) => ({ case: c, status: "not-applicable" });

test("statusOf: one framework id's status from its owed obligations", async (t) => {
  const cases = [
    { name: "unmapped id is outside test reach", rows: [], mapped: 0, want: "outside-tests" },
    { name: "mapped but none owed by this shape", rows: [], mapped: 2, want: "not-owed" },
    { name: "all owed are not applicable", rows: [na("A")], mapped: 1, want: "not-applicable" },
    { name: "every owed obligation passes", rows: [pass("A"), pass("B")], mapped: 2, want: "met" },
    { name: "not-applicable does not block met", rows: [pass("A"), na("B")], mapped: 2, want: "met" },
    { name: "one failing check fails the id", rows: [pass("A"), fail("B")], mapped: 2, want: "failing" },
    { name: "some covered, some not", rows: [pass("A"), none("B")], mapped: 2, want: "partial" },
    { name: "a check that did not run is not evidence", rows: [skip("A"), none("B")], mapped: 2, want: "gap" },
    { name: "nothing covered", rows: [none("A")], mapped: 1, want: "gap" },
    { name: "only accepted risks", rows: [risk("A")], mapped: 1, want: "gap-accepted" },
    { name: "accepted risk next to a pass is partial", rows: [pass("A"), risk("B")], mapped: 2, want: "partial" },
  ];
  for (const c of cases) {
    await t.test(c.name, () => assert.strictEqual(statusOf(c.rows, c.mapped), c.want));
  }
});

test("trace: every crosswalk id gets a row, unmapped ones included", () => {
  const report = { results: [pass("AAC-0001"), risk("AAC-0002")] };
  const cw = [{
    framework: "x", framework_version: "1",
    mappings: [
      { external: "X.1", external_name: "one", relation: "tests-for", cases: ["AAC-0001"] },
      { external: "X.2", external_name: "two", relation: "partial", cases: ["AAC-0002", "AAC-0099"] },
    ],
    unmapped: [{ external: "X.3", external_name: "three", reason: "Organisational." }],
  }];
  const [t] = trace(report, cw);
  assert.deepStrictEqual(t.rows.map((r) => [r.id, r.status]), [["X.1", "met"], ["X.2", "gap-accepted"], ["X.3", "outside-tests"]]);
  assert.strictEqual(t.rows[1].cases[1].status, "not-owed");
  assert.strictEqual(t.rows[1].cases[0].owner, "ops");
  assert.deepStrictEqual(t.summary, { ids: 3, met: 1, partial: 0, failing: 0, gap: 1, not_owed: 0, outside_tests: 1 });
});
