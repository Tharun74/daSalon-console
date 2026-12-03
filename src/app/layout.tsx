import type { Metadata } from "next";
import "../../vendor/notionkit/notionkit.css";
import "../../tokens/tokens.css";
import "../styles/console.css";

export const metadata: Metadata = {
  title: "da Salon Console",
  description: "Account, contact, and field operations workspace for da Salon."
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body className="nk-body">{children}</body></html>;
}
