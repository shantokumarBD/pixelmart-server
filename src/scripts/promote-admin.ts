import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "../configs/db.js";
import { User } from "../models/user.model.js";

const emailSchema = z.string().trim().toLowerCase().email("Valid email is required");

async function promoteAdmin(): Promise<void> {
  const rawEmail = process.argv[2];

  if (!rawEmail) {
    console.error("Usage: npm run promote:admin -- <email>");
    process.exit(1);
  }

  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) {
    console.error(parsed.error.issues[0]?.message ?? "Invalid email address");
    process.exit(1);
  }

  const email = parsed.data;
  await connectDB();

  const user = await User.findOne({ email });
  if (!user) {
    console.error(`No user found with email: ${email}`);
    await mongoose.disconnect();
    process.exit(1);
  }

  if (user.role === "ADMIN") {
    console.log(`Already an ADMIN: ${user.email}`);
    await mongoose.disconnect();
    return;
  }

  user.role = "ADMIN";
  user.status = "ACTIVE";
  await user.save();

  console.log(`Promoted to ADMIN: ${user.email}`);
  await mongoose.disconnect();
}

promoteAdmin().catch(async (error: unknown) => {
  console.error("Promote admin failed:", error);
  await mongoose.disconnect();
  process.exit(1);
});