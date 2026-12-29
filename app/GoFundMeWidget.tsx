"use client";

import { useEffect, useRef } from "react";
import { GOFUNDME_WIDGET_URL } from "./donationConfig";

export default function GoFundMeWidget() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Keep third-party DOM changes separate from React's managed elements.
    const embed = document.createElement("div");
    embed.className = "gfm-embed";
    embed.dataset.url = GOFUNDME_WIDGET_URL;

    const script = document.createElement("script");
    script.src = "https://www.gofundme.com/static/js/embed.js";
    script.async = true;

    container.append(embed, script);

    return () => {
      container.replaceChildren();
    };
  }, []);

  return <div className="gofundmeWidget" ref={containerRef} />;
}
