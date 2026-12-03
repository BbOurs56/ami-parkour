import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ami-parkour — Station de rendez-vous optimale dans le métro parisien",
  description:
    "Trouvez la meilleure station de métro à Paris pour réunir de 2 à 8 personnes en équilibrant ou minimisant les temps de trajet réels sur les lignes 1 à 14.",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-white text-slate-900">
        {children}
      </body>
    </html>
  );
}
