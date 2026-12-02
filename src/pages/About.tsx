import { Seo } from "@/components/Seo";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import About from "@/components/AboutRedesign";

const AboutPage = () => {
  return (
    <>
      <Seo title="About Numero Ventures Ltd. | Property Services in Kenya" description="Learn about Numero Ventures Ltd., a Kenya property company supporting property sales and marketing, rentals, property management and buyer enquiries." path="/about" structuredData={[{"@context":"https://schema.org","@type":"AboutPage","name":"About Numero Ventures Ltd.","description":"A Kenya property company supporting sales and marketing, rentals, property management and buyer enquiries.","url":"https://numeroventureltd.co.ke/about","about":{"@type":"Organization","name":"Numero Ventures Ltd.","url":"https://numeroventureltd.co.ke/"}},{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":"https://numeroventureltd.co.ke/"},{"@type":"ListItem","position":2,"name":"About","item":"https://numeroventureltd.co.ke/about"}]}]} />

      <div className="flex flex-col min-h-screen font-body text-foreground bg-background">
        {/* Navbar */}
        <Navbar />

        {/* Main content */}
        <main className="flex-grow pt-[4.5rem]">
          <About />
        </main>

        {/* Footer */}
        <Footer />
      </div>
    </>
  );
};

export default AboutPage;
