import { Seo } from "@/components/Seo";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Properties from "@/components/property/Properties";
import About from "@/components/About";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import Reveal from "@/components/ui/Reveal";

const Index = () => {
  return (
    <>
      <Seo title="Numero Ventures LTD | Property Sales and Marketing in Kenya" description="Explore property listings and discuss property sales, marketing and acquisition support in Kenya with Numero Ventures LTD." path="/" structuredData={[{"@context":"https://schema.org","@type":"Organization","name":"Numero Ventures LTD","url":"https://numeroventureltd.co.ke/","logo":"https://numeroventureltd.co.ke/numero-ventures-logo.webp","description":"Property sales, marketing and acquisition support in Kenya."},{"@context":"https://schema.org","@type":"WebSite","name":"Numero Ventures LTD","url":"https://numeroventureltd.co.ke/"}]} />
      <div className="min-h-screen">
        <Navbar />
        <main>
          <Hero />

          <section className="container mx-auto px-4">
            <Reveal>
              <Properties />
            </Reveal>
          </section>
        </main>
        <Footer />
      </div>
    </>
  );
};

export default Index;
