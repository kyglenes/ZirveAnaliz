import { Router, Response } from "express";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { prisma } from "../lib/prisma";

const router = Router();

router.use(authMiddleware);

router.get("/", async (req: AuthRequest, res: Response) => {
  const products = await prisma.product.findMany({
    where: { userId: req.userId },
    include: { analysis: true },
    orderBy: { analyzedAt: "desc" },
  });
  res.json(products);
});

router.get("/:id", async (req: AuthRequest, res: Response) => {
  const id = req.params["id"] as string;
  const product = await prisma.product.findFirst({
    where: { id, userId: req.userId },
    include: { analysis: true },
  });

  if (!product) {
    res.status(404).json({ error: "Ürün bulunamadı" });
    return;
  }

  res.json(product);
});

router.delete("/:id", async (req: AuthRequest, res: Response) => {
  const id = req.params["id"] as string;
  const product = await prisma.product.findFirst({
    where: { id, userId: req.userId },
  });

  if (!product) {
    res.status(404).json({ error: "Ürün bulunamadı" });
    return;
  }

  await prisma.product.delete({ where: { id } });
  res.json({ success: true });
});

export default router;
