import { BackgroundRemover } from "@/components/background-remover";
import { SiteFooter, SiteHeader } from "@/components/site-shell";
import { siteConfig } from "@/lib/site";

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: siteConfig.name,
  url: siteConfig.url,
  description: siteConfig.description,
  applicationCategory: "MultimediaApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a modern web browser with JavaScript enabled for image processing.",
  featureList: [
    "Remove the background from one JPG or PNG image",
    "Preview a transparent PNG result",
    "Download the processed image without creating an account",
  ],
};

const faqs = [
  {
    question: "Which image formats can I upload?",
    answer: "The MVP accepts one JPG, JPEG, or PNG image up to 22 MB and 10 megapixels.",
  },
  {
    question: "Do you store my images?",
    answer:
      "No. We do not store your original or processed image. The image is streamed through Cloudflare to remove.bg for processing.",
  },
  {
    question: "What will I download?",
    answer: "You will download a PNG with a transparent background.",
  },
  {
    question: "Do I need an account?",
    answer: "No sign-up or account is required for this MVP.",
  },
  {
    question: "Why might background removal fail?",
    answer:
      "A damaged file, an unsupported format, an unclear foreground, service limits, or a temporary network issue can prevent processing. You can choose another image and try again.",
  },
  {
    question: "Can I process several images at once?",
    answer: "Not in this MVP. It intentionally handles one image at a time.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen overflow-hidden">
      <SiteHeader />
      <main>
        <section className="hero-section" aria-labelledby="hero-title">
          <div className="hero-orb hero-orb-one" aria-hidden="true" />
          <div className="hero-orb hero-orb-two" aria-hidden="true" />
          <div className="site-container relative grid items-center gap-12 py-12 lg:grid-cols-[0.88fr_1.12fr] lg:gap-16 lg:py-20">
            <div className="relative z-10 max-w-2xl">
              <div className="eyebrow">
                <span className="eyebrow-dot" aria-hidden="true" />
                One image in. Transparent PNG out.
              </div>
              <h1 id="hero-title" className="hero-title">
                Image Background <span>Remover</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-[var(--ink-soft)] sm:text-xl">
                Remove image backgrounds online in seconds. No sign-up required. We do not store your images.
              </p>
              <div className="mt-8 flex flex-wrap gap-3 text-sm font-semibold text-[var(--ink-soft)]">
                <span className="trust-chip"><span aria-hidden="true">✓</span> JPG &amp; PNG</span>
                <span className="trust-chip"><span aria-hidden="true">✓</span> Up to 10 MP</span>
                <span className="trust-chip"><span aria-hidden="true">✓</span> Transparent output</span>
              </div>
              <p className="mt-8 flex max-w-xl gap-3 text-sm leading-6 text-[var(--ink-muted)]">
                <span className="privacy-lock" aria-hidden="true">●</span>
                <span>Your image is sent securely to remove.bg for processing and is not stored by us.</span>
              </p>
            </div>

            <BackgroundRemover siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""} />
          </div>
        </section>

        <section id="how-it-works" className="section-block" aria-labelledby="how-title">
          <div className="site-container">
            <div className="section-heading">
              <p className="section-kicker">Simple by design</p>
              <h2 id="how-title">From photo to clean cutout in three steps</h2>
              <p>No editor, account, or complicated controls. Just the shortest path to a transparent image.</p>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {[
                ["01", "Choose an image", "Drop in one JPG or PNG. We check its type, size, and dimensions in your browser."],
                ["02", "Remove the background", "Confirm the action, complete a security check, and let remove.bg process the image."],
                ["03", "Download the PNG", "Review the transparent result, compare it with the original, and download when ready."],
              ].map(([number, title, copy]) => (
                <article className="step-card" key={number}>
                  <span className="step-number">{number}</span>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section-block section-tint" aria-labelledby="uses-title">
          <div className="site-container">
            <div className="section-heading max-w-2xl">
              <p className="section-kicker">Made for everyday cutouts</p>
              <h2 id="uses-title">One clean result, many useful places</h2>
              <p>Prepare transparent assets for profiles, product layouts, pet projects, and design compositions.</p>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <UseCaseCard variant="portrait" title="People" copy="Profile photos and portraits" />
              <UseCaseCard variant="product" title="Products" copy="Simple product compositions" />
              <UseCaseCard variant="pet" title="Pets" copy="Pet photos and keepsakes" />
              <UseCaseCard variant="design" title="Design assets" copy="Logos and social graphics" />
            </div>
          </div>
        </section>

        <section className="section-block" aria-labelledby="privacy-title">
          <div className="site-container">
            <div className="privacy-panel">
              <div className="privacy-visual" aria-hidden="true">
                <span className="privacy-shield">✓</span>
                <span className="privacy-path" />
                <span className="privacy-image-tile" />
              </div>
              <div>
                <p className="section-kicker">Clear privacy boundaries</p>
                <h2 id="privacy-title">Your image passes through. It does not stay here.</h2>
                <p>
                  We use a same-site Cloudflare endpoint and a private internal Worker to securely stream your image to remove.bg and return the result. We do not create an image library, history, or cloud copy.
                </p>
                <a className="text-link" href="/privacy">Read the privacy details <span aria-hidden="true">→</span></a>
              </div>
            </div>
          </div>
        </section>

        <section className="section-block pt-4" aria-labelledby="faq-title">
          <div className="site-container grid gap-10 lg:grid-cols-[0.6fr_1fr] lg:gap-20">
            <div className="section-heading text-left">
              <p className="section-kicker">Questions, answered</p>
              <h2 id="faq-title">Before you upload</h2>
              <p>What the MVP accepts, how processing works, and what happens to your image.</p>
            </div>
            <div className="faq-list">
              {faqs.map((item) => (
                <details key={item.question}>
                  <summary>{item.question}<span aria-hidden="true">+</span></summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}

function UseCaseCard({ variant, title, copy }: { variant: string; title: string; copy: string }) {
  return (
    <article className="use-card">
      <div className={`use-art use-art-${variant}`} aria-hidden="true">
        <span className="use-shape-one" />
        <span className="use-shape-two" />
        <span className="use-spark">✦</span>
      </div>
      <h3>{title}</h3>
      <p>{copy}</p>
    </article>
  );
}
