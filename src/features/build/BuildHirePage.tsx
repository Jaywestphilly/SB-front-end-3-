import React, { useState } from "react";
import { ArrowUpRight, Check, Mail, PhoneCall, Send } from "lucide-react";
import type { ViewTab } from "../../types";

export const BUILD_CONTACT_EMAIL = "Thestockbloc@gmail.com";
export const BUILD_PAGE_TITLE = "Hire Stock Bloc to build it.";

export interface BuildInquiryFields {
  name: string;
  business: string;
  email: string;
  phone: string;
  need: string;
}

export function buildInquiryMailto(fields: BuildInquiryFields): string {
  const cleanName = fields.name.trim();
  const cleanBusiness = fields.business.trim();
  const cleanEmail = fields.email.trim();
  const cleanPhone = fields.phone.trim();
  const cleanNeed = fields.need.trim();

  const senderLabel = cleanBusiness || cleanName || "local business";
  const subject = `Build inquiry from ${senderLabel}`;
  const body = [
    `Name: ${cleanName}`,
    `Business: ${cleanBusiness}`,
    `Email: ${cleanEmail}`,
    `Phone: ${cleanPhone}`,
    "",
    "What do you need?",
    cleanNeed,
  ].join("\n");

  return `mailto:${BUILD_CONTACT_EMAIL}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export function buildBookCallMailto(): string {
  const subject = "Book a call about building for my business";
  const body = [
    "Hi Jay,",
    "",
    "I would like to book a call about building for my business.",
    "",
    "Name: ",
    "Business: ",
    "Phone: ",
    "Best time to call: ",
  ].join("\n");

  return `mailto:${BUILD_CONTACT_EMAIL}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export const BOOK_A_CALL_MAILTO = buildBookCallMailto();

interface BuiltWorkCard {
  id: string;
  title: string;
  href: string;
  tab: ViewTab;
  tag: string;
  description: string;
}

const WHAT_I_HAVE_BUILT: BuiltWorkCard[] = [
  {
    id: "ticker-verdict",
    title: "Ticker Verdict",
    href: "/developers",
    tab: "developers",
    tag: "Live Tool",
    description:
      "Turns SEC filings and market data into a plain-English A–F score with clear reasons on the Stock Bloc Developers portal.",
  },
  {
    id: "the-arena",
    title: "The Arena",
    href: "/the-arena",
    tab: "the_arena",
    tag: "Simulation",
    description:
      "A 90-second trading discipline simulation using fake money only—not real money—with interactive charts and after-action coaching.",
  },
  {
    id: "value-bench",
    title: "Value Bench",
    href: "/benchmark",
    tab: "benchmark",
    tag: "Benchmark",
    description:
      "An automated benchmark that scores AI models on frozen historical market tasks—benchmark scoring only, not real-money trading.",
  },
];

const WHAT_I_CAN_BUILD: string[] = [
  "A modern website",
  "An AI assistant that answers customer questions",
  "A lead capture form that emails you new leads",
];

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

export interface BuildHirePageProps {
  onSelectTab?: (tab: ViewTab) => void;
  /** Optional hook for tests to inspect mailto launches without triggering browser navigation */
  onOpenMailto?: (mailtoUrl: string) => void;
}

export const BuildHirePage: React.FC<BuildHirePageProps> = ({
  onSelectTab,
  onOpenMailto,
}) => {
  const [name, setName] = useState("");
  const [business, setBusiness] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [need, setNeed] = useState("");
  const [submittedMailto, setSubmittedMailto] = useState<string | null>(null);

  const handleNavigateCard = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tab: ViewTab
  ) => {
    if (!onSelectTab || !isPlainLeftClick(e)) return;
    e.preventDefault();
    onSelectTab(tab);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const mailtoUrl = buildInquiryMailto({
      name,
      business,
      email,
      phone,
      need,
    });
    setSubmittedMailto(mailtoUrl);
    if (onOpenMailto) {
      onOpenMailto(mailtoUrl);
    } else if (typeof window !== "undefined") {
      window.location.href = mailtoUrl;
    }
  };

  return (
    <section
      data-testid="build-hire-page"
      aria-labelledby="build-hire-headline"
      className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 font-sans text-white overflow-x-clip space-y-8 sm:space-y-10"
    >
      {/* Hero */}
      <header className="rounded-2xl border border-[#00f5d4]/30 bg-[#060f1c]/85 backdrop-blur-md p-6 sm:p-8 space-y-5">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#00f5d4]">
          {BUILD_PAGE_TITLE}
        </p>

        <div className="space-y-3">
          <h1
            id="build-hire-headline"
            className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight"
          >
            I build AI tools for local businesses.
          </h1>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
            Websites, AI assistants, and lead tools, built fast by Jay, the
            builder behind Stock Bloc.
          </p>
        </div>

        <div className="pt-1 flex flex-wrap items-center gap-3">
          <a
            href={BOOK_A_CALL_MAILTO}
            data-testid="build-book-call-btn"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-[#00f5d4] bg-[#00f5d4]/15 hover:bg-[#00f5d4]/25 text-white font-mono text-xs sm:text-sm font-bold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
          >
            <PhoneCall className="w-4 h-4 text-[#00f5d4] shrink-0" aria-hidden="true" />
            <span>Book a call</span>
          </a>
        </div>
      </header>

      {/* What I have built */}
      <section aria-labelledby="what-i-have-built-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            id="what-i-have-built-heading"
            className="text-lg sm:text-xl font-bold text-white tracking-tight"
          >
            What I have built
          </h2>
          <p className="text-xs sm:text-sm text-slate-300">
            Live pages you can open and try right now on Stock Bloc.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {WHAT_I_HAVE_BUILT.map((item) => (
            <a
              key={item.id}
              href={item.href}
              data-testid={`build-work-card-${item.id}`}
              onClick={(e) => handleNavigateCard(e, item.tab)}
              className="group rounded-2xl border border-[#00f5d4]/25 hover:border-[#00f5d4]/60 bg-[#060f1c]/80 backdrop-blur-md p-5 flex flex-col justify-between gap-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#00f5d4]">
                    {item.tag}
                  </span>
                  <ArrowUpRight
                    className="w-4 h-4 text-[#00f5d4] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>
                <h3 className="text-base font-bold text-white">{item.title}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {item.description}
                </p>
              </div>

              <span className="inline-flex items-center min-h-[32px] font-mono text-xs font-semibold text-[#00f5d4]">
                Open {item.title} →
              </span>
            </a>
          ))}
        </div>
      </section>

      {/* What I can build for you */}
      <section
        aria-labelledby="what-i-can-build-heading"
        className="rounded-2xl border border-[#00f5d4]/25 bg-[#060f1c]/80 backdrop-blur-md p-6 sm:p-7 space-y-4"
      >
        <h2
          id="what-i-can-build-heading"
          className="text-lg sm:text-xl font-bold text-white tracking-tight"
        >
          What I can build for you
        </h2>

        <ul className="space-y-3" data-testid="build-offerings-list">
          {WHAT_I_CAN_BUILD.map((item) => (
            <li
              key={item}
              className="flex items-start gap-3 text-sm sm:text-base text-slate-100 leading-snug"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 w-5 h-5 rounded-md border border-[#00f5d4]/50 bg-[#00f5d4]/10 inline-flex items-center justify-center shrink-0"
              >
                <Check className="w-3.5 h-3.5 text-[#00f5d4]" />
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Simple Inquiry Form */}
      <section
        aria-labelledby="build-inquiry-heading"
        className="rounded-2xl border border-[#00f5d4]/30 bg-[#060f1c]/85 backdrop-blur-md p-6 sm:p-8 space-y-5"
      >
        <div className="space-y-1.5">
          <h2
            id="build-inquiry-heading"
            className="text-lg sm:text-xl font-bold text-white tracking-tight"
          >
            Tell me what you need
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Fill out the form below to open your email app with a draft
            addressed to{" "}
            <span className="font-mono text-[#00f5d4]">{BUILD_CONTACT_EMAIL}</span>.
            Nothing is stored or tracked on this site.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          data-testid="build-inquiry-form"
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="build-name"
                className="block font-mono text-xs font-semibold text-slate-200"
              >
                Name
              </label>
              <input
                id="build-name"
                name="name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full min-h-[44px] rounded-xl border border-white/20 focus:border-[#00f5d4] bg-[#030914] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#00f5d4]/40"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="build-business"
                className="block font-mono text-xs font-semibold text-slate-200"
              >
                Business
              </label>
              <input
                id="build-business"
                name="business"
                type="text"
                value={business}
                onChange={(e) => setBusiness(e.target.value)}
                placeholder="Your business name"
                className="w-full min-h-[44px] rounded-xl border border-white/20 focus:border-[#00f5d4] bg-[#030914] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#00f5d4]/40"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="build-email"
                className="block font-mono text-xs font-semibold text-slate-200"
              >
                Email
              </label>
              <input
                id="build-email"
                name="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@business.com"
                className="w-full min-h-[44px] rounded-xl border border-white/20 focus:border-[#00f5d4] bg-[#030914] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#00f5d4]/40"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="build-phone"
                className="block font-mono text-xs font-semibold text-slate-200"
              >
                Phone
              </label>
              <input
                id="build-phone"
                name="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(555) 555-5555"
                className="w-full min-h-[44px] rounded-xl border border-white/20 focus:border-[#00f5d4] bg-[#030914] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#00f5d4]/40"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="build-need"
              className="block font-mono text-xs font-semibold text-slate-200"
            >
              What do you need?
            </label>
            <textarea
              id="build-need"
              name="need"
              rows={4}
              required
              value={need}
              onChange={(e) => setNeed(e.target.value)}
              placeholder="Describe the website, AI assistant, or lead capture form you want built."
              className="w-full rounded-xl border border-white/20 focus:border-[#00f5d4] bg-[#030914] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#00f5d4]/40 resize-y"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            <button
              type="submit"
              data-testid="build-inquiry-submit-btn"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-[#00f5d4] bg-[#00f5d4]/15 hover:bg-[#00f5d4]/25 text-white font-mono text-xs sm:text-sm font-bold tracking-wide cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
            >
              <Send className="w-4 h-4 text-[#00f5d4] shrink-0" aria-hidden="true" />
              <span>Open Email Inquiry</span>
            </button>

            <span className="text-xs text-slate-400">
              Opens your email app—no account or form storage.
            </span>
          </div>

          {submittedMailto && (
            <div
              role="status"
              data-testid="build-inquiry-mailto-fallback"
              className="rounded-xl border border-[#00f5d4]/30 bg-[#030914] px-4 py-3 text-xs text-slate-200 flex flex-wrap items-center gap-2"
            >
              <Mail className="w-4 h-4 text-[#00f5d4] shrink-0" aria-hidden="true" />
              <span>Email draft prepared.</span>
              <a
                href={submittedMailto}
                className="font-mono font-semibold text-[#00f5d4] underline"
              >
                Click here if your email app did not open
              </a>
            </div>
          )}
        </form>
      </section>
    </section>
  );
};
