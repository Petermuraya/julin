import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Seo } from "@/components/Seo";

interface LegalPageLayoutProps {
  title: string;
  description: string;
  path: string;
  children: ReactNode;
}

export default function LegalPageLayout({ title, description, path, children }: LegalPageLayoutProps) {
  return (
    <>
      <Seo title={`${title} | Numero Ventures LTD`} description={description} path={path} />
      <div className="flex min-h-screen flex-col bg-[#f6f8fc] text-[#10234a]">
        <Navbar />
        <main className="flex-1 px-4 pb-12 pt-[6rem] sm:px-6 sm:pt-28">
          <div className="mx-auto max-w-4xl">
            <Link to="/" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-[#31547e] transition-colors hover:text-[#b5121b]">
              <ArrowLeft size={16} /> Back to home
            </Link>
            <header className="mb-7 rounded-2xl border border-[#e1e8f2] bg-white p-6 shadow-sm sm:p-9">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b5121b]">Numero Ventures LTD</p>
              <h1 className="mt-2 font-display text-3xl font-bold text-[#0a1a4f] sm:text-4xl">{title}</h1>
              <p className="mt-3 text-sm leading-6 text-[#52647f]">Last updated: 3 December 2026</p>
            </header>
            <article className="space-y-7 rounded-2xl border border-[#e1e8f2] bg-white p-6 shadow-sm sm:p-9 [&_a]:font-medium [&_a]:text-[#075fb3] [&_a]:underline-offset-2 hover:[&_a]:underline [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#0a1a4f] [&_li]:leading-7 [&_p]:leading-7 [&_p]:text-[#344666] [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
              {children}
            </article>
          </div>
        </main>
        <Footer />
      </div>
    </>
  );
}
