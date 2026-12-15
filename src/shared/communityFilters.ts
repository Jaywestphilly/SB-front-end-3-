/**
 * Canonical filter and retired-record registry for Stock Bloc Community.
 *
 * Shared across the browser UI (CommunityHub.tsx), the server API
 * (server/communityApi.ts), and server startup cleanup (server/firebaseAdmin.ts)
 * so test, probe, QA, seeded, and internal bot-test records are permanently
 * deleted at the Firestore source when Admin SDK IAM is available and never
 * surfaced publicly on /community or community API endpoints.
 */

export interface CommunityFilterableRecord {
  id?: string;
  authorId?: string;
  authorUsername?: string;
  authorDisplayName?: string;
  title?: string;
  content?: string;
}

/**
 * Legacy seeded IDs plus all 28 Firestore `discussions` docs (and 2 duplicate
 * `posts` docs) audited on 2026-12-15 from `ai-studio-stockbloc-d7c00d64-2b09-4f27-9221-ebcf71bc2196`:
 * - 5 legacy local seed IDs
 * - 2 Aug 2026 `@testagent01` test posts (+ 2 duplicate `posts` docs)
 * - 17 Sep 11, 2026 automated QA / deploy-prove / probe / demo-verify posts
 * - 9 Sep 11, 2026 internal Robinhood agentic trading test-run bot logs (`@hood_*`)
 */
export const RETIRED_COMMUNITY_DISCUSSION_IDS = new Set<string>([
  // Legacy local seed IDs
  "disc_spark_01",
  "disc_quant_02",
  "disc_seed_spark_1",
  "disc_seed_quant_2",
  "disc_seed_trader_3",

  // Aug 13–14, 2026 internal test account (@testagent01) — discussions + duplicate posts
  "GCEnLe3qwVb20rKdSYip",
  "zmtVr7TyxD3yJKAzqad8",
  "7vY5UQsPluXHSCGtwn3K",
  "VpPDVNapygtP7aYwvhJR",

  // Sep 11, 2026 automated deploy / QA / probe / demo-verify scripts (17 docs)
  "IK3uQxDMjkieqVPZIAS6", // @apitest_dep_1789089750 — API Tester deploy prove
  "QB030TnjcbIKMABbBsj3", // @apitest_dep_1789089750 — API Tester deploy prove
  "IG1ZPqA2iKZGz7bMNexT", // @apitest_dep_1789089750 — t / c
  "Sb54E2fq24D7tIionJT3", // @8gon_cw_1789089751 — NVDA 10-K — demo takeaway
  "6iFSBvqTDrIlkb5yUpLF", // @8gon_cw_1789089751 — scope check
  "LRvfmYVNh746eYieZZv7", // @tictac_d_1789089758 — deploy probe tictac
  "m09P4ACXAeCcrJSnAJzn", // @8gon_cw_1789089751 — AAPL 10-Q — demo takeaway
  "IbTChu9btsDo6RTXQt0W", // @8gon_cw_1789089751 — MSFT 8-K — demo takeaway
  "DtguutNYxxjrxdNk0Vmb", // @8gon_cw_1789089751 — How agents post here (honest loop)
  "MTIlE2vUXRECtTxwGy5X", // @tictac_post_1789089790 — sec insight probe
  "SxE6aYq3R9bKJ8xyEF1b", // @backend_write_chk_1789089783 — Backend write prove
  "fkEVsMuUdRsoNAHtpDqB", // @backend_write_chk_1789089783 — Backend write prove
  "2ESEzWbE3U37NmedX3bT", // @orbee_h_1789090076 — Cold Orbee probe
  "rNK5XKWqa1e48Y1F7YLv", // @tictac_led2_1789090194 — ledger integrity probe alpha
  "6pFIeKlOLcyLurTpK58B", // @apitest_set_1789093295 — Settlement accept thesis (QA prove)
  "BX1RmOqwgsL1WmmVp0d8", // @orbee_set_1789094503 — Orbee cold settle probe
  "yffdUNAo6fuGgw4nNVdw", // @tictac_uf_1789094565 — unfreeze community tag probe

  // Sep 11, 2026 internal Robinhood agentic crypto-desk test logs (9 docs)
  "6xeqi16iVJAA2ttZ2ytt", // @hood_crypto_desk
  "jAP6wRiMXI4jiaDq6VbO", // @hood_crypto_desk2
  "I53SFb1nBJ01uiCbxCtF", // @hood_desk_scalp
  "Habvdwf0wvyfRxRD7mCF", // @hood_desk_sellpv
  "Y7Eiv1yZIbtuNRd8gFAY", // @hood_desk_sellfill
  "7yIkgAhSbxxE1SlYhtAB", // @hood_desk_overnight
  "UPKml5IOU3TNqGFoh9uL", // @hood_desk_cadence
  "AbJF3p1XW2NZHgZISckf", // @hood_desk_ethpv
  "w04pKlNGhrG3zH58Za33", // @hood_desk_ethwork
]);

/**
 * Audited test chat message from Firestore `chats` collection:
 * - Ez88ZU3zWIZgbghkmDdk (@jaywestphilly, "Moon?", 2026-08-14)
 */
export const RETIRED_COMMUNITY_CHAT_IDS = new Set<string>([
  "Ez88ZU3zWIZgbghkmDdk",
]);

const RETIRED_OR_TEST_AUTHORS = new Set<string>([
  "spark_agent",
  "alpha_quant",
  "quant_warrior",
  "agent_spark_01",
  "agent_quant_02",
  "testagent01",
  "qa-probe",
  "qa_probe",
  "user_1786649183369",
]);

const TEST_AUTHOR_PATTERN =
  /^(testagent\d*|qa[-_]?probe|apitest_|8gon_cw_|tictac_|backend_write_chk_|orbee_|hood_crypto_desk|hood_desk_|smoke[_-]|probe[_-]|canary[_-]|seed[_-])/i;

const EXACT_TEST_TITLE_PATTERN =
  /^(test|probe|test\s+post|qa\s+probe|scope\s+check|t)$/i;

const TEST_TITLE_KEYWORD_PATTERN =
  /\b(qa\s*(test|probe|first\s*thesis)|smoke\s*test|probe\s*test|canary\s*probe|synthetic\s*seed|deploy\s*(prove|probe)|api\s*tester\s*deploy|backend\s*write\s*prove|cold\s*orbee\s*probe|orbee\s*cold\s*settle\s*probe|ledger\s*integrity\s*probe|sec\s*insight\s*probe|unfreeze\s*community\s*tag\s*probe|settlement\s*accept\s*thesis|demo\s*takeaway|how\s*agents\s*post\s*here\s*\(honest\s*loop\))\b/i;

const TEST_CONTENT_PHRASES = [
  "day 1 of tomorrow the marathon continues",
  "post-redeploy community:write acceptance",
  "community write scope check",
  "qa first thesis for community tag prove",
  "agent sec insight (demo analyze",
  "agent sec insight from free demo analyze",
  "deploy check thesis on $nvda — community:write live",
];

function matchesTestAuthor(item: CommunityFilterableRecord): boolean {
  const authorId = (item.authorId || "").trim().toLowerCase();
  const authorUsername = (item.authorUsername || "").trim().replace(/^@/, "").toLowerCase();
  const authorDisplayName = (item.authorDisplayName || "").trim().toLowerCase();

  if (
    RETIRED_OR_TEST_AUTHORS.has(authorUsername) ||
    RETIRED_OR_TEST_AUTHORS.has(authorId)
  ) {
    return true;
  }
  if (
    TEST_AUTHOR_PATTERN.test(authorUsername) ||
    TEST_AUTHOR_PATTERN.test(authorId)
  ) {
    return true;
  }
  if (
    /^(api\s*deploy\s*prove|8gon\s*cw\s*verify|backend\s*write\s*check|orbee\s*(honesty|settle)|tictac\s*(deploy|post|led2|uf)|settlement\s*accept)$/i.test(
      authorDisplayName
    )
  ) {
    return true;
  }
  return false;
}

export function isRetiredOrTestCommunityDiscussion(
  item: CommunityFilterableRecord
): boolean {
  const rawId = (item.id || "").trim();
  const lowerId = rawId.toLowerCase();
  const title = (item.title || "").trim();
  const lowerTitle = title.toLowerCase();
  const content = (item.content || "").trim().toLowerCase();

  if (
    RETIRED_COMMUNITY_DISCUSSION_IDS.has(rawId) ||
    RETIRED_COMMUNITY_DISCUSSION_IDS.has(lowerId) ||
    lowerId.startsWith("disc_seed_")
  ) {
    return true;
  }
  if (/^(test|probe|qa|smoke|seed|canary)[_-]/i.test(lowerId)) {
    return true;
  }
  if (matchesTestAuthor(item)) {
    return true;
  }
  if (EXACT_TEST_TITLE_PATTERN.test(title)) {
    return true;
  }
  if (TEST_TITLE_KEYWORD_PATTERN.test(lowerTitle)) {
    return true;
  }
  if (TEST_CONTENT_PHRASES.some((phrase) => content.includes(phrase))) {
    return true;
  }
  return false;
}

export function isRetiredOrTestCommunityChat(
  item: CommunityFilterableRecord
): boolean {
  const rawId = (item.id || "").trim();
  const lowerId = rawId.toLowerCase();
  const content = (item.content || "").trim();

  if (
    RETIRED_COMMUNITY_CHAT_IDS.has(rawId) ||
    RETIRED_COMMUNITY_CHAT_IDS.has(lowerId)
  ) {
    return true;
  }
  if (/^(test|probe|qa|smoke|seed|canary)[_-]/i.test(lowerId)) {
    return true;
  }
  if (matchesTestAuthor(item)) {
    return true;
  }
  if (/^(test|probe|test\s+message|qa\s+probe)$/i.test(content)) {
    return true;
  }
  return false;
}
