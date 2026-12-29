import { Kufam, Spline_Sans, Spline_Sans_Mono } from "next/font/google";

const kufam = Kufam({ subsets: ["latin", "arabic"], variable: "--font-kufam" });

const splineSans = Spline_Sans({ subsets: ["latin"], variable: "--font-spline" });

const splineSansMono = Spline_Sans_Mono({
  subsets: ["latin"],
  variable: "--font-spline-mono",
});

export const fontVariables = `${kufam.variable} ${splineSans.variable} ${splineSansMono.variable}`;
