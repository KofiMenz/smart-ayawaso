import './globals.css';
import type { ReactNode } from 'react';
export const metadata = { title: 'SMART AYAWASO | Municipal Command Centre', description: 'Municipal digital services portal' };
export default function RootLayout({children}:{children:ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
