import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "QueueKit — BullMQ Queue Monitoring",
    template: "%s | QueueKit",
  },
  description:
    "Monitor your BullMQ job queues, retry failed jobs, and track throughput. At 1/3rd the price of BullMQ Pro.",
  metadataBase: new URL("https://queuekit.threestack.io"),
  openGraph: {
    title: "QueueKit — BullMQ Queue Monitoring",
    description:
      "Monitor your BullMQ job queues, retry failed jobs, and track throughput.",
    url: "https://queuekit.threestack.io",
    siteName: "QueueKit",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "QueueKit — BullMQ Queue Monitoring",
    description:
      "Monitor your BullMQ job queues, retry failed jobs, and track throughput.",
  },
  alternates: {
    canonical: "https://queuekit.threestack.io",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
