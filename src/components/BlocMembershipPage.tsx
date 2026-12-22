import React, { useEffect } from "react";
import { ShieldAlert, ArrowRight, Youtube, ShoppingBag, FileText } from "lucide-react";

/**
 * Retired membership route (/bloc).
 * Stock Bloc does not sell recurring subscriptions or memberships.
 * Directs visitors to free tools, @stockbloc YouTube, official merch,
 * and one-time SEC filing report info.
 */
export const BlocMembershipPage: React.FC = () => {
  useEffect(() => {
    document.title = "Stock Bloc | No Subscriptions";
  }, []);

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 sm:py-12 text-white font-sans space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono">
          <span>No Subscriptions &middot; Open Access</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white font-zen uppercase">
          Stock Bloc
        </h1>

        <p className="text-base sm:text-xl text-neutral-300 max-w-2xl mx-auto leading-relaxed">
          Stock Bloc does not offer monthly memberships or recurring subscriptions. Explore live SEC filing changes for free, watch breakdowns on YouTube, or shop official merch.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <a
          href="https://youtube.com/@stockbloc"
          target="_blank"
          rel="noopener noreferrer"
          className="p-6 rounded-2xl bg-neutral-900/80 border border-rose-500/30 hover:border-rose-400 transition-colors space-y-2 block"
        >
          <Youtube className="w-6 h-6 text-rose-400" />
          <div className="font-bold text-white flex items-center gap-1">
            <span>@stockbloc YouTube</span>
            <ArrowRight className="w-4 h-4" />
          </div>
          <p className="text-xs text-neutral-400">Free market briefings and SEC filing walkthroughs.</p>
        </a>

        <a
          href="https://thestockbloc.myshopify.com/collections/all"
          target="_blank"
          rel="noopener noreferrer"
          className="p-6 rounded-2xl bg-neutral-900/80 border border-emerald-500/30 hover:border-emerald-400 transition-colors space-y-2 block"
        >
          <ShoppingBag className="w-6 h-6 text-emerald-400" />
          <div className="font-bold text-white flex items-center gap-1">
            <span>Official Merch</span>
            <ArrowRight className="w-4 h-4" />
          </div>
          <p className="text-xs text-neutral-400">Shop official Stock Bloc apparel on Shopify.</p>
        </a>

        <a
          href="/report"
          className="p-6 rounded-2xl bg-neutral-900/80 border border-cyan-500/30 hover:border-cyan-400 transition-colors space-y-2 block"
        >
          <FileText className="w-6 h-6 text-cyan-400" />
          <div className="font-bold text-white flex items-center gap-1">
            <span>SEC Filing Reports</span>
            <ArrowRight className="w-4 h-4" />
          </div>
          <p className="text-xs text-neutral-400">Preview one-time SEC 10-K/10-Q change reports.</p>
        </a>
      </div>

      <div className="p-4 sm:p-5 rounded-xl bg-black/60 border border-neutral-800 text-xs text-neutral-400 leading-relaxed flex items-start gap-3">
        <ShieldAlert className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
        <p>
          Stock Bloc content is general education and research. It is not personalized investment, tax, legal, or credit advice.
        </p>
      </div>
    </div>
  );
};

export default BlocMembershipPage;
