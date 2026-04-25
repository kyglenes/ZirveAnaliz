import { Router, Response } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { analyzeProduct } from "../services/claude";
import { prisma } from "../lib/prisma";

const router = Router();

router.use(authMiddleware);

const reviewSchema = z.object({
  text: z.string(),
  rating: z.number().min(1).max(5),
  date: z.string().optional(),
});

const analyzeSchema = z.object({
  name: z.string().min(1),
  url: z.string().url(),
  price: z.number().positive(),
  originalPrice: z.number().positive().optional(),
  rating: z.number().min(0).max(5),
  reviewCount: z.number().int().nonnegative(),
  seller: z.string(),
  imageUrl: z.string().optional(),
  reviews: z.array(reviewSchema).min(1),
});

router.post("/", async (req: AuthRequest, res: Response) => {
  const result = analyzeSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: "Geçersiz veri", details: result.error.flatten() });
    return;
  }

  const { name, url, price, originalPrice, rating, reviewCount, seller, imageUrl, reviews } = result.data;

  const analysisResult = await analyzeProduct({ productName: name, rating, reviewCount, reviews });

  const product = await prisma.product.create({
    data: {
      userId: req.userId!,
      name,
      url,
      price,
      originalPrice,
      rating,
      reviewCount,
      seller,
      imageUrl,
      analysis: {
        create: {
          sentimentScore: analysisResult.sentimentScore,
          riskLevel: analysisResult.riskLevel,
          topComplaints: analysisResult.topComplaints,
          topPraises: analysisResult.topPraises,
          returnRisk: analysisResult.returnRisk,
          estimatedProductAge: analysisResult.estimatedProductAge,
          recommendation: analysisResult.recommendation,
          summary: analysisResult.summary,
        },
      },
    },
    include: { analysis: true },
  });

  res.status(201).json(product);
});

export default router;
