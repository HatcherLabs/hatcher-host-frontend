"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { TIERS } from "@hatcher/shared";
import { Link } from "@/i18n/routing";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { loginHrefForReturn } from "@/lib/safe-redirect";
import styles from "./FoundersOffer.module.css";

const utcDeadline = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", year: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const purchase = "/dashboard/billing?tier=founders_annual&period=annual";
const plan = TIERS.founders_annual;
const credits = plan.aiCreditsMonthly.toLocaleString("en-US");
const price = plan.usdPrice;
const discounted = price * 0.9;

// Accept the previous catalog during rolling deploys.
type Offer = { endsAt: string } & ({ availability: "limited" | "almost_sold_out" } | { remaining: number });
export function hasFoundersOffer(offer?: Offer | null): offer is Offer {
  return !!offer && ("remaining" in offer ? offer.remaining > 0 : offer.availability === "limited" || offer.availability === "almost_sold_out");
}
export function useFoundersOffer() {
  const [offer, setOffer] = useState<Offer | null>(null);
  useEffect(() => {
    let alive = true;
    const update = async () => {
      if (document.hidden) return;
      const response = await api.getTiersCatalog();
      if (alive && response.success) setOffer(response.data.foundersAnnual ?? null);
    };
    void update();
    const timer = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return offer;
}

function Present() {
  return <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
    <g transform="rotate(-9 16 16)">
      <path d="M16 11C1 12 6-4 16 11C25-4 31 12 16 11Z" fill="none" stroke="#dc3349" strokeWidth="2.7"/>
      <rect x="4" y="13" width="24" height="16" rx="3" fill="#c5223b"/>
      <rect x="2" y="10" width="28" height="7" rx="2" fill="#f34151"/>
      <path fill="#ffe5a0" d="M13.5 10h5v19h-5z"/>
      <path fill="#fff3cd" d="M14 10h1v19h-1z"/>
    </g>
  </svg>;
}

export function FoundersOffer({ inline = false, onBuy }: { inline?: boolean; onBuy?: () => void }) {
  const offer = useFoundersOffer();
  const { isAuthenticated, user } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!offer) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [offer]);
  if (!hasFoundersOffer(offer) || ["business", "founding_member", "founders_annual", "banned"].includes(user?.tier ?? "")) return null;
  const end = Date.parse(offer.endsAt);
  if (!Number.isFinite(end)) return null;
  const seconds = Math.ceil((end - (now || Date.now())) / 1000);
  if (seconds <= 0) return null;
  const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
  const open = () => dialog.current?.showModal();
  return <>
    <button type="button" className={inline ? styles.banner : styles.trigger} onClick={open}
      aria-haspopup="dialog" aria-label="Founders Annual" title="Founders Annual">
      <Present />
      {inline ? <><strong>Founders Annual · ${price} for 365 days</strong><span>5 AI agents · {credits} AI Credits/month · ${discounted} with $HATCHER</span><ArrowRight size={17}/></> : <span>Founders Annual</span>}
    </button>
    <dialog ref={dialog} aria-labelledby="annual-offer-title" className={styles.dialog}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className={styles.body}>
        <button type="button" className={styles.close} aria-label="Close offer" onClick={() => dialog.current?.close()}><X size={18}/></button>
        <div className={styles.kicker}><Present/> Offer extended</div>
        <h2 id="annual-offer-title">Founders Annual</h2>
        <p className={styles.price}><strong>${price}</strong> for 365 days</p>
        <p className={styles.token}>or ${discounted} with $HATCHER</p>
        <ul>{[`${plan.includedAgents} AI agents with 24/7 hosting`, `${credits} AI Credits per month`, "Priority support"].map(item =>
          <li key={item}><Check size={16}/> {item}</li>)}</ul>
        <p>12 allocations. Unused monthly credits expire. One pass per account. No automatic renewal.</p>
        <div className={styles.stock}><strong>{"availability" in offer && offer.availability === "almost_sold_out" ? "Almost sold out" : "Limited spots"}</strong><span>{Math.floor(seconds / 86400)}d {clock}</span></div>
        <p>Ends {utcDeadline.format(end - 1)} UTC or when sold out.</p>
        {onBuy ? <button className={styles.cta} onClick={() => { dialog.current?.close(); onBuy(); }}>Choose payment <ArrowRight size={17}/></button>
          : <Link className={styles.cta} href={isAuthenticated ? purchase : loginHrefForReturn(purchase)}>{isAuthenticated ? "Get Founders Annual" : "Sign in to get the pass"} <ArrowRight size={17}/></Link>}
      </div>
    </dialog>
  </>;
}
