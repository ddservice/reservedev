import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'RESERVE — Operational Stock & Reservation Console',
  description:
    'Self-hosted Thailand product monitoring, authorized assisted cart, and nature sanctuary reservation console.',
  applicationName: 'RESERVE',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'RESERVE',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F5F7' },
    { media: '(prefers-color-scheme: dark)', color: '#161618' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" suppressHydrationWarning>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
