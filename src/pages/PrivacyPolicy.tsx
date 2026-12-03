import { Link } from "react-router-dom";
import LegalPageLayout from "@/components/LegalPageLayout";

export default function PrivacyPolicy() {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      description="How Numero Ventures LTD collects, uses, stores and protects personal information on its property website."
      path="/privacy-policy"
    >
      <section>
        <h2>1. Who we are</h2>
        <p>Numero Ventures LTD operates this website and handles information submitted through its property listings, enquiry forms, viewing requests and chat. For privacy questions or requests, contact <a href="mailto:info@numeroventuresltd.co.ke">info@numeroventuresltd.co.ke</a> or <a href="mailto:admin@numeroventuresltd.co.ke">admin@numeroventuresltd.co.ke</a>.</p>
        <p>Our office is at Ciata Mall, Block A, 3rd Floor, along Kiambu Road, Nairobi / Kiambu, Kenya.</p>
      </section>

      <section>
        <h2>2. Information we handle</h2>
        <ul>
          <li><strong>Enquiries and contact forms:</strong> name, phone number, email address, message, and the property or enquiry type you ask about.</li>
          <li><strong>Viewing requests and property submissions:</strong> contact details, preferred viewing information, property details, and any images or documents you choose to submit.</li>
          <li><strong>Website chat:</strong> messages and any name, phone number, or property preferences you choose to share.</li>
          <li><strong>Staff accounts:</strong> work email, name, phone number, role and account security records. Staff passwords are stored as protected hashes.</li>
          <li><strong>Basic site activity:</strong> page path, page title, referrer and session-related information used for site analytics, service operation and security.</li>
        </ul>
        <p>The footer’s “Subscribe” form opens an email draft addressed to us. The address entered there is sent to us only if you choose to send that email.</p>
      </section>

      <section>
        <h2>3. How we use information</h2>
        <p>We use information to reply to property enquiries, coordinate viewings, review property submissions, maintain staff accounts, operate and secure the website, understand general page usage, and meet legal obligations. We use it for these purposes and related service needs.</p>
      </section>

      <section>
        <h2>4. Cookies and browser storage</h2>
        <p>Staff sign-in uses an essential, secure session cookie. The public chat may use browser session or local storage to keep its conversation identifier and interface state. The website also uses a service worker to cache static site files for performance and offline behavior. We do not use these features to sell your personal information.</p>
      </section>

      <section>
        <h2>5. Sharing and service providers</h2>
        <p>We may make relevant information available to authorized Numero Ventures staff so they can respond to you. Cloudflare provides hosting, database and security infrastructure for the live website. The site also loads certain third-party resources, including Google Fonts, and links to external social platforms. Those providers may receive technical connection information when your browser requests their services; their own privacy terms apply to their services.</p>
        <p>We do not sell personal information. We may disclose information when required by law or when necessary to protect the site, our users or our legal rights.</p>
      </section>

      <section>
        <h2>6. Storage, security and retention</h2>
        <p>Enquiries and related records are kept in the systems used to operate the service and are accessible to authorized staff. We apply administrative and technical safeguards appropriate to the information we handle. No internet service can be guaranteed completely secure.</p>
        <p>We retain information for as long as it is reasonably needed to handle the enquiry, maintain business records, protect the service, resolve disputes or meet legal requirements. Retention depends on the type and purpose of the record.</p>
      </section>

      <section>
        <h2>7. Your choices and data rights</h2>
        <p>Subject to applicable law, you may ask us for access to your personal information, correction of inaccurate information, or to object to or request deletion of information. Contact us using the addresses above and tell us what information your request concerns. We may need to verify your identity before acting.</p>
        <p>Our handling of personal data is subject to Kenya’s <a href="https://kenyalaw.org/akn/ke/act/2019/24/eng%402022-12-31" target="_blank" rel="noopener noreferrer">Data Protection Act, 2019</a>. You can also find information from the <a href="https://www.odpc.go.ke/data-protection-laws-kenya/" target="_blank" rel="noopener noreferrer">Office of the Data Protection Commissioner</a>.</p>
      </section>

      <section>
        <h2>8. Children and policy updates</h2>
        <p>This property service is intended for people making property enquiries and is not directed to children. If you believe a child has sent us personal information, contact us so we can review it.</p>
        <p>We may update this policy when our service or information practices change. The date at the top of this page shows when it was last updated.</p>
        <p>For the rules governing use of this website, see our <Link to="/terms-of-service">Terms of Service</Link>.</p>
      </section>
    </LegalPageLayout>
  );
}
