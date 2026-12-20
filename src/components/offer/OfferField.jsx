import React from "react";
import { useOffer } from "../../context/OfferContext";
import "../../styles/offer.scss";

// The "apply the Christmas offer" box in the contact forms. Gone as soon as the offer is.
export const OfferField = () => {
  const { live, offer, wanted, setWanted } = useOffer();
  if (!live) return null;
  return (
    <label className="xm-field">
      <input type="checkbox" checked={wanted} onChange={(e) => setWanted(e.target.checked)} />
      <span className="xm-field__box" aria-hidden="true" />
      <span className="xm-field__text">
        <strong>Apply the Christmas offer: {offer.percent}% off</strong>
        <small>{offer.left} of {offer.total} spots left. Sending this form holds yours.</small>
      </span>
    </label>
  );
};

// What became of the request, on the form's "received" screen. `result` comes from the server.
export const OfferResult = ({ result }) => {
  if (!result) return null;
  const text = {
    reserved: `Your ${result.percent}% Christmas discount is reserved. You have spot ${result.slot}.`,
    already: `You already hold spot ${result.slot}. Your ${result.percent}% Christmas discount still stands.`,
    ended: "The last Christmas offer spot was taken just before your message arrived, so the discount could not be added. We still have your message.",
    unconfirmed: "We'll confirm your Christmas discount when we reply.",
  }[result.status];
  return text ? <p className="xm-result" role="status">{text}</p> : null;
};
