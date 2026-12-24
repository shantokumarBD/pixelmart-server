import mongoose from "mongoose";
import { Product } from "../../models/product.model.js";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";

export async function listPublicCreators(limit = 6) {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 20);

  const sellers = await User.find({
    role: "SELLER",
    status: "ACTIVE",
  })
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .select(
      "_id name image bio sellerApplication.storeName sellerVerification.status createdAt"
    )
    .lean();

  if (sellers.length === 0) return [];

  const sellerIds = sellers.map((seller) => seller._id);

  const stats = await Product.aggregate<{
    _id: mongoose.Types.ObjectId;
    approvedProducts: number;
    totalSales: number;
    averageRating: number | null;
  }>([
    {
      $match: {
        sellerId: { $in: sellerIds },
        status: "APPROVED",
      },
    },
    {
      $group: {
        _id: "$sellerId",
        approvedProducts: { $sum: 1 },
        totalSales: { $sum: "$totalSales" },
        averageRating: {
          $avg: {
            $cond: [{ $gt: ["$reviewCount", 0] }, "$averageRating", null],
          },
        },
      },
    },
  ]);

  const statsMap = new Map(stats.map((row) => [row._id.toString(), row]));

  return sellers.map((seller) => {
    const stat = statsMap.get(seller._id.toString());
    return {
      _id: seller._id,
      name: seller.name,
      storeName: seller.sellerApplication?.storeName ?? seller.name,
      image: seller.image,
      bio: seller.bio,
      isVerified: seller.sellerVerification?.status === "APPROVED",
      approvedProducts: stat?.approvedProducts ?? 0,
      totalSales: stat?.totalSales ?? 0,
      averageRating:
        stat?.averageRating !== null && stat?.averageRating !== undefined
          ? Math.round(stat.averageRating * 10) / 10
          : 0,
      joinedAt: seller.createdAt,
    };
  });
}

export async function getPublicSellerProfile(sellerId: string) {
  if (!mongoose.isValidObjectId(sellerId)) {
    throw new AppError(400, "Invalid seller ID", "VALIDATION_ERROR");
  }

  const seller = await User.findOne({
    _id: new mongoose.Types.ObjectId(sellerId),
    role: "SELLER",
    status: "ACTIVE",
  })
    .select(
      "_id name image bio sellerApplication.storeName sellerApplication.storeDescription sellerApplication.portfolioUrl sellerVerification.status createdAt"
    )
    .lean();

  if (!seller) {
    throw new AppError(404, "Seller not found", "NOT_FOUND");
  }

  const products = await Product.find({
    sellerId: seller._id,
    status: "APPROVED",
  })
    .sort({ createdAt: -1 })
    .select(
      "_id sellerId sellerName categoryId categoryName title slug shortDescription thumbnailUrl fileType price discountPrice totalSales averageRating reviewCount createdAt updatedAt"
    )
    .lean();

  const totalSales = products.reduce((sum, item) => sum + item.totalSales, 0);
  const ratedProducts = products.filter((item) => item.reviewCount > 0);
  const averageRating =
    ratedProducts.length > 0
      ? Math.round(
          (ratedProducts.reduce((sum, item) => sum + item.averageRating, 0) /
            ratedProducts.length) *
            10
        ) / 10
      : 0;

  return {
    seller: {
      _id: seller._id,
      name: seller.name,
      storeName: seller.sellerApplication?.storeName ?? seller.name,
      storeDescription: seller.sellerApplication?.storeDescription ?? null,
      portfolioUrl: seller.sellerApplication?.portfolioUrl ?? null,
      image: seller.image,
      bio: seller.bio,
      isVerified: seller.sellerVerification?.status === "APPROVED",
      joinedAt: seller.createdAt,
      approvedProductsCount: products.length,
      totalSales,
      averageRating,
    },
    products,
  };
}