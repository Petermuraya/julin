import { Seo } from "@/components/Seo";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Contact from "@/components/Contact";

const ContactPage = () => {
  return (
    <>
      <Seo title="Contact Numero Ventures Ltd. | Kenya Property Enquiries" description="Contact Numero Ventures Ltd. about property for sale or rent, property management, seller marketing and buyer enquiries in Kenya." path="/contact" structuredData={[{"@context":"https://schema.org","@type":"ContactPage","name":"Contact Numero Ventures Ltd.","description":"Contact Numero Ventures Ltd. about property for sale or rent, property management and buyer enquiries in Kenya.","url":"https://numeroventureltd.co.ke/contact","mainEntity":{"@type":"Organization","name":"Numero Ventures Ltd.","url":"https://numeroventureltd.co.ke/"}},{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":"https://numeroventureltd.co.ke/"},{"@type":"ListItem","position":2,"name":"Contact","item":"https://numeroventureltd.co.ke/contact"}]}]} />

      <div className="min-h-screen">
        <Navbar />
        <main>
          <Contact />
        </main>
        <Footer />
      </div>
    </>
  );
};

export default ContactPage;
