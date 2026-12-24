import mongoose from "mongoose";
import type { PaymentStatus } from "../../constants/domain.js";
import { Order } from "../../models/order.model.js";
import type { ListOrdersQuery } from "./order.validation.js";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "buyer";
  const prefix = name.slice(0, 2);
  return `${prefix}***@${domain}`;
}

export async function getSellerSales(sellerId: string, query: ListOrdersQuery) {
  if (query.status && query.status !== "PAID") {
    return {
      sales: [],
      meta: {
        page: query.page,
        limit: query.limit,
        total: 0,
        totalPages: 1,
      },
    };
  }

  const sellerObjectId = new mongoose.Types.ObjectId(sellerId);
  const skip = (query.page - 1) * query.limit;

  const itemMatch: Record<string, unknown> = {
    "items.sellerId": sellerObjectId,
  };

  if (query.search) {
    const safeRegex = new RegExp(escapeRegex(query.search), "i");
    itemMatch.$or = [
      { orderCode: safeRegex },
      { "items.titleSnapshot": safeRegex },
    ];
  }

  const [rows, countResult] = await Promise.all([
    Order.aggregate<{
      orderId: mongoose.Types.ObjectId;
      orderCode: string;
      buyerEmail: string;
      paidAt: Date | null;
      productId: mongoose.Types.ObjectId;
      titleSnapshot: string;
      thumbnailSnapshot: string;
      fileTypeSnapshot: string;
      quantity: number;
      unitPrice: number;
      commissionAmount: number;
      sellerNetAmount: number;
    }>([
      { $match: { paymentStatus: "PAID" } },
      { $unwind: "$items" },
      { $match: itemMatch },
      { $sort: { paidAt: -1 } },
      { $skip: skip },
      { $limit: query.limit },
      {
        $project: {
          _id: 0,
          orderId: "$_id",
          orderCode: 1,
          buyerEmail: 1,
          paidAt: 1,
          productId: "$items.productId",
          titleSnapshot: "$items.titleSnapshot",
          thumbnailSnapshot: "$items.thumbnailSnapshot",
          fileTypeSnapshot: "$items.fileTypeSnapshot",
          quantity: "$items.quantity",
          unitPrice: "$items.unitPrice",
          commissionAmount: "$items.commissionAmount",
          sellerNetAmount: "$items.sellerNetAmount",
        },
      },
    ]),
    Order.aggregate<{ total: number }>([
      { $match: { paymentStatus: "PAID" } },
      { $unwind: "$items" },
      { $match: itemMatch },
      { $count: "total" },
    ]),
  ]);

  const total = countResult[0]?.total ?? 0;

  return {
    sales: rows.map((row) => ({
      ...row,
      buyerEmail: maskEmail(row.buyerEmail),
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit) || 1,
    },
  };
}

export async function listAdminOrders(query: ListOrdersQuery) {
  const filter: {
    paymentStatus?: PaymentStatus;
    $or?: Array<{ orderCode: RegExp } | { buyerEmail: RegExp }>;
  } = {};

  if (query.status) {
    filter.paymentStatus = query.status;
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ orderCode: regex }, { buyerEmail: regex }];
  }

  const skip = (query.page - 1) * query.limit;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .select(
        "_id orderCode buyerId buyerEmail subtotal discountAmount finalAmount currency paymentStatus orderStatus paidAt createdAt items.productId items.sellerId items.titleSnapshot items.thumbnailSnapshot items.fileTypeSnapshot items.unitPrice items.commissionAmount items.sellerNetAmount"
      )
      .lean(),
    Order.countDocuments(filter),
  ]);

  return {
    orders,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit) || 1,
    },
  };
}