import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/context/StoreContext";
import { ThemeProvider } from "@/context/ThemeContext";
import MainLayout from "@/components/layout/MainLayout";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SairTech OS - Multitienda",
  description: "Sistema Avanzado de GestiÃ³n para SairTech",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SairTech",
  },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased selection:bg-primary selection:text-white bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-300`}>
        <div
          role="banner"
          className="sticky top-0 z-50 h-7 w-full bg-amber-500/95 dark:bg-amber-600/95 text-slate-950 dark:text-white text-xs font-semibold tracking-wide flex items-center justify-center px-3 border-b border-amber-700/25 shadow-sm print:hidden no-print"
        >
          <span>Modo Demostración — Datos ficticios de prueba</span>
        </div>
        <ThemeProvider>
          <StoreProvider>
            <MainLayout>
              {children}
            </MainLayout>
          </StoreProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
