// Locked out of the Admin? Gives an admin account a temporary password and prints it in this terminal.
//   node scripts/reset-admin.mjs            the super admin (SUPER_ADMIN_EMAIL)
//   node scripts/reset-admin.mjs <email>    another admin
// Uses the database in .env. The account must choose its own password at the next login.
import dotenv from "dotenv";
import mongoose from "mongoose";
import Admin from "../server/models/Admin.js";
import { superAdminEmail, temporaryPassword } from "../server/config/auth.js";

dotenv.config({ path: new URL("../.env", import.meta.url), quiet: true });

try {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set in .env.");
  const email = (process.argv[2] || superAdminEmail()).trim().toLowerCase();
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  const admin = await Admin.findOne({ email });
  if (!admin) throw new Error(`There is no admin account for ${email}.`);

  const password = temporaryPassword();
  admin.passwordHash = password; // hashed by the pre-save hook
  admin.mustChangePassword = true;
  await admin.save();
  console.log(`\nEmail:              ${email}\nTemporary password: ${password}\n\nLog in at /admin with these, then choose your own password.\n`);
} catch (err) {
  console.error(`Nothing was changed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
