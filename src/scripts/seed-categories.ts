import mongoose from "mongoose";
import { connectDB } from "../configs/db.js";
import { SEED_CATEGORIES } from "../constants/domain.js";
import { Category } from "../models/category.model.js";

async function seedCategories(): Promise<void> {
  await connectDB();

  let createdCount = 0;

  for (const item of SEED_CATEGORIES) {
    const existing = await Category.findOne({ slug: item.slug });

    if (existing) {
      console.log(`Skipped (already exists): ${item.name}`);
      continue;
    }

    await Category.create({
      name: item.name,
      slug: item.slug,
      description: item.description,
      sortOrder: item.sortOrder,
      isActive: true,
    });

    createdCount += 1;
    console.log(`Created: ${item.name}`);
  }

  const total = await Category.countDocuments();
  console.log(
    `Seed complete. Created: ${createdCount}, Total categories: ${total}`
  );

  await mongoose.disconnect();
}

seedCategories().catch(async (error: unknown) => {
  console.error("Category seed failed:", error);
  await mongoose.disconnect();
  process.exit(1);
});