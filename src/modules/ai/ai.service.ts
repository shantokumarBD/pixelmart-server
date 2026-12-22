import { z } from "zod";
import { env } from "../../configs/env.js";
import { Product } from "../../models/product.model.js";
import { User } from "../../models/user.model.js";

const geminiMatchSchema = z.array(
  z.object({
    productId: z.string().min(1),
    reason: z.string().min(1),
  })
);

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
}

const STOP_WORDS = new Set([
  "i",
  "need",
  "want",
  "for",
  "a",
  "an",
  "the",
  "with",
  "and",
  "or",
  "to",
  "in",
  "of",
  "under",
  "below",
  "bdt",
  "taka",
  "looking",
  "find",
  "me",
]);

function extractBudgetPaisa(query: string): number | null {
  const match = query.match(/(?:under|below|max|budget|within|<=?)\s*৳?\s*(\d{2,6})/i);
  if (!match?.[1]) return null;
  const bdt = Number(match[1]);
  return Number.isFinite(bdt) && bdt > 0 ? bdt * 100 : null;
}

function extractKeywords(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
}

async function askGemini(
  query: string,
  catalog: Array<{
    _id: string;
    title: string;
    categoryName: string;
    shortDescription: string;
    fileType: string;
    priceBdt: number;
    tags: string[];
  }>
) {
  if (!env.GEMINI_API_KEY) return null;

  const prompt = [
    "You are PixelMart's digital marketplace assistant.",
    "Recommend up to 6 best matching products ONLY from the provided catalog JSON.",
    "If nothing matches the request, return an empty JSON array [].",
    'Respond ONLY with raw JSON array: [{"productId":"...","reason":"short 1-sentence reason"}].',
    `User request: ${JSON.stringify(query)}`,
    `Catalog: ${JSON.stringify(catalog)}`,
  ].join("\n");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) return null;

  const json = (await response.json()) as GeminiApiResponse;
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;

  const cleaned = text.replace(/```json|```/g, "").trim();
  const parsedJson: unknown = JSON.parse(cleaned);
  const parsed = geminiMatchSchema.safeParse(parsedJson);
  return parsed.success ? parsed.data : null;
}

export async function recommendProducts(query: string) {
  const activeSellers = await User.find({
    role: "SELLER",
    status: "ACTIVE",
  })
    .select("_id")
    .lean();

  if (activeSellers.length === 0) {
    return { source: "fallback" as const, query, recommendations: [] };
  }

  const activeSellerIds = activeSellers.map((s) => s._id);

  const products = await Product.find({
    status: "APPROVED",
    sellerId: { $in: activeSellerIds },
  })
    .sort({ totalSales: -1, averageRating: -1 })
    .limit(50)
    .select(
      "_id sellerId sellerName categoryId categoryName title slug shortDescription thumbnailUrl fileType price discountPrice tags totalSales averageRating reviewCount createdAt updatedAt"
    )
    .lean();

  if (products.length === 0) {
    return { source: "fallback" as const, query, recommendations: [] };
  }

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  // 1. Primary: Gemini AI
  try {
    const compactCatalog = products.map((p) => ({
      _id: p._id.toString(),
      title: p.title,
      categoryName: p.categoryName,
      shortDescription: p.shortDescription,
      fileType: p.fileType,
      priceBdt: Math.round((p.discountPrice ?? p.price) / 100),
      tags: p.tags,
    }));

    const aiMatches = await askGemini(query, compactCatalog);
    if (aiMatches && aiMatches.length > 0) {
      const recommendations = aiMatches
        .map((match) => {
          const found = productMap.get(match.productId);
          return found ? { product: found, reason: match.reason } : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .slice(0, 6);

      if (recommendations.length > 0) {
        return {
          source: "gemini" as const,
          query,
          recommendations,
        };
      }
    }
  } catch {
    // Fall back silently to deterministic keyword matcher
  }

  // 2. Fallback: Deterministic keyword & BDT budget matcher
  const keywords = extractKeywords(query);
  const maxBudgetPaisa = extractBudgetPaisa(query);

  const scored = products
    .map((product) => {
      const effectivePrice = product.discountPrice ?? product.price;
      if (maxBudgetPaisa !== null && effectivePrice > maxBudgetPaisa) {
        return { product, score: -1, matchedWords: [] as string[] };
      }

      const haystack = [
        product.title,
        product.categoryName,
        product.shortDescription,
        product.fileType,
        ...product.tags,
      ]
        .join(" ")
        .toLowerCase();

      const matchedWords = keywords.filter((word) => haystack.includes(word));
      const score = matchedWords.length;

      return { product, score, matchedWords };
    })
    .filter((entry) => {
      if (entry.score < 0) return false;
      if (keywords.length > 0) return entry.score > 0;
      return maxBudgetPaisa !== null;
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.product.totalSales - a.product.totalSales;
    })
    .slice(0, 6);

  const recommendations = scored.map((entry) => {
    const matchedText =
      entry.matchedWords.length > 0
        ? `Matches your search for ${entry.matchedWords.slice(0, 3).join(", ")}`
        : "Fits within your requested BDT budget";

    return {
      product: entry.product,
      reason: `${matchedText} in ${entry.product.categoryName}.`,
    };
  });

  return {
    source: "fallback" as const,
    query,
    recommendations,
  };
}