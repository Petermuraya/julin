import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  ChevronRight,
  CircleHelp,
  Compass,
  FileText,
  Handshake,
  House,
  Info,
  Instagram,
  Mail,
  MapPin,
  Music2,
  Phone,
  Wrench,
} from "lucide-react";

const quickLinks = [
  { name: "Home", href: "/", Icon: House },
  { name: "Listings", href: "/properties", Icon: Building2 },
  { name: "About Us", href: "/about", Icon: Info },
  { name: "Contact", href: "/contact", Icon: Mail },
];

const exploreLinks = [
  { name: "Our Services", href: "/our-services", Icon: Wrench },
  { name: "For Buyers", href: "/buyers", Icon: Handshake },
  { name: "For Sellers", href: "/property-sellers", Icon: House },
  { name: "Property Guides", href: "/property-guides", Icon: FileText },
  { name: "FAQs", href: "/frequently-asked-questions", Icon: CircleHelp },
];

function Skyline() {
  return (
    <svg aria-hidden="true" viewBox="0 0 880 200" preserveAspectRatio="none" className="pointer-events-none absolute bottom-12 right-[6%] hidden h-[200px] w-[66%] max-w-[880px] opacity-50 md:block">
      <defs><pattern id="footer-window-pattern" width="9" height="11" patternUnits="userSpaceOnUse"><rect x="2" y="3" width="5" height="6" fill="#fff" opacity=".9" /></pattern></defs>
      <g fill="#d6dcf0">
        <rect x="20" y="150" width="60" height="50" /><rect x="95" y="120" width="55" height="80" />
        <rect x="165" y="140" width="70" height="60" /><rect x="250" y="60" width="52" height="140" />
        <rect x="320" y="100" width="50" height="100" /><rect x="385" y="45" width="60" height="155" />
        <rect x="460" y="85" width="48" height="115" /><rect x="525" y="65" width="55" height="135" />
        <rect x="600" y="115" width="60" height="85" /><rect x="675" y="75" width="48" height="125" />
        <rect x="740" y="120" width="70" height="80" /><rect x="820" y="140" width="55" height="60" />
      </g>
      <g fill="url(#footer-window-pattern)" opacity=".6">
        <rect x="250" y="60" width="52" height="140" /><rect x="385" y="45" width="60" height="155" />
        <rect x="525" y="65" width="55" height="135" /><rect x="675" y="75" width="48" height="125" />
        <rect x="320" y="100" width="50" height="100" /><rect x="460" y="85" width="48" height="115" />
      </g>
    </svg>
  );
}

function FooterWave() {
  return (
    <svg aria-hidden="true" viewBox="0 0 1947 130" preserveAspectRatio="none" className="relative z-10 -mb-px block h-[74px] w-full sm:h-[96px] lg:h-[130px]">
      <path d="M0 92C500 80 800 56 1000 56C1250 56 1500 76 1660 92L1947 96V130H0Z" fill="#005aba" />
      <path d="M0 64C300 88 600 76 735 58C560 88 250 98 0 84Z" fill="#b5121b" />
      <path d="M1190 54C1420 52 1580 66 1690 90C1550 68 1400 60 1190 54Z" fill="#b5121b" />
      <path d="M1668 94 1790 4l60 42 45-24 52 44v30l-22-12-33-32-40 24-62-44-90 62Z" fill="#b5121b" />
      <path d="m1690 96 100-66 115 66Z" fill="#005aba" />
      <path d="m1670 94 118-82" stroke="#fff" strokeWidth="3" fill="none" opacity=".9" />
      <g fill="#fff"><rect x="1768" y="54" width="17" height="17" /><rect x="1788" y="54" width="17" height="17" /><rect x="1768" y="74" width="17" height="17" /><rect x="1788" y="74" width="17" height="17" /></g>
    </svg>
  );
}

function FooterLinkList({ links }: { links: typeof quickLinks }) {
  return (
    <ul className="mt-4 space-y-1">
      {links.map(({ name, href, Icon }) => (
        <li key={name}>
          <Link to={href} className="group flex min-h-9 items-center gap-3 text-[15px] text-[#0a1a4f] transition-colors hover:text-[#b5121b] sm:text-base">
            <Icon size={21} strokeWidth={1.9} className="shrink-0" />
            <span>{name}</span>
            <ChevronRight size={15} strokeWidth={2.2} className="ml-auto opacity-0 transition-opacity group-hover:opacity-100" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const columnClass = "relative border-t border-[#e3e6f0] pt-6 md:border-t-0 md:pt-0 lg:border-l lg:px-7 lg:pt-0";
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const handleNewsletterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const subject = encodeURIComponent("Numero Ventures property updates");
    const body = encodeURIComponent(`Please add ${newsletterEmail} to property updates.`);
    window.location.href = `mailto:info@numeroventuresltd.co.ke?subject=${subject}&body=${body}`;
  };

  return (
    <footer className="relative overflow-hidden bg-[linear-gradient(#fff,#f7f8fd)] text-[#0a1a4f]">
      <Skyline />
      <div className="relative z-10 mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-6 pb-8 pt-10 sm:px-8 md:grid-cols-2 md:gap-x-8 md:gap-y-9 lg:grid-cols-[1.9fr_1fr_1fr_1.45fr] lg:gap-0 lg:px-8 lg:pt-12">
        <section className="lg:pr-8">
          <div className="flex items-center">
            <img src={`${import.meta.env.BASE_URL}numero-ventures-logo.webp`} alt="Numero Ventures LTD logo" width={104} height={104} loading="lazy" decoding="async" className="h-[82px] w-[82px] shrink-0 object-contain sm:h-[104px] sm:w-[104px]" />
            <span aria-hidden="true" className="mx-4 h-[76px] w-0.5 shrink-0 bg-[#b5121b] sm:mx-5 sm:h-[86px]" />
            <div>
              <h2 className="font-display max-w-[240px] text-[23px] font-bold leading-[1.04] sm:text-[28px]">Numero Ventures LTD</h2>
              <p className="mt-2 text-[10px] font-semibold tracking-[0.24em] sm:text-[11px]">PROPERTY SPECIALISTS</p>
            </div>
          </div>
          <p className="mt-5 max-w-[380px] text-[15px] leading-6 text-slate-700 sm:text-[16px]">Property listings, enquiries, and viewing requests for buyers across Kenya.</p>
          <div className="mb-5 mt-3 h-0.5 w-[70px] bg-[#b5121b]" />

          <form onSubmit={handleNewsletterSubmit} className="max-w-[410px] rounded-xl bg-[#fbe8ea] p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <Mail size={27} className="shrink-0 fill-[#b5121b] text-white" />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-lg font-bold">Stay Updated</h3>
                <p className="mt-0.5 text-xs leading-5 text-[#243657]">Get the latest properties and market insights.</p>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input type="email" name="email" value={newsletterEmail} onChange={(event) => setNewsletterEmail(event.target.value)} placeholder="Enter your email" aria-label="Email address for property updates" autoComplete="email" required className="h-10 min-w-0 flex-1 rounded-lg border border-[#e6c9cc] bg-white px-3 text-sm text-[#0a1a4f] placeholder:text-[#7b86a8] focus:border-transparent focus:outline-none focus:ring-2 focus:ring-[#b5121b]" />
              <button type="submit" className="h-10 shrink-0 rounded-lg bg-[#b5121b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#8f0d15]">Subscribe</button>
            </div>
          </form>

          <nav aria-label="Social media" className="mt-5 flex gap-3">
            <a href="https://www.tiktok.com/numeroventureltd" target="_blank" rel="noopener noreferrer" aria-label="TikTok" className="grid h-11 w-11 place-items-center rounded-full bg-[#e9ebf4] transition-colors hover:bg-[#d9ddee]"><Music2 size={20} fill="currentColor" /></a>
            <a href="https://www.instagram.com/numeroventureltd" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="grid h-11 w-11 place-items-center rounded-full bg-[#e9ebf4] transition-colors hover:bg-[#d9ddee]"><Instagram size={20} /></a>
            <a href="https://web.facebook.com/numeroventureltd?_rdc=1&_rdr" target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="grid h-11 w-11 place-items-center rounded-full bg-[#e9ebf4] font-sans text-xl font-bold transition-colors hover:bg-[#d9ddee]">f</a>
          </nav>
        </section>

        <nav aria-label="Quick links" className={columnClass}>
          <h3 className="font-display relative w-fit min-w-full pb-2 text-2xl font-bold after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-16 after:bg-[#b5121b]">Quick Links</h3>
          <FooterLinkList links={quickLinks} />
        </nav>

        <nav aria-label="Explore" className={columnClass}>
          <h3 className="font-display relative flex w-fit min-w-full items-center gap-2 pb-2 text-2xl font-bold after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-16 after:bg-[#b5121b]"><Compass size={23} className="text-[#b5121b]" />Explore</h3>
          <FooterLinkList links={exploreLinks} />
        </nav>

        <section className={`${columnClass} lg:pr-0`}>
          <h3 className="font-display relative w-fit min-w-full pb-2 text-2xl font-bold after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-16 after:bg-[#b5121b]">Contact</h3>
          <p className="mt-3 text-[15px] leading-6 text-slate-700">Use the contact page to send a property enquiry or request a viewing.</p>
          <ul className="mt-4 space-y-3 text-[15px] leading-[1.45] sm:text-base">
            <li className="flex items-center gap-4"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#b5121b] text-white"><Phone size={15} fill="currentColor" /></span><span><a href="tel:+254704721522" className="hover:text-[#b5121b]">+254 704 721 522</a><br /><a href="tel:+254720561168" className="hover:text-[#b5121b]">+254 720 561 168</a></span></li>
            <li className="flex items-center gap-4"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#b5121b] text-white"><Mail size={16} /></span><span className="min-w-0"><a href="mailto:info@numeroventuresltd.co.ke" className="break-words hover:text-[#b5121b]">info@numeroventuresltd.co.ke</a><br /><a href="mailto:admin@numeroventuresltd.co.ke" className="break-words hover:text-[#b5121b]">admin@numeroventuresltd.co.ke</a></span></li>
            <li className="flex items-start gap-4"><MapPin size={26} fill="currentColor" className="mt-0.5 shrink-0 text-[#b5121b] [&>circle]:fill-white [&>circle]:stroke-white" /><address className="not-italic">Ciata Mall, Block A, 3rd Floor<br />Along Kiambu Road<br />Nairobi / Kiambu, Kenya</address></li>
          </ul>
        </section>
      </div>

      <div className="relative">
        <FooterWave />
        <div className="-mt-px border-t-[3px] border-[#b5121b] bg-[#005aba] text-white">
          <div className="mx-auto flex max-w-[1280px] flex-col items-center gap-3 px-6 py-5 text-center sm:px-8 lg:min-h-[78px] lg:flex-row lg:flex-wrap lg:justify-between lg:gap-4 lg:text-left">
            <p className="text-sm sm:text-base">© {currentYear} <strong>Numero Ventures LTD.</strong> All rights reserved.</p>
            <nav aria-label="Legal and contact links" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm sm:gap-x-6 sm:text-[15px]">
              <Link to="/contact?topic=privacy" className="border-r border-white/70 pr-4 hover:underline sm:pr-6">Privacy Policy</Link>
              <Link to="/contact?topic=terms" className="border-r border-white/70 pr-4 hover:underline sm:pr-6">Terms of Service</Link>
              <Link to="/contact" className="hover:underline">Contact Us</Link>
            </nav>
            <p className="text-sm italic sm:text-base">Your Dream Property, Our Priority</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
