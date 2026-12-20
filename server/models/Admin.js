import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const adminSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  name: {
    type: String,
    trim: true,
    default: "",
  },
  passwordHash: {
    type: String,
    required: true,
  },
  // Display only: who is super admin is decided by email (config/auth.js), never by this field.
  role: {
    type: String,
    default: "admin",
  },
  // Set when the super admin creates the account or resets its password: the admin must choose
  // their own password before they can use the CMS.
  mustChangePassword: {
    type: Boolean,
    default: false,
  },
  // Tokens issued before this moment are no longer accepted (see middleware/auth.js).
  passwordChangedAt: Date,
  // "Forgot password": the emailed temporary password waits here, beside the real one, until it is used
  // or runs out. So an email that never arrives, or a request by someone else, locks nobody out.
  resetHash: String,
  resetExpiresAt: Date,
  lastLoginAt: Date,
  createdBy: String,
}, { timestamps: true });

// Hash password before saving
adminSchema.pre("save", async function () {
  if (!this.isModified("passwordHash")) return;
  const salt = await bcrypt.genSalt(12);
  this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
  this.resetHash = undefined;
  this.resetExpiresAt = undefined;
  if (!this.isNew) this.passwordChangedAt = new Date();
});

// Compare password method
adminSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

adminSchema.methods.startReset = async function (temporaryPassword, minutes) {
  this.resetHash = await bcrypt.hash(temporaryPassword, 12);
  this.resetExpiresAt = new Date(Date.now() + minutes * 60 * 1000);
  await this.save();
};

// True when this is the emailed temporary password. It then becomes the account's password, to be
// replaced straight away, and the old one stops working.
adminSchema.methods.useReset = async function (candidatePassword) {
  if (!this.resetHash || !(this.resetExpiresAt > new Date())) return false;
  if (!(await bcrypt.compare(candidatePassword, this.resetHash))) return false;
  this.passwordHash = candidatePassword;
  this.mustChangePassword = true;
  await this.save();
  return true;
};

const Admin = mongoose.model("Admin", adminSchema);
export default Admin;
