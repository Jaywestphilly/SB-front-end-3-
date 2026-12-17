import type { ViewTab } from "../../types";

export interface EducationTrackMeta {
  id: string;
  tab: ViewTab;
  path: string;
  title: string;
  badge: string;
  description: string;
  lastUpdatedIso: string;
  lastUpdatedLabel: string;
  featured?: boolean;
  ctaLabel: string;
}

export const EDUCATION_HUB_LAST_UPDATED_ISO = "2026-12-15";
export const EDUCATION_HUB_LAST_UPDATED_LABEL = "December 15, 2026";

export const EDUCATION_TRACKS: EducationTrackMeta[] = [
  {
    id: "ai_basics",
    tab: "ai_basics",
    path: "/education/ai-basics",
    title: "Start Here: AI Basics",
    badge: "START HERE",
    description:
      "Five short, plain-language lessons for complete beginners: how AI works, which tools matter, how to prompt, what agents do, and how to stay safe with your data and money.",
    lastUpdatedIso: "2026-12-15",
    lastUpdatedLabel: "December 15, 2026",
    featured: true,
    ctaLabel: "Start Lesson 1",
  },
  {
    id: "ai_glossary",
    tab: "ai_glossary",
    path: "/education/ai-glossary",
    title: "AI Glossary",
    badge: "44 TERMS",
    description:
      "Plain-English definitions and real-world examples for the AI terms you actually run into — from tokens and prompts to RAG, MCP, and x402.",
    lastUpdatedIso: "2026-12-15",
    lastUpdatedLabel: "December 15, 2026",
    ctaLabel: "Browse Glossary",
  },
  {
    id: "terminal_guide",
    tab: "terminal_guide",
    path: "/education/terminal-guide",
    title: "Terminal Guide",
    badge: "MANUAL",
    description:
      "Step-by-step guide to reading Stock Bloc's What Changed feed, SB Score, SEC Risk Diff, command shortcuts, and market views.",
    lastUpdatedIso: "2026-12-14",
    lastUpdatedLabel: "December 14, 2026",
    ctaLabel: "Read Guide",
  },
  {
    id: "investopedia",
    tab: "investopedia",
    path: "/education/investopedia",
    title: "Trading Academy",
    badge: "MARKETS",
    description:
      "Financial terminology, order type diagrams, options visualizers, and technical indicator breakdowns for everyday investors.",
    lastUpdatedIso: "2026-12-14",
    lastUpdatedLabel: "December 14, 2026",
    ctaLabel: "Open Academy",
  },
  {
    id: "small_business",
    tab: "small_business",
    path: "/education/small-business",
    title: "Small Business",
    badge: "OPERATORS",
    description:
      "Formation checklists, free IRS EIN steps, business credit building stages, runway calculators, and Section 1202 QSBS basics.",
    lastUpdatedIso: "2026-12-15",
    lastUpdatedLabel: "December 15, 2026",
    ctaLabel: "Open Hub",
  },
  {
    id: "playbooks",
    tab: "playbooks",
    path: "/education/playbooks",
    title: "Playbooks",
    badge: "WORKFLOWS",
    description:
      "Structured research checklists, reusable analysis prompt templates, and step-by-step filing review notebooks.",
    lastUpdatedIso: "2026-12-15",
    lastUpdatedLabel: "December 15, 2026",
    ctaLabel: "View Playbooks",
  },
  {
    id: "youtube",
    tab: "youtube",
    path: "/education/youtube",
    title: "YouTube Briefings",
    badge: "VIDEO",
    description:
      "Curated market and technology video briefings from @stockbloc alongside featured public channels with clear source attribution.",
    lastUpdatedIso: "2026-12-15",
    lastUpdatedLabel: "December 15, 2026",
    ctaLabel: "Watch Briefings",
  },
  {
    id: "mit_courses",
    tab: "mit_courses",
    path: "/education/mit-courses",
    title: "University Lectures",
    badge: "OPEN COURSES",
    description:
      "Verified free lecture playlists in computer science, AI, finance, economics, and math from MIT OpenCourseWare, Yale, and Stanford.",
    lastUpdatedIso: "2026-12-15",
    lastUpdatedLabel: "December 15, 2026",
    ctaLabel: "Browse Lectures",
  },
  {
    id: "ai_revolution",
    tab: "ai_revolution",
    path: "/ai-revolution",
    title: "AI & Tech",
    badge: "AI DIRECTORY",
    description:
      "Curated AI tools directory, developer build guides, physical AI systems, and the archived July 24, 2026 AI value chain heatmap.",
    lastUpdatedIso: "2026-12-15",
    lastUpdatedLabel: "December 15, 2026",
    ctaLabel: "Explore AI & Tech",
  },
];

export function getEducationTrack(id: string): EducationTrackMeta | undefined {
  return EDUCATION_TRACKS.find((t) => t.id === id);
}
