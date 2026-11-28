import mongoose from "mongoose";
import Admin from "../models/Admin.js";
import { superAdminEmail } from "./auth.js";
import { Company } from "../models/CmsModels.js";
import { defaultCompanyInfo } from "../../src/data/initialData.js";

export const connectDb = async () => {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    console.error("❌ MONGODB_URI not set in .env — cannot start server.");
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    console.log("✅ MongoDB Atlas connected successfully.");

    // Seed admin if none exists
    await seedAdmin();
    await ensureSuperAdmin();
    // Seed CMS data if collections are empty
    await seedCmsData();
  } catch (err) {
    console.error("❌ MongoDB connection failed:", err.message);
    process.exit(1);
  }
};

const seedAdmin = async () => {
  const adminCount = await Admin.countDocuments();
  if (adminCount === 0) {
    const adminEmail = process.env.ADMIN_EMAIL || "admin@makeonward.com";
    const adminPassword = process.env.ADMIN_PASSWORD || "admin123";

    const admin = new Admin({
      email: adminEmail,
      passwordHash: adminPassword, // pre-save hook will bcrypt hash this
    });
    await admin.save();
    console.log(`🔒 Default admin account created: ${adminEmail}`);
  }
};

// The super admin is the account with SUPER_ADMIN_EMAIL (default rishisrivastava1910@gmail.com).
// Its stored role is kept in step for display; if the account does not exist yet it is created
// from SUPER_ADMIN_PASSWORD when that is set.
const ensureSuperAdmin = async () => {
  const email = superAdminEmail();
  await Admin.updateMany({ email: { $ne: email }, role: "superadmin" }, { $set: { role: "admin" } });
  const existing = await Admin.findOne({ email });
  if (existing) {
    let changed = false;
    if (existing.role !== "superadmin") {
      existing.role = "superadmin";
      changed = true;
    }
    if (!existing.name) {
      existing.name = "Rishi Srivastava";
      changed = true;
    }
    if (changed) await existing.save();
    return;
  }
  if (process.env.SUPER_ADMIN_PASSWORD) {
    await Admin.create({
      email,
      name: "Rishi Srivastava",
      passwordHash: process.env.SUPER_ADMIN_PASSWORD,
      role: "superadmin"
    });
    console.log(`👑 Super admin account created: ${email}`);
  } else {
    console.warn(`⚠️  No admin account for the super admin (${email}). Set SUPER_ADMIN_PASSWORD to create it.`);
  }
};

// Portfolio, team and stats are never seeded: they hold only what the admin adds.
const seedCmsData = async () => {
  // Seed or heal company info
  const existingCompany = await Company.findOne();
  if (!existingCompany && defaultCompanyInfo) {
    await Company.create(defaultCompanyInfo);
    console.log("🏢 Seeded company info.");
  } else if (existingCompany && (!existingCompany.socials || !existingCompany.socials.instagram)) {
    existingCompany.socials = defaultCompanyInfo.socials;
    if (!existingCompany.shortName) existingCompany.shortName = defaultCompanyInfo.shortName;
    if (!existingCompany.description) existingCompany.description = defaultCompanyInfo.description;
    await existingCompany.save();
    console.log("🏢 Updated company info with full socials.");
  }
};
