import type { Metadata } from "next";
import { Toaster } from "sonner";
import { instrumentSerif, jetbrainsMono, sora } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Greyline CRM v2",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${instrumentSerif.variable} ${sora.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
