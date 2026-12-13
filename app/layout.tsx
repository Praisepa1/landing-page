import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Atrick Tech Academy",
  description: "AI Engineering Masterclass & Tech Education",
  icons: {
    icon: [{ url: "/images/Flyer1.png", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
