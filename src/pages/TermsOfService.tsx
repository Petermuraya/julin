import { Link } from "react-router-dom";
import LegalPageLayout from "@/components/LegalPageLayout";

export default function TermsOfService() {
  return (
    <LegalPageLayout
      title="Terms of Service"
      description="Terms for using the Numero Ventures LTD website, property listings and enquiry features."
      path="/terms-of-service"
    >
      <section>
        <h2>1. Using this website</h2>
        <p>These terms apply when you use the Numero Ventures LTD website, including its public listings, enquiry forms, viewing requests and chat. By using the site, you agree to these terms. If you do not agree, please stop using the site.</p>
        <p>The site helps visitors discover property information and contact our team. It does not, by itself, complete a purchase, rental, agency appointment or other property transaction.</p>
      </section>

      <section>
        <h2>2. Property information</h2>
        <p>Listing descriptions, prices, sizes, images, location details, amenities and availability may be supplied by owners, agents or other sources. Information can change and may contain errors or omissions. A listing is provided for general information and is not a guarantee, offer or promise that a property remains available on stated terms.</p>
        <p>Before making a decision or payment, independently confirm the current price, availability, ownership, boundaries, measurements, approvals, taxes, charges and other material facts. Obtain appropriate legal, valuation, survey, financial and other professional advice. You can <Link to="/contact">contact our team</Link> to ask about a listing or request a viewing.</p>
      </section>

      <section>
        <h2>3. Enquiries and submissions</h2>
        <p>Submitting an enquiry or viewing request does not reserve a property, create an agency relationship, or form a sale, lease or other binding agreement. Any transaction or professional engagement is subject to separate terms agreed by the relevant parties.</p>
        <p>When you send an enquiry, property submission or chat message, provide information that is accurate and that you are permitted to share. Do not submit unlawful, misleading, confidential third-party or harmful material.</p>
      </section>

      <section>
        <h2>4. Acceptable use</h2>
        <p>Use the site lawfully and do not attempt to disrupt it, bypass its security, gain unauthorized access, upload malicious code, impersonate another person, or collect site information through automated means in a way that harms the service or others.</p>
      </section>

      <section>
        <h2>5. Content and intellectual property</h2>
        <p>The website’s branding, design, software and original content belong to Numero Ventures LTD or the relevant rights holders. Listing photos and descriptions may belong to the property owner, listing provider or photographer. You may view and use site content for personal property research, but may not copy, republish or commercially exploit it without permission from the rights holder.</p>
        <p>If you submit content, you confirm you have the right to share it with us for handling your enquiry or property submission. You allow us to use it for those purposes and to display listing material when you have asked us to publish it.</p>
      </section>

      <section>
        <h2>6. External services and availability</h2>
        <p>The site may link to social networks, maps and other third-party services. Those services are operated under their own terms and privacy policies. We do not control their content or availability.</p>
        <p>We work to keep the site available and information useful, but features may occasionally be unavailable, changed or withdrawn. We may update site content and these terms as the service develops.</p>
      </section>

      <section>
        <h2>7. Responsibility</h2>
        <p>To the extent permitted by law, Numero Ventures LTD is not responsible for losses arising from reliance on unverified listing information, a property transaction between other parties, third-party services, or temporary site interruptions. Nothing in these terms limits a right or liability that cannot lawfully be limited.</p>
      </section>

      <section>
        <h2>8. Governing law and contact</h2>
        <p>These terms are governed by the laws of Kenya, subject to any mandatory protections that apply to you. Questions about these terms can be sent to <a href="mailto:info@numeroventuresltd.co.ke">info@numeroventuresltd.co.ke</a> or <a href="mailto:admin@numeroventuresltd.co.ke">admin@numeroventuresltd.co.ke</a>.</p>
        <p>For information about personal data, read our <Link to="/privacy-policy">Privacy Policy</Link>.</p>
      </section>
    </LegalPageLayout>
  );
}
