import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter, SiteHeader } from "@/components/site-shell";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Image Background Remover handles uploaded images and service data.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="site-container py-14 sm:py-20">
        <article className="legal-card">
          <p className="section-kicker">Draft for MVP review</p>
          <h1>Privacy</h1>
          <p className="legal-date">Last updated: August 12, 2026</p>

          <p className="legal-lead">
            The short version: we do not store your original or processed image. When you ask us to remove a background, the image is streamed through Cloudflare to remove.bg for processing.
          </p>

          <h2>How your image moves</h2>
          <p>
            Selecting an image first creates a temporary preview inside your browser. Nothing is uploaded until you choose “Remove Background.” After confirmation, the image travels over HTTPS to our same-site Cloudflare endpoint, passes through a private internal Worker, and is streamed to remove.bg. The processed PNG is streamed back to your browser through the same path.
          </p>
          <p>
            This site does not bind image storage in R2, KV, D1, the Cache API, a database, or a file system. Browser preview URLs exist only in memory and are released when you reset the task or leave the page.
          </p>

          <h2>Third-party processing</h2>
          <p>
            remove.bg is the image-processing provider. remove.bg states that images submitted through its API are deleted after processing. Its own privacy and data-processing terms govern its handling of the image. This statement must be checked again before public launch.
          </p>

          <h2>Security and abuse prevention</h2>
          <p>
            Cloudflare Turnstile is used to verify each processing request, and Cloudflare rate limiting uses short-lived request identifiers such as the connecting IP address to reduce automated abuse. Cloudflare and remove.bg may process network metadata as part of delivering their services.
          </p>

          <h2>Logs</h2>
          <p>
            Application logs must not contain image contents, Base64 data, original file names, full request headers, API keys, or raw remove.bg error bodies. Operational metadata such as an error category or HTTP status may be used to keep the service reliable.
          </p>

          <h2>Analytics and cookies</h2>
          <p>
            The current MVP does not add a product analytics tool or an advertising tracker. Turnstile may use browser storage or cookies that are necessary to perform its security check.
          </p>

          <h2 id="contact">Contact</h2>
          <p>
            The operator name and contact channel are still to be confirmed. They must be added before this draft is used as a public privacy policy.
          </p>

          <Link className="text-link mt-10 inline-flex" href="/">← Back to the tool</Link>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
