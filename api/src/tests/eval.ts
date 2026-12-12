import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { pool } from "../db";
import { Client, assert, ask, sleep, startServer, waitDone } from "./helpers";
import { makePdf } from "./pdfs";

const base = await startServer();
const tag = Date.now().toString(36);

const handbook = await makePdf([
  [
    "Leave policy. Employees receive 24 days of paid annual leave per year. Unused leave of up to 10 days can be carried over to the next year. Sick leave is 12 days per year and needs a doctor's note after 3 consecutive days.",
  ],
  [
    "Notice period. The notice period for resignation is 60 days for managers and 30 days for all other staff. Working hours are 9:30 am to 6:00 pm, Monday to Friday. Remote work is allowed up to 2 days per week with manager approval.",
  ],
]);
const rateCard = await makePdf([
  [
    "Rate card. All prices are in US dollars. Annual billing gives a 20 percent discount.",
    ["Plan", "Monthly price", "Seats"],
    ["Starter", "15", "3"],
    ["Team", "49", "10"],
    ["Business", "199", "50"],
  ],
]);
const contract = await makePdf([
  [
    "This contract is between Northwind Traders (Vendor) and Orbit Labs (Client). The contract term is 24 months starting 1 March 2026.",
    "Payment is due within 45 days of invoice. Late payments incur 1.5 percent interest per month. Either party may terminate this contract with 90 days written notice. The agreement is governed by the laws of Karnataka, India.",
  ],
]);

// expect = text the answer must contain; null = the app should abstain
const questions: { q: string; expect: string | null }[] = [
  { q: "How many days of paid annual leave do employees get?", expect: "24" },
  { q: "How many sick leave days are there per year?", expect: "12" },
  { q: "What is the notice period for managers?", expect: "60" },
  { q: "How many days per week can staff work remotely?", expect: "2" },
  { q: "What are the working hours?", expect: "9:30" },
  { q: "What does the Team plan cost per month?", expect: "49" },
  { q: "How many seats does the Business plan include?", expect: "50" },
  { q: "Is there a discount for annual billing?", expect: "20" },
  { q: "Who is the vendor in the contract?", expect: "Northwind" },
  { q: "How long is the contract term?", expect: "24" },
  { q: "What interest applies to late payments?", expect: "1.5" },
  { q: "Which law governs the agreement?", expect: "Karnataka" },
  { q: "How much notice is needed to terminate the vendor contract?", expect: "90" },
  { q: "What is the CEO's salary?", expect: null },
  { q: "What is the capital of Mars?", expect: null },
  { q: "What is the refund policy for the Starter plan?", expect: null },
  { q: "Does the company offer dental insurance?", expect: null },
];

const user = new Client(base);
user.email = `eval-${tag}@example.test`;
const rows: { n: number; q: string; expect: string; got: string; pass: boolean }[] = [];

try {
  const s = await user.req("POST", "/auth/signup", { email: user.email, password: "eval-password-123" });
  assert(s.status === 201, `signup failed: ${s.status}`);
  user.userId = s.data.id;

  for (const [name, bytes] of [
    ["employee-handbook.pdf", handbook],
    ["rate-card.pdf", rateCard],
    ["vendor-contract.pdf", contract],
  ] as const) {
    const up = await user.upload(name, bytes);
    assert(up.status === 202, `upload ${name}: ${up.status}`);
    const d = await waitDone(user, up.data.id);
    assert(d.status === "ready", `${name} ${d.status}: ${d.error}`);
  }

  for (const [i, { q, expect }] of questions.entries()) {
    const r = await ask(user, q);
    const abstained = r.data?.abstained === true;
    const answer = String(r.data?.answer ?? r.data?.error ?? "");
    let pass: boolean;
    if (expect === null) {
      pass = abstained;
    } else {
      pass =
        !abstained &&
        (r.data?.sources?.length ?? 0) > 0 &&
        answer.toLowerCase().includes(expect.toLowerCase());
    }
    rows.push({
      n: i + 1,
      q,
      expect: expect === null ? "should abstain" : `contains "${expect}"`,
      got: abstained ? "abstained" : answer.replace(/\s+/g, " ").slice(0, 70),
      pass,
    });
    console.log(`${pass ? "PASS" : "FAIL"}  ${i + 1}. ${q}`);
    await sleep(500);
  }

  const passed = rows.filter((r) => r.pass).length;
  const md = [
    "# Evaluation results",
    "",
    `Date: ${new Date().toISOString().slice(0, 10)}  `,
    `Model: ${process.env.LLM_MODEL ?? "openai/gpt-oss-120b"}  `,
    `Abstain gate (MIN_SIM): ${process.env.MIN_SIM ?? "0.25"}  `,
    `Documents: a 2-page handbook, a table-based rate card, a vendor contract (all generated in code)  `,
    `**Score: ${passed}/${rows.length}**`,
    "",
    "| # | Question | Expected | Got | Pass |",
    "|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.n} | ${r.q} | ${r.expect} | ${r.got.replace(/\|/g, "/")} | ${r.pass ? "yes" : "NO"} |`),
    "",
  ].join("\n");

  const out = fileURLToPath(new URL("../../../docs/eval-results.md", import.meta.url));
  mkdirSync(fileURLToPath(new URL("../../../docs", import.meta.url)), { recursive: true });
  writeFileSync(out, md);
  console.log(`\nScore: ${passed}/${rows.length}. Saved to docs/eval-results.md`);
} finally {
  await pool.query("DELETE FROM users WHERE email = $1", [user.email]).catch(console.error);
  await pool.end();
  process.exit(0);
}