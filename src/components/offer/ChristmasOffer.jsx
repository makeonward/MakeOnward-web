import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HiArrowRight } from "react-icons/hi2";
import { RiCloseLine } from "react-icons/ri";
import { ReadyContext } from "../../animations/ReadyContext";
import { lockScroll, unlockScroll } from "../../animations/lenis";
import { EASE } from "../../animations/variants";
import { useCms } from "../../context/CmsContext";
import { useOffer } from "../../context/OfferContext";
import LightString from "./LightString";
import Snow from "./Snow";
import "../../styles/offer.scss";

const SEEN_KEY = "mo-christmas-2026-seen";
const POPUP_DELAY = 1600; // after the page has opened, so the hero is seen first
const MAX_BULBS = 24;

const seen = () => {
  try {
    return sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
};
const markSeen = () => {
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* storage unavailable: the popup may show again */
  }
};

const Popup = ({ offer, onClose, onClaim }) => {
  const card = useRef(null);
  const reduce = useReducedMotion();
  const bulbs = Math.min(offer.total, MAX_BULBS);
  const lit = Math.ceil((offer.left / offer.total) * bulbs);

  // Focus moves into the popup, stays there, and goes back where it was
  useEffect(() => {
    const before = document.activeElement;
    lockScroll();
    card.current?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !card.current) return;
      const items = card.current.querySelectorAll("button");
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === card.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      unlockScroll();
      before?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  const rise = (delay) => ({
    initial: { opacity: 0, y: reduce ? 0 : 22 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, ease: EASE, delay },
  });

  return (
    <motion.div
      className="xm-overlay"
      data-lenis-prevent
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      onClick={onClose}
    >
      <motion.div
        ref={card}
        className="xm-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="xm-title"
        aria-describedby="xm-text"
        tabIndex={-1}
        initial={{ opacity: 0, y: reduce ? 0 : 48, scale: reduce ? 1 : 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: reduce ? 0 : 20 }}
        transition={{ duration: 0.7, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
      >
        <Snow className="xm-card__snow" per={6500} max={46} onDark />
        <LightString className="xm-card__lights" bulbs={bulbs} lit={lit} swags={2} width={560} drop={34} size={0.95} />

        <div className="xm-card__body">
          <motion.p className="xm-card__hand" {...rise(0.15)}>Merry Christmas</motion.p>
          <motion.h2 className="xm-card__title" id="xm-title" {...rise(0.22)}>
            <span className="xm-card__num">{offer.percent}%</span> <span className="xm-card__off">off your project</span>
          </motion.h2>
          <motion.p className="xm-card__text" id="xm-text" {...rise(0.3)}>
            For our first {offer.total} clients this Christmas.{" "}
            <strong>{offer.left === 1 ? "One spot is left." : `${offer.left} spots are left.`}</strong>
          </motion.p>
          <motion.div className="xm-card__actions" {...rise(0.38)}>
            <button type="button" className="btn-primary xm-card__claim" onClick={onClaim}>
              <span>Claim {offer.percent}% off</span>
              <HiArrowRight aria-hidden="true" />
            </button>
            <button type="button" className="xm-card__later" onClick={onClose}>Maybe later</button>
          </motion.div>
        </div>

        <button type="button" className="xm-card__close" onClick={onClose} aria-label="Close the offer">
          <RiCloseLine aria-hidden="true" />
        </button>
      </motion.div>
    </motion.div>
  );
};

/**
 * The Christmas offer on the public pages: snow, a string of lights under the nav bar, the popup (once per
 * visit) and a small tab that brings it back. All of it goes when the last spot does, or when the offer
 * is switched off in the Admin.
 */
const ChristmasOffer = () => {
  const { pathname } = useLocation();
  const ready = useContext(ReadyContext);
  const { offer, live, claim } = useOffer();
  const { isContactModalOpen, selectedProjectModal } = useCms();
  const [open, setOpen] = useState(false);

  // The admin, the books (one full screen each) and their print sheets stay as they are
  const here = live && ready && !/^\/(admin|brochure|company-profile)(\/|$)/.test(pathname);
  const busy = isContactModalOpen || !!selectedProjectModal;

  useEffect(() => {
    if (!here || busy || seen()) return undefined;
    const timer = setTimeout(() => {
      markSeen();
      setOpen(true);
    }, POPUP_DELAY);
    return () => clearTimeout(timer);
  }, [here, busy]);

  const close = useCallback(() => setOpen(false), []);
  const onClaim = useCallback(() => {
    setOpen(false);
    claim();
  }, [claim]);

  if (!here) return null;
  return (
    <>
      <Snow className="xm-snow--page" follow />
      <div className="xm-garland" aria-hidden="true">
        <LightString className="xm-garland__wide" bulbs={30} swags={5} width={1600} drop={20} size={0.8} />
        <LightString className="xm-garland__narrow" bulbs={10} swags={2} width={400} drop={20} size={0.72} />
      </div>

      <AnimatePresence>
        {!open && !busy && (
          <motion.button
            type="button"
            className="xm-tab"
            onClick={() => setOpen(true)}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <span className="xm-tab__bulb" aria-hidden="true" />
            <strong>{offer.percent}% off</strong>
            <span>{offer.left} left</span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>{open && <Popup offer={offer} onClose={close} onClaim={onClaim} />}</AnimatePresence>
    </>
  );
};

export default ChristmasOffer;
