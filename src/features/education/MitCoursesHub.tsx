import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ExternalLink,
  GraduationCap,
  PlayCircle,
  Share2,
} from "lucide-react";
import type { ViewTab } from "../../types";
import { triggerHaptic } from "../../utils/haptics";
import {
  FALLBACK_UNIVERSITY_COURSES,
  UNIVERSITY_LECTURES_LAST_UPDATED,
  type UniversityCourse,
} from "../../data/mitCoursesData";

interface MitCoursesHubProps {
  onSelectTab?: (tab: ViewTab) => void;
}

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export const MitCoursesHub: React.FC<MitCoursesHubProps> = ({ onSelectTab }) => {
  const courses: UniversityCourse[] = FALLBACK_UNIVERSITY_COURSES;
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [isCopied, setIsCopied] = useState(false);

  // Dynamically derive filter categories so an empty filter pill can never render.
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const course of courses) {
      counts.set(course.category, (counts.get(course.category) ?? 0) + 1);
    }
    return [
      { label: "All", count: courses.length },
      ...Array.from(counts.entries())
        .filter(([, count]) => count > 0)
        .map(([label, count]) => ({ label, count })),
    ];
  }, [courses]);

  const institutions = useMemo(
    () => Array.from(new Set(courses.map((c) => c.snippet.channelTitle))),
    [courses]
  );

  const filteredCourses = useMemo(
    () =>
      selectedCategory === "All"
        ? courses
        : courses.filter((c) => c.category === selectedCategory),
    [courses, selectedCategory]
  );

  const handleShare = () => {
    triggerHaptic("selection");
    const shareUrl = `${window.location.origin}/education/mit-courses`;
    if (navigator.share) {
      navigator
        .share({
          title: "Stock Bloc | University Lectures",
          text: `Free open lecture playlists from ${institutions.join(", ")}.`,
          url: shareUrl,
        })
        .catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleBack = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onSelectTab || !isPlainLeftClick(e)) return;
    e.preventDefault();
    triggerHaptic("selection");
    onSelectTab("education");
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 font-mono text-cyan-100 max-w-7xl mx-auto min-w-0">
      {/* Breadcrumb + Last Updated */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <a
          href="/education"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 text-[#00f5d4] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>Back to Stock Bloc Education</span>
        </a>
        <span className="inline-flex items-center gap-1.5 text-slate-400">
          <Calendar className="w-3.5 h-3.5 text-[#00f5d4]/70 shrink-0" />
          <span>Last updated: {UNIVERSITY_LECTURES_LAST_UPDATED}</span>
        </span>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-purple-500/30 pb-6 min-w-0">
        <div className="space-y-2 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-black uppercase text-white flex items-center gap-3 break-words">
            <GraduationCap className="w-7 h-7 sm:w-8 sm:h-8 text-purple-400 shrink-0" />
            <span>University Lectures</span>
          </h1>
          <p className="text-xs sm:text-sm text-cyan-300/85 font-sans leading-relaxed flex items-start sm:items-center gap-2 break-words">
            <BookOpen className="w-4 h-4 text-purple-400 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              {courses.length} verified free lecture courses from {institutions.join(", ")} across
              Computer Science &amp; AI, Finance &amp; Economics, and Mathematics.
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="px-4 py-2 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 hover:border-purple-400 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shrink-0 cursor-pointer self-start sm:self-auto"
        >
          {isCopied ? (
            <>
              <Check className="w-4 h-4 text-emerald-400" />
              <span className="text-emerald-300">Link Copied!</span>
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4 text-purple-400" />
              <span>Share Lectures</span>
            </>
          )}
        </button>
      </div>

      {/* Category Filter Pills (dynamically generated from non-empty categories) */}
      <div
        className="flex flex-wrap items-center gap-2 pb-1"
        role="group"
        aria-label="Filter university lectures by subject"
      >
        {categories.map((cat) => (
          <button
            key={cat.label}
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              setSelectedCategory(cat.label);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase transition-all shrink-0 cursor-pointer ${
              selectedCategory === cat.label
                ? "bg-purple-500 text-black shadow-lg shadow-purple-500/30"
                : "bg-neutral-900/80 text-neutral-300 hover:text-white border border-white/10"
            }`}
          >
            {cat.label} ({cat.count})
          </button>
        ))}
      </div>

      {/* Verified Course Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredCourses.map((course) => {
          const snippet = course.snippet;
          const thumbnailUrl = snippet.thumbnails.medium.url || snippet.thumbnails.default.url;

          return (
            <a
              key={course.id}
              href={course.playlistUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => triggerHaptic("selection")}
              className="bg-black/80 border border-purple-500/30 hover:border-purple-400/80 rounded-2xl overflow-hidden flex flex-col group transition-all min-w-0"
            >
              <div className="relative aspect-video bg-neutral-900 overflow-hidden border-b border-purple-500/30">
                <img
                  src={thumbnailUrl}
                  alt={snippet.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
                <div className="absolute top-3 left-3 px-2.5 py-1 bg-black/85 backdrop-blur-md rounded-full border border-purple-500/40 text-[10px] font-bold text-purple-200">
                  {course.category}
                </div>
                <div className="absolute bottom-3 right-3 p-2 bg-purple-500/90 text-black rounded-full shadow-lg shadow-purple-500/50 backdrop-blur-md">
                  <PlayCircle className="w-5 h-5" />
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col min-w-0">
                <h2 className="text-base font-black text-white group-hover:text-purple-300 transition-colors line-clamp-2 mb-2 break-words">
                  {snippet.title}
                </h2>
                <p className="text-xs text-cyan-200/75 font-sans line-clamp-3 mb-4 flex-1 break-words leading-relaxed">
                  {snippet.description}
                </p>
                <div className="flex items-center justify-between gap-2 mt-auto pt-4 border-t border-white/10">
                  <span className="text-[10px] text-purple-300 font-bold uppercase tracking-wider bg-purple-950 px-2 py-1 rounded border border-purple-500/20 truncate">
                    {snippet.channelTitle}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-neutral-400 group-hover:text-purple-300 transition-colors shrink-0">
                    <span>{course.videoCount}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
};

export default MitCoursesHub;
