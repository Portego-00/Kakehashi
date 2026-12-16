import type { Metadata } from 'next'
import './globals.css'

const description = 'Kakehashi is an unofficial WaniKani companion app for iOS and Android. Practice listening, check your pronunciation, and study Japanese with song lyrics.'

export const metadata: Metadata = {
  title: 'Kakehashi - Your Japanese Learning Companion',
  description,
  keywords: ['Japanese', 'unofficial WaniKani companion', 'Kanji', 'Learning', 'App', 'iOS', 'Android', 'Study'],
  authors: [{ name: 'Kakehashi' }],
  openGraph: {
    title: 'Kakehashi - Your Japanese Learning Companion',
    description,
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Kakehashi - Your Japanese Learning Companion',
    description,
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">
        <div className="noise-overlay" />
        {children}
      </body>
    </html>
  )
}
