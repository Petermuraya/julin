import { Link } from "react-router-dom";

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
                { name: "Properties", href: "/properties" },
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
            <Link to="/contact" className="inline-block mt-3 text-sm font-medium text-primary hover:underline">Contact the team</Link>
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-10 pt-6 border-t text-center text-xs text-slate-500">
          © {currentYear} Numero Ventures Ltd. All rights reserved.
        </div>
      </div>
    </footer>
  );
};

export default FooterLight;
