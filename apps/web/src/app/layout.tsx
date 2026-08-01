import type { Metadata } from "next";
import { Inter, Patrick_Hand } from "next/font/google";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

/**
 * The hand-printed display face. Single weight by design — a marker pen has one
 * stroke width, and synthesising a bold makes it read as a cartoon font.
 *
 * The same family is loaded into the Remotion canvas via
 * `@remotion/google-fonts`, so the site and the exported MP4 share one voice.
 */
const patrickHand = Patrick_Hand({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-patrick",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Slate — Type a prompt. Watch it explain itself.",
  description:
    "Slate turns one line into a narrated, hand-drawn whiteboard explainer video: a real script, clean scene diagrams, and every icon drawn as it is spoken.",
};

export default function RootLayout({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${patrickHand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
