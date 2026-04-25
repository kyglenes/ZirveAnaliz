import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export interface ReviewData {
  productName: string;
  rating: number;
  reviewCount: number;
  reviews: { text: string; rating: number; date?: string }[];
}

export interface AnalysisResult {
  sentimentScore: number;
  riskLevel: "low" | "medium" | "high";
  topComplaints: string[];
  topPraises: string[];
  returnRisk: number;
  estimatedProductAge: string;
  recommendation: "buy" | "watch" | "avoid";
  summary: string;
}

export async function analyzeProduct(data: ReviewData): Promise<AnalysisResult> {
  const reviewText = data.reviews
    .slice(0, 80)
    .map((r, i) => `[${i + 1}] (${r.rating}/5) ${r.text}`)
    .join("\n");

  const message = await client.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 1024,
    system: `Sen bir e-ticaret dropship analiz uzmanısın. Trendyol ürün yorumlarını analiz edip JSON formatında sonuç üretiyorsun. Yanıtın SADECE geçerli JSON olsun, başka hiçbir şey yazma.`,
    messages: [
      {
        role: "user",
        content: `Ürün: "${data.productName}"
Genel Puan: ${data.rating}/5
Toplam Yorum: ${data.reviewCount}

Yorumlar:
${reviewText}

Şu JSON formatında analiz yap:
{
  "sentimentScore": 0.0-1.0 arası memnuniyet skoru,
  "riskLevel": "low" | "medium" | "high",
  "topComplaints": ["en sık 3-5 şikayet"],
  "topPraises": ["en sık 3-5 övgü"],
  "returnRisk": 0.0-1.0 arası iade riski,
  "estimatedProductAge": "yorumlardaki en eski tarihten tahmini ürün yaşı (örn: '6 ay', '1 yıl')",
  "recommendation": "buy" | "watch" | "avoid",
  "summary": "dropship kararı için 2-3 cümle Türkçe özet"
}`,
      },
    ],
  });

  const content = message.content[0];
  if (content.type !== "text") throw new Error("Beklenmeyen yanıt formatı");

  const jsonMatch = content.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("JSON ayrıştırılamadı");

  return JSON.parse(jsonMatch[0]) as AnalysisResult;
}
