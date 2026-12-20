import React, { useEffect, useState } from "react";
import { RiDeleteBin6Line, RiUserAddLine } from "react-icons/ri";
import { useOffer } from "../../context/OfferContext";
import { adminApi } from "../../utils/adminApi";

const NEW_CLIENT = { name: "", email: "", phone: "" };

// The seasonal offer: switch it on or off, change the discount and the number of spots, and see who
// holds one. Removing someone frees the spot, and the offer opens again on the website.
const OfferManager = ({ showToast }) => {
  const { refresh } = useOffer();
  const [data, setData] = useState(null); // { offer, claims }
  const [draft, setDraft] = useState(null);
  const [client, setClient] = useState(NEW_CLIENT);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    adminApi("/offer/claims").then((r) => {
      if (!alive) return;
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setData(r.data);
      setDraft(r.data.offer);
    });
    return () => {
      alive = false;
    };
  }, []);

  const send = async (path, options, done) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    const result = await adminApi(path, options);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setData(result.data);
    refresh();
    showToast(done);
    return true;
  };

  const save = (e) => {
    e.preventDefault();
    const body = { active: draft.active, percent: Number(draft.percent), total: Number(draft.total) };
    send("/offer", { method: "PUT", body }, "Offer saved.");
  };
  const add = async (e) => {
    e.preventDefault();
    if (await send("/offer/claims", { method: "POST", body: client }, `${client.name} added.`)) setClient(NEW_CLIENT);
  };
  const remove = (c) => {
    if (!window.confirm(`Remove ${c.name} from the offer? Spot ${c.slot} becomes free again. Their inquiry is kept.`)) return;
    send(`/offer/claims/${c.id}`, { method: "DELETE" }, `Spot ${c.slot} is free again.`);
  };

  if (!data || !draft) {
    return error ? <div className="pw-error" role="alert">{error}</div> : <p className="tab-subtitle">Loading…</p>;
  }

  const { offer, claims } = data;
  let state = `Live on the website: ${offer.left} of ${offer.total} spots left.`;
  if (!offer.active) state = "Switched off: nothing is shown on the website.";
  else if (!offer.live) state = "Ended: every spot is taken, so nothing is shown on the website.";

  return (
    <div className="au">
      {error && <div className="pw-error" role="alert">{error}</div>}

      <form className="au-add glass-panel" onSubmit={save}>
        <h3>{state}</h3>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="of-percent">Discount (%)</label>
            <input id="of-percent" type="number" min="1" max="90" required value={draft.percent} onChange={(e) => setDraft({ ...draft, percent: e.target.value })} />
          </div>
          <div className="form-group">
            <label htmlFor="of-total">Number of clients</label>
            <input id="of-total" type="number" min="1" max="500" required value={draft.total} onChange={(e) => setDraft({ ...draft, total: e.target.value })} />
          </div>
          <div className="form-group">
            <label htmlFor="of-active">Offer</label>
            <select id="of-active" value={draft.active ? "on" : "off"} onChange={(e) => setDraft({ ...draft, active: e.target.value === "on" })}>
              <option value="on">On</option>
              <option value="off">Off</option>
            </select>
          </div>
        </div>
        <button type="submit" className="btn-primary au-add__btn" disabled={busy}>Save offer</button>
      </form>

      <form className="au-add glass-panel" onSubmit={add}>
        <h3><RiUserAddLine /> Add a client by hand</h3>
        <p className="au-muted">For someone who took the offer by phone or in person. An email or a phone number is needed.</p>
        <div className="form-row">
          {[["name", "Name *", "text"], ["email", "Email", "email"], ["phone", "Phone", "tel"]].map(([key, label, type]) => (
            <div className="form-group" key={key}>
              <label htmlFor={`of-${key}`}>{label}</label>
              <input id={`of-${key}`} type={type} required={key === "name"} value={client[key]} onChange={(e) => setClient({ ...client, [key]: e.target.value })} />
            </div>
          ))}
        </div>
        <button type="submit" className="btn-primary au-add__btn" disabled={busy}>Add client</button>
      </form>

      <div className="au-list glass-panel">
        <h3>Clients with a spot ({claims.length})</h3>
        {claims.length === 0 && <p className="au-muted">Nobody yet. People appear here when they send a form with the offer ticked.</p>}
        <ul>
          {claims.map((c) => (
            <li key={c.id} className="au-row">
              <div className="au-row__who">
                <strong>{c.name}</strong>
                <span>{[c.email, c.phone].filter(Boolean).join(", ")}</span>
              </div>
              <div className="au-row__tags">
                <span className="au-tag">Spot {c.slot}</span>
                <span className="au-tag">{c.percent}% off</span>
              </div>
              <div className="au-row__meta">
                <span>{new Date(c.createdAt).toLocaleString()}</span>
                <span>{c.addedBy ? `Added by ${c.addedBy}` : "From the website"}</span>
              </div>
              <div className="au-row__actions">
                <button type="button" className="pe-btn danger" onClick={() => remove(c)} disabled={busy}>
                  <RiDeleteBin6Line /> Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default OfferManager;
