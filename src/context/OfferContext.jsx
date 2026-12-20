import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiFetch } from "../utils/api";
import { useCms } from "./CmsContext";

// The seasonal (Christmas) offer. The server decides whether it is on and how many spots are left;
// until it answers, or if it cannot be reached, nothing about the offer is shown.
const OfferContext = createContext(null);

const REFRESH_MS = 60000;

export const OfferProvider = ({ children }) => {
  const { setIsContactModalOpen } = useCms();
  const [offer, setOffer] = useState(null); // { live, percent, total, left }
  const [wanted, setWanted] = useState(false); // the "apply the offer" box in the contact forms

  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch("/api/offer", { cache: "no-store" });
      const data = res.ok ? await res.json() : null;
      if (data?.success) setOffer(data.offer);
    } catch {
      /* server unreachable: keep what we last knew */
    }
  }, []);

  // Spots go while people browse: look again every minute, and when they come back to the tab.
  useEffect(() => {
    refresh();
    const check = () => document.visibilityState === "visible" && refresh();
    const timer = setInterval(check, REFRESH_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh]);

  const live = !!offer?.live;
  const value = useMemo(
    () => ({
      offer,
      live,
      refresh,
      wanted: live && wanted,
      setWanted,
      claim: () => {
        setWanted(true);
        setIsContactModalOpen(true);
      },
      // After a form was sent: the box is cleared and the number of spots brought up to date
      settle: () => {
        setWanted(false);
        refresh();
      },
    }),
    [offer, live, wanted, refresh, setIsContactModalOpen]
  );

  return <OfferContext.Provider value={value}>{children}</OfferContext.Provider>;
};

export const useOffer = () => useContext(OfferContext);
