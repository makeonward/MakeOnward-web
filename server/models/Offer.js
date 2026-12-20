import mongoose from "mongoose";

// The seasonal offer's settings: one document per offer. Without one, the defaults below apply.
const offerSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  active: { type: Boolean, default: true },
  percent: { type: Number, default: 25 },
  total: { type: Number, default: 20 },
}, { timestamps: true });

// One document per client holding a spot. The unique (offer, slot) index is what keeps the limit:
// two people sending the form at the same moment can never both get the last spot.
const offerClaimSchema = new mongoose.Schema({
  offer: { type: String, required: true },
  slot: { type: Number, required: true },
  percent: Number, // what this client was promised, even if the offer changes later
  contacts: [String], // normalised email / phone: the same client never takes two spots
  name: { type: String, default: "" },
  email: { type: String, default: "" },
  phone: { type: String, default: "" },
  inquiry: { type: mongoose.Schema.Types.ObjectId, ref: "Inquiry" },
  addedBy: { type: String, default: "" }, // the admin who added it by hand, empty for the website
}, { timestamps: true });

offerClaimSchema.index({ offer: 1, slot: 1 }, { unique: true });
offerClaimSchema.index({ offer: 1, contacts: 1 }, { unique: true });

export const Offer = mongoose.model("Offer", offerSchema);
export const OfferClaim = mongoose.model("OfferClaim", offerClaimSchema);
