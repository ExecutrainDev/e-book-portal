"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@mis/ui/navbar";

function MockQRCode() {
  return (
    <svg
      viewBox="0 0 173 171"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="size-full flex-1"
      aria-label="QR Code to join class"
    >
      <rect width="173" height="171" fill="white" />
      {/* Top-Left Finder */}
      <rect x="10" y="10" width="46" height="46" rx="6" fill="#1e293b" />
      <rect x="18" y="18" width="30" height="30" rx="3" fill="white" />
      <rect x="25" y="25" width="16" height="16" rx="2" fill="#de1641" />

      {/* Top-Right Finder */}
      <rect x="117" y="10" width="46" height="46" rx="6" fill="#1e293b" />
      <rect x="125" y="18" width="30" height="30" rx="3" fill="white" />
      <rect x="132" y="25" width="16" height="16" rx="2" fill="#de1641" />

      {/* Bottom-Left Finder */}
      <rect x="10" y="115" width="46" height="46" rx="6" fill="#1e293b" />
      <rect x="18" y="123" width="30" height="30" rx="3" fill="white" />
      <rect x="25" y="130" width="16" height="16" rx="2" fill="#de1641" />

      {/* Timing Patterns and Data Blocks */}
      <rect x="64" y="18" width="8" height="8" rx="1.5" fill="#1e293b" />
      <rect x="80" y="18" width="8" height="8" rx="1.5" fill="#1e293b" />
      <rect x="96" y="18" width="8" height="8" rx="1.5" fill="#1e293b" />
      <rect x="18" y="64" width="8" height="8" rx="1.5" fill="#1e293b" />
      <rect x="18" y="80" width="8" height="8" rx="1.5" fill="#1e293b" />
      <rect x="18" y="96" width="8" height="8" rx="1.5" fill="#1e293b" />

      {/* Matrix modules */}
      <rect x="64" y="64" width="12" height="12" rx="2" fill="#1e293b" />
      <rect x="84" y="64" width="12" height="12" rx="2" fill="#1e293b" />
      <rect x="104" y="64" width="8" height="8" rx="1.5" fill="#1e293b" />
      <rect x="120" y="64" width="16" height="8" rx="1.5" fill="#1e293b" />
      <rect x="144" y="64" width="12" height="12" rx="2" fill="#1e293b" />

      <rect x="64" y="84" width="8" height="16" rx="1.5" fill="#1e293b" />
      <rect x="80" y="84" width="16" height="8" rx="1.5" fill="#1e293b" />
      <rect x="104" y="80" width="16" height="16" rx="2" fill="#3b82f6" />
      <rect x="128" y="80" width="12" height="12" rx="2" fill="#1e293b" />
      <rect x="148" y="84" width="8" height="16" rx="1.5" fill="#1e293b" />

      <rect x="64" y="108" width="16" height="8" rx="1.5" fill="#1e293b" />
      <rect x="88" y="102" width="8" height="16" rx="1.5" fill="#1e293b" />
      <rect x="104" y="104" width="12" height="12" rx="2" fill="#1e293b" />
      <rect x="124" y="100" width="16" height="8" rx="1.5" fill="#1e293b" />
      <rect x="148" y="108" width="12" height="12" rx="2" fill="#1e293b" />

      <rect x="64" y="124" width="12" height="12" rx="2" fill="#1e293b" />
      <rect x="84" y="124" width="16" height="16" rx="2" fill="#1e293b" />
      <rect x="108" y="124" width="12" height="12" rx="2" fill="#1e293b" />
      <rect x="128" y="120" width="8" height="20" rx="1.5" fill="#1e293b" />
      <rect x="144" y="128" width="16" height="12" rx="2" fill="#1e293b" />

      <rect x="64" y="144" width="20" height="12" rx="2" fill="#1e293b" />
      <rect x="92" y="148" width="12" height="8" rx="1.5" fill="#1e293b" />
      <rect x="112" y="144" width="16" height="12" rx="2" fill="#1e293b" />
      <rect x="136" y="148" width="24" height="8" rx="1.5" fill="#1e293b" />
    </svg>
  );
}

export default function PresentCodePage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Support dynamic code via URL query (?code=...) or fallback to "C867B1"
  const rawCode = searchParams.get("code") || "C867B1";
  const classCodeCharacters = rawCode.split("");

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans">
      {/* Simplified Form Variant Navbar */}
      <Navbar
        variant="Form"
        backLabel="Back to Monitor Class"
        onBack={() => router.push("/trainer/monitor-class")}
      />

      {/* Main Presentation View */}
      <main className="flex-1 w-full flex justify-center items-center px-4 py-8 md:px-6">
        <div className="w-full max-w-[1438px] flex justify-center items-center">
          <div className="shadow-[0px_4px_40px_0px_rgba(0,0,0,0.05)] flex flex-col md:flex-row justify-start items-stretch rounded-[40px]">
            {/* Left Card: Red Radial with QR Code */}
            <div className="self-stretch px-8 py-10 bg-radial-[at_50%_0%] from-red-400 to-rose-600 rounded-t-[40px] md:rounded-tr-none md:rounded-l-[40px] flex flex-col justify-center items-center gap-4 shrink-0">
              <div className="size-52 p-5 bg-white rounded-3xl outline outline-2 outline-offset-[-2px] outline-gray-200 flex justify-center items-center gap-2">
                <MockQRCode />
              </div>
              <div className="text-center justify-start text-white text-xl font-medium font-sans">
                Point your phone camera <br />
                at the code
              </div>
            </div>

            {/* Right Card: White Information & Class Code Box */}
            <div className="self-stretch flex-1 px-8 py-10 bg-white rounded-b-[40px] md:rounded-bl-none md:rounded-r-[40px] outline outline-1 outline-offset-[-1px] outline-gray-200 flex flex-col justify-center items-start gap-6">
              {/* Title & Subtitle */}
              <div className="flex flex-col justify-start items-start gap-1">
                <div className="justify-start text-gray-600 text-3xl md:text-5xl font-medium font-sans">
                  Class Preparation
                </div>
                <div className="text-left md:text-center justify-start text-zinc-950/60 text-lg md:text-xl font-medium font-sans">
                  Get ready for class by joining using the student portal
                </div>
              </div>

              {/* Portal URL */}
              <div className="flex flex-col justify-start items-start gap-3">
                <div className="text-left md:text-center justify-start text-gray-600 text-lg md:text-xl font-medium font-sans">
                  Scan the QR code or open the portal URL:
                </div>
                <div className="px-6 py-3 bg-blue-500/20 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-blue-500 inline-flex justify-center items-center gap-2.5">
                  <div className="text-center justify-start text-blue-500 text-xl md:text-2xl font-medium font-sans select-all">
                    https://portal.executrain.co.id/
                  </div>
                </div>
              </div>

              {/* Class Code */}
              <div className="self-stretch flex flex-col justify-start items-start gap-3">
                <div className="text-left md:text-center justify-start text-gray-600 text-lg md:text-xl font-medium font-sans">
                  Your class code:
                </div>
                <div className="self-stretch inline-flex flex-wrap justify-start items-start gap-3">
                  {classCodeCharacters.map((char, index) => (
                    <div
                      key={index}
                      className="w-14 p-3 bg-blue-500/20 rounded-xl outline outline-1 outline-offset-[-1px] outline-blue-500 inline-flex flex-col justify-center items-center gap-2.5"
                    >
                      <div className="justify-start text-blue-500 text-2xl font-medium font-sans">
                        {char}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

