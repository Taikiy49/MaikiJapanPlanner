import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./refinement.css";
import "./workspace.css";
import "./detail-theme.css";
import "./mobile.css";
import "./mobile-details.css";
import "./planner-tools.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#27283f",
};

export const metadata: Metadata = {
  title: "Miaki",
  description: "A cheerful place to plan any trip, split expenses, and settle up with friends.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
