import {
  ArrowRight, BadgeCheck, Building2, ChartNoAxesCombined, Check, Eye,
  Gem, Handshake, Home, ShieldCheck, Target, Users, HeartHandshake,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { backend } from "@/lib/backend";
import { defaultTeamMembers, type TeamMember } from "@/types/team";
import SectionReveal from "@/components/ui/SectionReveal";
import ImageReveal from "@/components/ui/ImageReveal";

const images = {
  hero: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=2200&q=85",
  story: "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85",
  services: "https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=1400&q=85",
  governance: "https://images.unsplash.com/photo-1681505531034-8d67054e07f6?auto=format&fit=crop&w=1200&q=85",
  city: "https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?auto=format&fit=crop&w=2000&q=85",
};

const values = [
  { icon: Target, title: "Our Mission", text: "To make property discovery and enquiries clearer, more useful and more personal." },
  { icon: Eye, title: "Our Vision", text: "A trusted place to explore property opportunities and take informed next steps." },
  { icon: Gem, title: "Our Values", text: "Integrity, professionalism, client focus and care in every conversation." },
];

const benefits = [
  { icon: ShieldCheck, title: "Trusted & Reliable", text: "Clear listing information and responsive enquiry support." },
  { icon: Users, title: "Professional Team", text: "Dedicated support for buyers, owners and tenants." },
  { icon: BadgeCheck, title: "Clear Information", text: "Understand a listing and ask about its current details." },
  { icon: Home, title: "Property Choice", text: "Explore homes, land and commercial listings." },
  { icon: Handshake, title: "Client-Centred", text: "Your needs guide the questions and next steps." },
  { icon: ChartNoAxesCombined, title: "Helpful Next Steps", text: "Move from discovery to an enquiry or viewing request." },
];

const services = [
  "Property sales and marketing", "Property rentals", "Property management",
  "Investment advisory", "Tenant management", "Real estate consultancy",
];

const processStages = [
  "Listing Intake & Documentation Review",
  "Market Appraisal & Pricing Strategy",
  "Marketing & Lead Generation",
  "Lead Qualification",
  "Site Visits & Stakeholder Coordination",
  "Offer Management & Negotiation",
  "Legal & Registry Coordination",
  "Handover & After-Sale Support",
];
const dueDiligenceChecks = [
  "Ownership Verification",
  "Documentation Consistency Checks",
  "Financial & Levy Status Review",
  "Encumbrance Identification",
  "Survey Confirmation",
  "Structured Transaction Documentation",
];

const PillLink = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <Button asChild className="group h-10 rounded-full bg-[#c9142a] px-5 text-xs font-semibold text-white shadow-sm hover:bg-[#a90f24]">
    <Link to={to}>{children}<ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-1" /></Link>
  </Button>
);

const AboutRedesign = () => {
  const [team, setTeam] = useState<TeamMember[]>(defaultTeamMembers);

  useEffect(() => {
    let active = true;
    const loadTeam = async () => {
      try {
        const { data } = await backend.from("site_settings").select("*").eq("id", "team_members").maybeSingle();
        if (active && data && Array.isArray(data.members)) {
          setTeam(data.members.map((member: TeamMember, index: number) => ({ ...member, id: member.id || `member-${index + 1}`, visible: member.visible !== false })));
        }
      } catch (error) {
        console.warn("Could not load the published team. Showing the saved page defaults.", error);
      }
    };
    void loadTeam();
    return () => { active = false; };
  }, []);

  return (
  <div className="overflow-hidden bg-white text-[#10234e]">
    <SectionReveal className="relative isolate min-h-[300px] overflow-hidden bg-[#f5f6f9] md:min-h-[330px]">
      <img src={images.hero} alt="Modern home with a landscaped garden" className="absolute inset-0 -z-20 h-full w-full object-cover object-center" fetchPriority="high" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-white via-white/95 to-white/5 md:via-white/90" />
      <div className="mx-auto flex min-h-[300px] max-w-7xl items-center px-5 pb-8 pt-8 sm:px-8 md:min-h-[330px] md:px-12 lg:px-16">
        <div className="max-w-xl">
          <nav aria-label="Breadcrumb" className="mb-7 flex items-center gap-2 text-xs font-medium text-[#18305b]">
            <Link to="/" className="hover:text-[#c9142a]">Home</Link><span aria-hidden="true">›</span><span className="text-[#c9142a]">About Us</span>
          </nav>
          <h1 className="font-display text-4xl font-bold leading-[1.03] tracking-tight md:text-5xl">
            About Numero<br /><span className="text-[#c9142a]">Ventures Ltd.</span>
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#182949] sm:text-base">
            A property sales and marketing company in Kenya, connecting homeowners, investors and tenants with clear information and attentive support.
          </p>
        </div>
      </div>
    </SectionReveal>

    <SectionReveal id="our-story" className="mx-auto grid max-w-7xl items-center gap-7 px-5 py-8 sm:px-8 md:grid-cols-2 md:gap-10 md:px-12 md:py-10 lg:px-16">
      <ImageReveal className="rounded-xl shadow-md">
        <img src={images.story} alt="Bright contemporary residential property" className="aspect-[1.65/1] w-full object-cover" loading="lazy" />
      </ImageReveal>
      <div className="md:pl-1">
        <h2 className="font-display text-2xl font-bold leading-[1.08] sm:text-3xl">Building Better Living<br className="hidden sm:block" /> Across Kenya</h2>
        <p className="mt-3 text-sm leading-relaxed text-[#263653]">Numero Ventures Ltd. was founded with a clear vision: to make property opportunities easier to explore through professional, customer-focused service.</p>
        <p className="mt-2 text-sm leading-relaxed text-[#263653]">What began as a commitment to quality property support continues through listing discovery, buyer enquiries and viewing requests, helping people make informed property decisions.</p>
        <div className="mt-4"><PillLink to="/contact">Our Journey</PillLink></div>
      </div>
    </SectionReveal>

    <SectionReveal id="mission" className="mx-auto grid max-w-7xl gap-6 rounded-2xl bg-[#f5f5fa] px-6 py-6 sm:px-8 md:grid-cols-4 md:gap-4 md:px-10 md:py-7">
      <div className="flex flex-col justify-center border-b border-[#d2d7e3] pb-5 md:border-b-0 md:border-r md:pb-0 md:pr-5">
        <h2 className="font-display text-2xl font-bold leading-tight">Our Mission, Vision<br className="hidden md:block" /> and Values</h2>
        <p className="mt-2 max-w-xs text-xs leading-relaxed text-[#344666]">Guided by a strong purpose and core values, we strive for excellence in everything we do.</p>
      </div>
      {values.map(({ icon: Icon, title, text }) => (
        <article key={title} className="flex flex-col items-center justify-center px-2 text-center md:border-r md:border-[#d2d7e3] last:md:border-r-0">
          <span className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-[#f8dce1] text-[#d31d34]"><Icon size={24} strokeWidth={2.3} /></span>
          <h3 className="font-display text-base font-bold">{title}</h3>
          <p className="mt-1 max-w-[230px] text-xs leading-relaxed text-[#344666]">{text}</p>
        </article>
      ))}
    </SectionReveal>

    <SectionReveal className="mx-auto grid max-w-7xl items-center gap-7 px-5 py-8 sm:px-8 md:grid-cols-[0.9fr_1.6fr] md:gap-10 md:px-12 md:py-10 lg:px-16">
      <div>
        <h2 className="font-display text-2xl font-bold leading-[1.05] sm:text-3xl">Your Trusted<br />Property Partner</h2>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#263653]">We go beyond property listings. We build lasting relationships through attentive service, clear information and practical next steps.</p>
        <div className="mt-4"><PillLink to="/contact">Get In Touch</PillLink></div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {benefits.map(({ icon: Icon, title, text }) => (
          <article key={title} className="flex min-h-[76px] items-center gap-3 rounded-xl border border-[#e4e7ef] bg-white p-3 shadow-[0_3px_12px_rgba(18,37,76,0.04)] transition hover:-translate-y-0.5 hover:shadow-md">
            <span className="shrink-0 text-[#142a56]"><Icon size={28} fill={title === "Trusted & Reliable" ? "#142a56" : "none"} strokeWidth={2.2} /></span>
            <div><h3 className="text-xs font-bold leading-tight">{title}</h3><p className="mt-1 text-[10px] leading-snug text-[#56627a]">{text}</p></div>
          </article>
        ))}
      </div>
    </SectionReveal>

    <SectionReveal className="relative overflow-hidden bg-[#f6f6fa]">
      <div className="mx-auto grid max-w-7xl items-center gap-0 px-0 md:grid-cols-2">
        <div className="relative min-h-[250px] overflow-hidden md:min-h-[300px]">
          <img src={images.services} alt="Property model and paperwork for a home purchase" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#f6f6fa]/40" />
          <span className="absolute bottom-5 left-5 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#142a56] shadow-lg"><Building2 size={20} /></span>
        </div>
        <div className="px-5 py-7 sm:px-8 md:px-10 md:py-8 lg:pr-16">
          <h2 className="font-display text-2xl font-bold leading-[1.05] sm:text-3xl">Comprehensive Real Estate<br className="hidden lg:block" /> Solutions</h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#263653]">From buying and renting to property management, we offer support tailored to your needs.</p>
          <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {services.map((service) => <li key={service} className="flex items-center gap-2 text-xs text-[#243653]"><span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#d51d32] text-white"><Check size={11} strokeWidth={3} /></span>{service}</li>)}
          </ul>
          <div className="mt-5"><PillLink to="/our-services">Explore Our Services</PillLink></div>
        </div>
      </div>
    </SectionReveal>

    <SectionReveal id="structured-process" className="mx-auto grid max-w-7xl items-center gap-7 px-5 py-10 sm:px-8 md:grid-cols-[0.8fr_1.2fr] md:gap-10 md:px-12 md:py-14 lg:px-16">
      <div className="relative min-h-[280px] overflow-hidden rounded-2xl shadow-lg md:min-h-[430px]">
        <img src={images.services} alt="Property model and transaction documents on a desk" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#10234e]/85 via-transparent to-transparent" />
        <p className="absolute bottom-5 left-5 right-5 text-lg font-semibold text-white sm:text-xl">A clear process at every stage of the transaction</p>
      </div>
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#c9142a]">How We Work</p>
        <h2 className="font-display text-3xl font-bold leading-tight sm:text-4xl">Our Structured Process</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#344666]">We operate through an 8-stage transaction framework designed to reduce risk and increase predictability.</p>
        <ol className="mt-6 grid gap-2 sm:grid-cols-2">
          {processStages.map((stage, index) => (
            <li key={stage} className="flex min-h-[58px] items-center gap-3 rounded-xl border border-[#e4e7ef] bg-white px-3 py-2 shadow-[0_3px_12px_rgba(18,37,76,0.04)]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f8dce1] text-sm font-bold text-[#c9142a]">{index + 1}</span>
              <span className="text-xs font-semibold leading-snug text-[#21375e]">{stage}</span>
            </li>
          ))}
        </ol>
        <p className="mt-5 border-l-2 border-[#c9142a] pl-4 text-sm leading-relaxed text-[#344666]">Each stage builds confidence, protects stakeholders, and maintains professional standards.</p>
      </div>
    </SectionReveal>

    <SectionReveal id="governance-compliance" className="bg-[#f5f5fa]">
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 sm:px-8 md:grid-cols-2 md:px-12 md:py-14 lg:px-16">
        <div className="order-2 md:order-1">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#c9142a]">Our Standards</p>
          <h2 className="font-display text-3xl font-bold leading-tight sm:text-4xl">Governance &amp; Compliance</h2>
          <p className="mt-4 text-sm leading-relaxed text-[#263653]">Numero Ventures maintains a zero-tolerance approach to misrepresentation, forged documentation, and unethical conduct.</p>
          <h3 className="mt-6 text-base font-bold text-[#142a56]">Our due diligence coordination may include:</h3>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {dueDiligenceChecks.map((check) => <li key={check} className="flex items-start gap-2 rounded-lg bg-white p-3 text-xs font-medium leading-relaxed text-[#263653]"><span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#d51d32] text-white"><Check size={11} strokeWidth={3} /></span>{check}</li>)}
          </ul>
          <p className="mt-5 text-sm leading-relaxed text-[#344666]">We work closely with qualified professionals and relevant authorities to ensure legal and ethical compliance in every transaction.</p>
        </div>
        <div className="relative order-1 min-h-[260px] overflow-hidden rounded-2xl shadow-lg md:order-2 md:min-h-[390px]">
          <img src={images.governance} alt="Professionals reviewing and agreeing on transaction documents" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#10234e]/45 to-transparent" />
        </div>
      </div>
    </SectionReveal>

    <SectionReveal className="mx-auto grid max-w-7xl items-center gap-4 rounded-2xl bg-[#f5f5fa] px-5 py-5 sm:grid-cols-2 sm:px-8 md:grid-cols-5 md:gap-0 md:px-8 md:py-5">
      <div className="md:pr-4"><h2 className="font-display text-2xl font-bold">Our Achievements</h2><p className="mt-1 text-xs text-[#344666]">A commitment to useful property support.</p></div>
      {[
        { icon: Home, value: "5", label: "Property Types" },
        { icon: Users, value: "Kenya", label: "Local Market Focus" },
        { icon: Handshake, value: "Direct", label: "Buyer Enquiries" },
        { icon: HeartHandshake, value: "Personal", label: "Client Support" },
      ].map(({ icon: Icon, value, label }) => (
        <div key={label} className="flex flex-col items-center justify-center border-t border-[#d2d7e3] pt-3 text-center md:min-h-[72px] md:border-l md:border-t-0 md:pt-0">
          <Icon size={20} className="mb-1 text-[#142a56]" fill={label === "Property Types" ? "#142a56" : "none"} />
          <strong className="font-display text-xl font-bold leading-tight">{value}</strong><span className="mt-0.5 text-[10px] text-[#344666]">{label}</span>
        </div>
      ))}
    </SectionReveal>

    <SectionReveal id="team" className="mx-auto grid max-w-7xl items-center gap-6 px-5 py-8 sm:px-8 md:grid-cols-[0.8fr_2fr] md:gap-8 md:px-12 md:py-10 lg:px-16">
      <div>
        <h2 className="font-display text-2xl font-bold leading-tight sm:text-3xl">Meet Our Team</h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#263653]">A dedicated team working to make your property experience clear and straightforward.</p>
        <div className="mt-4"><PillLink to="/contact">Know Our Team</PillLink></div>
      </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {team.filter((member) => member.visible !== false).map((member) => (
          <figure key={member.id} className="overflow-hidden rounded-lg bg-[#f2f3f7] shadow-sm">
            <img src={member.image || "/numero-ventures-logo.webp"} alt={`${member.name}, ${member.role}`} className="aspect-[0.82/1] w-full object-cover object-top transition duration-500 hover:scale-105" loading="lazy" />
            <figcaption className="px-2 py-3 text-center">
              <span className="block text-xs font-bold text-[#142a56]">{member.name}</span>
              <span className="mt-1 block text-[10px] font-medium text-[#56627a]">{member.role}</span>
              {member.bio && <span className="mt-2 block text-[10px] leading-relaxed text-[#56627a]">{member.bio}</span>}
            </figcaption>
          </figure>
        ))}
      </div>
    </SectionReveal>

    <SectionReveal className="relative isolate overflow-hidden bg-[#10234e] text-white">
      <img src={images.city} alt="Nairobi skyline at dusk" className="absolute inset-0 -z-20 h-full w-full object-cover" loading="lazy" />
      <div className="absolute inset-0 -z-10 bg-[#10234e]/90" />
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between md:px-12 md:py-10 lg:px-16">
        <div><h2 className="font-display text-2xl font-bold leading-tight text-white sm:text-3xl">Partner With Numero Ventures Ltd.</h2><p className="mt-2 text-sm text-white/90">Discover the difference of working with a trusted property company in Kenya.</p></div>
        <Button asChild className="group h-12 shrink-0 rounded-full bg-[#d51d32] px-7 font-semibold text-white hover:bg-[#b81429]"><Link to="/contact">Contact Us<ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" /></Link></Button>
      </div>
    </SectionReveal>
  </div>
  );
};

export default AboutRedesign;
