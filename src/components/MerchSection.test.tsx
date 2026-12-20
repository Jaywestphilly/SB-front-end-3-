import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MerchSection, MERCH_PRODUCTS } from "./MerchSection";

describe("MerchSection component", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the Merch section with title Stock Bloc Merch", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      json: async () => ({}),
    } as Response);

    render(<MerchSection />);
    expect(screen.getByRole("heading", { name: /Stock Bloc Merch/i })).toBeInTheDocument();
  });

  it("renders the View All link to the full collection", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      json: async () => ({}),
    } as Response);

    render(<MerchSection />);
    const viewAllLink = screen.getByRole("link", { name: /View All/i });
    expect(viewAllLink).toHaveAttribute("href", "https://thestockbloc.myshopify.com/collections/all");
    expect(viewAllLink).toHaveAttribute("target", "_blank");
    expect(viewAllLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders all 40 merch cards with thestockbloc.myshopify.com links and loads all images at runtime from <handle>.json", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      const match = url.match(/https:\/\/thestockbloc\.myshopify\.com\/products\/([^/]+)\.json$/);
      const handle = match ? match[1] : "unknown";
      return {
        ok: true,
        json: async () => ({
          product: {
            image: {
              src: `https://cdn.shopify.com/mock/${handle}.jpg`,
            },
          },
        }),
      } as Response;
    });

    const { container } = render(<MerchSection />);

    expect(MERCH_PRODUCTS).toHaveLength(40);

    await waitFor(() => {
      expect(container.querySelectorAll("img")).toHaveLength(40);
    });

    const linksByHref = new Map<string, HTMLAnchorElement>();
    container.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((anchor) => {
      const href = anchor.getAttribute("href");
      if (href) linksByHref.set(href, anchor);
    });

    const imagesByAlt = new Map<string, HTMLImageElement>();
    container.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
      imagesByAlt.set(img.alt, img);
    });

    const headings = new Set(
      Array.from(container.querySelectorAll("h3")).map((h) => h.textContent?.trim())
    );

    for (const product of MERCH_PRODUCTS) {
      expect(headings.has(product.name)).toBe(true);
      expect(product.url).toBe(`https://thestockbloc.myshopify.com/products/${product.handle}`);

      const link = linksByHref.get(product.url);
      expect(link).toBeDefined();
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(link?.textContent).toContain("Shop");

      const image = imagesByAlt.get(product.name);
      expect(image).toBeDefined();
      expect(image).toHaveAttribute("src", `https://cdn.shopify.com/mock/${product.handle}.jpg`);
    }

    expect(fetchSpy).toHaveBeenCalledTimes(40);
  }, 15000);

  it("shows name and price with no image instead of a placeholder if the Shopify JSON fetch fails", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Network error"));

    render(<MerchSection />);

    expect(screen.getByText("Neon Logo Tee")).toBeInTheDocument();
    expect(screen.getByText("Stock Bloc Flyers Snow Tee")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("does not include shipping or discount claims", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      json: async () => ({}),
    } as Response);

    const { container } = render(<MerchSection />);
    const text = container.textContent?.toLowerCase() || "";
    expect(text).not.toContain("free shipping");
    expect(text).not.toContain("discount");
    expect(text).not.toContain("sale");
    expect(text).not.toMatch(/\b\d+%\s*off\b/i);
    expect(text).not.toMatch(/\bshipping\b/i);
  });
});
