import { Offer, OfferClaim } from "../models/Offer.js";

// The offer running now. A new season gets a new key, so it starts with every spot free.
export const OFFER_KEY = "christmas-2026";
const DEFAULTS = { active: true, percent: 25, total: 20 };

const readSettings = async () => {
  const saved = await Offer.findOne({ key: OFFER_KEY }).lean();
  const { active, percent, total } = { ...DEFAULTS, ...saved };
  return { active, percent, total };
};

// What the site shows. `live` is the only thing that decides whether the offer is on screen.
export const offerStatus = async () => {
  const [settings, taken] = await Promise.all([readSettings(), OfferClaim.countDocuments({ offer: OFFER_KEY })]);
  const left = Math.max(0, settings.total - taken);
  return { ...settings, left, live: settings.active && left > 0 };
};

const contactKeys = ({ email, phone }) => {
  const digits = String(phone || "").replace(/\D/g, "").slice(-10); // with or without the country code
  return [email ? `e:${email.toLowerCase()}` : "", digits ? `p:${digits}` : ""].filter(Boolean);
};

/**
 * Gives a client the lowest free spot.
 * @returns {Promise<{ status: "reserved" | "already" | "ended", percent?: number, slot?: number, claim?: object }>}
 */
export const claimSpot = async ({ name, email = "", phone = "", inquiry, addedBy = "" }, { ignoreActive = false } = {}) => {
  await OfferClaim.init(); // the unique indexes must exist before the first claim
  const { active, percent, total } = await readSettings();
  const contacts = contactKeys({ email, phone });

  for (let attempt = 0; attempt <= total + 5; attempt += 1) {
    const existing = await OfferClaim.findOne({ offer: OFFER_KEY, contacts: { $in: contacts } });
    if (existing) return { status: "already", percent: existing.percent, slot: existing.slot, claim: existing };
    if (!active && !ignoreActive) return { status: "ended" };

    const taken = new Set((await OfferClaim.find({ offer: OFFER_KEY }).select("slot").lean()).map((c) => c.slot));
    if (taken.size >= total) return { status: "ended" };
    let slot = 1;
    while (taken.has(slot)) slot += 1;

    try {
      const claim = await OfferClaim.create({ offer: OFFER_KEY, slot, percent, contacts, name, email, phone, inquiry, addedBy });
      return { status: "reserved", percent, slot, claim };
    } catch (err) {
      if (err.code !== 11000) throw err; // someone took this spot a moment earlier: look again
    }
  }
  throw new Error("Could not find a free offer spot.");
};

export const listClaims = () => OfferClaim.find({ offer: OFFER_KEY }).sort({ slot: 1 });
export const removeClaim = (id) => OfferClaim.findOneAndDelete({ _id: id, offer: OFFER_KEY });
export const saveSettings = (fields) =>
  Offer.findOneAndUpdate({ key: OFFER_KEY }, { $set: fields }, { new: true, upsert: true, setDefaultsOnInsert: true });
