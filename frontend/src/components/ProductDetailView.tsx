"use client";

import Link from "next/link";
import { useState } from "react";
import { DocumentDownloadLink } from "@/components/DocumentDownloadLink";
import { ProductDetailActions } from "@/components/ProductDetailActions";
import { ProductGallery } from "@/components/ProductGallery";
import { ProductInquiryForm } from "@/components/ProductInquiryForm";
import { useSiteConfig } from "@/components/SiteConfigProvider";
import { UnitToggle } from "@/components/UnitToggle";
import { trackEvent } from "@/lib/events";
import {
  formatConfigSummary,
  formatDescriptionValue,
  mergeTechnicalSpecs,
  normalizeSpecKey,
  selectComparisonColumns,
  selectConfigHighlights,
  type ParsedProductDescription,
  type SpecPair,
} from "@/lib/product-description";
import type { Product } from "@/lib/types";
import { cardSpecs, specText, useUnitSystem } from "@/lib/units";

type Row = [string, string];

export type DetailGalleryImage = {
  url: string;
  alt: string;
  caption?: string;
};

export type DetailDocument = {
  id: number;
  title: string;
  document_type: string;
  version: string;
  url: string;
  previewHref: string;
  previewable?: boolean;
};

export type DetailFaq = {
  question: string;
  answer: string;
};

export function ProductDetailView({
  product,
  parsedDescription,
  galleryImages,
  basicRows,
  commercialRows,
  documents,
  faqs,
  categoryPath,
}: {
  product: Product;
  parsedDescription: ParsedProductDescription;
  galleryImages: DetailGalleryImage[];
  basicRows: Row[];
  commercialRows: Row[];
  documents: DetailDocument[];
  faqs: DetailFaq[];
  categoryPath: string;
}) {
  const site = useSiteConfig();
  const system = useUnitSystem(site.defaultUnitSystem);
  const configurations = parsedDescription.configurations;
  const hasConfigurations = configurations.length >= 2;
  const [selectedId, setSelectedId] = useState<string>(() => configurations[0]?.id ?? "");

  const activeConfig = hasConfigurations
    ? (configurations.find((item) => item.id === selectedId) ?? configurations[0])
    : null;

  const hasUnitToggle = (
    product.specs.some((spec) => Boolean(spec.quantity))
    || parsedDescription.hasConvertibleValues
  );

  // Hero highlight metrics: driven by active configuration or product card specs.
  const heroMetrics: SpecPair[] = (() => {
    if (activeConfig) {
      return selectConfigHighlights(activeConfig, 4).map((pair) => ({
        label: pair.label,
        value: formatDescriptionValue(pair.value, system),
      }));
    }
    const baseCards: SpecPair[] = cardSpecs(product.specs, 4).map((spec) => ({
      label: spec.label,
      value: specText(spec, system),
    }));
    if (baseCards.length >= 4) return baseCards;
    const seen = new Set(baseCards.map((item) => normalizeSpecKey(item.label)));
    for (const pair of parsedDescription.generalSpecs) {
      const key = normalizeSpecKey(pair.label);
      if (key === "model" || seen.has(key)) continue;
      seen.add(key);
      baseCards.push({
        label: pair.label,
        value: formatDescriptionValue(pair.value, system),
      });
      if (baseCards.length >= 4) break;
    }
    return baseCards;
  })();

  const comparisonColumns = hasConfigurations
    ? selectComparisonColumns(configurations, 6)
    : [];

  const wideConfigButtons = configurations.some((item) => item.shortLabel.length > 12);

  const mergedParams = mergeTechnicalSpecs(
    product.specs,
    parsedDescription.generalSpecs,
    system,
  );
  const filteredBasic = basicRows.filter(([, value]) => Boolean(value));
  const filteredCommercial = commercialRows.filter(([, value]) => Boolean(value));

  const statusText = product.made_to_order
    ? "Made to order"
    : product.is_customizable
      ? "Customizable"
      : "Standard product";

  const activeConfigSummary = activeConfig
    ? formatConfigSummary(activeConfig, system)
    : undefined;

  const leadCopy = product.short_description || parsedDescription.intro[0] || "";
  const extraIntro = parsedDescription.intro.filter(
    (paragraph) => paragraph.trim() !== leadCopy.trim(),
  );
  const hasOverviewDetails = (
    extraIntro.length > 0
    || parsedDescription.features.length > 0
    || parsedDescription.notes.length > 0
  );

  const whatsappUrl = site.whatsappUrl;

  return <>
    {/* Compact dark brand breadcrumb strip (replaces tall 298px hero) */}
    <section className="detail-strip">
      <div className="shell detail-strip-inner">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span>/</span>
          <Link href="/products">Products</Link>
          <span>/</span>
          <Link href={categoryPath}>{product.category.name}</Link>
          <span>/</span>
          <span>{product.model}</span>
        </nav>
        {hasUnitToggle && <div className="detail-strip-units"><UnitToggle /></div>}
      </div>
    </section>

    <section className="shell detail">
      {/* Above-the-fold balanced hero card */}
      <div className="detail-hero-card">
        <div className="detail-grid">
          <ProductGallery images={galleryImages} productTitle={product.title} />

          <div className="detail-info">
            <div className="detail-kicker-row">
              <span className="detail-kicker">MODEL {product.model} · SKU {product.sku}</span>
              <span className="detail-category-pill">{product.category.name}</span>
            </div>
            <h1>{product.title}</h1>
            {leadCopy && <p className="detail-lead">{leadCopy}</p>}

            {hasConfigurations && activeConfig && (
              <div className="detail-config-selector">
                <div className="detail-config-head">
                  <span>Select configuration</span>
                  <span className="detail-config-count">{configurations.length} configurations</span>
                </div>
                <div
                  className={`config-picker-grid ${wideConfigButtons ? "config-picker-wide" : ""}`}
                  role="radiogroup"
                  aria-label="Available product configurations"
                >
                  {configurations.map((config) => {
                    const isSelected = config.id === activeConfig.id;
                    return (
                      <button
                        key={config.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={`config-option ${isSelected ? "active" : ""}`}
                        onClick={() => setSelectedId(config.id)}
                      >
                        {config.group && <span className="config-option-group">{config.group}</span>}
                        <strong className="config-option-title">{config.shortLabel}</strong>
                        {config.subLabel && <span className="config-option-sub">{config.subLabel}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {heroMetrics.length > 0 && (
              <div className={`detail-kpis detail-kpis-${Math.min(4, Math.max(2, heroMetrics.length))}`}>
                {heroMetrics.map((metric) => (
                  <div className="detail-kpi" key={metric.label}>
                    <span>{metric.label}</span>
                    <strong>{metric.value}</strong>
                  </div>
                ))}
              </div>
            )}

            <ProductDetailActions
              product={product}
              selectedConfiguration={activeConfig?.label}
              hasConfigurations={hasConfigurations}
            />

            <div className="detail-trust-bar">
              <span>{statusText}</span>
              {product.oem_available && <span>OEM available</span>}
              {product.loading_port && <span>Port: {product.loading_port}</span>}
              {product.moq && <span>MOQ: {product.moq}</span>}
              {product.applications.length > 0 && (
                <span>Applications: {product.applications.map((item) => item.name).join(", ")}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Compact section jump bar */}
      <nav className="detail-anchor-bar" aria-label="Product sections">
        <div className="detail-anchor-links">
          {hasConfigurations && <a href="#configuration-comparison">Configurations ({configurations.length})</a>}
          <a href="#technical-specification">Technical specification</a>
          <a href="#overview-delivery">Overview &amp; delivery</a>
          {documents.length > 0 && <a href="#documents-faq">Documents ({documents.length})</a>}
          <a href="#documents-faq">FAQ</a>
          <a href="#product-enquiry">Enquire</a>
        </div>
        <div className="detail-anchor-status">
          <span>Active: <strong>{activeConfig ? activeConfig.shortLabel : product.model}</strong></span>
          <a className="detail-anchor-cta" href="#product-enquiry">Get quote →</a>
        </div>
      </nav>

      {/* Full-width sections (zero dead right-hand whitespace) */}
      <div className="detail-sections">
        {/* Section A: Interactive Configuration Comparison Matrix (for multi-config series) */}
        {hasConfigurations && activeConfig && (
          <section className="content-card detail-compare-card" id="configuration-comparison">
            <div className="detail-section-head">
              <div>
                <h2>Specifications &amp; configuration comparison</h2>
                <p>Click any row to switch configuration and load its detailed mounting &amp; wheel-end parameters.</p>
              </div>
              {hasUnitToggle && <UnitToggle />}
            </div>

            <div className="table-scroll">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Configuration</th>
                    {comparisonColumns.map((column) => (
                      <th key={column.key}>{column.label}</th>
                    ))}
                    <th className="compare-action-col">Selection</th>
                  </tr>
                </thead>
                <tbody>
                  {configurations.map((config) => {
                    const isSelected = config.id === activeConfig.id;
                    const valueByKey = new Map(
                      config.specs.map((pair) => [normalizeSpecKey(pair.label), pair.value]),
                    );
                    return (
                      <tr
                        key={config.id}
                        className={isSelected ? "active" : ""}
                        onClick={() => setSelectedId(config.id)}
                      >
                        <td className="compare-model-cell">
                          <strong>{config.code}</strong>
                          {config.group && <span className="compare-group-tag">{config.group}</span>}
                          {config.label !== config.code && !config.group && (
                            <span className="compare-sub-tag">{config.shortLabel}</span>
                          )}
                        </td>
                        {comparisonColumns.map((column) => {
                          const raw = valueByKey.get(column.key);
                          return (
                            <td key={column.key}>
                              {raw ? formatDescriptionValue(raw, system) : "—"}
                            </td>
                          );
                        })}
                        <td className="compare-action-col">
                          <button
                            type="button"
                            className={`compare-select-btn ${isSelected ? "active" : ""}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedId(config.id);
                            }}
                            aria-pressed={isSelected}
                          >
                            {isSelected ? "✓ Selected" : "Select →"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Active configuration full parameters grid */}
            <div className="selected-config-panel">
              <div className="selected-config-head">
                <div>
                  <span className="selected-config-badge">{activeConfig.label}</span>
                  <h3>Configuration parameters</h3>
                </div>
                <a className="detail-spec-link" href="#product-enquiry">Enquire about this configuration →</a>
              </div>
              <div className="spec-grid">
                {activeConfig.specs.map((pair) => (
                  <div className="spec-cell" key={`${activeConfig.id}-${pair.label}`}>
                    <span>{pair.label}</span>
                    <strong>{formatDescriptionValue(pair.value, system)}</strong>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Section B: Full Technical Specifications in dense 3-column engineering grid */}
        <section className="content-card" id="technical-specification">
          <div className="detail-section-head">
            <div>
              <h2>Technical specification</h2>
              <p>Complete catalogue specifications for {product.model}.</p>
            </div>
            {hasUnitToggle && <UnitToggle />}
          </div>

          {mergedParams.length > 0 && (
            <div className="spec-block">
              <h3 className="spec-block-title">Engineering parameters</h3>
              <div className="spec-grid">
                {mergedParams.map((pair) => (
                  <div className="spec-cell" key={pair.label}>
                    <span>{pair.label}</span>
                    <strong>{pair.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredBasic.length > 0 && (
            <div className="spec-block">
              <h3 className="spec-block-title">Basic information</h3>
              <div className="spec-grid">
                {filteredBasic.map(([label, value]) => (
                  <div className="spec-cell" key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredCommercial.length > 0 && (
            <div className="spec-block">
              <h3 className="spec-block-title">Commercial terms</h3>
              <div className="spec-grid">
                {filteredCommercial.map(([label, value]) => (
                  <div className="spec-cell" key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Section C: Consolidated Product Overview, Features, Quality & Delivery */}
        <section className="content-card" id="overview-delivery">
          <div className="detail-section-head">
            <div>
              <h2>Product overview, customization &amp; delivery</h2>
              <p>Engineering features, quality control and export ordering details.</p>
            </div>
          </div>

          {hasOverviewDetails && (
            <div className="overview-body">
              {extraIntro.map((paragraph, index) => (
                <p className="overview-prose" key={`intro-${index}`}>{paragraph}</p>
              ))}

              {parsedDescription.features.length > 0 && (
                <div className="feature-groups">
                  {parsedDescription.features.map((group) => (
                    <div className="feature-group" key={group.title}>
                      <h3>{group.title}</h3>
                      <ul className="feature-grid">
                        {group.items.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {parsedDescription.notes.length > 0 && (
                <div className={`notes-grid ${parsedDescription.notes.length === 1 ? "notes-grid-single" : ""}`}>
                  {parsedDescription.notes.map((block) => (
                    <div className="note-box" key={block.title}>
                      <h3>{block.title}</h3>
                      {block.paragraphs.map((paragraph, index) => (
                        <p key={`${block.title}-${index}`}>{paragraph}</p>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="capability-grid">
            <div className="capability-card">
              <span>Product status</span>
              <strong>{statusText}</strong>
              <p>{product.applications.map((item) => item.name).join(", ") || "Mounting dimensions confirmed against your trailer drawing before production."}</p>
            </div>
            <div className="capability-card">
              <span>OEM availability</span>
              <strong>{product.oem_available ? "OEM & distributor ready" : "Contact sales"}</strong>
              <p>Supports trailer builders, importers and wholesale buyers with consistent batch traceability.</p>
            </div>
            <div className="capability-card">
              <span>Quality, packing &amp; delivery</span>
              <strong>Export-ready supply</strong>
              <p>Confirm inspection records, packaging, lead time and loading port with your quotation.</p>
            </div>
            <div className="capability-card">
              <span>Configuration note</span>
              <strong>Engineering verification</strong>
              <p>Final selection accounts for complete trailer geometry, load distribution, tires, braking and operating conditions.</p>
            </div>
          </div>
        </section>

        {/* Section D: Adaptive Documents + FAQ (two balanced columns when documents exist; full-width grid when none) */}
        <section
          className={documents.length > 0 ? "detail-docs-faq" : "content-card"}
          id="documents-faq"
        >
          {documents.length > 0 && (
            <div className="content-card detail-docs-card">
              <h2>Technical documents</h2>
              {documents.map((document) => (
                <div className="document-row" key={document.id}>
                  <div>
                    <strong>{document.title}</strong>
                    <span> · {document.document_type} · {document.version}</span>
                  </div>
                  <div className="button-row">
                    {document.previewable && document.previewHref && (
                      <a
                        className="button-outline"
                        href={document.previewHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Preview
                      </a>
                    )}
                    <DocumentDownloadLink
                      url={document.url}
                      title={document.title}
                      productModel={product.model}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className={documents.length > 0 ? "content-card detail-faq-card" : ""}>
            <h2>Frequently asked questions</h2>
            <div className={`faq-list ${documents.length === 0 ? "faq-grid-wide" : ""}`}>
              {faqs.map((faq) => (
                <details key={faq.question} open={documents.length === 0}>
                  <summary>{faq.question}</summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Section E: Equal-height Enquiry Split (Form left + Custom Engineering CTA right — zero dead space) */}
        <section className="detail-enquiry-split" id="product-enquiry">
          <div className="content-card product-inquiry detail-enquiry-form-card">
            <h2>Enquire about this product</h2>
            <p>The model, product ID and your selected configuration are recorded with the RFQ.</p>
            <ProductInquiryForm
              product={product}
              selectedConfiguration={activeConfig?.label}
              selectedConfigurationSummary={activeConfigSummary}
            />
          </div>

          <aside className="sidebar-cta detail-aside-card">
            <div>
              <p className="eyebrow">Custom engineering</p>
              <h2>Need a custom configuration?</h2>
              <p>Send your target load, mounting dimensions and braking requirements. Attach a drawing if available for faster engineering review.</p>
              <div className="aside-checklist">
                <span>Helpful details for fast quotation</span>
                <ul>
                  <li>Rated axle load or target capacity</li>
                  <li>Track width (HF / SP) &amp; spring centre distance</li>
                  <li>Brake type, stud pattern (PCD) &amp; wheel size</li>
                  <li>Estimated quantity &amp; destination port</li>
                </ul>
              </div>
            </div>
            <div className="aside-actions">
              <Link className="button" href="/request-a-quote">Build a multi-item RFQ</Link>
              <div className="aside-secondary-links">
                {whatsappUrl ? (
                  <Link
                    href={whatsappUrl}
                    className="button-outline light"
                    target={whatsappUrl.startsWith("http") ? "_blank" : undefined}
                    rel={whatsappUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                    onClick={() => trackEvent("click_whatsapp", { placement: "product_detail_aside", product_id: product.id })}
                  >
                    WhatsApp sales
                  </Link>
                ) : (
                  <Link href="/contact" className="button-outline light">Contact engineering</Link>
                )}
              </div>
            </div>
          </aside>
        </section>
      </div>
    </section>
  </>;
}
