const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { mapRow, duplicateInstagramUsernames } = require("../scripts/import-influencer-csv");

test("legacy CSV import normalizes Instagram usernames and extracts a profile URL handle", () => {
  const mapped = mapRow({ instagram_profile_url: "https://www.instagram.com/Example.Creator/", followers_count: "10", previously_worked: "No" }, 2, []);
  assert.equal(mapped.instagram_username, "example.creator");
  assert.equal(mapped.instagram_profile_url, "https://www.instagram.com/Example.Creator/");
});

test("legacy CSV import rejects a profile URL that points to a different username", () => {
  assert.throws(() => mapRow({
    instagram_username: "@example",
    instagram_profile_url: "https://instagram.com/another_creator/",
    followers_count: "10"
  }, 4, []), /does not match instagram_username/);
});

test("legacy CSV import detects case and at-sign duplicate creator rows", () => {
  const duplicates = duplicateInstagramUsernames([
    { instagram_username: "Example" },
    { instagram_username: "@example" },
    { instagram_username: "another" }
  ]);
  assert.deepEqual(duplicates, [{ username: "example", rowNumbers: [2, 3] }]);
});

test("legacy CSV importer blocks commit mode before any database access", () => {
  const scriptPath = path.join(__dirname, "..", "scripts", "import-influencer-csv.js");
  const result = spawnSync(process.execPath, [scriptPath, "--file", "missing.csv", "--commit"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CSV commits are disabled because this importer writes to the retired legacy table/);
  assert.doesNotMatch(result.stdout + result.stderr, /Supabase environment variables are missing|CSV file not found/);
});
