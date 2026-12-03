import { useState, FormEvent } from "react";
import { Mail, MapPin, Clock, Phone, CheckCircle, AlertCircle, Loader, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import useInView from "@/hooks/use-in-view";

interface ContactInfo {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string;
  href?: string;
  links?: { value: string; href: string }[];
  description?: string;
}

interface FormData {
  name: string;
  phone: string;
  email: string;
  message: string;
  subject?: string;
  inquiryType?: string;
}

interface FormErrors {
  name?: string;
  phone?: string;
  email?: string;
  message?: string;
}

const Contact = () => {
  const header = useInView<HTMLDivElement>();
  const left = useInView<HTMLDivElement>();
  const formRef = useInView<HTMLDivElement>();
  const contactInfo: ContactInfo[] = [
    {
      icon: Phone,
      label: "Call Numero Ventures",
      links: [
        { value: "+254 704 721 522", href: "tel:+254704721522" },
        { value: "+254 720 561 168", href: "tel:+254720561168" },
      ],
      description: "Call either number to reach our team.",
    },
    {
      icon: Mail,
      label: "Email Us",
      links: [
        { value: "info@numeroventuresltd.co.ke", href: "mailto:info@numeroventuresltd.co.ke" },
        { value: "admin@numeroventuresltd.co.ke", href: "mailto:admin@numeroventuresltd.co.ke" },
      ],
      description: "Choose the address that best fits your enquiry.",
    },
  ];

  return (
    <section
      id="contact"
      className="py-12 md:py-20 lg:py-24 bg-gradient-to-b from-slate-50 via-white to-slate-50 scroll-mt-16"
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div
          ref={header.ref as React.RefObject<HTMLDivElement>}
          className={`text-center max-w-3xl mx-auto mb-12 md:mb-20 transition-all duration-700 ${header.inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}
        >
          <span className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-full text-primary font-semibold text-sm uppercase tracking-wider mb-6">
            Get in Touch
          </span>

          <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold mb-4 text-foreground">
            Contact Us Today
          </h2>

          <p className="text-muted-foreground text-base md:text-lg leading-relaxed">
            Have questions about properties or need support? Send the team an enquiry.
            We're here to help with any inquiry.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8 lg:gap-10">
          {/* Contact Info Cards */}
          <div
            ref={left.ref as React.RefObject<HTMLDivElement>}
            className={`lg:col-span-1 space-y-6 transition-all duration-700 ${left.inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}
          >
            {contactInfo.map((item, index) => (
              <div
                key={index}
                style={{ transitionDelay: `${index * 80}ms` }}
                className={cn(
                  "flex items-start gap-4 p-5 sm:p-6 bg-white rounded-2xl border border-slate-200",
                  "hover:border-primary/30 hover:shadow-lg transition-all duration-300",
                  left.inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                )}
              >
                <div className="w-12 h-12 bg-gradient-to-br from-primary to-primary/80 rounded-xl flex items-center justify-center flex-shrink-0">
                  <item.icon className="h-6 w-6 text-white" />
                </div>

                <div className="flex-1">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{item.label}</p>
                  {item.links ? (
                    <div className="mt-1 space-y-1">
                      {item.links.map((link) => <a key={link.href} href={link.href} className="block break-words font-semibold text-slate-900 text-sm md:text-base hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{link.value}</a>)}
                    </div>
                  ) : (
                    <a href={item.href} className="mt-1 block font-semibold text-slate-900 text-sm md:text-base hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{item.value}</a>
                  )}
                  {item.description && (
                    <p className="text-xs text-slate-600 mt-1">{item.description}</p>
                  )}
                </div>
              </div>
            ))}

            <div className="flex items-start gap-4 p-5 sm:p-6 bg-white rounded-2xl border border-slate-200">
              <div className="w-12 h-12 bg-gradient-to-br from-primary to-primary/80 rounded-xl flex items-center justify-center flex-shrink-0">
                <MapPin className="h-6 w-6 text-white" />
              </div>
              <div className="flex-1">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Visit Us</p>
                <address className="not-italic font-semibold text-slate-900 text-sm md:text-base mt-1 leading-relaxed">
                  Ciata Mall, Block A, 3rd Floor<br />
                  Along Kiambu Road<br />
                  Nairobi / Kiambu, Kenya
                </address>
              </div>
            </div>

            <div className="flex items-start gap-4 p-5 sm:p-6 bg-white rounded-2xl border border-slate-200">
              <div className="w-12 h-12 bg-gradient-to-br from-primary to-primary/80 rounded-xl flex items-center justify-center flex-shrink-0">
                <Clock className="h-6 w-6 text-white" />
              </div>
              <div className="flex-1">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Operating Hours</p>
                <p className="font-semibold text-slate-900 text-sm md:text-base mt-1">Monday – Friday</p>
                <p className="text-xs text-slate-600 mt-1">9:00 AM – 5:00 PM</p>
              </div>
            </div>

            {/* Why Choose Us */}
            <div className="p-5 sm:p-6 bg-gradient-to-br from-primary/5 to-accent/5 rounded-2xl border border-primary/10 mt-8">
              <h3 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-primary" />
                Why Choose Us
              </h3>
              <ul className="space-y-3">
                <li className="flex items-start gap-2 text-sm text-slate-600">
                  <span className="w-1.5 h-1.5 bg-primary rounded-full mt-2 flex-shrink-0"></span>
                  <span>Property enquiry support</span>
                </li>
                <li className="flex items-start gap-2 text-sm text-slate-600">
                  <span className="w-1.5 h-1.5 bg-primary rounded-full mt-2 flex-shrink-0"></span>
                  <span>Property Valuation</span>
                </li>
                <li className="flex items-start gap-2 text-sm text-slate-600">
                  <span className="w-1.5 h-1.5 bg-primary rounded-full mt-2 flex-shrink-0"></span>
                  <span>Property listing information</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Contact Form */}
            <div id="contact-form" className="lg:col-span-2">
            <div
              ref={formRef.ref as React.RefObject<HTMLDivElement>}
              className={`bg-white rounded-3xl p-8 md:p-10 shadow-xl border border-slate-100 transition-all duration-700 ${formRef.inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}
            >
              <h3 className="font-display text-2xl md:text-3xl font-bold text-slate-900 mb-2">Send Us a Message</h3>
              <p className="text-slate-600 mb-8 text-sm md:text-base">
                Fill in your details below. Your enquiry will be saved for the team to follow up.
              </p>
              <ContactForm />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Contact;

const ContactForm = () => {
  const { toast } = useToast();
  const [formData, setFormData] = useState<FormData>({
    name: "",
    phone: "",
    email: "",
    message: "",
    inquiryType: "general",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);


  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = "Name is required";
    } else if (formData.name.trim().length < 2) {
      newErrors.name = "Name must be at least 2 characters";
    }

    if (!formData.phone.trim()) {
      newErrors.phone = "Phone number is required";
    } else if (!/^(\+254|0)[0-9]{9}$/.test(formData.phone.replace(/\s+/g, ""))) {
      newErrors.phone = "Invalid Kenyan phone number";
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Invalid email address";
    }

    if (!formData.message.trim()) {
      newErrors.message = "Message is required";
    } else if (formData.message.trim().length < 10) {
      newErrors.message = "Message must be at least 10 characters";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (field: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error for this field when user starts typing
    if (errors[field as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      toast({
        title: "Validation Error",
        description: "Please check all fields and try again.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/contact-submission", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name.trim(),
          phone: formData.phone.trim(),
          email: formData.email.trim(),
          message: formData.message.trim(),
          subject: formData.subject || "General Inquiry",
          inquiryType: formData.inquiryType || "general",
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error?.message || "Failed to submit your message. Please try again.");

      toast({
        title: "Message received",
        description: result.message || (result.emailSent
          ? "Your enquiry has been saved and emailed to our team."
          : "Your enquiry was saved, but the team notification could not be sent."),
        variant: "default",
      });

      setIsSuccess(true);

      setFormData({ name: "", phone: "", email: "", message: "", inquiryType: "general" });
      window.setTimeout(() => setIsSuccess(false), 3000);
    } catch (error) {
      console.error("Form submission error:", error);
      toast({
        title: "Error",
        description: "Failed to save your message. Please try again.",
        variant: "destructive",
      });
      setIsSuccess(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 md:space-y-6">
      {/* Name and Inquiry Type */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="text-sm font-semibold text-slate-700">
            Full Name <span className="text-red-500">*</span>
          </Label>
          <Input
            value={formData.name}
            onChange={(e) => handleChange("name", e.target.value)}
            placeholder="John Doe"
            className={cn(
              "h-11 rounded-xl border-slate-200 focus:border-primary focus:ring-primary",
              errors.name && "border-red-500 focus:border-red-500"
            )}
            disabled={isSubmitting}
          />
          {errors.name && (
            <p className="text-xs text-red-500 flex items-center gap-1 mt-1">
              <AlertCircle className="h-3 w-3" /> {errors.name}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label className="text-sm font-semibold text-slate-700">
            Inquiry Type
          </Label>
          <select
            value={formData.inquiryType}
            onChange={(e) => handleChange("inquiryType", e.target.value)}
            className={cn(
              "h-11 px-4 rounded-xl border border-slate-200 bg-white text-slate-900",
              "focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all",
              "text-sm font-medium disabled:bg-slate-50 disabled:text-slate-500"
            )}
            disabled={isSubmitting}
          >
            <option value="general">General Inquiry</option>
            <option value="property_inquiry">Property Inquiry</option>
            <option value="support">Support</option>
            <option value="partnership">Partnership</option>
          </select>
        </div>
      </div>

      {/* Phone and Email */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="text-sm font-semibold text-slate-700">
            Phone Number <span className="text-red-500">*</span>
          </Label>
          <Input
            value={formData.phone}
            onChange={(e) => handleChange("phone", e.target.value)}
            placeholder="+254 712 345 678"
            className={cn(
              "h-11 rounded-xl border-slate-200 focus:border-primary focus:ring-primary",
              errors.phone && "border-red-500 focus:border-red-500"
            )}
            disabled={isSubmitting}
          />
          {errors.phone && (
            <p className="text-xs text-red-500 flex items-center gap-1 mt-1">
              <AlertCircle className="h-3 w-3" /> {errors.phone}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label className="text-sm font-semibold text-slate-700">
            Email Address <span className="text-red-500">*</span>
          </Label>
          <Input
            type="email"
            value={formData.email}
            onChange={(e) => handleChange("email", e.target.value)}
            placeholder="you@example.com"
            className={cn(
              "h-11 rounded-xl border-slate-200 focus:border-primary focus:ring-primary",
              errors.email && "border-red-500 focus:border-red-500"
            )}
            disabled={isSubmitting}
          />
          {errors.email && (
            <p className="text-xs text-red-500 flex items-center gap-1 mt-1">
              <AlertCircle className="h-3 w-3" /> {errors.email}
            </p>
          )}
        </div>
      </div>

      {/* Message */}
      <div className="space-y-2">
        <Label className="text-sm font-semibold text-slate-700">
          Message <span className="text-red-500">*</span>
          <span className="text-xs text-slate-500 font-normal ml-2">
            ({formData.message.length}/500)
          </span>
        </Label>
        <Textarea
          value={formData.message}
          onChange={(e) => {
            if (e.target.value.length <= 500) {
              handleChange("message", e.target.value);
            }
          }}
          placeholder="Tell us what you need assistance with..."
          className={cn(
            "rounded-xl border-slate-200 focus:border-primary focus:ring-primary min-h-28 resize-none",
            errors.message && "border-red-500 focus:border-red-500"
          )}
          maxLength={500}
          disabled={isSubmitting}
        />
        {errors.message && (
          <p className="text-xs text-red-500 flex items-center gap-1 mt-1">
            <AlertCircle className="h-3 w-3" /> {errors.message}
          </p>
        )}
        <p className="text-xs text-slate-500">
          Keep your message brief. You'll continue on WhatsApp after submission.
        </p>
      </div>

      {/* Submit Button */}
      <Button
        type="submit"
        disabled={isSubmitting || isSuccess}
        className={cn(
          "w-full h-12 text-base font-semibold rounded-xl transition-all duration-300",
          "flex items-center justify-center gap-2",
          isSuccess && "bg-green-600 hover:bg-green-600"
        )}
      >
        {isSubmitting ? (
          <>
            <Loader className="h-5 w-5 animate-spin" />
            <span>Saving and redirecting...</span>
          </>
        ) : isSuccess ? (
          <>
            <CheckCircle className="h-5 w-5" />
            <span>Redirecting to WhatsApp...</span>
          </>
        ) : (
          <>
            <MessageCircle className="h-5 w-5" />
            <span>Send enquiry</span>
          </>
        )}
      </Button>

      <p className="text-xs text-slate-600 text-center">
        Your message will be saved in our system and you'll continue the conversation on WhatsApp.
      </p>
    </form>
  );
};
