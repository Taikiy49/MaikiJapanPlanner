import type { Metadata } from "next";
import "./globals.css";
import "./refinement.css";
import "./workspace.css";
import "./detail-theme.css";

export const metadata: Metadata = {
  title: "Miaki",
  description: "A cheerful place to plan any trip, split expenses, and settle up with friends.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
