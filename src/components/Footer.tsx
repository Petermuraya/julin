import { Link } from "react-router-dom";
import { Facebook, Instagram, Music2 } from "lucide-react";

const FooterLight = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-slate-50 text-slate-700 mt-20 border-t">
      <div className="container mx-auto px-4 sm:px-6 lg:px-20 py-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          {/* Brand */}
          <div className="text-center md:text-left">
              <div className="flex justify-center md:justify-start items-center gap-3 mb-4">
              <img
                src={`${import.meta.env.BASE_URL}numero-ventures-logo.webp`}
                alt="Numero Ventures Ltd. logo"
                className="h-20 w-20 rounded-full object-cover"
                width={80}
                height={80}
                loading="lazy"
                decoding="async"
              />
            </div>

            <p className="text-sm leading-relaxed text-slate-600 max-w-sm mx-auto md:mx-0">
              Property listings, enquiries, and viewing requests for buyers across Kenya.
            </p>

          </div>

          {/* Quick Links */}
          <div className="text-center md:text-left">
            <h4 className="font-semibold text-base mb-4">Quick Links</h4>
            <ul className="space-y-2 text-sm">
              {[
                { name: "Home", href: "/" },
                { name: "Listings", href: "/properties" },
                { name: "About Us", href: "/about" },
                { name: "Contact", href: "/contact" },
              ].map((link) => (
                <li key={link.name}>
                  <Link
                    to={link.href}
                    className="hover:text-accent transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="text-center md:text-left">
            <h4 className="font-semibold text-base mb-4">Explore</h4>
            <ul className="space-y-2 text-sm">
              {[
                { name: "Our Services", href: "/our-services" },
                { name: "For Buyers", href: "/buyers" },
                { name: "For Sellers", href: "/property-sellers" },
                { name: "Property Guides", href: "/property-guides" },
                { name: "FAQs", href: "/frequently-asked-questions" },
              ].map((link) => <li key={link.href}><Link to={link.href} className="hover:text-accent transition-colors">{link.name}</Link></li>)}
            </ul>
          </div>

          {/* Contact */}
          <div className="text-center md:text-left">
            <h4 className="font-semibold text-base mb-4">Contact</h4>
            <p className="text-sm text-slate-600">Use the contact page to send a property enquiry or request a viewing.</p>
            <div className="mt-3 space-y-1 text-sm">
              <a href="tel:+254704721522" className="block text-slate-700 hover:text-primary hover:underline">+254 704 721 522</a>
              <a href="tel:+254720561168" className="block text-slate-700 hover:text-primary hover:underline">+254 720 561 168</a>
              <a href="mailto:info@numeroventuresltd.co.ke" className="block break-words text-slate-700 hover:text-primary hover:underline">info@numeroventuresltd.co.ke</a>
              <a href="mailto:admin@numeroventuresltd.co.ke" className="block break-words text-slate-700 hover:text-primary hover:underline">admin@numeroventuresltd.co.ke</a>
            </div>
            <address className="mt-4 text-sm text-slate-600 not-italic leading-relaxed">
              Ciata Mall, Block A, 3rd Floor<br />
              Along Kiambu Road<br />
              Nairobi / Kiambu, Kenya
            </address>
            <p className="mt-3 text-sm font-medium text-slate-700">Monday – Friday</p>
            <p className="text-sm text-slate-600">9:00 AM – 5:00 PM</p>
            <Link to="/contact" className="inline-block mt-3 text-sm font-medium text-primary hover:underline">Contact the team</Link>
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Follow Numero Ventures</p>
              <div className="flex justify-center gap-3 md:justify-start">
                <a href="https://www.tiktok.com/numeroventureltd" target="_blank" rel="noopener noreferrer" aria-label="Numero Ventures on TikTok" className="rounded-full border border-slate-200 p-2 text-slate-600 transition-colors hover:border-green-700 hover:text-green-700"><Music2 size={17} /></a>
                <a href="https://www.instagram.com/numeroventureltd" target="_blank" rel="noopener noreferrer" aria-label="Numero Ventures on Instagram" className="rounded-full border border-slate-200 p-2 text-slate-600 transition-colors hover:border-green-700 hover:text-green-700"><Instagram size={17} /></a>
                <a href="https://web.facebook.com/numeroventureltd?_rdc=1&_rdr#" target="_blank" rel="noopener noreferrer" aria-label="Numero Ventures on Facebook" className="rounded-full border border-slate-200 p-2 text-slate-600 transition-colors hover:border-green-700 hover:text-green-700"><Facebook size={17} /></a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-10 pt-6 border-t text-center text-xs text-slate-500">
          © {currentYear} Numero Ventures Ltd. All rights reserved.
          <span className="mx-2" aria-hidden="true">·</span>
          Powered by{" "}
          <a href="https://savannahelite.co.ke" target="_blank" rel="noopener noreferrer" className="font-semibold text-green-700 transition-colors hover:text-green-800 hover:underline">
            Savannah Elite Developers
          </a>
        </div>
      </div>
    </footer>
  );
};

export default FooterLight;
