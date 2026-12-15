import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Calendar,
  Check,
  Clock,
  Copy,
  Lightbulb,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { ViewTab } from "../../types";
import { triggerHaptic } from "../../utils/haptics";

interface AiBasicsHubProps {
  onSelectTab?: (tab: ViewTab) => void;
}

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export const AI_BASICS_LAST_UPDATED = "December 15, 2026";

interface ToolCategory {
  id: string;
  name: string;
  whatItDoes: string;
  realExample: string;
  tryFirst: string;
  watchOutFor: string;
}

export const AI_TOOL_CATEGORIES: ToolCategory[] = [
  {
    id: "chat-assistants",
    name: "Chat Assistants",
    whatItDoes:
      "General-purpose writing, brainstorming, summarizing, and Q&A tools that respond in plain conversation.",
    realExample: "ChatGPT (OpenAI), Claude (Anthropic), or Gemini (Google)",
    tryFirst:
      "Paste a dense letter, bill, or policy document (with personal account numbers removed) and ask for a 5-bullet plain-English summary.",
    watchOutFor:
      "They will answer confidently even when they do not know a fact. Always verify dates, quotes, and numbers against a primary source.",
  },
  {
    id: "search-research",
    name: "Search and Research Tools",
    whatItDoes:
      "AI search engines that browse live web pages and return a synthesized answer with numbered source links.",
    realExample: "Perplexity",
    tryFirst:
      "Ask a comparison question — like comparing two home appliances or two savings account rules — and click at least two of the cited links to verify.",
    watchOutFor:
      "A citation link does not prove the summary read the page accurately. Open the link before acting on medical, legal, or financial claims.",
  },
  {
    id: "coding-assistants",
    name: "Coding Assistants",
    whatItDoes:
      "Tools that read code files, explain what a program does, find bugs, and draft small scripts or web pages.",
    realExample: "Cursor or GitHub Copilot",
    tryFirst:
      "Ask a coding assistant to write a small spreadsheet formula or a 20-line script that cleans up a CSV file of your own sample data.",
    watchOutFor:
      "Never run a terminal command or script you do not understand, especially anything that deletes files, installs unknown packages, or touches passwords.",
  },
  {
    id: "image-video",
    name: "Image and Video Tools",
    whatItDoes:
      "Generators that turn short text descriptions into illustrations, product mockups, photo edits, or short video clips.",
    realExample: "Adobe Firefly, Midjourney, or Runway",
    tryFirst:
      "Generate a simple flyer background or diagram mockup using a clear description of subject, lighting, and style.",
    watchOutFor:
      "Generated text inside images can still misspell words, and commercial usage rights vary by tool — check the license before using output for a business.",
  },
  {
    id: "voice-tools",
    name: "Voice Tools",
    whatItDoes:
      "Speech-to-text tools that transcribe voice memos accurately and text-to-speech tools that read written text aloud naturally.",
    realExample: "ElevenLabs (speech generation) and OpenAI Whisper (transcription)",
    tryFirst:
      "Record a two-minute voice note explaining a project you need to do this week, transcribe it, and turn it into a checklist.",
    watchOutFor:
      "Voice cloning makes phone scams easier to fake. Never send money or share codes based solely on a familiar-sounding voice on a call.",
  },
  {
    id: "agent-tools",
    name: "Agent Tools",
    whatItDoes:
      "Assistants connected to external tools and APIs so they can look up live data, run multi-step workflows, or fetch filings on your behalf.",
    realExample: "MCP-compatible clients (such as Claude Desktop or Cursor) and x402 API agents",
    tryFirst:
      "Start with a read-only tool — such as letting an assistant read a public market quote or SEC filing — before ever granting write permissions.",
    watchOutFor:
      "Every permission you grant is real access. Keep agents read-only at first and set strict spending caps whenever an agent can pay for data.",
  },
];

export interface StarterPrompt {
  id: string;
  title: string;
  useCase: string;
  prompt: string;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    id: "explain-simply",
    title: "1. Explain a complex topic without jargon",
    useCase: "Great for learning any unfamiliar concept, filing, or tech term.",
    prompt: `Explain [TOPIC] to a smart adult who has never studied it before.
Context: I am trying to understand it so I can [YOUR GOAL].
Format:
1. A 2-sentence plain-English definition.
2. One concrete everyday example.
3. Three common mistakes beginners make.
Keep every sentence short and define any technical word you use.`,
  },
  {
    id: "messy-notes-to-plan",
    title: "2. Turn messy notes into an action plan",
    useCase: "Great for turning brain-dumps, meeting notes, or errands into next steps.",
    prompt: `Here are my rough notes about [PROJECT OR TASK]:
"""
[PASTE YOUR MESSY NOTES HERE — NO PASSWORDS OR ACCOUNT NUMBERS]
"""
Turn these notes into:
- A prioritized checklist (most urgent first)
- Open questions I still need to answer
- The single easiest 10-minute task I can do right now
Do not invent facts that are not in my notes. If something is unclear, list it under Open Questions.`,
  },
  {
    id: "draft-critique",
    title: "3. Tighten and improve something you wrote",
    useCase: "Great for emails, cover letters, proposals, or difficult messages.",
    prompt: `Act as a calm, clear editor. Below is a draft [EMAIL / MESSAGE / DOCUMENT] I am sending to [AUDIENCE] to [GOAL].
1. List 3 specific ways to make it clearer and shorter.
2. Rewrite it in a polite, direct tone under [WORD COUNT] words.
3. Keep all my original facts unchanged — do not add claims I did not make.

Draft:
"""
[PASTE YOUR DRAFT HERE]
"""`,
  },
];

export const STOCK_BLOC_AGENT_PRICES = [
  { route: "GET /api/v1/market/quote", price: "$0.01", purpose: "Live price quote and daily move for one stock ticker" },
  { route: "GET /api/v1/intelligence/changes", price: "$0.01", purpose: "Structured feed of what changed across tracked tickers" },
  { route: "GET /api/v1/intelligence/sb-score", price: "$0.05", purpose: "5-factor quantitative score breakdown for a ticker" },
  { route: "POST /api/v1/sec/analyst", price: "$0.05", purpose: "Structured SEC filing analysis and risk diff summary" },
  { route: "GET /api/v1/intelligence/earnings-pack", price: "$0.35", purpose: "Full pre-earnings dossier combining quote, score, and filings" },
  { route: "GET /api/v1/signals/8k", price: "$0.05", purpose: "Recent SEC Form 8-K material event filings" },
  { route: "GET /api/v1/data/sec", price: "$0.10", purpose: "Smart Money: institutional 13F holder filings" },
  { route: "GET /api/v1/data/insider", price: "$0.02", purpose: "Smart Money: corporate insider Form 4 filings" },
  { route: "GET /api/v1/data/congress", price: "$0.02", purpose: "Smart Money: Congressional PTR disclosure filings" },
];

export const AiBasicsHub: React.FC<AiBasicsHubProps> = ({ onSelectTab }) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (id: string, text: string) => {
    triggerHaptic("selection");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, tab: ViewTab) => {
    if (!onSelectTab || !isPlainLeftClick(e)) return;
    e.preventDefault();
    triggerHaptic("selection");
    onSelectTab(tab);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-10 min-w-0">
      {/* Breadcrumb + Meta */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <a
          href="/education"
          onClick={(e) => handleNav(e, "education")}
          className="inline-flex items-center gap-1.5 text-[#00f5d4] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>Back to Stock Bloc Education</span>
        </a>
        <span className="inline-flex items-center gap-1.5 text-slate-400">
          <Calendar className="w-3.5 h-3.5 text-[#00f5d4]/70 shrink-0" />
          <span>Last updated: {AI_BASICS_LAST_UPDATED}</span>
        </span>
      </div>

      {/* Hero Header */}
      <header className="space-y-4 border-b border-[#00f5d4]/20 pb-6 min-w-0">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#00f5d4]/15 border border-[#00f5d4]/35 text-[11px] font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Start Here &bull; Complete Beginner Track</span>
        </div>

        <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight break-words">
          Start Here: AI Basics
        </h1>

        <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl break-words">
          Five short, practical lessons written for regular people — no coding background and no
          hype. Read them in order, skip nothing, and try the 10-minute exercise at the end of each
          lesson.
        </p>

        {/* Lesson Jump List */}
        <nav
          aria-label="Lessons in AI Basics"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 text-xs font-mono"
        >
          {[
            { href: "#lesson-1", label: "1. What AI actually is" },
            { href: "#lesson-2", label: "2. The tools that matter" },
            { href: "#lesson-3", label: "3. Prompting basics" },
            { href: "#lesson-4", label: "4. Agents explained" },
            { href: "#lesson-5", label: "5. Safety and money" },
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-slate-200 hover:border-[#00f5d4]/50 hover:text-[#00f5d4] transition-colors truncate"
            >
              {item.label}
            </a>
          ))}
          <a
            href="/education/ai-glossary"
            onClick={(e) => handleNav(e, "ai_glossary")}
            className="rounded-lg border border-[#00f5d4]/30 bg-[#00f5d4]/10 px-3 py-2 text-[#00f5d4] hover:bg-[#00f5d4]/20 transition-colors flex items-center justify-between gap-1"
          >
            <span className="truncate">Open AI Glossary</span>
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
          </a>
        </nav>
      </header>

      {/* LESSON 1 */}
      <article
        id="lesson-1"
        className="scroll-mt-24 rounded-2xl border border-slate-800 bg-slate-950/70 p-5 sm:p-7 space-y-5 min-w-0"
      >
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-widest text-[#00f5d4]">
            Lesson 1 of 5
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white break-words">
            What AI Actually Is, and What It Is Not
          </h2>
        </div>

        <div className="space-y-3 text-sm sm:text-base text-slate-300 leading-relaxed">
          <p>
            Modern AI tools — like chat assistants — are powered by software called{" "}
            <strong className="text-white">models</strong>. A model is a large mathematical program
            that learned patterns from massive collections of text, code, images, or audio during a
            process called <strong className="text-white">training</strong>.
          </p>
          <p>
            When you type a question, the model does not look up an answer in a verified encyclopedia
            or "think" like a human. It predicts the most likely next pieces of text (called{" "}
            <strong className="text-white">tokens</strong>) based on the patterns it saw during
            training and the words you just typed.
          </p>
          <p>
            <strong className="text-white">Why AI can sound confident and still be wrong:</strong>{" "}
            Because the model is optimized to produce fluent, plausible-sounding sentences, it uses
            the same calm, authoritative tone whether a fact is true or completely invented. When an
            AI makes up a court case, a stock price, or a historical date, people call that a{" "}
            <strong className="text-white">hallucination</strong>. It is not lying on purpose — it
            is filling in a plausible pattern where it lacks verified data.
          </p>
          <p>
            <strong className="text-white">What AI is good at:</strong> drafting text, summarizing
            documents you give it, translating, brainstorming options, explaining concepts, and
            writing small pieces of code.{" "}
            <strong className="text-white">What AI is not:</strong> a guaranteed source of truth, a
            licensed doctor or lawyer, or a mind that understands your life outside what you tell it.
          </p>
        </div>

        <div className="rounded-xl border border-[#00f5d4]/30 bg-[#00f5d4]/5 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Try this in under 10 minutes</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">
            Open any free chat assistant and ask two questions: first, ask it to summarize a short
            paragraph you paste in (something it can read directly); second, ask it for a specific
            local fact from your town — like the exact hours of a small neighborhood shop. Check
            both answers yourself so you can feel the difference between{" "}
            <em>working from text you gave it</em> and <em>guessing from memory</em>.
          </p>
        </div>
      </article>

      {/* LESSON 2 */}
      <article
        id="lesson-2"
        className="scroll-mt-24 rounded-2xl border border-slate-800 bg-slate-950/70 p-5 sm:p-7 space-y-5 min-w-0"
      >
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-widest text-[#00f5d4]">
            Lesson 2 of 5
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white break-words flex items-center gap-2">
            <Wrench className="w-5 h-5 text-[#00f5d4] shrink-0" />
            <span>The Tools That Matter</span>
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed pt-1">
            You do not need fifty AI apps. Almost every useful AI product today falls into one of
            these six categories. Pick one category that fits a real task you already do.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {AI_TOOL_CATEGORIES.map((tool) => (
            <div
              key={tool.id}
              className="rounded-xl border border-slate-800 bg-black/50 p-4 space-y-2.5 min-w-0"
            >
              <h3 className="text-base font-semibold text-white break-words">{tool.name}</h3>
              <dl className="space-y-2 text-xs sm:text-sm">
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-[#00f5d4]">
                    What it does
                  </dt>
                  <dd className="text-slate-300 leading-relaxed break-words">{tool.whatItDoes}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    Real example
                  </dt>
                  <dd className="text-white font-medium break-words">{tool.realExample}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                    What to try first
                  </dt>
                  <dd className="text-slate-300 leading-relaxed break-words">{tool.tryFirst}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-amber-400">
                    What to watch out for
                  </dt>
                  <dd className="text-slate-300 leading-relaxed break-words">{tool.watchOutFor}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-[#00f5d4]/30 bg-[#00f5d4]/5 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Try this in under 10 minutes</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">
            Pick <strong>one</strong> category above that matches something on your to-do list this
            week — not all six. Open the free tier of its example tool and run the exact "What to
            try first" task on one small real item from your day.
          </p>
        </div>
      </article>

      {/* LESSON 3 */}
      <article
        id="lesson-3"
        className="scroll-mt-24 rounded-2xl border border-slate-800 bg-slate-950/70 p-5 sm:p-7 space-y-5 min-w-0"
      >
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-widest text-[#00f5d4]">
            Lesson 3 of 5
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white break-words flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-[#00f5d4] shrink-0" />
            <span>Prompting Basics</span>
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed pt-1">
            A <strong className="text-white">prompt</strong> is simply what you type into an AI
            tool. Good prompting is not about secret magic words — it is about being as clear as
            you would be when briefing a helpful new coworker.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl border border-slate-800 bg-black/40 p-4 space-y-1">
            <h3 className="font-semibold text-white">1. Give context</h3>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Say who this is for, what your goal is, and any limits (budget, time, tone). Without
              context, AI gives a generic answer.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-black/40 p-4 space-y-1">
            <h3 className="font-semibold text-white">2. Give an example</h3>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Paste one short sample of the style or structure you want. Showing one example beats
              writing two paragraphs of instructions.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-black/40 p-4 space-y-1">
            <h3 className="font-semibold text-white">3. Ask for a format</h3>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Specify whether you want 5 bullets, a comparison table, a 100-word email, or a
              step-by-step checklist.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-black/40 p-4 space-y-1">
            <h3 className="font-semibold text-white">4. Iterate in follow-ups</h3>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Treat the first reply as a rough draft. Reply with concrete fixes like "cut the
              second paragraph" or "make this simpler."
            </p>
          </div>
        </div>

        {/* 3 Copyable Starter Prompts */}
        <div className="space-y-3">
          <h3 className="text-sm font-mono uppercase tracking-wider text-slate-300">
            Three Copyable Starter Prompts You Can Use Today
          </h3>

          <div className="space-y-3">
            {STARTER_PROMPTS.map((item) => {
              const isCopied = copiedId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-800 bg-black/60 p-4 space-y-2.5 min-w-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-white break-words">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-400 break-words">{item.useCase}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.id, item.prompt)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#00f5d4]/40 bg-[#00f5d4]/10 hover:bg-[#00f5d4]/20 text-xs font-mono font-semibold text-[#00f5d4] transition-colors cursor-pointer shrink-0"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy prompt</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-xs font-mono text-slate-200 bg-slate-950 border border-slate-800 rounded-lg p-3 whitespace-pre-wrap break-words overflow-x-auto">
                    {item.prompt}
                  </pre>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#00f5d4]/30 bg-[#00f5d4]/5 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Try this in under 10 minutes</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">
            Copy <strong>Starter Prompt #2</strong> above, paste five messy bullet points from a
            real errand or project, and run it. Then send one follow-up message asking the AI to
            cut the list down to only what fits in 30 minutes today.
          </p>
        </div>
      </article>

      {/* LESSON 4 */}
      <article
        id="lesson-4"
        className="scroll-mt-24 rounded-2xl border border-slate-800 bg-slate-950/70 p-5 sm:p-7 space-y-5 min-w-0"
      >
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-widest text-[#00f5d4]">
            Lesson 4 of 5
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white break-words flex items-center gap-2">
            <Bot className="w-5 h-5 text-[#00f5d4] shrink-0" />
            <span>Agents Explained (and Why Paying Per Call Matters)</span>
          </h2>
        </div>

        <div className="space-y-3 text-sm sm:text-base text-slate-300 leading-relaxed">
          <p>
            A regular chat assistant only talks back to you. An{" "}
            <strong className="text-white">AI agent</strong> is a model that can also use{" "}
            <strong className="text-white">tools</strong> — calling websites, databases, or APIs in
            a loop to gather real facts and complete a multi-step job.
          </p>
          <p>
            <strong className="text-white">Tools and permissions:</strong> Every tool you give an
            agent comes with a boundary. Read-only tools (like fetching a live stock quote or
            reading a public SEC filing) are low risk. Write tools (like sending an email or placing
            a trade) should always require your explicit review until you trust the workflow.
          </p>
          <p>
            <strong className="text-white">Why agents paying for data (x402) matters:</strong>{" "}
            Traditional data APIs force a human to create an account, enter a credit card, sign up
            for a monthly subscription, and paste a secret API key into software. The{" "}
            <strong className="text-white">x402</strong> open payment protocol lets an agent pay
            pennies per request using USDC only when it actually needs a piece of data — no
            accounts, no subscriptions, and no shared credit card numbers.
          </p>
        </div>

        {/* Worked Example: Stock Bloc Real Prices */}
        <div className="rounded-xl border border-slate-800 bg-black/60 p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-semibold text-white">
              Worked Example: How an Agent Uses Stock Bloc via x402
            </h3>
            <a
              href="/developers"
              onClick={(e) => handleNav(e, "developers")}
              className="inline-flex items-center gap-1 text-xs font-mono text-[#00f5d4] hover:text-white transition-colors"
            >
              <span>Inspect Developers Portal</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Suppose your research agent wants to check a company before earnings. Instead of paying
            for an expensive monthly terminal seat, it calls only the endpoints it needs and pays
            Stock Bloc&apos;s exact per-call USDC price on Base:
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Endpoint</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Price (USDC)</th>
                  <th className="py-2 font-semibold">What the agent gets</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {STOCK_BLOC_AGENT_PRICES.map((item) => (
                  <tr key={item.route} className="align-top">
                    <td className="py-2 pr-3 text-[#00f5d4] break-all">{item.route}</td>
                    <td className="py-2 pr-3 text-white font-semibold whitespace-nowrap">
                      {item.price}
                    </td>
                    <td className="py-2 text-slate-300 font-sans">{item.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            For example, checking one live quote ($0.01), one SB Score ($0.05), and one insider
            Form 4 lookup ($0.02) costs $0.08 total — paid per call, with a cryptographic receipt
            the agent can verify for free at{" "}
            <code className="text-[#00f5d4]">/api/v1/receipts/verify</code>.
          </p>
        </div>

        <div className="rounded-xl border border-[#00f5d4]/30 bg-[#00f5d4]/5 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Try this in under 10 minutes</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">
            Visit{" "}
            <a
              href="/developers"
              onClick={(e) => handleNav(e, "developers")}
              className="text-[#00f5d4] underline underline-offset-2"
            >
              Stock Bloc Developers
            </a>{" "}
            and read the x402 call flow for{" "}
            <code className="text-xs font-mono text-white">GET /api/v1/market/quote</code>: see how
            an unpaid request returns HTTP 402 with the exact $0.01 payment terms, and how a paid
            retry returns live data with a signed receipt.
          </p>
        </div>
      </article>

      {/* LESSON 5 */}
      <article
        id="lesson-5"
        className="scroll-mt-24 rounded-2xl border border-slate-800 bg-slate-950/70 p-5 sm:p-7 space-y-5 min-w-0"
      >
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-widest text-[#00f5d4]">
            Lesson 5 of 5
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white break-words flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
            <span>Safety and Money</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl border border-rose-500/25 bg-rose-950/15 p-4 space-y-1.5">
            <h3 className="font-semibold text-white">Never paste secrets</h3>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Do not paste passwords, Social Security numbers, bank account or routing numbers,
              credit card numbers, private wallet seed phrases, or confidential client contracts
              into a chat box. Redact personal details first.
            </p>
          </div>
          <div className="rounded-xl border border-amber-500/25 bg-amber-950/15 p-4 space-y-1.5">
            <h3 className="font-semibold text-white">Verify every number AI gives you</h3>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Never move money, file taxes, or place a trade based on a number an AI generated from
              memory. Check primary filings (like SEC EDGAR), official bank statements, or
              verified market feeds.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-4 space-y-1.5">
            <h3 className="font-semibold text-white">Use free tiers first</h3>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Every major chat assistant, search tool, and open-course library offers a free tier.
              Spend at least two weeks on free tiers until you hit a real limit you care about.
            </p>
          </div>
          <div className="rounded-xl border border-slate-700 bg-black/50 p-4 space-y-1.5">
            <h3 className="font-semibold text-white">Watch out for subscription creep</h3>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Many AI startups sell $20/month "wrappers" that do the exact same thing as a general
              free assistant. Before paying for any recurring plan, check whether one tool you
              already use — or a pay-per-use API — covers it for pennies.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#00f5d4]/30 bg-[#00f5d4]/5 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00f5d4]">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Try this in under 10 minutes</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">
            Check the privacy settings of the AI tool you used in Lesson 1 (most let you turn off
            training on your chats in two clicks), then review your bank or card statement for any
            overlapping monthly AI subscriptions you have not used in the last 30 days.
          </p>
        </div>
      </article>

      {/* Next Step Footer */}
      <footer className="rounded-2xl border border-[#00f5d4]/25 bg-slate-950/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-mono uppercase tracking-wider text-[#00f5d4]">
            Next Recommended Track
          </div>
          <div className="text-base font-semibold text-white">
            Bookmark the AI Glossary for plain-English lookups
          </div>
        </div>
        <a
          href="/education/ai-glossary"
          onClick={(e) => handleNav(e, "ai_glossary")}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#00f5d4] text-black font-mono font-bold text-xs uppercase tracking-wider hover:bg-[#3bfae0] transition-colors shrink-0"
        >
          <span>Open AI Glossary</span>
          <ArrowRight className="w-4 h-4" />
        </a>
      </footer>
    </div>
  );
};

export default AiBasicsHub;
