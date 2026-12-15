import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Collab",
  description: "Many AI models, one workspace.",
  icons: { icon: "/icon.svg" },
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('collab-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
