import { Seo } from "@/components/Seo";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import About from "@/components/About";

const AboutPage = () => {
  return (
    <>
      <Seo title="About Numero Ventures Ltd. | Kenya Property Sales and Marketing" description="Learn about Numero Ventures Ltd. and its focus on property sales, marketing, listing promotion and buyer enquiries in Kenya." path="/about" />

      <div className="flex flex-col min-h-screen font-sans text-gray-900 bg-gray-50">
        {/* Navbar */}
        <Navbar />

        {/* Main content */}
        <main className="flex-grow pt-28 px-4 sm:px-6 lg:px-20">
          <About />
        </main>

        {/* Footer */}
        <Footer />
      </div>
    </>
  );
};

export default AboutPage;
