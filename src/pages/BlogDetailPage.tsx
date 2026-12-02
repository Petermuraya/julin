import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, BookOpen, Calendar, User, Eye, Share2 } from "lucide-react";

import { backend } from "@/lib/backend";
import { Seo } from "@/components/Seo";
import Reveal from "@/components/ui/Reveal";
import ImageReveal from "@/components/ui/ImageReveal";

type BlogRecord = { id: string; slug: string; title: string; excerpt?: string | null; content: string; featured_image?: string | null; author_name?: string | null; published: boolean; published_at?: string | null; updated_at?: string | null; tags?: string[] | null; view_count?: number; seo_title?: string | null; seo_description?: string | null; noindex?: boolean; canonical_url?: string | null; social_title?: string | null; social_description?: string | null; social_image?: string | null };

const BlogDetailPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const [blog, setBlog] = useState<BlogRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [sanitizedHtml, setSanitizedHtml] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    if (!slug) { setBlog(null); setLoading(false); return () => { mounted = false; }; }
    backend.from("blogs").select("*").eq("slug", slug).eq("published", true).single()
      .then(({ data }) => { if (mounted) setBlog(data as BlogRecord | null); })
      .catch(() => { if (mounted) setBlog(null); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [slug]);

  useEffect(() => {
    // Sanitize HTML on the client using DOMPurify to prevent XSS when content
    // becomes dynamic from the database. We import dynamically so SSR won't fail.
    let mounted = true;
    if (!blog) return;
    if (typeof window === 'undefined') {
      setSanitizedHtml(blog.content);
      return;
    }
    import('dompurify')
      .then((mod) => {
        if (!mounted) return;
        type DOMPurifyModule = { default?: { sanitize: (s: string) => string }; sanitize?: (s: string) => string };
        const m = mod as DOMPurifyModule;
        const DOMPurify = m.default ?? m;
        setSanitizedHtml(DOMPurify.sanitize(blog.content));
      })
      .catch(() => {
        // If DOMPurify isn't available, fall back to raw content (not ideal).
        setSanitizedHtml(blog.content.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"));
      });
    return () => { mounted = false; };
  }, [blog]);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const shareBlog = async () => {
    if (navigator.share && blog) {
      try {
        await navigator.share({
          title: blog.title,
          text: blog.excerpt,
          url: window.location.href,
        });
      } catch (err) {
        console.log("Error sharing:", err);
      }
    } else {
      navigator.clipboard.writeText(window.location.href);
    }
  };

  if (loading) return <main className="min-h-screen p-12 text-center" aria-live="polite">Loading article…</main>;

  if (!blog) {
    return (
      <>
        <Seo title="Article not found | Numero Ventures Ltd." description="This article is unavailable." path={slug ? `/blog/${slug}` : "/blog"} noindex />

        <Navbar />

        <main className="min-h-screen bg-background">
          <section className="py-20">
            <div className="container mx-auto px-4 max-w-4xl text-center">
              <div className="mx-auto h-20 w-20 rounded-full bg-destructive/10 flex items-center justify-center mb-6">
                <BookOpen className="h-10 w-10 text-destructive" />
              </div>
              <h1 className="text-3xl font-bold text-foreground mb-4">
                Blog Post Not Found
              </h1>
              <p className="text-muted-foreground mb-8 max-w-md mx-auto">
                The blog post you're looking for doesn't exist or has been removed.
              </p>
              <Link to="/blogs">
                <Button>
                  <ArrowLeft className="mr-2" size={16} />
                  Back to Blogs
                </Button>
              </Link>
            </div>
          </section>
        </main>

        <Footer />
      </>
    );
  }

  return (
    <>
      <Seo title={blog.seo_title || `${blog.title} | Numero Ventures Ltd.`} description={blog.seo_description || blog.excerpt || blog.title} path={`/blog/${blog.slug}`} canonical={blog.canonical_url} image={blog.social_image || blog.featured_image} socialTitle={blog.social_title} socialDescription={blog.social_description} type="article" noindex={!!blog.noindex} structuredData={{"@context":"https://schema.org","@type":"BlogPosting",headline:blog.title,description:blog.seo_description || blog.excerpt || "",image:blog.social_image || blog.featured_image || undefined,datePublished:blog.published_at || undefined,dateModified:blog.updated_at || blog.published_at || undefined,author:blog.author_name ? {"@type":"Organization",name:blog.author_name} : {"@type":"Organization",name:"Numero Ventures Ltd."},publisher:{"@type":"Organization",name:"Numero Ventures Ltd."},mainEntityOfPage:blog.canonical_url || `https://numeroventureltd.co.ke/blog/${blog.slug}`}} />

      <Navbar />

      <main className="min-h-screen bg-background">
        {/* Hero Section */}
        <section className="bg-gradient-to-r from-primary to-primary/80 text-primary-foreground py-16">
          <div className="container mx-auto px-4">
            <Reveal className="max-w-4xl mx-auto text-center">
              <Link to="/blogs" className="inline-flex items-center text-primary-foreground/80 hover:text-primary-foreground mb-6">
                <ArrowLeft className="mr-2" size={16} />
                Back to Blogs
              </Link>
              <h1 className="text-3xl md:text-4xl font-bold mb-4">{blog.title}</h1>
              <p className="text-xl text-primary-foreground/80 max-w-2xl mx-auto">
                {blog.excerpt}
              </p>
            </Reveal>
          </div>
        </section>

        {/* Blog Content */}
        <section className="py-16">
          <div className="container mx-auto px-4">
            <article className="max-w-4xl mx-auto">
              {/* Featured Image */}
              <ImageReveal className="aspect-video rounded-lg mb-8">
                <img
                  src={blog.featured_image || "/placeholder.svg"}
                  alt={blog.title}
                  loading="lazy"
                  width={1200}
                  height={675}
                  className="w-full h-full object-cover"
                />
              </ImageReveal>

              {/* Meta Information */}
              <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground mb-8 p-4 bg-muted rounded-lg border">
                <div className="flex items-center gap-1">
                  <User size={14} />
                  <span>{blog.author_name}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Calendar size={14} />
                  <span>{formatDate(blog.published_at)}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Eye size={14} />
                  <span>{(blog.view_count || 0).toLocaleString()} views</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={shareBlog}
                  className="ml-auto"
                >
                  <Share2 size={14} className="mr-1" />
                  Share
                </Button>
              </div>

              {/* Tags */}
              <div className="flex flex-wrap gap-2 mb-8">
                {(blog.tags || []).map((tag) => (
                  <Badge key={tag} variant="secondary">
                    {tag}
                  </Badge>
                ))}
              </div>

              {/* Content */}
              <Reveal>
              <div
                className="prose prose-lg max-w-none dark:prose-invert"
                dangerouslySetInnerHTML={sanitizedHtml ? { __html: sanitizedHtml } : undefined}
              />
              </Reveal>

              {/* CTA */}
              <Reveal className="mt-12"><div className="p-6 bg-muted rounded-lg">
                <h3 className="text-xl font-bold mb-2">Need Help with Your Property Search?</h3>
                <p className="text-muted-foreground mb-4">
                  Numero Ventures Ltd. is here to help you find the perfect property. Contact us today for expert guidance.
                </p>
                <Link to="/contact">
                  <Button>Contact Us</Button>
                </Link>
              </div></Reveal>
            </article>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
};

export default BlogDetailPage;
