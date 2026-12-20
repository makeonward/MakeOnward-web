import express from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/auth.js";
import { claimSpot, listClaims, offerStatus, removeClaim, saveSettings } from "../utils/offer.js";

const router = express.Router();

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const wholeNumber = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

const adminView = async () => ({
  success: true,
  offer: await offerStatus(),
  claims: (await listClaims()).map((c) => ({
    id: c._id.toString(),
    slot: c.slot,
    percent: c.percent,
    name: c.name,
    email: c.email,
    phone: c.phone,
    addedBy: c.addedBy,
    createdAt: c.createdAt,
  })),
});

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    console.error("Offer error:", err);
    res.status(500).json({ success: false, error: "The offer could not be loaded or saved." });
  }
};

// GET /api/offer — Public: is the offer on, and how many spots are left
router.get("/", handle(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ success: true, offer: await offerStatus() });
}));

// GET /api/offer/claims (Protected)
router.get("/claims", requireAuth, handle(async (req, res) => res.json(await adminView())));

// PUT /api/offer (Protected) — body { active, percent, total }
router.put("/", requireAuth, handle(async (req, res) => {
  const { active, percent, total } = req.body || {};
  if (typeof active !== "boolean" || !wholeNumber(percent, 1, 90) || !wholeNumber(total, 1, 500)) {
    return res.status(400).json({ success: false, error: "Discount must be 1 to 90% and spots 1 to 500." });
  }
  await saveSettings({ active, percent, total });
  return res.json(await adminView());
}));

// POST /api/offer/claims (Protected) — a client who signed up by phone or in person
router.post("/claims", requireAuth, handle(async (req, res) => {
  const name = text(req.body?.name, 100);
  const email = text(req.body?.email, 254).toLowerCase();
  const phone = text(req.body?.phone, 30);
  if (!name || (!email && !/\d/.test(phone))) {
    return res.status(400).json({ success: false, error: "Add a name and an email or phone number." });
  }
  const result = await claimSpot({ name, email, phone, addedBy: req.user.email }, { ignoreActive: true });
  if (result.status === "already") return res.status(409).json({ success: false, error: `This client already has spot ${result.slot}.` });
  if (result.status === "ended") return res.status(409).json({ success: false, error: "Every spot is taken." });
  return res.json(await adminView());
}));

// DELETE /api/offer/claims/:id (Protected) — frees the spot again
router.delete("/claims/:id", requireAuth, handle(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || !(await removeClaim(req.params.id))) {
    return res.status(404).json({ success: false, error: "This spot was already removed." });
  }
  return res.json(await adminView());
}));

export default router;
