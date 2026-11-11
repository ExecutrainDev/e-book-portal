"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@mis/ui/navbar";
import { useApi } from "@/hooks/use-api";

type TrainingDetailResponse = {
  training: {
    id: string;
    classCode?: string;
    courseName?: string;
  };
};

const STUDENT_ATTENDANCE_URL = "https://student-portal.executrain.co.id/attendance";

// This page only needs one short, fixed URL. Generate a standards-compliant QR
// locally so scanning does not depend on a third-party image service.
function makeAttendanceQrMatrix(text: string): boolean[][] {
  const size = 29; // QR version 3, error correction level L
  const dataCapacity = 55;
  const eccLength = 15;
  const bytes = Array.from(new TextEncoder().encode(text));
  if (bytes.length > 53) throw new Error("Student attendance URL is too long for the configured QR code");
  const bits: number[] = [];
  const appendBits = (value: number, length: number) => {
    for (let index = length - 1; index >= 0; index -= 1) bits.push((value >>> index) & 1);
  };
  appendBits(0b0100, 4);
  appendBits(bytes.length, 8);
  bytes.forEach((byte) => appendBits(byte, 8));
  for (let index = 0; index < Math.min(4, dataCapacity * 8 - bits.length); index += 1) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let index = 0; index < bits.length; index += 8) {
    data.push(bits.slice(index, index + 8).reduce((value, bit) => (value << 1) | bit, 0));
  }
  for (let pad = 0; data.length < dataCapacity; pad += 1) data.push(pad % 2 === 0 ? 0xec : 0x11);

  const multiply = (left: number, right: number) => {
    let result = 0;
    for (let bit = 7; bit >= 0; bit -= 1) {
      result = (result << 1) ^ ((result >>> 7) * 0x11d);
      result ^= ((right >>> bit) & 1) * left;
    }
    return result;
  };
  let generator = [1];
  let root = 1;
  for (let index = 0; index < eccLength; index += 1) {
    const next = Array(generator.length + 1).fill(0) as number[];
    generator.forEach((coefficient, position) => {
      next[position] ^= coefficient;
      next[position + 1] ^= multiply(coefficient, root);
    });
    generator = next;
    root = multiply(root, 2);
  }
  const remainder = Array(eccLength).fill(0) as number[];
  data.forEach((byte) => {
    const factor = byte ^ remainder[0];
    remainder.shift();
    remainder.push(0);
    for (let index = 0; index < eccLength; index += 1) remainder[index] ^= multiply(generator[index + 1], factor);
  });
  const allBits = [...data, ...remainder].flatMap((byte) => Array.from({ length: 8 }, (_, index) => (byte >>> (7 - index)) & 1));
  const matrix = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const reserved = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const setFunction = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && x < size && y >= 0 && y < size) {
      matrix[y][x] = dark;
      reserved[y][x] = true;
    }
  };
  const finder = (left: number, top: number) => {
    for (let dy = -1; dy <= 7; dy += 1) for (let dx = -1; dx <= 7; dx += 1) {
      const x = left + dx;
      const y = top + dy;
      const inside = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
      const dark = inside && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
      setFunction(x, y, dark);
    }
  };
  finder(0, 0);
  finder(size - 7, 0);
  finder(0, size - 7);
  for (let index = 8; index < size - 8; index += 1) {
    setFunction(index, 6, index % 2 === 0);
    setFunction(6, index, index % 2 === 0);
  }
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
    setFunction(22 + dx, 22 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  // Reserve both copies of the format information before placing data bits.
  for (let index = 0; index < 6; index += 1) setFunction(8, index, false);
  setFunction(8, 7, false); setFunction(8, 8, false); setFunction(7, 8, false);
  for (let index = 9; index < 15; index += 1) setFunction(14 - index, 8, false);
  for (let index = 0; index < 8; index += 1) setFunction(size - 1 - index, 8, false);
  for (let index = 8; index < 15; index += 1) setFunction(8, size - 15 + index, false);
  setFunction(8, size - 8, true);

  let bitIndex = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right -= 1;
    for (let vertical = 0; vertical < size; vertical += 1) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (!reserved[y][x]) {
          const bit = allBits[bitIndex++] ?? 0;
          matrix[y][x] = Boolean(bit ^ ((x + y) % 2 === 0 ? 1 : 0));
        }
      }
    }
  }
  let format = (0b01 << 3); // Error correction L, mask pattern 0
  let remainderBits = format << 10;
  for (let value = remainderBits; value >= 0x400; value = remainderBits) {
    const degree = Math.floor(Math.log2(value));
    remainderBits ^= 0x537 << (degree - 10);
  }
  format = ((format << 10) | remainderBits) ^ 0x5412;
  for (let index = 0; index < 6; index += 1) setFunction(8, index, ((format >>> index) & 1) !== 0);
  setFunction(8, 7, ((format >>> 6) & 1) !== 0);
  setFunction(8, 8, ((format >>> 7) & 1) !== 0);
  setFunction(7, 8, ((format >>> 8) & 1) !== 0);
  for (let index = 9; index < 15; index += 1) setFunction(14 - index, 8, ((format >>> index) & 1) !== 0);
  for (let index = 0; index < 8; index += 1) setFunction(size - 1 - index, 8, ((format >>> index) & 1) !== 0);
  for (let index = 8; index < 15; index += 1) setFunction(8, size - 15 + index, ((format >>> index) & 1) !== 0);
  return matrix;
}

function AttendanceQRCode() {
  const matrix = makeAttendanceQrMatrix(STUDENT_ATTENDANCE_URL);
  const path = matrix.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])).join("");
  return <svg viewBox="0 0 37 37" className="size-full" xmlns="http://www.w3.org/2000/svg" aria-label={`QR Code to ${STUDENT_ATTENDANCE_URL}`} shapeRendering="crispEdges">
    <rect width="37" height="37" fill="white" />
    <path d={path} fill="#1e293b" />
  </svg>;
}

export default function PresentCodePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const api = useApi();

  const codeParam = searchParams.get("code");
  const trainingId = searchParams.get("trainingId");

  const [fetchedCode, setFetchedCode] = useState<string>("");

  // Fetch training detail if code was not explicitly provided in URL
  useEffect(() => {
    if (codeParam || !trainingId) return;

    let isCancelled = false;
    api<TrainingDetailResponse>(`/api/v1/internal/trainers/me/trainings/${trainingId}/detail`)
      .then((res) => {
        if (!isCancelled && res?.training?.classCode) {
          setFetchedCode(res.training.classCode);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch training class code for presentation:", err);
      });

    return () => {
      isCancelled = true;
    };
  }, [codeParam, trainingId, api]);

  // Dynamic code from URL param -> fetched from training detail -> fallback
  const rawCode = (codeParam || fetchedCode || "").trim().toUpperCase();
  const classCodeCharacters = rawCode.split("");

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans">
      {/* Simplified Form Variant Navbar */}
      <Navbar
        variant="Form"
        backLabel="Back to Monitor Class"
        onBack={() => {
          router.push(trainingId ? `/trainer/monitor-class?trainingId=${trainingId}` : "/trainer/monitor-class");
        }}
      />

      {/* Main Presentation View */}
      <main className="flex-1 w-full flex justify-center items-center px-4 py-8 md:px-6">
        <div className="w-full max-w-[1438px] flex justify-center items-center">
          <div className="shadow-[0px_4px_40px_0px_rgba(0,0,0,0.05)] flex flex-col md:flex-row justify-start items-stretch rounded-[40px]">
            {/* Left Card: Red Radial with QR Code */}
            <div className="self-stretch px-8 py-10 bg-radial-[at_50%_0%] from-red-400 to-rose-600 rounded-t-[40px] md:rounded-tr-none md:rounded-l-[40px] flex flex-col justify-center items-center gap-4 shrink-0">
              <div className="size-52 p-5 bg-white rounded-3xl outline outline-2 outline-offset-[-2px] outline-gray-200 flex justify-center items-center">
                <AttendanceQRCode />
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
                    student-portal.executrain.co.id/attendance
                  </div>
                </div>
              </div>

              {/* Dynamic Class Code */}
              <div className="self-stretch flex flex-col justify-start items-start gap-3">
                <div className="text-left md:text-center justify-start text-gray-600 text-lg md:text-xl font-medium font-sans">
                  Your class code:
                </div>
                {classCodeCharacters.length ? (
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
                ) : <p className="text-sm text-zinc-500">Class Code is not available for this Training.</p>}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
