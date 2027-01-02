import React, { useState, useEffect, useMemo } from "react";
import { YouTubeVideo } from "../../types";
import { FEATURED_YOUTUBE_CHANNEL } from "../../data/youtube";
import {
  MONITORED_CHANNELS,
  syncYouTubeFeeds,
  getStoredYouTubeVideos,
} from "../../utils/youtubeSync";
import {
  Play,
  Youtube,
  ExternalLink,
  Share2,
  X,
  Check,
  Eye,
  Clock,
  Film,
  RefreshCw,
} from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import { appendUTM } from "../../utils/utm";
import { trackEvent } from "../../utils/analytics";
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";

export function extractYouTubeId(urlOrId: string): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  const shortsMatch = trimmed.match(
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  );
  if (shortsMatch) return shortsMatch[1];

  const watchMatch = trimmed.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (watchMatch) return watchMatch[1];

  const shortLinkMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (shortLinkMatch) return shortLinkMatch[1];

  const embedMatch = trimmed.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/);
  if (embedMatch) return embedMatch[1];

  return null;
}

function getChannelHandle(channelName: string): string {
  const match = MONITORED_CHANNELS.find(
    (ch) => ch.channelName.toLowerCase() === (channelName || "").toLowerCase(),
  );
  return match?.handle || "";
}

export const YouTubeHub: React.FC = () => {
  const [videos, setVideos] = useState<YouTubeVideo[]>(() => getStoredYouTubeVideos());
  const [selectedChannel, setSelectedChannel] = useState<string>("ALL");
  const [activeVideo, setActiveVideo] = useState<YouTubeVideo | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [selectedChannel]);

  useEffect(() => {
    let mounted = true;

    const runSync = async () => {
      setIsSyncing(true);
      try {
        const result = await syncYouTubeFeeds(false);
        if (mounted && result.videos && result.videos.length > 0) {
          setVideos(result.videos);
        }
      } catch (err) {
        console.error("Failed to sync YouTube RSS feeds:", err);
      } finally {
        if (mounted) setIsSyncing(false);
      }
    };

    runSync();

    return () => {
      mounted = false;
    };
  }, []);

  const handleManualRefresh = () => {
    triggerHaptic("refresh");
    setIsSyncing(true);
    syncYouTubeFeeds(true)
      .then((res) => {
        if (res.videos && res.videos.length > 0) {
          setVideos(res.videos);
        }
      })
      .finally(() => {
        setIsSyncing(false);
      });
  };

  const channelOptions = useMemo(() => {
    const names = new Set<string>(MONITORED_CHANNELS.map((ch) => ch.channelName));
    videos.forEach((v) => {
      if (v.channelName) names.add(v.channelName);
    });
    return ["ALL", ...Array.from(names)];
  }, [videos]);

  const filteredVideos = useMemo(() => {
    if (selectedChannel === "ALL") return videos;
    return videos.filter(
      (v) => (v.channelName || "").toLowerCase() === selectedChannel.toLowerCase(),
    );
  }, [videos, selectedChannel]);

  const realLifeShorts = useMemo(
    () => videos.filter((v) => v.category === "Real Life Shorts" || v.isShort),
    [videos],
  );

  const newestCuratedDateLabel = useMemo(() => {
    let newestTs = -Infinity;
    for (const v of videos) {
      const raw = (v.publishedDate || "").trim();
      if (!raw) continue;
      const datePart = raw.includes("•") ? raw.split("•").pop()!.trim() : raw;
      const ts = Date.parse(datePart);
      if (!Number.isNaN(ts) && ts > newestTs) {
        newestTs = ts;
      }
    }
    if (!Number.isFinite(newestTs)) return "August 10, 2026";
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(newestTs));
  }, [videos]);

  const handleShareVideo = (video: YouTubeVideo) => {
    triggerHaptic("selection");
    const url =
      video.videoUrl || `https://www.youtube.com/watch?v=${video.youtubeId}`;
    navigator.clipboard.writeText(
      `Watch "${video.title}" from ${video.channelName}:\n${url}`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="w-full max-w-[1400px] mx-auto px-3 sm:px-4 pt-3 sm:pt-4 pb-[calc(15rem+env(safe-area-inset-bottom,34px))] sm:pb-52 space-y-6 text-white font-mono overflow-x-clip min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <a
          href="/education"
          className="text-[#00f5d4] hover:text-white underline underline-offset-2 transition-colors"
        >
          &larr; Stock Bloc Education
        </a>
        <span data-testid="youtube-last-updated" className="text-neutral-400">
          Last updated: {newestCuratedDateLabel}
        </span>
      </div>

      {/* Multi-Channel Curated Briefings Header */}
      <div className="sb-arena-crystal-panel bg-gradient-to-br from-[#061322] via-neutral-900 to-black border border-white/15 p-4 sm:p-6 shadow-2xl space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 min-w-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="sb-crystal-cut w-12 h-12 sm:w-14 sm:h-14 border border-blue-500/40 bg-blue-950/60 flex items-center justify-center shrink-0">
              <Youtube className="w-6 h-6 sm:w-7 sm:h-7 text-blue-400" />
            </div>

            <div className="min-w-0 space-y-1">
              <h1 className="text-lg sm:text-2xl font-black tracking-tight text-white break-words">
                Curated Market &amp; Tech Video Briefings
              </h1>
              <p className="text-xs sm:text-sm text-neutral-300 font-sans leading-relaxed max-w-2xl break-words">
                Videos from Stock Bloc ({FEATURED_YOUTUBE_CHANNEL.handle}) alongside curated public YouTube feeds from All-In Podcast, Peter Diamandis, Limitless, and Alexander Wissner-Gross. Each video below is labeled with its original channel.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={FEATURED_YOUTUBE_CHANNEL.channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 sb-crystal-cut bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center gap-2 active:scale-95 transition-all shadow-lg shadow-blue-600/30"
            >
              <Youtube className="w-4 h-4 text-white shrink-0" />
              <span>@StockBloc on YouTube</span>
            </a>
            <button
              onClick={handleManualRefresh}
              disabled={isSyncing}
              title="Refresh video feed"
              className="px-3 py-2 sb-crystal-cut bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-blue-400" : ""}`} />
              <span>{isSyncing ? "Refreshing..." : "Refresh"}</span>
            </button>
          </div>
        </div>

        {/* Source Channels List */}
        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-neutral-400 uppercase tracking-wider font-bold">
            Included Channels:
          </span>
          {MONITORED_CHANNELS.map((ch) => (
            <a
              key={ch.channelId}
              href={ch.channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 sb-crystal-cut bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 transition-colors"
            >
              <span>{ch.channelName}</span>
              <span className="text-neutral-400">{ch.handle}</span>
            </a>
          ))}
        </div>
      </div>

      {/* Featured Shorts Section (only when actual shorts are present) */}
      {realLifeShorts.length > 0 && (
        <div className="sb-arena-crystal-panel p-4 sm:p-5 bg-gradient-to-br from-blue-950/50 via-neutral-900 to-indigo-950/40 border border-blue-500/30 space-y-4 shadow-xl min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Film className="w-5 h-5 text-blue-400 shrink-0" />
              <h2 className="text-sm font-black uppercase tracking-wider text-white break-words">
                Featured Short-Form Videos
              </h2>
            </div>
            <a
              href="https://www.youtube.com/@stockbloc/shorts"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-extrabold uppercase bg-blue-500/20 text-blue-300 px-2.5 py-1 sb-crystal-cut border border-blue-500/30 flex items-center gap-1 hover:bg-blue-500/30 shrink-0"
            >
              <span>@StockBloc Shorts</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {realLifeShorts.map((short) => (
              <div
                key={short.id}
                onClick={() => {
                  trackEvent("video_watched", { videoId: short.youtubeId });
                  setActiveVideo(short);
                }}
                className="sb-crystal-video-card group relative flex flex-col overflow-hidden cursor-pointer transition-all min-w-0"
              >
                <div className="relative aspect-[9/16] max-h-64 w-full overflow-hidden bg-[#04101a] mx-auto">
                  <img
                    src={short.thumbnailUrl}
                    alt={short.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  <div className="absolute inset-0 bg-[#020914]/35 flex items-center justify-center">
                    <span className="sb-x-play sb-crystal-slab sb-crystal-slab--cyan sb-crystal-jewel-btn">
                      <CrystalFacetsOverlay variant="keycap" />
                      <Play className="relative z-[2] w-4 h-4 fill-white text-white ml-0.5" aria-hidden="true" />
                    </span>
                  </div>
                  <span className="absolute top-2 left-2 bg-[#041626]/90 border border-cyan-400/50 text-cyan-100 text-[9px] font-black px-2 py-0.5">
                    SHORT
                  </span>
                  {short.duration && (
                    <span className="absolute bottom-2 right-2 bg-[#041220]/85 border border-cyan-300/30 text-white text-[9px] font-mono px-2 py-0.5">
                      {short.duration}
                    </span>
                  )}
                </div>

                <div className="sb-crystal-video-facet p-3 min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                  <h3 className="text-xs font-black text-white line-clamp-2 leading-snug group-hover:text-cyan-200 transition-colors break-words">
                    {short.title}
                  </h3>
                  <div className="flex items-center justify-between text-[10px] text-slate-300 font-mono gap-2">
                    <span className="truncate">{short.channelName}</span>
                    <span className="text-[#00f5d4] font-bold flex items-center gap-1 shrink-0">
                      <Play className="w-3 h-3 fill-current" /> Watch
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Channel Filter Bar */}
      <div className="space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Youtube className="w-5 h-5 text-blue-500 shrink-0" />
            <span>Video Library</span>
          </h2>
          <span className="text-xs text-neutral-400">
            {filteredVideos.length} {filteredVideos.length === 1 ? "Video" : "Videos"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-1">
          {channelOptions.map((channel) => (
            <button
              key={channel}
              onClick={() => setSelectedChannel(channel)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer ${
                selectedChannel === channel
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "bg-white/10 text-neutral-300 hover:bg-white/20"
              }`}
            >
              {channel === "ALL" ? "All Channels" : channel}
            </button>
          ))}
        </div>
      </div>

      {/* Video Cards Feed */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredVideos.map((video) => (
          <article
            key={video.id}
            className="sb-crystal-video-card group overflow-hidden transition-all relative flex flex-col justify-between min-w-0"
          >
            <div className="min-w-0 flex-1 flex flex-col">
              {/* Video Thumbnail with Play Button Overlay */}
              <div
                onClick={() => {
                  trackEvent("video_watched", { videoId: video.youtubeId });
                  setActiveVideo(video);
                }}
                className="relative aspect-video w-full overflow-hidden bg-[#04101a] cursor-pointer"
              >
                <img
                  src={video.thumbnailUrl}
                  alt={video.title}
                  className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-[1.02] transition-all duration-300"
                />
                <div className="absolute inset-0 bg-[#020914]/30 flex items-center justify-center">
                  <span className="sb-x-play sb-crystal-slab sb-crystal-slab--cyan sb-crystal-jewel-btn">
                    <CrystalFacetsOverlay variant="keycap" />
                    <Play className="relative z-[2] w-4 h-4 fill-white text-white ml-0.5" aria-hidden="true" />
                  </span>
                </div>

                {/* Duration Pill (only rendered when a real duration is available) */}
                {video.duration && (
                  <span className="absolute bottom-3 right-3 bg-[#041220]/85 backdrop-blur-md px-2.5 py-1 text-[10px] font-mono font-bold text-white flex items-center gap-1 border border-cyan-300/30">
                    <Clock className="w-3 h-3 text-[#00f5d4]" />
                    {video.duration}
                  </span>
                )}

                {/* Source Channel Badge */}
                <span className="absolute top-3 left-3 bg-[#041220]/85 text-cyan-200 border border-cyan-400/40 font-extrabold text-[10px] px-2.5 py-1 shadow-md max-w-[80%] truncate">
                  {video.channelName}
                </span>
              </div>

              {/* Video Info & Actions inside Dark Crystal Lower Facet */}
              <div className="sb-crystal-video-facet p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
                <div className="space-y-2 min-w-0">
                  <h3
                    onClick={() => {
                      trackEvent("video_watched", { videoId: video.youtubeId });
                      setActiveVideo(video);
                    }}
                    className="font-extrabold text-sm sm:text-base text-white leading-snug cursor-pointer hover:text-[#00f5d4] transition-colors break-words"
                  >
                    {video.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300 font-mono">
                    <span className="text-[#00f5d4] font-semibold">
                      {video.channelName}
                    </span>
                    {video.views && (
                      <>
                        <span>&bull;</span>
                        <span className="flex items-center gap-1">
                          <Eye className="w-3 h-3" />
                          {video.views}
                        </span>
                      </>
                    )}
                    {video.publishedDate && (
                      <>
                        <span>&bull;</span>
                        <span>{video.publishedDate}</span>
                      </>
                    )}
                  </div>

                  {video.description && (
                    <p className="text-xs text-slate-300 font-sans line-clamp-2 leading-relaxed break-words">
                      {video.description}
                    </p>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="pt-2.5 border-t border-cyan-300/15 flex items-center justify-between text-xs flex-wrap gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => {
                        trackEvent("video_watched", { videoId: video.youtubeId });
                        setActiveVideo(video);
                      }}
                      className="px-3 py-1.5 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25 border border-cyan-400/35 font-bold flex items-center gap-1 active:scale-95 cursor-pointer text-xs"
                    >
                      <Play className="w-3.5 h-3.5 fill-current text-[#00f5d4]" />
                      <span>Play</span>
                    </button>

                    <a
                      href={appendUTM(
                        video.videoUrl ||
                          `https://www.youtube.com/watch?v=${video.youtubeId}`,
                        `youtube_card_${video.youtubeId}`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-sky-600/80 hover:bg-sky-500 text-white font-black flex items-center gap-1 active:scale-95 transition-all text-xs border border-sky-300/35"
                    >
                      <span>YouTube</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <button
                    onClick={() => handleShareVideo(video)}
                    className="text-slate-300 hover:text-white flex items-center gap-1 text-xs cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* VIDEO PLAYER MODAL */}
      {activeVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-2xl">
          <div className="sb-arena-crystal-panel w-full max-w-2xl bg-[#030d18]/90 border border-white/15 p-5 sm:p-6 shadow-2xl relative text-white space-y-5 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setActiveVideo(null)}
              aria-label="Close video player"
              className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white z-10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 pr-10">
              <Youtube className="w-5 h-5 text-blue-500 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider text-blue-400 break-words">
                {activeVideo.channelName}
                {getChannelHandle(activeVideo.channelName)
                  ? ` (${getChannelHandle(activeVideo.channelName)})`
                  : ""}
              </span>
            </div>

            <div
              className={`relative w-full sb-crystal-slab overflow-hidden bg-black border border-white/10 shadow-2xl ${
                activeVideo.isShort
                  ? "aspect-[9/16] max-h-[480px] mx-auto"
                  : "aspect-video"
              }`}
            >
              <iframe
                src={`https://www.youtube.com/embed/${activeVideo.youtubeId}?autoplay=1&rel=0`}
                title={activeVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>

            <div className="space-y-3">
              <h3 className="text-lg sm:text-xl font-black text-white leading-tight break-words">
                {activeVideo.title}
              </h3>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400 font-mono border-b border-white/10 pb-3">
                <span>
                  {activeVideo.channelName}
                  {getChannelHandle(activeVideo.channelName)
                    ? ` (${getChannelHandle(activeVideo.channelName)})`
                    : ""}
                </span>
                <span>
                  {[activeVideo.views, activeVideo.publishedDate].filter(Boolean).join(" • ")}
                </span>
              </div>

              {activeVideo.description && (
                <p className="text-xs text-neutral-300 font-sans leading-relaxed break-words">
                  {activeVideo.description}
                </p>
              )}

              {activeVideo.keyTakeaways &&
                activeVideo.keyTakeaways.length > 0 && (
                  <div className="sb-crystal-cut p-4 bg-white/5 border border-white/10 space-y-2">
                    <span className="text-xs font-bold text-blue-400 uppercase tracking-wider block">
                      Notes
                    </span>
                    <ul className="space-y-1.5 text-xs text-neutral-300 list-disc list-inside">
                      {activeVideo.keyTakeaways.map((takeaway, idx) => (
                        <li key={idx}>{takeaway}</li>
                      ))}
                    </ul>
                  </div>
                )}

              <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                <a
                  href={
                    activeVideo.videoUrl ||
                    `https://www.youtube.com/watch?v=${activeVideo.youtubeId}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sb-crystal-cut w-full sm:flex-1 py-3 bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all shadow-lg shadow-blue-600/30"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open on YouTube</span>
                </a>

                <button
                  onClick={() => handleShareVideo(activeVideo)}
                  className="sb-crystal-cut w-full sm:w-auto px-5 py-3 bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                  <span>{copied ? "Copied Link" : "Share"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
