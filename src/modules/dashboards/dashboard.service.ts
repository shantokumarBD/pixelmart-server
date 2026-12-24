import mongoose from "mongoose";
import { Order } from "../../models/order.model.js";
import { Product } from "../../models/product.model.js";
import { Review } from "../../models/review.model.js";
import { User } from "../../models/user.model.js";

function getLastSixMonths(): string[] {
  const months: string[] = [];
  const now = new Date();

  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, "0");
    months.push(`${year}-${month}`);
  }

  return months;
}

function getMonthRangeStart(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
}

export async function getBuyerDashboard(buyerId: string) {
  const buyerObjectId = new mongoose.Types.ObjectId(buyerId);

  const [orderStats, reviewCount, recentOrders, recentDownloads] =
    await Promise.all([
      Order.aggregate<{
        totalPurchases: number;
        totalSpent: number;
        downloadableCount: number;
      }>([
        { $match: { buyerId: buyerObjectId, paymentStatus: "PAID" } },
        {
          $group: {
            _id: null,
            totalPurchases: { $sum: 1 },
            totalSpent: { $sum: "$finalAmount" },
            downloadableCount: { $sum: { $size: "$items" } },
          },
        },
      ]),
      Review.countDocuments({ buyerId: buyerObjectId, isRemoved: false }),
      Order.find({ buyerId: buyerObjectId })
        .sort({ createdAt: -1 })
        .limit(5)
        .select(
          "_id orderCode subtotal discountAmount finalAmount currency paymentStatus orderStatus paidAt createdAt items.productId items.titleSnapshot items.thumbnailSnapshot items.fileTypeSnapshot items.unitPrice"
        )
        .lean(),
      Order.aggregate([
        { $match: { buyerId: buyerObjectId, paymentStatus: "PAID" } },
        { $unwind: "$items" },
        { $match: { "items.lastDownloadedAt": { $ne: null } } },
        { $sort: { "items.lastDownloadedAt": -1 } },
        { $limit: 5 },
        {
          $project: {
            _id: 0,
            orderId: "$_id",
            orderCode: 1,
            productId: "$items.productId",
            titleSnapshot: "$items.titleSnapshot",
            thumbnailSnapshot: "$items.thumbnailSnapshot",
            fileTypeSnapshot: "$items.fileTypeSnapshot",
            downloadCount: "$items.downloadCount",
            lastDownloadedAt: "$items.lastDownloadedAt",
          },
        },
      ]),
    ]);

  const stats = orderStats[0] ?? {
    totalPurchases: 0,
    totalSpent: 0,
    downloadableCount: 0,
  };

  return {
    stats: {
      totalPurchases: stats.totalPurchases,
      totalSpent: stats.totalSpent,
      downloadableCount: stats.downloadableCount,
      totalReviews: reviewCount,
    },
    recentOrders,
    recentDownloads,
  };
}

export async function getSellerDashboard(sellerId: string) {
  const sellerObjectId = new mongoose.Types.ObjectId(sellerId);
  const startMonth = getMonthRangeStart();
  const months = getLastSixMonths();

  const [
    productCounts,
    salesSummary,
    monthlySalesRaw,
    bestSellers,
    ratingSummary,
    recentSales,
  ] = await Promise.all([
    Product.aggregate<{ _id: string; count: number }>([
      { $match: { sellerId: sellerObjectId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Order.aggregate<{
      totalSales: number;
      grossRevenue: number;
      platformFee: number;
      netEarnings: number;
    }>([
      { $match: { paymentStatus: "PAID" } },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sellerObjectId } },
      {
        $group: {
          _id: null,
          totalSales: { $sum: "$items.quantity" },
          grossRevenue: {
            $sum: { $add: ["$items.commissionAmount", "$items.sellerNetAmount"] },
          },
          platformFee: { $sum: "$items.commissionAmount" },
          netEarnings: { $sum: "$items.sellerNetAmount" },
        },
      },
    ]),
    Order.aggregate<{
      _id: string;
      sales: number;
      grossRevenue: number;
      netEarnings: number;
    }>([
      {
        $match: {
          paymentStatus: "PAID",
          paidAt: { $gte: startMonth },
        },
      },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sellerObjectId } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
          sales: { $sum: "$items.quantity" },
          grossRevenue: {
            $sum: { $add: ["$items.commissionAmount", "$items.sellerNetAmount"] },
          },
          netEarnings: { $sum: "$items.sellerNetAmount" },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate<{
      productId: mongoose.Types.ObjectId;
      title: string;
      thumbnailUrl: string;
      sales: number;
      netEarnings: number;
    }>([
      { $match: { paymentStatus: "PAID" } },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sellerObjectId } },
      {
        $group: {
          _id: "$items.productId",
          title: { $first: "$items.titleSnapshot" },
          thumbnailUrl: { $first: "$items.thumbnailSnapshot" },
          sales: { $sum: "$items.quantity" },
          netEarnings: { $sum: "$items.sellerNetAmount" },
        },
      },
      { $sort: { sales: -1, netEarnings: -1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 0,
          productId: "$_id",
          title: 1,
          thumbnailUrl: 1,
          sales: 1,
          netEarnings: 1,
        },
      },
    ]),
    Review.aggregate<{ averageRating: number; reviewCount: number }>([
      { $match: { sellerId: sellerObjectId, isRemoved: false } },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: "PAID" } },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sellerObjectId } },
      { $sort: { paidAt: -1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 0,
          orderId: "$_id",
          orderCode: 1,
          paidAt: 1,
          productId: "$items.productId",
          title: "$items.titleSnapshot",
          unitPrice: "$items.unitPrice",
          commissionAmount: "$items.commissionAmount",
          sellerNetAmount: "$items.sellerNetAmount",
        },
      },
    ]),
  ]);

  const byStatus: Record<string, number> = {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    ARCHIVED: 0,
  };
  let totalProducts = 0;
  for (const row of productCounts) {
    byStatus[row._id] = row.count;
    totalProducts += row.count;
  }

  const sales = salesSummary[0] ?? {
    totalSales: 0,
    grossRevenue: 0,
    platformFee: 0,
    netEarnings: 0,
  };

  const monthlyMap = new Map(monthlySalesRaw.map((row) => [row._id, row]));
  const monthlyChart = months.map((month) => {
    const found = monthlyMap.get(month);
    return {
      month,
      sales: found?.sales ?? 0,
      grossRevenue: found?.grossRevenue ?? 0,
      netEarnings: found?.netEarnings ?? 0,
    };
  });

  const rating = ratingSummary[0];

  return {
    stats: {
      totalProducts,
      approvedProducts: byStatus.APPROVED,
      pendingProducts: byStatus.PENDING,
      rejectedProducts: byStatus.REJECTED,
      totalSales: sales.totalSales,
      grossRevenue: sales.grossRevenue,
      platformFee: sales.platformFee,
      netEarnings: sales.netEarnings,
      averageRating: rating ? Math.round(rating.averageRating * 10) / 10 : 0,
      reviewCount: rating?.reviewCount ?? 0,
    },
    monthlyChart,
    bestSellers,
    recentSales,
  };
}

export async function getAdminDashboard() {
  const startMonth = getMonthRangeStart();
  const months = getLastSixMonths();

  const [
    userRoleCounts,
    blockedUsers,
    pendingSellerApps,
    productStatusCounts,
    orderCounts,
    revenueSummary,
    monthlyRevenueRaw,
    monthlyUsersRaw,
    categoryBreakdown,
  ] = await Promise.all([
    User.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ]),
    User.countDocuments({ status: "BLOCKED" }),
    User.countDocuments({ "sellerApplication.status": "PENDING" }),
    Product.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Order.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$paymentStatus", count: { $sum: 1 } } },
    ]),
    Order.aggregate<{
      totalRevenue: number;
      platformCommission: number;
      sellerPayouts: number;
      paidOrders: number;
    }>([
      { $match: { paymentStatus: "PAID" } },
      {
        $project: {
          finalAmount: 1,
          orderCommission: { $sum: "$items.commissionAmount" },
          orderSellerNet: { $sum: "$items.sellerNetAmount" },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$finalAmount" },
          platformCommission: { $sum: "$orderCommission" },
          sellerPayouts: { $sum: "$orderSellerNet" },
          paidOrders: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate<{
      _id: string;
      revenue: number;
      commission: number;
      orders: number;
    }>([
      {
        $match: {
          paymentStatus: "PAID",
          paidAt: { $gte: startMonth },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
          revenue: { $sum: "$finalAmount" },
          commission: { $sum: { $sum: "$items.commissionAmount" } },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    User.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: startMonth } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Product.aggregate<{ categoryName: string; count: number }>([
      { $match: { status: "APPROVED" } },
      {
        $group: {
          _id: "$categoryName",
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      {
        $project: {
          _id: 0,
          categoryName: "$_id",
          count: 1,
        },
      },
    ]),
  ]);

  const roles: Record<string, number> = { BUYER: 0, SELLER: 0, ADMIN: 0 };
  let totalUsers = 0;
  for (const row of userRoleCounts) {
    roles[row._id] = row.count;
    totalUsers += row.count;
  }

  const products: Record<string, number> = {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    ARCHIVED: 0,
  };
  let totalProducts = 0;
  for (const row of productStatusCounts) {
    products[row._id] = row.count;
    totalProducts += row.count;
  }

  const ordersByStatus: Record<string, number> = {
    PAID: 0,
    PENDING: 0,
    FAILED: 0,
    CANCELLED: 0,
  };
  let totalOrders = 0;
  for (const row of orderCounts) {
    ordersByStatus[row._id] = row.count;
    totalOrders += row.count;
  }

  const rev = revenueSummary[0] ?? {
    totalRevenue: 0,
    platformCommission: 0,
    sellerPayouts: 0,
    paidOrders: 0,
  };

  const revMap = new Map(monthlyRevenueRaw.map((row) => [row._id, row]));
  const userMap = new Map(monthlyUsersRaw.map((row) => [row._id, row]));

  const monthlyRevenueChart = months.map((month) => {
    const found = revMap.get(month);
    return {
      month,
      revenue: found?.revenue ?? 0,
      commission: found?.commission ?? 0,
      orders: found?.orders ?? 0,
    };
  });

  const monthlyUsersChart = months.map((month) => ({
    month,
    users: userMap.get(month)?.count ?? 0,
  }));

  return {
    stats: {
      totalUsers,
      buyersCount: roles.BUYER,
      sellersCount: roles.SELLER,
      adminsCount: roles.ADMIN,
      blockedUsers,
      pendingSellerApplications: pendingSellerApps,
      totalProducts,
      approvedProducts: products.APPROVED,
      pendingProducts: products.PENDING,
      totalOrders,
      paidOrders: ordersByStatus.PAID,
      totalRevenue: rev.totalRevenue,
      platformCommission: rev.platformCommission,
      sellerPayouts: rev.sellerPayouts,
    },
    monthlyRevenueChart,
    monthlyUsersChart,
    categoryBreakdown,
  };
}