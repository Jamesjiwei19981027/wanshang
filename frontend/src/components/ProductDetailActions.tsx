"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { addToRfq } from "@/lib/rfq";
import { trackEvent } from "@/lib/events";
import type { Product } from "@/lib/types";
import { useSiteConfig } from "@/components/SiteConfigProvider";

export function ProductDetailActions({
  product,
  selectedConfiguration,
  hasConfigurations = false,
}: {
  product: Product;
  selectedConfiguration?: string;
  hasConfigurations?: boolean;
}) {
  const site = useSiteConfig();
  const whatsappUrl = site.whatsappUrl;
  const viewed = useRef(false);
  useEffect(() => {
    if (viewed.current) return;
    viewed.current = true;
    trackEvent("view_product", { product_id: product.id, model: product.model });
  }, [product.id, product.model]);
  const addAndTrack = () => {
    if (addToRfq(product, selectedConfiguration)) {
      trackEvent("add_to_inquiry_list", {
        product_id: product.id,
        model: product.model,
        placement: "product_detail",
        ...(selectedConfiguration ? { configuration: selectedConfiguration } : {}),
      });
    }
  };
  return <>
    <div className="detail-actions">
      <Link href="/request-a-quote" className="button" onClick={addAndTrack}>
        {hasConfigurations ? "Add to RFQ →" : "Request this configuration"}
      </Link>
      {hasConfigurations ? (
        <a className="button-outline" href="#configuration-comparison">Compare all ↓</a>
      ) : (
        <a className="button-outline" href="#technical-specification">Specifications ↓</a>
      )}
      <button className="button-outline detail-print-btn" type="button" onClick={() => window.print()}>Save PDF</button>
    </div>
    <div className="mobile-product-bar" aria-label="Product contact actions">
      <Link href="/request-a-quote" className="button" onClick={addAndTrack}>Request quote</Link>
      <Link
        href={whatsappUrl || "/contact"}
        className="button-whatsapp"
        target={whatsappUrl.startsWith("http") ? "_blank" : undefined}
        rel={whatsappUrl.startsWith("http") ? "noopener noreferrer" : undefined}
        onClick={() => { if (whatsappUrl) trackEvent("click_whatsapp", { placement: "product_detail", product_id: product.id }); }}
      >{whatsappUrl ? "WhatsApp" : "Contact us"}</Link>
    </div>
  </>;
}
