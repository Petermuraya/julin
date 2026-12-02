import { Seo } from "@/components/Seo";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Contact from "@/components/Contact";

const ContactPage = () => {
  return (
    <>
      <Seo title="Contact Numero Ventures Ltd. | Kenya Property Enquiries" description="Contact Numero Ventures Ltd. about property listings, seller marketing enquiries, buyer requests and acquisition support in Kenya." path="/contact" />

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
