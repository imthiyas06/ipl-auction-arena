import type { Metadata } from 'next';
import { Suspense } from 'react';
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';

const jakarta = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
});

const space = Space_Grotesk({
  variable: '--font-space',
  subsets: ['latin'],
});

const mono = JetBrains_Mono({
  variable: '--font-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'IPL AUCTION ARENA | Multiplayer IPL Player Auction Simulator',
  description:
    'Host and compete in real-time multiplayer IPL player auctions with official IPL 2027 squads, live bidding, purse tracking, and rules enforcement.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${space.variable} ${mono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#070B14] text-slate-100">
        <AuthProvider>
          <Suspense fallback={<div className="h-16 border-b border-slate-800/80 bg-[#070B14]" />}>
            <Navbar />
          </Suspense>
          <main className="flex-1 flex flex-col">{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
