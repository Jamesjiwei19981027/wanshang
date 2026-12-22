import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ProductCard } from "@/components/ProductCard";
import { ProductDetailView, type DetailDocument } from "@/components/ProductDetailView";
import { getProductDetail, getRelatedProducts } from "@/lib/api";
import { parseProductDescription } from "@/lib/product-description";
import { getProductPath } from "@/lib/product-url";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  productJsonLd,
  safeHref,
  serializeJsonLd,
} from "@/lib/structured-data";

const primaryProductImage = (product: Awaited<ReturnType<typeof getProductDetail>>) => {
  if (!product) return "";
  return product.images?.find((image) => Boolean(image.image_url))?.image_url
    || product.image_url
    || "";
};

export async function getProductMetadata(slug: string): Promise<Metadata> {
  const product = await getProductDetail(slug);
  if (!product) notFound();
  const primaryImage = primaryProductImage(product);
  return {
    title: product.meta_title || product.title,
    description: product.meta_description || product.short_description,
    alternates: { canonical: getProductPath(product) },
    keywords: [
      product.model,
      product.sku,
      product.category.name,
      ...product.specs.filter((spec) => spec.type !== "number").map((spec) => spec.display.imperial),
    ].filter(Boolean).slice(0, 12),
    openGraph: {
      title: product.meta_title || product.title,
      description: product.meta_description || product.short_description,
      images: primaryImage ? [primaryImage] : undefined,
      type: "website",
      url: getProductPath(product),
    },
  };
}

export async function ProductDetailPage({
  slug,
  expectedCategory,
}: {
  slug: string;
  expectedCategory?: string;
}) {
  const product = await getProductDetail(slug);
  if (!product) notFound();

  const productPath = getProductPath(product);
  if (expectedCategory && expectedCategory !== product.category.slug) {
    permanentRedirect(productPath);
  }

  const basicRows: [string, string][] = [
    ["Product model", product.model],
    ["SKU", product.sku],
    ["Category", (product.category.path ?? [product.category]).map((item) => item.name).join(" › ")],
    ["Application", product.applications.map((item) => item.name).join(", ")],
    ["Product status", `${product.made_to_order ? "Made to order" : product.is_customizable ? "Customizable" : "Standard product"}${product.oem_available ? " · OEM available" : ""}`],
  ];
  const commercialRows: [string, string][] = [
    ["MOQ", product.moq || ""],
    ["Lead time", product.lead_time || ""],
    ["Loading port", product.loading_port || ""],
    ["Packaging", product.packaging || ""],
  ];
  const documents: DetailDocument[] = (product.documents ?? [])
    .filter((document) => Boolean(document.url))
    .map((document) => {
      const href = safeHref(document.url);
      const previewHref = href ? `${href}${href.includes("?") ? "&" : "?"}preview=1` : "";
      return {
        id: document.id,
        title: document.title,
        document_type: document.document_type,
        version: document.version,
        url: document.url,
        previewHref,
        previewable: document.previewable,
      };
    });
  const productImages = (product.images ?? []).filter((image) => Boolean(image.image_url)).map((image) => ({
    url: image.image_url,
    alt: image.alt_text || `${product.title} product image`,
    caption: image.caption,
  }));
  const primaryImage = primaryProductImage(product);
  const galleryImages = productImages.length
    ? productImages
    : primaryImage ? [{ url: primaryImage, alt: `${product.title} technical product image` }] : [];
  const faqs = [
    {
      question: `Can ${product.model} be configured to different mounting dimensions?`,
      answer: product.is_customizable
        ? "Yes. Submit hub-face, spring-centre and overall dimensions for drawing review before production release."
        : "This is presented as a standard configuration. Contact engineering to confirm whether an alternative is available.",
    },
    {
      question: "What information is needed for final specification confirmation?",
      answer: "Provide complete trailer geometry, actual gross weight and load distribution, wheels and tyres, mounting dimensions, operating environment, braking requirements and destination-market regulations.",
    },
    {
      question: "Are technical drawings available?",
      answer: documents.length
        ? "Published documents are listed on this page. Request controlled drawings or a configuration-specific approval drawing through the RFQ."
        : "Request a controlled drawing through the RFQ. Availability depends on the selected configuration and document status.",
    },
  ];
  const parsedDescription = parseProductDescription(product.description);
  const related = await getRelatedProducts(product);
  const categoryPath = `/products/${encodeURIComponent(product.category.slug)}`;
  const structuredData = serializeJsonLd({
    "@context": "https://schema.org",
    "@graph": [
      productJsonLd(product, productPath, primaryImage),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Products", path: "/products" },
        { name: product.category.name, path: categoryPath },
        { name: product.title, path: productPath },
      ]),
      faqJsonLd(faqs),
    ],
  });

  return <main>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
    <ProductDetailView
      product={product}
      parsedDescription={parsedDescription}
      galleryImages={galleryImages}
      basicRows={basicRows}
      commercialRows={commercialRows}
      documents={documents}
      faqs={faqs}
      categoryPath={categoryPath}
    />
    {related.length > 0 && <section className="section section-tight section-alt"><div className="shell"><div className="section-head"><div><p className="eyebrow">Related direction</p><h2>Compare other platforms</h2></div><Link className="link-arrow" href={categoryPath}>All {product.category.name.toLocaleLowerCase("en")}</Link></div><div className="product-grid">{related.map((item) => <ProductCard key={item.id} product={item} />)}</div></div></section>}
  </main>;
}
