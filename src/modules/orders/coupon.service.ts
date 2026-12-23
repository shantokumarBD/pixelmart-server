import mongoose from "mongoose";
import { MIN_PRODUCT_PRICE_PAISA } from "../../constants/domain.js";
import { type ICouponSnapshot, Order } from "../../models/order.model.js";
import { type IPromoCoupon, User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { CreateCouponInput } from "./coupon.validation.js";

export interface AdminCouponView extends IPromoCoupon {
  createdByAdminId: string;
}

export async function listAdminCoupons(): Promise<AdminCouponView[]> {
  const admins = await User.find({
    role: "ADMIN",
    "promoCoupons.0": { $exists: true },
  })
    .select("_id promoCoupons")
    .lean();

  const items: AdminCouponView[] = [];
  for (const admin of admins) {
    for (const coupon of admin.promoCoupons ?? []) {
      items.push({
        ...coupon,
        createdByAdminId: admin._id.toString(),
      });
    }
  }

  return items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function createAdminCoupon(
  adminId: string,
  input: CreateCouponInput
): Promise<IPromoCoupon> {
  const code = input.code.trim().toUpperCase();

  const existing = await User.exists({
    role: "ADMIN",
    "promoCoupons.code": code,
  });

  if (existing) {
    throw new AppError(
      409,
      `Coupon code ${code} already exists`,
      "DUPLICATE_COUPON"
    );
  }

  const expiresDate = input.expiresAt ? new Date(input.expiresAt) : null;
  if (expiresDate && expiresDate.getTime() <= Date.now()) {
    throw new AppError(
      400,
      "Expiry date must be in the future",
      "VALIDATION_ERROR"
    );
  }

  const newCoupon: IPromoCoupon = {
    code,
    discountPercent: input.discountPercent,
    minSubtotal: input.minSubtotal ?? 0,
    maxDiscountAmount: input.maxDiscountAmount ?? null,
    maxUses: input.maxUses ?? null,
    usedCount: 0,
    expiresAt: expiresDate,
    isActive: true,
    createdAt: new Date(),
  };

  const updated = await User.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(adminId), role: "ADMIN" },
    { $push: { promoCoupons: newCoupon } },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "Admin user not found", "USER_NOT_FOUND");
  }

  return newCoupon;
}

export async function toggleAdminCoupon(code: string): Promise<IPromoCoupon> {
  const normalized = code.trim().toUpperCase();

  const admin = await User.findOne({
    role: "ADMIN",
    "promoCoupons.code": normalized,
  }).select("promoCoupons");

  const target = admin?.promoCoupons.find((c) => c.code === normalized);
  if (!admin || !target) {
    throw new AppError(404, "Coupon not found", "COUPON_NOT_FOUND");
  }

  target.isActive = !target.isActive;
  await admin.save();

  return target;
}

export async function deleteAdminCoupon(code: string): Promise<{ code: string }> {
  const normalized = code.trim().toUpperCase();

  const result = await User.updateOne(
    { role: "ADMIN", "promoCoupons.code": normalized },
    { $pull: { promoCoupons: { code: normalized } } }
  );

  if (result.matchedCount === 0) {
    throw new AppError(404, "Coupon not found", "COUPON_NOT_FOUND");
  }

  return { code: normalized };
}

export async function validateAndCalculateCoupon(
  rawCode: string,
  effectiveSubtotal: number,
  buyerId: string
): Promise<ICouponSnapshot> {
  const code = rawCode.trim().toUpperCase();

  const [admin, alreadyRedeemed] = await Promise.all([
    User.findOne({
      role: "ADMIN",
      "promoCoupons.code": code,
    })
      .select("promoCoupons")
      .lean(),
    Order.exists({
      buyerId: new mongoose.Types.ObjectId(buyerId),
      paymentStatus: "PAID",
      "couponSnapshot.code": code,
    }),
  ]);

  if (alreadyRedeemed) {
    throw new AppError(
      400,
      `You have already redeemed ${code} on a previous order`,
      "COUPON_ALREADY_USED"
    );
  }

  const coupon = admin?.promoCoupons?.find((c) => c.code === code);

  if (!coupon || !coupon.isActive) {
    throw new AppError(
      400,
      "Coupon code is invalid or inactive",
      "INVALID_COUPON"
    );
  }

  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    throw new AppError(400, "This coupon code has expired", "COUPON_EXPIRED");
  }

  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    throw new AppError(
      400,
      "This coupon has reached its usage limit",
      "COUPON_LIMIT_REACHED"
    );
  }

  if (effectiveSubtotal < coupon.minSubtotal) {
    const minBdt = Math.round(coupon.minSubtotal / 100);
    throw new AppError(
      400,
      `Minimum order amount of ৳${minBdt} required for ${coupon.code}`,
      "COUPON_MIN_SUBTOTAL"
    );
  }

  let promoDiscount = Math.round(
    (effectiveSubtotal * coupon.discountPercent) / 100
  );

  if (coupon.maxDiscountAmount !== null) {
    promoDiscount = Math.min(promoDiscount, coupon.maxDiscountAmount);
  }

  const maxAllowedDiscount = Math.max(
    0,
    effectiveSubtotal - MIN_PRODUCT_PRICE_PAISA
  );
  promoDiscount = Math.min(promoDiscount, maxAllowedDiscount);

  if (promoDiscount <= 0) {
    throw new AppError(
      400,
      "Coupon cannot reduce payable total below ৳100",
      "COUPON_NOT_APPLICABLE"
    );
  }

  return {
    code: coupon.code,
    discountPercent: coupon.discountPercent,
    discountAmount: promoDiscount,
  };
}