"use client";

import { useEffect, useRef, useState } from "react";
import { GOFUNDME_WIDGET_URL } from "./donationConfig";

const WIDGET_ORIGIN = new URL(GOFUNDME_WIDGET_URL).origin;

export default function GoFundMeWidget() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(500);

  useEffect(() => {
    function resizeWidget(event: MessageEvent) {
      // Only accept resize messages from our own official GoFundMe iframe.
      if (
        event.origin !== WIDGET_ORIGIN ||
        event.source !== iframeRef.current?.contentWindow ||
        event.data?.type !== "gfm-embed-widget-resize"
      ) {
        return;
      }

      const nextHeight = Number(event.data.offsetHeight);
      if (Number.isFinite(nextHeight) && nextHeight > 0) {
        setHeight(Math.ceil(nextHeight));
      }
    }

    window.addEventListener("message", resizeWidget);
    return () => window.removeEventListener("message", resizeWidget);
  }, []);

  // The official embed script creates this same iframe on DOMContentLoaded.
  // Rendering it directly also supports Next.js client-side navigation.
  return (
    <div className="gofundmeWidget">
      <iframe
        ref={iframeRef}
        className="gfm-embed-iframe"
        src={GOFUNDME_WIDGET_URL}
        title="GoFundMe – Geef de jeugd een kans, investeer in de toekomst"
        width="100%"
        height={height}
        loading="lazy"
        scrolling="no"
      />
    </div>
  );
}
