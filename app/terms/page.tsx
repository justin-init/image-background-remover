import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter, SiteHeader } from "@/components/site-shell";

export const metadata: Metadata = {
  title: "Terms",
  description: "Draft MVP terms for Image Background Remover.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="site-container py-14 sm:py-20">
        <article className="legal-card">
          <p className="section-kicker">Draft for MVP review</p>
          <h1>Terms</h1>
          <p className="legal-date">Last updated: August 12, 2026</p>

          <p className="legal-lead">
            These draft terms describe the intended MVP behavior. Operator details and a contact channel must be added before public launch.
          </p>

          <h2>What the tool does</h2>
          <p>
            Image Background Remover accepts one JPG or PNG image, sends it to remove.bg for background removal, and returns a transparent PNG when processing succeeds. No account is required for the MVP.
          </p>

          <h2>Your images and permissions</h2>
          <p>
            Only upload an image that you own or have permission to process. Do not upload unlawful content or material that violates another person’s privacy, intellectual property, or other rights.
          </p>

          <h2>Service limits</h2>
          <p>
            The MVP accepts one image at a time, up to 22 MB and 10 megapixels. Requests may be rejected by security checks, rate limits, service-credit limits, or the image provider’s own technical requirements.
          </p>

          <h2>No guaranteed result</h2>
          <p>
            Automated background removal may not identify every foreground or preserve every fine edge. The service may also be unavailable because of network failures or third-party outages. Review the result before relying on it.
          </p>

          <h2>Third-party service</h2>
          <p>
            Image processing is performed by remove.bg. Its service terms and privacy rules apply to that processing. Cloudflare provides delivery and abuse-prevention infrastructure.
          </p>

          <h2>Changes and availability</h2>
          <p>
            The MVP may change, pause, or stop while its quality, cost, and abuse controls are evaluated. These draft terms will be replaced with operator-approved terms before public launch.
          </p>

          <Link className="text-link mt-10 inline-flex" href="/">← Back to the tool</Link>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}

